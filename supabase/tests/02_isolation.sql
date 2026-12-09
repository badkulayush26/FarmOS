\set ON_ERROR_STOP on

SELECT set_config('test.owner_org', id::text, false) AS owner_org
FROM organizations WHERE slug = 'ramesh-patel-farm';
SELECT set_config('test.owner_farm', id::text, false) AS owner_farm
FROM farms WHERE organization_id = current_setting('test.owner_org')::uuid;

SET request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
SET ROLE authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM organizations) OR EXISTS (SELECT 1 FROM farms)
    OR EXISTS (SELECT 1 FROM fields) OR EXISTS (SELECT 1 FROM activities)
    OR EXISTS (SELECT 1 FROM transactions) OR EXISTS (SELECT 1 FROM inventory_items)
    OR EXISTS (SELECT 1 FROM inventory_balances)
    OR EXISTS (SELECT 1 FROM profiles WHERE id <> auth.uid()) THEN
    RAISE EXCEPTION 'A non-member can read another farm';
  END IF;

  BEGIN
    INSERT INTO fields (organization_id, farm_id, name, area_acres)
    VALUES (current_setting('test.owner_org')::uuid, current_setting('test.owner_farm')::uuid, 'Invalid field', 1);
    RAISE EXCEPTION 'A non-member can create another farm''s field';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SELECT * FROM create_organization('Suresh Kumar Farm', 'Suresh Kumar Farm', 'Rehli', 'Sagar', 'Madhya Pradesh', 4, NULL, 'kharif');
DO $$
BEGIN
  IF (SELECT count(*) FROM organizations) <> 1
     OR EXISTS (SELECT 1 FROM fields)
     OR EXISTS (SELECT 1 FROM transactions) THEN
    RAISE EXCEPTION 'A farm owner can read records outside their farm';
  END IF;
END $$;

RESET ROLE;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('33333333-3333-3333-3333-333333333333', 'bheekam@example.com', '{"full_name":"Bheekam"}'),
  ('44444444-4444-4444-4444-444444444444', 'manager@example.com', '{"full_name":"Manager"}');

SET request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
SET ROLE authenticated;
SELECT add_member_by_email(current_setting('test.owner_org')::uuid, 'bheekam@example.com', 'supervisor');
SELECT add_member_by_email(current_setting('test.owner_org')::uuid, 'manager@example.com', 'manager');

SET request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
INSERT INTO activities (organization_id, farm_id, title, activity_type)
SELECT organization_id, id, 'Irrigate Tala', 'irrigation' FROM farms;
INSERT INTO transactions (organization_id, farm_id, kind, category, amount)
SELECT organization_id, id, 'expense', 'Diesel & Fuel', 500 FROM farms;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM activities WHERE title = 'Irrigate Tala')
     OR NOT EXISTS (SELECT 1 FROM transactions WHERE category = 'Diesel & Fuel') THEN
    RAISE EXCEPTION 'Supervisor cannot manage daily work and costs';
  END IF;
  BEGIN
    INSERT INTO budgets (organization_id, season_id, category, planned_amount)
    SELECT o.id, s.id, 'Seed', 10000 FROM organizations o JOIN seasons s ON s.organization_id = o.id;
    RAISE EXCEPTION 'Supervisor can set a budget';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM add_member_by_email(current_setting('test.owner_org')::uuid, 'suresh@example.com', 'manager');
    RAISE EXCEPTION 'Supervisor can add members';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  UPDATE farms SET total_acres = 999;
  IF FOUND THEN RAISE EXCEPTION 'Supervisor can edit farm settings'; END IF;
  DELETE FROM fields;
  IF FOUND THEN RAISE EXCEPTION 'Supervisor can delete fields'; END IF;
END $$;

SET request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
DO $$
BEGIN
  BEGIN
    INSERT INTO organization_members (organization_id, user_id, role)
    VALUES (current_setting('test.owner_org')::uuid, '22222222-2222-2222-2222-222222222222', 'owner');
    RAISE EXCEPTION 'Manager can grant ownership';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM add_member_by_email(current_setting('test.owner_org')::uuid, 'ramesh@example.com', 'viewer');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'This account is already a farm member%' THEN RAISE; END IF;
  END;
  IF NOT EXISTS (SELECT 1 FROM organization_members WHERE user_id = '11111111-1111-1111-1111-111111111111' AND role = 'owner') THEN
    RAISE EXCEPTION 'Manager can change an existing owner''s role';
  END IF;
END $$;

RESET ROLE;
RESET request.jwt.claim.sub;
SET ROLE anon;
DO $$
BEGIN
  BEGIN
    PERFORM count(*) FROM fields;
    RAISE EXCEPTION 'Public can read farm fields';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
RESET ROLE;
