\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('a3000000-0000-4000-8000-000000000001', 'labour-owner@example.com'),
  ('a3000000-0000-4000-8000-000000000002', 'labour-supervisor@example.com'),
  ('a3000000-0000-4000-8000-000000000003', 'labour-outsider@example.com');

INSERT INTO organizations (id, name, slug) VALUES
  ('a3010000-0000-4000-8000-000000000001', 'Labour Farm', 'labour-farm-test'),
  ('a3010000-0000-4000-8000-000000000002', 'Other Labour Farm', 'other-labour-farm-test');

INSERT INTO organization_members (organization_id, user_id, role) VALUES
  ('a3010000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000001', 'owner'),
  ('a3010000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000002', 'supervisor'),
  ('a3010000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000003', 'owner');

INSERT INTO workers (id, organization_id, name, daily_wage) VALUES
  ('a3020000-0000-4000-8000-000000000001', 'a3010000-0000-4000-8000-000000000001', 'Worker A', 401.25),
  ('a3020000-0000-4000-8000-000000000002', 'a3010000-0000-4000-8000-000000000001', 'Worker B', 350),
  ('a3020000-0000-4000-8000-000000000003', 'a3010000-0000-4000-8000-000000000002', 'Outside worker', 600);

INSERT INTO seasons (id, organization_id, name, season_type, start_date, end_date, is_active) VALUES
  ('a3040000-0000-4000-8000-000000000001', 'a3010000-0000-4000-8000-000000000001',
    'Prior', 'kharif', CURRENT_DATE - 100, CURRENT_DATE - 30, false),
  ('a3040000-0000-4000-8000-000000000002', 'a3010000-0000-4000-8000-000000000001',
    'Current', 'rabi', CURRENT_DATE - 29, NULL, true);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a3000000-0000-4000-8000-000000000002';

DO $$
DECLARE
  org constant uuid := 'a3010000-0000-4000-8000-000000000001';
  worker constant uuid := 'a3020000-0000-4000-8000-000000000001';
BEGIN
  PERFORM record_worker_attendance(org, worker, CURRENT_DATE - 60, 'present');
  PERFORM record_worker_attendance(org, worker, CURRENT_DATE, 'half_day');

  UPDATE workers SET daily_wage = 600 WHERE id = worker;
  PERFORM record_worker_attendance(org, worker, CURRENT_DATE, 'present');
  IF (SELECT wage_earned FROM attendance WHERE worker_id = worker AND work_date = CURRENT_DATE) <> 401.25 THEN
    RAISE EXCEPTION 'Attendance correction changed the recorded rate';
  END IF;

  PERFORM record_worker_attendance(org, worker, CURRENT_DATE, 'half_day');
  IF NOT EXISTS (
    SELECT FROM get_worker_payables(org)
    WHERE worker_id = worker AND earned = 601.88 AND paid = 0 AND advanced = 0
      AND outstanding = 601.88 AND credit = 0
  ) OR EXISTS (SELECT FROM transactions) THEN
    RAISE EXCEPTION 'Attendance failed to create precise earnings without cash expenses';
  END IF;

  BEGIN
    PERFORM record_worker_payment(org, worker, gen_random_uuid(), 'payment', 1, CURRENT_DATE, NULL);
    RAISE EXCEPTION 'Supervisor could record a cash payment';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    INSERT INTO attendance (organization_id, worker_id, work_date, wage_earned)
    VALUES (org, worker, CURRENT_DATE - 1, 100000);
    RAISE EXCEPTION 'Direct attendance writes could bypass the wage calculation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

SET LOCAL request.jwt.claim.sub = 'a3000000-0000-4000-8000-000000000001';

DO $$
DECLARE
  org constant uuid := 'a3010000-0000-4000-8000-000000000001';
  worker constant uuid := 'a3020000-0000-4000-8000-000000000001';
  second_worker constant uuid := 'a3020000-0000-4000-8000-000000000002';
  other_worker constant uuid := 'a3020000-0000-4000-8000-000000000003';
  payment constant uuid := 'a3030000-0000-4000-8000-000000000001';
  advance constant uuid := 'a3030000-0000-4000-8000-000000000002';
BEGIN
  PERFORM record_worker_payment(org, worker, payment, 'payment', 100.85, CURRENT_DATE - 40, 'Cash');
  PERFORM record_worker_payment(org, worker, payment, 'payment', 100.85, CURRENT_DATE - 40, 'Cash');
  PERFORM record_worker_payment(org, second_worker, advance, 'advance', 200.25, CURRENT_DATE, NULL);

  IF (SELECT count(*) FROM worker_payments) <> 2 OR (SELECT count(*) FROM transactions) <> 2
    OR NOT EXISTS (
      SELECT FROM transactions
      WHERE id = payment AND kind = 'expense' AND category = 'Labour'
        AND amount = 100.85 AND party = 'Worker A'
        AND season_id = 'a3040000-0000-4000-8000-000000000001'
    ) OR NOT EXISTS (
      SELECT FROM transactions
      WHERE id = advance AND kind = 'expense' AND category = 'Labour'
        AND amount = 200.25 AND party = 'Worker B'
        AND season_id = 'a3040000-0000-4000-8000-000000000002'
    ) THEN
    RAISE EXCEPTION 'Settlement did not create exactly one corresponding dated Finance expense';
  END IF;

  IF NOT EXISTS (
    SELECT FROM get_worker_payables(org)
    WHERE worker_id = worker AND earned = 601.88 AND paid = 100.85 AND advanced = 0
      AND outstanding = 501.03 AND credit = 0
  ) OR NOT EXISTS (
    SELECT FROM get_worker_payables(org)
    WHERE worker_id = second_worker AND earned = 0 AND paid = 0 AND advanced = 200.25
      AND outstanding = 0 AND credit = 200.25
  ) THEN
    RAISE EXCEPTION 'Credit and outstanding wages were not tracked independently per worker';
  END IF;

  PERFORM record_worker_attendance(org, second_worker, CURRENT_DATE, 'present');
  IF NOT EXISTS (
    SELECT FROM get_worker_payables(org)
    WHERE worker_id = second_worker AND earned = 350 AND advanced = 200.25
      AND outstanding = 149.75 AND credit = 0
  ) THEN
    RAISE EXCEPTION 'New earnings did not draw down the advance';
  END IF;

  BEGIN
    PERFORM record_worker_payment(org, worker, gen_random_uuid(), 'payment', 501.04, CURRENT_DATE, NULL);
    RAISE EXCEPTION 'An above-balance amount was accepted as a wage payment';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Payment exceeds outstanding wages. Record any excess as an advance.' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM record_worker_payment(org, worker, payment, 'payment', 100.86, CURRENT_DATE - 40, 'Cash');
    RAISE EXCEPTION 'Different payment details reused an existing request';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'This payment request was already recorded with different details' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM record_worker_payment(org, other_worker, gen_random_uuid(), 'advance', 10, CURRENT_DATE, NULL);
    RAISE EXCEPTION 'An owner could record cash against another farm''s worker';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Worker not found' THEN RAISE; END IF;
  END;

  UPDATE transactions SET amount = 5 WHERE id = payment;
  IF FOUND THEN RAISE EXCEPTION 'Finance altered a linked worker payment'; END IF;
  DELETE FROM transactions WHERE id = advance;
  IF FOUND THEN RAISE EXCEPTION 'Finance removed a linked worker advance'; END IF;
END $$;

SET LOCAL request.jwt.claim.sub = 'a3000000-0000-4000-8000-000000000003';
DO $$
BEGIN
  IF EXISTS (SELECT FROM worker_payments)
    OR EXISTS (SELECT FROM get_worker_payables('a3010000-0000-4000-8000-000000000001'))
    OR EXISTS (SELECT FROM transactions) THEN
    RAISE EXCEPTION 'Settlement data was exposed to another farm';
  END IF;
END $$;

ROLLBACK;
