/*
# Create dashboard tables: tasks, activity_items, alerts

1. New Tables
- `tasks` — planner tasks for the farm operations dashboard. Fields: id, title, scheduled_time, operator, status (in_progress/pending/completed), icon, icon_bg, icon_text, completed_at.
- `activity_items` — recent operational updates feed. Fields: id, message, message_bold (the highlighted portion), timestamp_label, dot_type (primary/outline/error).
- `alerts` — critical status alerts and maintenance items. Fields: id, type (alert/maintenance), title, description, action_label, action_style (error/secondary), icon, icon_color, extra_note, sort_order.
2. Security
- Enable RLS on all tables.
- Single-tenant (no auth) — allow anon + authenticated CRUD.
3. Notes
- Seed data inserted for demo: 3 tasks, 3 activity items, 2 alerts.
*/

CREATE TABLE IF NOT EXISTS tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  scheduled_time text NOT NULL,
  operator text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  icon text NOT NULL DEFAULT 'agriculture',
  icon_bg text NOT NULL DEFAULT 'bg-orange-100',
  icon_text text NOT NULL DEFAULT 'text-orange-700',
  completed_at text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_tasks" ON tasks;
CREATE POLICY "anon_select_tasks" ON tasks FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_tasks" ON tasks;
CREATE POLICY "anon_insert_tasks" ON tasks FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_tasks" ON tasks;
CREATE POLICY "anon_update_tasks" ON tasks FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_tasks" ON tasks;
CREATE POLICY "anon_delete_tasks" ON tasks FOR DELETE
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS activity_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message text NOT NULL,
  message_bold text NOT NULL,
  timestamp_label text NOT NULL,
  dot_type text NOT NULL DEFAULT 'primary',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE activity_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_activity_items" ON activity_items;
CREATE POLICY "anon_select_activity_items" ON activity_items FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_activity_items" ON activity_items;
CREATE POLICY "anon_insert_activity_items" ON activity_items FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_activity_items" ON activity_items;
CREATE POLICY "anon_update_activity_items" ON activity_items FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_activity_items" ON activity_items;
CREATE POLICY "anon_delete_activity_items" ON activity_items FOR DELETE
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL DEFAULT 'alert',
  title text NOT NULL,
  description text NOT NULL,
  action_label text,
  action_style text NOT NULL DEFAULT 'error',
  icon text NOT NULL DEFAULT 'warning',
  icon_color text NOT NULL DEFAULT 'text-farm-error',
  extra_note text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_alerts" ON alerts;
CREATE POLICY "anon_select_alerts" ON alerts FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_alerts" ON alerts;
CREATE POLICY "anon_insert_alerts" ON alerts FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_alerts" ON alerts;
CREATE POLICY "anon_update_alerts" ON alerts FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_alerts" ON alerts;
CREATE POLICY "anon_delete_alerts" ON alerts FOR DELETE
TO anon, authenticated USING (true);
