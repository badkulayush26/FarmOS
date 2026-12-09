\set ON_ERROR_STOP on

BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('81000000-0000-0000-0000-000000000001', 'machine-cost-supervisor@example.com', '{}'),
       ('81000000-0000-0000-0000-000000000002', 'machine-cost-viewer@example.com', '{}');

INSERT INTO organizations (id, name, slug)
VALUES ('82000000-0000-0000-0000-000000000001', 'Machinery costs', 'machinery-costs'),
       ('82000000-0000-0000-0000-000000000002', 'Another organization', 'machinery-costs-other');

INSERT INTO organization_members (organization_id, user_id, role)
VALUES ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'supervisor'),
       ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000002', 'viewer');

INSERT INTO farms (id, organization_id, name)
VALUES ('83000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'Home farm'),
       ('83000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', 'Other farm'),
       ('83000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000002', 'Another organization’s farm');

INSERT INTO fields (id, organization_id, farm_id, name, area_acres)
VALUES ('84000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000001', 'Home field', 10),
       ('84000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000002', 'Other field', 10),
       ('84000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000002', '83000000-0000-0000-0000-000000000003', 'Another organization’s field', 5);

INSERT INTO resources (id, organization_id, farm_id, name, ownership)
VALUES ('85000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000001', 'Tractor', 'hired'),
       ('85000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', NULL, 'Sprayer', NULL),
       ('85000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000002', '83000000-0000-0000-0000-000000000003', 'Other tractor', 'hired');

INSERT INTO activities (id, organization_id, farm_id, field_id, title)
SELECT ('86000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid,
       '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000001', '84000000-0000-0000-0000-000000000001', 'Field job ' || n
FROM generate_series(1, 7) n;

INSERT INTO activities (id, organization_id, farm_id, field_id, title)
VALUES ('86000000-0000-0000-0000-000000000008', '82000000-0000-0000-0000-000000000001', '83000000-0000-0000-0000-000000000002', '84000000-0000-0000-0000-000000000002', 'Other farm job'),
       ('86000000-0000-0000-0000-000000000009', '82000000-0000-0000-0000-000000000002', '83000000-0000-0000-0000-000000000003', '84000000-0000-0000-0000-000000000003', 'Another organization job');

INSERT INTO machine_job_usage (organization_id, resource_id, activity_id, ownership, rental_charge)
VALUES ('82000000-0000-0000-0000-000000000002', '85000000-0000-0000-0000-000000000003',
        '86000000-0000-0000-0000-000000000009', 'hired', 600);

SET LOCAL request.jwt.claim.sub = '81000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;

-- One machine was acquired after its first job. Each job retains its historical ownership.
INSERT INTO machine_job_usage (organization_id, resource_id, activity_id, ownership, hours_worked, acres_worked, rental_charge)
SELECT '82000000-0000-0000-0000-000000000001', '85000000-0000-0000-0000-000000000001',
       ('86000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid, ownership, hours, acres, rental
FROM (VALUES (1, 'hired', 2, 1.25, 260),
             (2, 'owned', 3, 2, NULL),
             (3, 'owned', 7, 0.50, NULL),
             (4, 'hired', NULL, 0.75, 150),
             (5, 'hired', 5, 5, NULL),
             (6, 'owned', 1, NULL, NULL),
             (7, 'hired', NULL, NULL, 25)) AS jobs(n, ownership, hours, acres, rental);

INSERT INTO fuel_logs (organization_id, resource_id, activity_id, litres, rate_per_litre)
SELECT '82000000-0000-0000-0000-000000000001',
       ('85000000-0000-0000-0000-' || lpad(machine::text, 12, '0'))::uuid,
       ('86000000-0000-0000-0000-' || lpad(job::text, 12, '0'))::uuid,
       litres, rate
FROM (VALUES (1, 1, 2, 100),
             (1, 1, 1, 40),
             (1, 2, 2, 90),
             (1, 3, 9, NULL),
             (1, 3, 5, 100),
             (1, 5, 1, 50),
             (1, 6, 1, 0),
             (1, NULL, 1, 900),
             (2, 1, 5, 100)) AS fills(machine, job, litres, rate);

UPDATE resources SET ownership = 'owned' WHERE id = '85000000-0000-0000-0000-000000000001';

DO $$
DECLARE
  result record;
BEGIN
  SELECT * INTO STRICT result
  FROM machinery_job_costs WHERE activity_id = '86000000-0000-0000-0000-000000000001';
  IF (result.recorded_fuel_cost, result.recorded_cost, result.cost_per_hour, result.cost_per_acre)
      IS DISTINCT FROM (240, 500, 250, 400) THEN
    RAISE EXCEPTION 'Unexpected hired partial-field cost %', result;
  END IF;

  SELECT * INTO STRICT result
  FROM get_machinery_cost_summaries('82000000-0000-0000-0000-000000000001', '85000000-0000-0000-0000-000000000001');
  IF (result.rental_charges, result.cost_per_hour, result.cost_per_acre) IS DISTINCT FROM (435, 113.33, 207.50) THEN
    RAISE EXCEPTION 'Unexpected weighted rates or rental charges %', result;
  END IF;

  IF EXISTS (
    SELECT 1 FROM machinery_job_costs
    WHERE activity_id IN ('86000000-0000-0000-0000-000000000003', '86000000-0000-0000-0000-000000000005')
      AND (recorded_cost IS NOT NULL OR cost_per_hour IS NOT NULL OR cost_per_acre IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'A missing fuel rate or rental charge produced a seemingly complete cost';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM machinery_job_costs WHERE activity_id = '86000000-0000-0000-0000-000000000006'
      AND recorded_cost = 0 AND cost_per_hour = 0 AND cost_per_acre IS NULL
  ) THEN
    RAISE EXCEPTION 'An explicit zero cost or missing acreage was handled incorrectly';
  END IF;

  IF EXISTS (SELECT 1 FROM get_machinery_cost_summaries('82000000-0000-0000-0000-000000000002'))
      OR EXISTS (SELECT 1 FROM machinery_job_costs WHERE organization_id = '82000000-0000-0000-0000-000000000002') THEN
    RAISE EXCEPTION 'Machinery costs exposed another organization';
  END IF;

  BEGIN
    INSERT INTO machine_job_usage (organization_id, resource_id, activity_id, ownership, hours_worked)
    VALUES ('82000000-0000-0000-0000-000000000001', '85000000-0000-0000-0000-000000000001',
            '86000000-0000-0000-0000-000000000008', 'owned', 2);
    RAISE EXCEPTION 'Usage accepted a field job on a different farm';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL request.jwt.claim.sub = '81000000-0000-0000-0000-000000000002';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM machinery_job_costs) THEN
    RAISE EXCEPTION 'A viewer cannot read their organization’s costs';
  END IF;

  UPDATE machine_job_usage SET hours_worked = 100 WHERE activity_id = '86000000-0000-0000-0000-000000000001';
  IF FOUND THEN
    RAISE EXCEPTION 'A viewer can change job usage';
  END IF;
END $$;

ROLLBACK;
