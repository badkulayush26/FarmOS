/*
# FarmOS Core Architecture

Adds the scalable multi-farm foundation without deleting the prototype tables.

Core model:
- organizations own farms
- farms own fields, resources, workers, inventory, and activities
- activities are the operational source of truth
- activity completion can drive reports, field history, machinery usage, labour logs, and inventory movement
*/

CREATE TABLE IF NOT EXISTS organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  village text,
  district text,
  state text,
  country text DEFAULT 'India',
  total_acres numeric NOT NULL DEFAULT 0,
  mapped_acres numeric NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farm_fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  area_acres numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  current_crop text,
  supervisor_name text,
  soil_type text,
  boundary_geojson jsonb,
  created_at timestamptz DEFAULT now(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS farm_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  status text NOT NULL DEFAULT 'available',
  location text,
  operator_name text,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farm_workers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL,
  worker_type text NOT NULL DEFAULT 'permanent',
  phone text,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farm_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  field_id uuid REFERENCES farm_fields(id) ON DELETE SET NULL,
  title text NOT NULL,
  activity_type text NOT NULL,
  status text NOT NULL DEFAULT 'planned',
  priority text NOT NULL DEFAULT 'normal',
  planned_for date,
  started_at timestamptz,
  completed_at timestamptz,
  supervisor_worker_id uuid REFERENCES farm_workers(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS farm_activity_resources (
  activity_id uuid NOT NULL REFERENCES farm_activities(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES farm_resources(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'assigned',
  PRIMARY KEY (activity_id, resource_id)
);

CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL,
  unit text NOT NULL,
  current_quantity numeric NOT NULL DEFAULT 0,
  reorder_quantity numeric,
  storage_location text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id uuid NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  activity_id uuid REFERENCES farm_activities(id) ON DELETE SET NULL,
  movement_type text NOT NULL,
  quantity numeric NOT NULL,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS farm_fields_farm_id_idx ON farm_fields(farm_id);
CREATE INDEX IF NOT EXISTS farm_resources_farm_id_idx ON farm_resources(farm_id);
CREATE INDEX IF NOT EXISTS farm_workers_farm_id_idx ON farm_workers(farm_id);
CREATE INDEX IF NOT EXISTS farm_activities_farm_id_idx ON farm_activities(farm_id);
CREATE INDEX IF NOT EXISTS farm_activities_field_id_idx ON farm_activities(field_id);
CREATE INDEX IF NOT EXISTS inventory_items_farm_id_idx ON inventory_items(farm_id);
CREATE INDEX IF NOT EXISTS inventory_movements_farm_id_idx ON inventory_movements(farm_id);

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE farm_activity_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_movements ENABLE ROW LEVEL SECURITY;

INSERT INTO organizations (name, slug)
VALUES ('Hukum''s Farm', 'hukums-farm')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO farms (organization_id, name, village, district, state, total_acres, mapped_acres)
SELECT id, 'Hukum''s Farm', 'Koha', 'Sagar', 'Madhya Pradesh', 270, 197
FROM organizations
WHERE slug = 'hukums-farm'
ON CONFLICT DO NOTHING;
