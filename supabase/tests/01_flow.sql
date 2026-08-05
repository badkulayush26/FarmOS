\set ON_ERROR_STOP on
\set QUIET on

-- Two separate farmers, to prove one cannot see the other's data.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('11111111-1111-1111-1111-111111111111', 'ramesh@example.com', '{"full_name":"Ramesh Patel"}'),
  ('22222222-2222-2222-2222-222222222222', 'suresh@example.com', '{"full_name":"Suresh Kumar"}');

\echo '--- 1. signup trigger created profiles ---'
SELECT full_name FROM profiles ORDER BY full_name;

-- Act as Ramesh from here.
SET request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
SET ROLE authenticated;

\echo '--- 2. onboarding creates org + membership + farm + season ---'
SELECT * FROM create_organization(
  'Ramesh Patel Farm', 'Ramesh Patel Farm', 'Koha', 'Sagar', 'Madhya Pradesh', 12, NULL, 'kharif'
) \gset ramesh_
SELECT name, slug FROM organizations;
SELECT role::text FROM organization_members;
SELECT name, village, total_acres FROM farms;
SELECT name, season_type::text, is_active FROM seasons;

\echo '--- 3. add a field + crop for the season ---'
INSERT INTO fields (organization_id, farm_id, name, area_acres, status)
VALUES (:'ramesh_organization_id', :'ramesh_farm_id', 'Tala', 5.5, 'cultivated');

INSERT INTO field_seasons (organization_id, field_id, season_id, crop)
SELECT :'ramesh_organization_id', id, :'ramesh_season_id', 'Soybean' FROM fields WHERE name = 'Tala';

SELECT f.name, f.area_acres, fs.crop FROM fields f JOIN field_seasons fs ON fs.field_id = f.id;

\echo '--- 4. inventory: balance trigger seeds 0, purchase adds, use subtracts ---'
INSERT INTO inventory_items (organization_id, farm_id, name, category, unit, reorder_level)
VALUES (:'ramesh_organization_id', :'ramesh_farm_id', 'Urea', 'fertilizer', 'kg', 100);

SELECT i.name, b.quantity AS after_create
FROM inventory_items i JOIN inventory_balances b ON b.item_id = i.id;

SELECT record_stock_purchase(
  (SELECT id FROM inventory_items WHERE name = 'Urea'), 200, 27.50, 'Sagar Krishi Kendra'
);

SELECT i.name, b.quantity AS after_purchase
FROM inventory_items i JOIN inventory_balances b ON b.item_id = i.id;

\echo '--- 5. purchase also wrote the expense ---'
SELECT kind::text, category, amount, party FROM transactions;

\echo '--- 6. complete_activity: status + stock out + cost, one call ---'
INSERT INTO activities (organization_id, farm_id, field_id, season_id, title, activity_type, planned_for)
SELECT :'ramesh_organization_id', :'ramesh_farm_id', f.id, :'ramesh_season_id',
       'Spread urea on Tala', 'fertilizing', CURRENT_DATE
FROM fields f WHERE f.name = 'Tala';

SELECT complete_activity(
  (SELECT id FROM activities LIMIT 1),
  jsonb_build_array(jsonb_build_object(
    'item_id', (SELECT id FROM inventory_items WHERE name = 'Urea'),
    'quantity', 50
  )),
  800,
  'Labour'
);

SELECT status::text, completed_at IS NOT NULL AS has_completed_at FROM activities;
SELECT i.name, b.quantity AS after_use
FROM inventory_items i JOIN inventory_balances b ON b.item_id = i.id;
SELECT kind::text, category, amount FROM transactions ORDER BY category;

\echo '--- 7. per-field cost rolls up with no extra bookkeeping ---'
SELECT f.name AS field, sum(t.amount) AS spent, round(sum(t.amount)/f.area_acres, 2) AS per_acre
FROM transactions t JOIN fields f ON f.id = t.field_id
GROUP BY f.name, f.area_acres;

RESET ROLE;
RESET request.jwt.claim.sub;
