/*
  Schema v1.1 — the pieces agreed after reviewing v1.0.

  Six additions, each earning its place:
    crop_master        stop three spellings of the same crop wrecking reports
    activity_templates turn a repeated six-field form into one tap
    attachments        photos and land papers, one polymorphic table
    fuel_logs          diesel per machine, the input most often lost or stolen
    audit_logs         who changed what, on a farm that tracks money and stock
    GPS + farm coords  proof work happened where it was claimed, and weather

  Deliberately NOT added yet: an events table, AI prediction tables, saved
  dashboard views. None of them pay for themselves at this stage, and empty
  tables rot.
*/

-- ============================================================
-- 1. Crop master — pick from a list, never type a crop name
-- ============================================================

CREATE TABLE IF NOT EXISTS crop_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  local_name text,
  season_type season_type,
  -- Rough guides that prefill forms; the farmer can always override.
  typical_duration_days integer CHECK (typical_duration_days > 0),
  typical_yield_per_acre numeric(8, 2) CHECK (typical_yield_per_acre >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS crop_master_org_idx ON crop_master(organization_id);

/*
  Seeded per organisation rather than globally, so a farm can add a local
  variety without it showing up for everyone. The starter list is what is
  actually grown around Sagar, Madhya Pradesh.
*/
CREATE OR REPLACE FUNCTION seed_crop_master(p_org uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO crop_master (organization_id, name, local_name, season_type,
                           typical_duration_days, typical_yield_per_acre)
  VALUES
    (p_org, 'Soybean',   'सोयाबीन',  'kharif', 100, 8),
    (p_org, 'Wheat',     'गेहूँ',     'rabi',   140, 16),
    (p_org, 'Chana',     'चना',      'rabi',   110, 6),
    (p_org, 'Masoor',    'मसूर',     'rabi',   120, 5),
    (p_org, 'Mustard',   'सरसों',    'rabi',   130, 6),
    (p_org, 'Urad',      'उड़द',     'kharif',  80, 4),
    (p_org, 'Moong',     'मूँग',      'zaid',    70, 4),
    (p_org, 'Maize',     'मक्का',    'kharif', 100, 20),
    (p_org, 'Paddy',     'धान',      'kharif', 120, 20),
    (p_org, 'Groundnut', 'मूँगफली',   'kharif', 110, 8),
    (p_org, 'Sugarcane', 'गन्ना',    'perennial', 360, 300),
    (p_org, 'Arhar',     'अरहर',     'kharif', 180, 6)
  ON CONFLICT (organization_id, name) DO NOTHING;
END; $$;

-- Backfill existing orgs, then keep new ones seeded automatically.
DO $$
DECLARE o uuid;
BEGIN
  FOR o IN SELECT id FROM organizations LOOP
    PERFORM seed_crop_master(o);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION seed_crops_for_new_org()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM seed_crop_master(NEW.id);
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS organization_seed_crops ON organizations;
CREATE TRIGGER organization_seed_crops
  AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION seed_crops_for_new_org();

-- Point crop columns at the master list while keeping the text for history.
ALTER TABLE field_seasons ADD COLUMN IF NOT EXISTS crop_id uuid REFERENCES crop_master(id) ON DELETE SET NULL;

UPDATE field_seasons fs
SET crop_id = cm.id
FROM crop_master cm
WHERE fs.crop_id IS NULL
  AND cm.organization_id = fs.organization_id
  AND lower(cm.name) = lower(btrim(fs.crop));

-- ============================================================
-- 2. Activity templates — the repeated job, saved once
-- ============================================================

CREATE TABLE IF NOT EXISTS activity_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  activity_type activity_type NOT NULL DEFAULT 'other',
  title_pattern text,
  default_start_time time,
  default_end_time time,
  default_priority priority_level NOT NULL DEFAULT 'normal',
  notes text,
  /*
    Resource, worker and consumable defaults are jsonb arrays of ids rather
    than join tables. A template is a convenience, not a record: if a tractor
    is sold, the stale id is filtered out on read instead of cascading. Three
    join tables here would be a lot of machinery for a form prefill.
  */
  default_resource_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  default_worker_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  default_items jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{item_id, quantity}]
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,      -- ["Chemical mixed", "PPE worn"]
  times_used integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE INDEX IF NOT EXISTS activity_templates_org_idx ON activity_templates(organization_id);

-- Checklist progress lives on the activity, not the template.
ALTER TABLE activities ADD COLUMN IF NOT EXISTS checklist jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE activities ADD COLUMN IF NOT EXISTS template_id uuid REFERENCES activity_templates(id) ON DELETE SET NULL;

-- ============================================================
-- 3. GPS — on activities, and coordinates for the farm
-- ============================================================

ALTER TABLE activities ADD COLUMN IF NOT EXISTS latitude numeric(9, 6);
ALTER TABLE activities ADD COLUMN IF NOT EXISTS longitude numeric(9, 6);
ALTER TABLE activities ADD COLUMN IF NOT EXISTS location_accuracy numeric(7, 2);

-- Needed to ask a weather service anything useful.
ALTER TABLE farms ADD COLUMN IF NOT EXISTS latitude numeric(9, 6);
ALTER TABLE farms ADD COLUMN IF NOT EXISTS longitude numeric(9, 6);

-- ============================================================
-- 4. Attachments — one polymorphic table, not three
-- ============================================================

DO $$ BEGIN
  CREATE TYPE attachment_kind AS ENUM ('photo', 'document', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  /*
    Polymorphic on purpose. Separate activity_media / field_media /
    machine_media tables would triple the schema and the RLS for one idea.
    entity_type is constrained so a typo cannot orphan a row.
  */
  entity_type text NOT NULL CHECK (entity_type IN
    ('activity', 'field', 'resource', 'worker', 'farm', 'inventory_item', 'transaction')),
  entity_id uuid NOT NULL,
  kind attachment_kind NOT NULL DEFAULT 'photo',
  -- Path inside the 'farm-files' storage bucket, not a public URL.
  storage_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text,
  size_bytes bigint CHECK (size_bytes >= 0),
  caption text,
  -- 'Khasra', 'Soil health card', 'Insurance' … free text so a farm can
  -- name its own paperwork.
  doc_label text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS attachments_entity_idx ON attachments(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS attachments_org_idx ON attachments(organization_id);

-- ============================================================
-- 5. Fuel logs — diesel per machine
-- ============================================================

CREATE TABLE IF NOT EXISTS fuel_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES activities(id) ON DELETE SET NULL,
  -- Set when the diesel came out of tracked stock, so the two agree.
  item_id uuid REFERENCES inventory_items(id) ON DELETE SET NULL,
  filled_on date NOT NULL DEFAULT CURRENT_DATE,
  litres numeric(8, 2) NOT NULL CHECK (litres > 0),
  rate_per_litre numeric(8, 2) CHECK (rate_per_litre >= 0),
  -- Whichever the machine actually has. Both optional.
  hour_meter numeric(10, 1) CHECK (hour_meter >= 0),
  odometer_km numeric(10, 1) CHECK (odometer_km >= 0),
  filled_by_worker_id uuid REFERENCES workers(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS fuel_logs_org_date_idx ON fuel_logs(organization_id, filled_on DESC);
CREATE INDEX IF NOT EXISTS fuel_logs_resource_idx ON fuel_logs(resource_id, filled_on DESC);

-- ============================================================
-- 6. Audit log — who changed what
-- ============================================================

CREATE TABLE IF NOT EXISTS audit_logs (
  id bigserial PRIMARY KEY,
  organization_id uuid,
  table_name text NOT NULL,
  record_id uuid,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  old_value jsonb,
  new_value jsonb,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_org_time_idx ON audit_logs(organization_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_record_idx ON audit_logs(table_name, record_id);

/*
  One generic trigger for every audited table. SECURITY DEFINER because
  audit_logs is append-only to clients — nothing may edit its own trail.
  UPDATEs store only the columns that actually changed, which keeps the
  table from doubling the size of the database.
*/
CREATE OR REPLACE FUNCTION write_audit_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_diff jsonb := '{}'::jsonb;
  k text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_old := to_jsonb(OLD);
    INSERT INTO audit_logs (organization_id, table_name, record_id, action, old_value, changed_by)
    VALUES ((v_old ->> 'organization_id')::uuid, TG_TABLE_NAME, (v_old ->> 'id')::uuid,
            'DELETE', v_old, auth.uid());
    RETURN OLD;
  END IF;

  v_new := to_jsonb(NEW);

  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    FOR k IN SELECT jsonb_object_keys(v_new) LOOP
      IF v_new -> k IS DISTINCT FROM v_old -> k AND k <> 'updated_at' THEN
        v_diff := v_diff || jsonb_build_object(k, v_new -> k);
      END IF;
    END LOOP;
    IF v_diff = '{}'::jsonb THEN RETURN NEW; END IF;

    INSERT INTO audit_logs (organization_id, table_name, record_id, action, old_value, new_value, changed_by)
    VALUES ((v_new ->> 'organization_id')::uuid, TG_TABLE_NAME, (v_new ->> 'id')::uuid,
            'UPDATE',
            (SELECT jsonb_object_agg(key, v_old -> key) FROM jsonb_object_keys(v_diff) AS key),
            v_diff, auth.uid());
    RETURN NEW;
  END IF;

  INSERT INTO audit_logs (organization_id, table_name, record_id, action, new_value, changed_by)
  VALUES ((v_new ->> 'organization_id')::uuid, TG_TABLE_NAME, (v_new ->> 'id')::uuid,
          'INSERT', v_new, auth.uid());
  RETURN NEW;
END; $$;

/*
  Audited: money, stock and the things people argue about later. Attendance
  and activities are in because "I marked him present" and "that job was
  never assigned to me" are exactly the disputes a farm has.
*/
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'transactions', 'inventory_movements', 'inventory_items', 'attendance',
    'activities', 'fields', 'workers', 'resources', 'budgets',
    'storage_bins', 'fuel_logs', 'organization_members'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_audit ON %I', t, t);
    EXECUTE format(
      'CREATE TRIGGER %I_audit AFTER INSERT OR UPDATE OR DELETE ON %I
       FOR EACH ROW EXECUTE FUNCTION write_audit_log()', t, t);
  END LOOP;
END $$;

-- ============================================================
-- 7. updated_at
-- ============================================================

DROP TRIGGER IF EXISTS activity_templates_set_updated_at ON activity_templates;
CREATE TRIGGER activity_templates_set_updated_at BEFORE UPDATE ON activity_templates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 8. RLS
-- ============================================================

ALTER TABLE crop_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE fuel_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY crop_master_select ON crop_master FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY crop_master_write ON crop_master FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager']::member_role[]));

CREATE POLICY activity_templates_select ON activity_templates FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY activity_templates_write ON activity_templates FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]));

CREATE POLICY attachments_select ON attachments FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY attachments_insert ON attachments FOR INSERT TO authenticated
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]));
-- An uploader can remove their own; managers can remove anyone's.
CREATE POLICY attachments_delete ON attachments FOR DELETE TO authenticated
USING (
  uploaded_by = auth.uid()
  OR auth_has_role(organization_id, ARRAY['owner','manager']::member_role[])
);

CREATE POLICY fuel_logs_select ON fuel_logs FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY fuel_logs_write ON fuel_logs FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]));

-- Read-only, and only for the people accountable for the farm. No INSERT,
-- UPDATE or DELETE policy exists, so the trail cannot be rewritten from the app.
CREATE POLICY audit_logs_select ON audit_logs FOR SELECT TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager']::member_role[]));

GRANT SELECT, INSERT, UPDATE, DELETE ON crop_master, activity_templates, attachments, fuel_logs TO authenticated;
GRANT SELECT ON audit_logs TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE audit_logs_id_seq TO authenticated;
