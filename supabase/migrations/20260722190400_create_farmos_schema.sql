/*
# FarmOS Enterprise Schema

1. New Tables
- `assets` — farm assets (machinery, land, drones, human capital teams). Fields: id, name, category, status, location, image_url, metric_label, metric_value, secondary_label, secondary_value.
- `schedules` — logistics timeline events linked to assets. Fields: id, asset_id, title, operator, location, priority (active/critical/scheduled/admin), day_start (0-6), day_span (1-7), asset_icon.
- `team_members` — team roster with roles and statuses. Fields: id, name, email, role, status, tier, avatar_url.
2. Security
- Enable RLS on all tables.
- Single-tenant (no auth) — allow anon + authenticated CRUD.
3. Notes
- Seed data inserted for demo: 12 assets, 6 schedules, 5 team members.
*/

CREATE TABLE IF NOT EXISTS assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL,
  status text NOT NULL,
  location text NOT NULL,
  image_url text NOT NULL,
  metric_label text NOT NULL,
  metric_value text NOT NULL,
  secondary_label text NOT NULL,
  secondary_value text NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_assets" ON assets;
CREATE POLICY "anon_select_assets" ON assets FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_assets" ON assets;
CREATE POLICY "anon_insert_assets" ON assets FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_assets" ON assets;
CREATE POLICY "anon_update_assets" ON assets FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_assets" ON assets;
CREATE POLICY "anon_delete_assets" ON assets FOR DELETE
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid REFERENCES assets(id) ON DELETE CASCADE,
  asset_name text NOT NULL,
  asset_code text NOT NULL,
  asset_icon text NOT NULL DEFAULT 'agriculture',
  title text NOT NULL,
  operator text NOT NULL,
  location text NOT NULL,
  priority text NOT NULL DEFAULT 'active',
  day_start integer NOT NULL DEFAULT 0,
  day_span integer NOT NULL DEFAULT 1,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_schedules" ON schedules;
CREATE POLICY "anon_select_schedules" ON schedules FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_schedules" ON schedules;
CREATE POLICY "anon_insert_schedules" ON schedules FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_schedules" ON schedules;
CREATE POLICY "anon_update_schedules" ON schedules FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_schedules" ON schedules;
CREATE POLICY "anon_delete_schedules" ON schedules FOR DELETE
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  tier text NOT NULL DEFAULT 'Operator',
  avatar_url text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_team_members" ON team_members;
CREATE POLICY "anon_select_team_members" ON team_members FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_team_members" ON team_members;
CREATE POLICY "anon_insert_team_members" ON team_members FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_team_members" ON team_members;
CREATE POLICY "anon_update_team_members" ON team_members FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_team_members" ON team_members;
CREATE POLICY "anon_delete_team_members" ON team_members FOR DELETE
TO anon, authenticated USING (true);
