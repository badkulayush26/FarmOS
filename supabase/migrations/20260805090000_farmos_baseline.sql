/*
  FarmOS — baseline schema (single source of truth)

  Replaces the earlier prototype tables (assets, schedules, team_members,
  tasks, activity_items, alerts, fields) and the partial farm_* draft.

  Design rules applied throughout:
    1. organization_id sits on EVERY tenant table, even when derivable via
       farm_id. RLS policies then reduce to one indexed column compare
       instead of a join — this is the single biggest perf lever on Supabase.
    2. Ledgers are append-only. Quantities and money are never overwritten;
       balances are derived and trigger-maintained.
    3. Activities are the operational spine — inventory movements and
       expenses hang off them so reports build themselves.
    4. Statuses/types are enums, not free text, so filters can't silently
       break on a casing typo.
*/

-- ============================================================
-- 0. Reset — drop prototype tables and anything we redefine
-- ============================================================

DROP TABLE IF EXISTS
  inventory_movements, inventory_items,
  farm_activity_resources, farm_activities,
  farm_workers, farm_resources, farm_fields, farms, organizations,
  assets, schedules, team_members, tasks, activity_items, alerts, fields
CASCADE;

-- ============================================================
-- 1. Enums
-- ============================================================

DO $$ BEGIN
  CREATE TYPE member_role AS ENUM ('owner', 'manager', 'supervisor', 'worker', 'viewer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE field_status AS ENUM ('cultivated', 'fallow', 'preparing', 'harvested');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE season_type AS ENUM ('kharif', 'rabi', 'zaid', 'perennial');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE resource_category AS ENUM ('tractor', 'implement', 'irrigation', 'sprayer', 'vehicle', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE resource_status AS ENUM ('available', 'working', 'maintenance', 'broken');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE worker_type AS ENUM ('permanent', 'contract', 'seasonal');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE activity_type AS ENUM (
    'cultivation', 'sowing', 'spraying', 'irrigation', 'harvesting',
    'fertilizing', 'weeding', 'repair', 'diesel_refill', 'transport', 'other'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE activity_status AS ENUM ('planned', 'in_progress', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE priority_level AS ENUM ('low', 'normal', 'high', 'critical');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE inventory_category AS ENUM ('seed', 'fertilizer', 'pesticide', 'fuel', 'produce', 'spare_part', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE movement_type AS ENUM ('purchase', 'consumption', 'harvest_in', 'sale', 'adjustment', 'wastage');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE transaction_kind AS ENUM ('expense', 'revenue');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attendance_status AS ENUM ('present', 'absent', 'half_day', 'leave');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 2. Shared helpers
-- ============================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END; $$;

-- ============================================================
-- 3. Identity & tenancy
-- ============================================================

CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  preferred_language text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- The keystone. Without this table RLS cannot be expressed at all:
-- there is no path from auth.uid() to an organization.
CREATE TABLE organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role member_role NOT NULL DEFAULT 'worker',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX organization_members_user_idx ON organization_members(user_id);
CREATE INDEX organization_members_org_idx ON organization_members(organization_id);

-- ============================================================
-- 4. Farm structure
-- ============================================================

CREATE TABLE farms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  village text,
  district text,
  state text,
  country text NOT NULL DEFAULT 'India',
  total_acres numeric(10, 2) NOT NULL DEFAULT 0 CHECK (total_acres >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX farms_org_idx ON farms(organization_id);

-- Seasons are first class: finance, reports and crop history all slice by
-- season, so it cannot stay a string like 'Kharif 2026'.
CREATE TABLE seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  season_type season_type NOT NULL,
  start_date date NOT NULL,
  end_date date,
  is_active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, name)
);

CREATE INDEX seasons_org_idx ON seasons(organization_id);

CREATE TABLE fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text,
  area_acres numeric(10, 2) NOT NULL DEFAULT 0 CHECK (area_acres >= 0),
  status field_status NOT NULL DEFAULT 'cultivated',
  soil_type text,
  -- GeoJSON keeps KML import possible without requiring the PostGIS
  -- extension. Swap to geography(Polygon) when spatial queries are needed.
  boundary_geojson jsonb,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX fields_org_idx ON fields(organization_id);
CREATE INDEX fields_farm_idx ON fields(farm_id);

-- One field, many seasons: this is where crop history actually lives.
CREATE TABLE field_seasons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  field_id uuid NOT NULL REFERENCES fields(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  crop text NOT NULL,
  variety text,
  sown_on date,
  harvested_on date,
  expected_yield_quintal numeric(10, 2),
  actual_yield_quintal numeric(10, 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (field_id, season_id)
);

CREATE INDEX field_seasons_org_idx ON field_seasons(organization_id);
CREATE INDEX field_seasons_field_idx ON field_seasons(field_id);

-- ============================================================
-- 5. People & machines
-- ============================================================

CREATE TABLE workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid REFERENCES farms(id) ON DELETE SET NULL,
  -- Set when this worker also has a login. Most daily labour will not.
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  role text NOT NULL DEFAULT 'Field Worker',
  worker_type worker_type NOT NULL DEFAULT 'permanent',
  phone text,
  daily_wage numeric(10, 2) CHECK (daily_wage >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX workers_org_idx ON workers(organization_id);

CREATE TABLE resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid REFERENCES farms(id) ON DELETE SET NULL,
  name text NOT NULL,
  category resource_category NOT NULL DEFAULT 'other',
  status resource_status NOT NULL DEFAULT 'available',
  location text,
  operator_worker_id uuid REFERENCES workers(id) ON DELETE SET NULL,
  unit_count integer NOT NULL DEFAULT 1 CHECK (unit_count > 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX resources_org_idx ON resources(organization_id);

CREATE TABLE attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  status attendance_status NOT NULL DEFAULT 'present',
  wage_paid numeric(10, 2) CHECK (wage_paid >= 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (worker_id, work_date)
);

CREATE INDEX attendance_org_date_idx ON attendance(organization_id, work_date DESC);

-- ============================================================
-- 6. Operations — the activity spine
-- ============================================================

CREATE TABLE activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  field_id uuid REFERENCES fields(id) ON DELETE SET NULL,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  title text NOT NULL,
  activity_type activity_type NOT NULL DEFAULT 'other',
  status activity_status NOT NULL DEFAULT 'planned',
  priority priority_level NOT NULL DEFAULT 'normal',
  planned_for date,
  start_time time,
  end_time time,
  started_at timestamptz,
  completed_at timestamptz,
  supervisor_worker_id uuid REFERENCES workers(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX activities_org_planned_idx ON activities(organization_id, planned_for DESC);
CREATE INDEX activities_field_idx ON activities(field_id);
CREATE INDEX activities_status_idx ON activities(organization_id, status);

CREATE TABLE activity_workers (
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hours numeric(5, 2),
  wage_amount numeric(10, 2) CHECK (wage_amount >= 0),
  PRIMARY KEY (activity_id, worker_id)
);

CREATE INDEX activity_workers_org_idx ON activity_workers(organization_id);

CREATE TABLE activity_resources (
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  hours_used numeric(5, 2),
  PRIMARY KEY (activity_id, resource_id)
);

CREATE INDEX activity_resources_org_idx ON activity_resources(organization_id);

-- ============================================================
-- 7. Inventory — append-only ledger + derived balance
-- ============================================================

CREATE TABLE inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid REFERENCES farms(id) ON DELETE SET NULL,
  name text NOT NULL,
  category inventory_category NOT NULL DEFAULT 'other',
  unit text NOT NULL DEFAULT 'kg',
  reorder_level numeric(12, 2) CHECK (reorder_level >= 0),
  storage_location text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_items_org_idx ON inventory_items(organization_id);

-- Append-only. Positive quantity = stock in, negative = stock out.
CREATE TABLE inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES activities(id) ON DELETE SET NULL,
  movement_type movement_type NOT NULL,
  quantity numeric(12, 2) NOT NULL CHECK (quantity <> 0),
  unit_price numeric(12, 2) CHECK (unit_price >= 0),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_movements_item_idx ON inventory_movements(item_id, created_at DESC);
CREATE INDEX inventory_movements_org_idx ON inventory_movements(organization_id);

-- Trigger-maintained cache so reads stay one indexed lookup. The ledger
-- above remains the source of truth; nothing writes this table by hand.
CREATE TABLE inventory_balances (
  item_id uuid PRIMARY KEY REFERENCES inventory_items(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  quantity numeric(12, 2) NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_balances_org_idx ON inventory_balances(organization_id);

-- SECURITY DEFINER because inventory_balances is read-only to clients:
-- only this trigger may write it.
CREATE OR REPLACE FUNCTION apply_inventory_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO inventory_balances (item_id, organization_id, quantity, updated_at)
    VALUES (NEW.item_id, NEW.organization_id, NEW.quantity, now())
    ON CONFLICT (item_id) DO UPDATE
      SET quantity = inventory_balances.quantity + EXCLUDED.quantity,
          updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE inventory_balances
      SET quantity = quantity - OLD.quantity, updated_at = now()
      WHERE item_id = OLD.item_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;

CREATE TRIGGER inventory_movement_applied
  AFTER INSERT OR DELETE ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION apply_inventory_movement();

-- Seed a zero balance row so every item is joinable from day one.
CREATE OR REPLACE FUNCTION seed_inventory_balance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO inventory_balances (item_id, organization_id, quantity)
  VALUES (NEW.id, NEW.organization_id, 0)
  ON CONFLICT (item_id) DO NOTHING;
  RETURN NEW;
END; $$;

CREATE TRIGGER inventory_item_balance_seed
  AFTER INSERT ON inventory_items
  FOR EACH ROW EXECUTE FUNCTION seed_inventory_balance();

-- ============================================================
-- 8. Finance
-- ============================================================

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX suppliers_org_idx ON suppliers(organization_id);

-- The optional field_id / season_id / activity_id columns are what make
-- per-field cost and season P&L fall out of the data instead of being
-- hardcoded in the UI.
CREATE TABLE transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  farm_id uuid REFERENCES farms(id) ON DELETE SET NULL,
  field_id uuid REFERENCES fields(id) ON DELETE SET NULL,
  season_id uuid REFERENCES seasons(id) ON DELETE SET NULL,
  activity_id uuid REFERENCES activities(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  kind transaction_kind NOT NULL,
  category text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  party text,
  occurred_on date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX transactions_org_date_idx ON transactions(organization_id, occurred_on DESC);
CREATE INDEX transactions_field_idx ON transactions(field_id);
CREATE INDEX transactions_season_idx ON transactions(season_id);

CREATE TABLE budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  category text NOT NULL,
  planned_amount numeric(12, 2) NOT NULL CHECK (planned_amount >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, category)
);

CREATE INDEX budgets_org_idx ON budgets(organization_id);

-- ============================================================
-- 9. updated_at triggers
-- ============================================================

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'organizations', 'farms', 'fields', 'workers',
    'resources', 'activities', 'inventory_items'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON %I
       FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;
