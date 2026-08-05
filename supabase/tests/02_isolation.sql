\set ON_ERROR_STOP off
\set QUIET on

\echo '=== A. Suresh (different farm, no membership yet) ==='
SET request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
SET ROLE authenticated;

\echo '-- sees zero of Ramesh''s rows across every table --'
SELECT
  (SELECT count(*) FROM organizations) AS orgs,
  (SELECT count(*) FROM farms)         AS farms,
  (SELECT count(*) FROM fields)        AS fields,
  (SELECT count(*) FROM activities)    AS activities,
  (SELECT count(*) FROM transactions)  AS money,
  (SELECT count(*) FROM inventory_items) AS items,
  (SELECT count(*) FROM inventory_balances) AS balances;

\echo '-- cannot insert into Ramesh''s org (expect: violates row-level security) --'
INSERT INTO fields (organization_id, farm_id, name, area_acres)
SELECT organization_id, id, 'Stolen field', 1 FROM farms;

\echo '-- profiles: sees only their own, not Ramesh''s --'
SELECT full_name FROM profiles;

\echo ''
\echo '=== B. Suresh onboards his own farm ==='
SELECT * FROM create_organization('Suresh Kumar Farm', 'Suresh Kumar Farm', 'Rehli', 'Sagar', 'Madhya Pradesh', 4, NULL, 'kharif') \gset suresh_

\echo '-- now sees exactly one org: his own --'
SELECT name FROM organizations;
\echo '-- still cannot see Ramesh''s fields or money --'
SELECT (SELECT count(*) FROM fields) AS fields, (SELECT count(*) FROM transactions) AS money;

\echo ''
\echo '=== C. Role enforcement inside one farm ==='
RESET ROLE;
RESET request.jwt.claim.sub;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('33333333-3333-3333-3333-333333333333', 'bheekam@example.com', '{"full_name":"Bheekam"}');

-- Ramesh adds Bheekam as a supervisor.
SET request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
SET ROLE authenticated;
SELECT add_member_by_email(
  (SELECT id FROM organizations WHERE slug = 'ramesh-patel-farm'),
  'bheekam@example.com', 'supervisor'
) IS NOT NULL AS member_added;

RESET ROLE;
RESET request.jwt.claim.sub;
SET request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
SET ROLE authenticated;

\echo '-- supervisor CAN see the farm --'
SELECT name FROM farms;

\echo '-- supervisor CAN add work --'
INSERT INTO activities (organization_id, farm_id, title, activity_type)
SELECT organization_id, id, 'Irrigate Tala', 'irrigation' FROM farms;
SELECT title FROM activities WHERE title = 'Irrigate Tala';

\echo '-- supervisor CAN record a job cost --'
INSERT INTO transactions (organization_id, farm_id, kind, category, amount)
SELECT organization_id, id, 'expense', 'Diesel & Fuel', 500 FROM farms;
SELECT count(*) AS supervisor_expenses FROM transactions WHERE category = 'Diesel & Fuel';

\echo '-- supervisor CANNOT set a budget (expect: violates row-level security) --'
INSERT INTO budgets (organization_id, season_id, category, planned_amount)
SELECT o.id, s.id, 'Seed', 10000 FROM organizations o JOIN seasons s ON s.organization_id = o.id;

\echo '-- supervisor CANNOT change the farm record (expect: 0 rows updated) --'
UPDATE farms SET total_acres = 999;
SELECT total_acres FROM farms;

\echo '-- supervisor CANNOT add members (expect: exception) --'
SELECT add_member_by_email(
  (SELECT id FROM organizations), 'suresh@example.com', 'manager'
);

\echo '-- supervisor CANNOT delete a field (expect: 0 rows) --'
DELETE FROM fields;
SELECT count(*) AS fields_remaining FROM fields;

\echo ''
\echo '=== D. anon role (the public key) is locked out ==='
RESET ROLE;
RESET request.jwt.claim.sub;
SET ROLE anon;
SELECT count(*) FROM fields;
RESET ROLE;
