/*
# Create fields table for Field Inventory management

1. New Tables
- `fields` — Comprehensive field asset records for the Field Inventory page and detail views.
  Columns:
  - id (uuid, PK)
  - name (text) — display name e.g. "Tala North-12"
  - field_id_code (text) — human-readable ID e.g. "FLD-7721"
  - status (text) — one of: cultivated, prep, fallow
  - crop_type (text) — e.g. "Winter Wheat", null for fallow
  - area_acres (numeric) — area in acres
  - last_activity (text) — e.g. "Irrigation System"
  - last_activity_time (text) — e.g. "2 hours ago"
  - health_score (integer) — 0-100
  - image_url (text) — satellite/aerial image for grid cards
  - ndvi_image_url (text) — NDVI satellite image for detail page
  - moisture_sparkline (text) — SVG path data for sparkline
  - moisture_stroke (text) — sparkline stroke color
  - temperature (text) — e.g. "24°C"
  - footer_icon (text) — material symbol name for card footer
  - footer_text (text) — text for card footer
  - card_badge_text (text) — e.g. "Active", "Optimal", "Irrigating"
  - card_badge_style (text) — "active", "optimal", "irrigating"
  - crop_label (text) — short crop label e.g. "Soy", "Wheat"
  - projected_yield (text) — e.g. "14.2 t/ha"
  - projected_yield_delta (text) — e.g. "12% vs last year"
  - expenses_ytd (text) — e.g. "$2.4k/ha"
  - expenses_note (text) — e.g. "Within 5% of budget"
  - supervisor (text) — e.g. "Julian Martinez"
  - supervisor_initials (text) — e.g. "JM"
  - soil_type (text) — e.g. "Silty Clay Loam (Type II)"
  - total_area_hectares (text) — e.g. "154.2 Hectares"
  - last_irrigation (text) — e.g. "Oct 15, 04:30 AM"
  - active_cycle_text (text) — description of current growth stage
  - organic_certified (boolean) — organic certification flag
  - registered_year (text) — e.g. "2018"
  - sort_order (integer) — display ordering
  - created_at (timestamptz)

2. Security
- Enable RLS on `fields`.
- Single-tenant (no auth) — allow anon + authenticated CRUD with USING (true) since data is intentionally shared.
3. Notes
- Seed data: 9 fields covering all statuses (cultivated, prep, fallow) and multiple crop types.
*/

CREATE TABLE IF NOT EXISTS fields (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  field_id_code text NOT NULL,
  status text NOT NULL DEFAULT 'cultivated',
  crop_type text,
  area_acres numeric NOT NULL DEFAULT 0,
  last_activity text,
  last_activity_time text,
  health_score integer NOT NULL DEFAULT 0,
  image_url text,
  ndvi_image_url text,
  moisture_sparkline text,
  moisture_stroke text DEFAULT '#10b981',
  temperature text,
  footer_icon text DEFAULT 'thermostat',
  footer_text text,
  card_badge_text text,
  card_badge_style text DEFAULT 'active',
  crop_label text,
  projected_yield text,
  projected_yield_delta text,
  expenses_ytd text,
  expenses_note text,
  supervisor text,
  supervisor_initials text,
  soil_type text,
  total_area_hectares text,
  last_irrigation text,
  active_cycle_text text,
  organic_certified boolean NOT NULL DEFAULT false,
  registered_year text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE fields ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_select_fields" ON fields;
CREATE POLICY "anon_select_fields" ON fields FOR SELECT
TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "anon_insert_fields" ON fields;
CREATE POLICY "anon_insert_fields" ON fields FOR INSERT
TO anon, authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "anon_update_fields" ON fields;
CREATE POLICY "anon_update_fields" ON fields FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "anon_delete_fields" ON fields;
CREATE POLICY "anon_delete_fields" ON fields FOR DELETE
TO anon, authenticated USING (true);
