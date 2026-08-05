/*
  Storage: warehouses and bins.

  Written to carry both ends of the range. A farmer with one shed gets a
  single default warehouse created for them and never has to think about it —
  the UI hides storage entirely until there is more than one place to track.
  A large farm can register several godowns, silos and tanks, and subdivide
  each into bins with their own crop and moisture reading.

  Replaces the free-text inventory_items.storage_location, which could not be
  aggregated, filtered or reported on.
*/

DO $$ BEGIN
  CREATE TYPE warehouse_kind AS ENUM ('godown', 'silo', 'tank', 'open_yard', 'cold_store');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid REFERENCES farms(id) ON DELETE SET NULL,
  name text NOT NULL,
  kind warehouse_kind NOT NULL DEFAULT 'godown',
  capacity numeric(12, 2) CHECK (capacity >= 0),
  capacity_unit text NOT NULL DEFAULT 'quintal',
  location text,
  -- Exactly one per organisation is the fallback every item lands in.
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS warehouses_org_idx ON warehouses(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS warehouses_one_default_per_org
  ON warehouses(organization_id) WHERE is_default;

/*
  A bin is a named compartment inside a warehouse. Optional: a small farm
  keeps a warehouse with no bins at all and nothing breaks.

  quantity is stored rather than derived. Bins are a physical count the
  farmer eyeballs and corrects ("bin 3 is about half"), not a ledger — the
  authoritative stock figure stays inventory_balances.
*/
CREATE TABLE IF NOT EXISTS storage_bins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  code text NOT NULL,
  item_id uuid REFERENCES inventory_items(id) ON DELETE SET NULL,
  crop text,
  quantity numeric(12, 2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  capacity numeric(12, 2) CHECK (capacity > 0),
  unit text NOT NULL DEFAULT 'quintal',
  -- Grain spoils above roughly 14%; the UI flags anything over.
  moisture_pct numeric(4, 1) CHECK (moisture_pct >= 0 AND moisture_pct <= 100),
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (warehouse_id, code)
);

CREATE INDEX IF NOT EXISTS storage_bins_org_idx ON storage_bins(organization_id);
CREATE INDEX IF NOT EXISTS storage_bins_warehouse_idx ON storage_bins(warehouse_id);

-- Point stock at a warehouse instead of a text label.
ALTER TABLE inventory_items
  ADD COLUMN IF NOT EXISTS warehouse_id uuid REFERENCES warehouses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS inventory_items_warehouse_idx ON inventory_items(warehouse_id);

-- ============================================================
-- Default warehouse: backfill, and keep it automatic
-- ============================================================

INSERT INTO warehouses (organization_id, farm_id, name, kind, is_default)
SELECT o.id,
       (SELECT f.id FROM farms f WHERE f.organization_id = o.id ORDER BY f.created_at LIMIT 1),
       'Main store', 'godown', true
FROM organizations o
WHERE NOT EXISTS (
  SELECT 1 FROM warehouses w WHERE w.organization_id = o.id AND w.is_default
);

-- Carry the old free-text location across as the warehouse name where it
-- named something other than the default.
INSERT INTO warehouses (organization_id, farm_id, name, kind)
SELECT DISTINCT i.organization_id, i.farm_id, i.storage_location, 'godown'::warehouse_kind
FROM inventory_items i
WHERE i.storage_location IS NOT NULL
  AND btrim(i.storage_location) <> ''
  AND NOT EXISTS (
    SELECT 1 FROM warehouses w
    WHERE w.organization_id = i.organization_id AND w.name = i.storage_location
  );

UPDATE inventory_items i
SET warehouse_id = w.id
FROM warehouses w
WHERE i.warehouse_id IS NULL
  AND w.organization_id = i.organization_id
  AND w.name = COALESCE(NULLIF(btrim(i.storage_location), ''), 'Main store');

UPDATE inventory_items i
SET warehouse_id = w.id
FROM warehouses w
WHERE i.warehouse_id IS NULL
  AND w.organization_id = i.organization_id
  AND w.is_default;

/*
  New organisations get their store at onboarding. create_organization() is
  SECURITY DEFINER and already builds the org, farm and season in one
  transaction, so the warehouse belongs there too — otherwise the first
  stock item a farmer adds would have nowhere to sit.
*/
CREATE OR REPLACE FUNCTION ensure_default_warehouse()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO warehouses (organization_id, farm_id, name, kind, is_default)
  VALUES (NEW.organization_id, NEW.id, 'Main store', 'godown', true)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS farm_default_warehouse ON farms;
CREATE TRIGGER farm_default_warehouse
  AFTER INSERT ON farms
  FOR EACH ROW EXECUTE FUNCTION ensure_default_warehouse();

-- Fall back to the default store when an item is added without one.
CREATE OR REPLACE FUNCTION default_item_warehouse()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.warehouse_id IS NULL THEN
    SELECT id INTO NEW.warehouse_id
    FROM warehouses
    WHERE organization_id = NEW.organization_id AND is_default
    LIMIT 1;
  END IF;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS inventory_item_default_warehouse ON inventory_items;
CREATE TRIGGER inventory_item_default_warehouse
  BEFORE INSERT ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION default_item_warehouse();

CREATE TRIGGER warehouses_set_updated_at BEFORE UPDATE ON warehouses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER storage_bins_set_updated_at BEFORE UPDATE ON storage_bins
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- RLS — same tenant scoping as every other table
-- ============================================================

ALTER TABLE warehouses ENABLE ROW LEVEL SECURITY;
ALTER TABLE storage_bins ENABLE ROW LEVEL SECURITY;

CREATE POLICY warehouses_select ON warehouses FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));

CREATE POLICY warehouses_write ON warehouses FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager']::member_role[]));

CREATE POLICY storage_bins_select ON storage_bins FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));

-- Supervisors correct bin readings; they walk the store, managers do not.
CREATE POLICY storage_bins_write ON storage_bins FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner','manager','supervisor']::member_role[]));

GRANT SELECT, INSERT, UPDATE, DELETE ON warehouses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage_bins TO authenticated;
