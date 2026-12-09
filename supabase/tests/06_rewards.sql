\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.assert_true(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Failed: %', label; END IF;
END;
$$;
CREATE FUNCTION pg_temp.expect_error(statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE statement;
  RAISE EXCEPTION 'Expected an error containing %', expected;
EXCEPTION WHEN OTHERS THEN
  IF position(expected in SQLERRM) = 0 OR SQLERRM LIKE 'Expected an error%' THEN RAISE; END IF;
END;
$$;

INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
VALUES ('93000000-0000-4000-8000-000000000001', 'rewards-owner@example.test', now(), '{}'),
  ('93000000-0000-4000-8000-000000000002', 'rewards-dealer@example.test', now(), '{}'),
  ('93000000-0000-4000-8000-000000000003', 'rewards-farmer@example.test', now(), '{}'),
  ('93000000-0000-4000-8000-000000000004', 'rewards-other-farmer@example.test', now(), '{}'),
  ('93000000-0000-4000-8000-000000000005', 'rewards-admin@example.test', now(), '{}'),
  ('93000000-0000-4000-8000-000000000006', 'rewards-outsider@example.test', now(), '{}');
INSERT INTO organizations (id, name, slug, created_by)
VALUES ('93000000-0000-4000-8000-000000000010', 'Rewards test', 'rewards-test', '93000000-0000-4000-8000-000000000001');
INSERT INTO organization_members (organization_id, user_id, role) VALUES
  ('93000000-0000-4000-8000-000000000010', '93000000-0000-4000-8000-000000000001', 'owner'),
  ('93000000-0000-4000-8000-000000000010', '93000000-0000-4000-8000-000000000006', 'manager');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000001';
SELECT rewards_create_campaign('93000000-0000-4000-8000-000000000010', 'Pilot', 'Brand', 'Approved seeds', 1) AS campaign \gset
SELECT rewards_enroll(:'campaign', 'rewards-dealer@example.test', 'dealer', 'Dealer') AS dealer \gset
SELECT rewards_enroll(:'campaign', 'rewards-farmer@example.test', 'farmer', 'Farmer') AS farmer \gset
SELECT rewards_enroll(:'campaign', 'rewards-other-farmer@example.test', 'farmer', 'Other Farmer') AS other_farmer \gset
SELECT rewards_enroll(:'campaign', 'rewards-admin@example.test', 'admin', 'Pilot Admin') AS admin \gset

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000006';
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM rewards_campaigns WHERE id = :'campaign'), 'farm manager is outside the campaign');
SELECT pg_temp.expect_error(format('SELECT rewards_enroll(%L, %L, %L, %L)', :'campaign', 'rewards-outsider@example.test', 'admin', 'Outsider'), 'Campaign administration access');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000002';
SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM rewards_participants WHERE campaign_id = :'campaign'), 'dealer sees only own enrollment');
SELECT pg_temp.expect_error(format('SELECT rewards_offer(%L, %L, %L, 120000, true)', :'campaign', :'farmer', 'invoice-1'), 'needs 200 available points');
SELECT rewards_award(:'campaign', :'farmer', 'earned-1') AS award \gset
SELECT pg_temp.assert_true(rewards_award(:'campaign', :'farmer', ' EARNED-1 ') = :'award', 'award replay returns the same ledger entry');
SELECT rewards_award(:'campaign', :'other_farmer', 'earned-2');
SELECT pg_temp.expect_error(format('SELECT rewards_offer(%L, %L, %L, 119999, true)', :'campaign', :'farmer', 'invoice-1'), '₹1,200');
SELECT pg_temp.expect_error(format('SELECT rewards_offer(%L, %L, %L, 120000, false)', :'campaign', :'farmer', 'invoice-1'), 'eligible products');
SELECT rewards_offer(:'campaign', :'farmer', 'invoice-1', 120000, true) AS offer \gset
SELECT pg_temp.assert_true(rewards_offer(:'campaign', :'farmer', ' INVOICE-1 ', 120000, true) = :'offer', 'offer replay returns the same redemption');
SELECT pg_temp.expect_error(format('SELECT rewards_offer(%L, %L, %L, 120000, true)', :'campaign', :'other_farmer', 'invoice-2'), 'funded redemption limit');
SELECT pg_temp.expect_error(format('SELECT rewards_resolve(%L, %L)', :'offer', 'confirmed'), 'Only the farmer');
SELECT pg_temp.expect_error(format('UPDATE rewards_requests SET eligible_paise = 220000 WHERE id = %L', :'offer'), 'permission denied');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000004';
SELECT pg_temp.assert_true((SELECT count(*) = 0 FROM rewards_redemptions WHERE id = :'offer'), 'another farmer cannot inspect the offer');
SELECT pg_temp.expect_error(format('SELECT rewards_resolve(%L, %L)', :'offer', 'confirmed'), 'Only the farmer');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000003';
SELECT pg_temp.assert_true((SELECT points_balance = 200 AND points_on_hold = 200 FROM rewards_summary(:'campaign')), 'offer holds points');
SELECT pg_temp.assert_true((SELECT eligible_paise = 120000 AND discount_paise = 20000 AND payable_paise = 100000 FROM rewards_redemptions WHERE id = :'offer'), '₹1,200 less ₹200 leaves ₹1,000 payable');
SELECT pg_temp.assert_true(rewards_resolve(:'offer', 'confirmed') = 'confirmed', 'farmer confirms the redemption');
SELECT pg_temp.assert_true(rewards_resolve(:'offer', 'confirmed') = 'confirmed', 'confirmation is replay-safe');
SELECT pg_temp.assert_true((SELECT points_balance = 0 AND points_on_hold = 0 FROM rewards_summary(:'campaign')), 'confirmation consumes points once');
SELECT pg_temp.expect_error(format('SELECT rewards_resolve(%L, %L, %L)', :'offer', 'settled', 'payment'), 'Campaign administration access');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000005';
SELECT pg_temp.assert_true((SELECT funding_available = 0 AND dealer_due = 20000 FROM rewards_summary(:'campaign')), 'brand owes the dealer ₹200');
SELECT pg_temp.assert_true(rewards_resolve(:'offer', 'settled', 'manual-payment') = 'settled', 'admin records manual payment');
SELECT pg_temp.assert_true(rewards_resolve(:'offer', 'settled', 'manual-payment') = 'settled', 'settlement replay is safe');
SELECT pg_temp.assert_true((SELECT dealer_due = 0 AND dealer_paid = 20000 FROM rewards_summary(:'campaign')), 'manual payment clears amount due');
SELECT pg_temp.expect_error(format('SELECT rewards_resolve(%L, %L, NULL, %L)', :'offer', 'reversed', 'Returned item'), 'Record recovery');
SELECT pg_temp.assert_true(rewards_resolve(:'offer', 'reversed', 'manual-recovery', 'Returned item') = 'reversed', 'admin reverses payment with recovery evidence');
SELECT pg_temp.assert_true((SELECT status = 'reversed' AND settlement_reference = 'manual-payment' AND recovery_reference = 'manual-recovery' FROM rewards_redemptions WHERE id = :'offer'), 'settlement and recovery remain in history');
SELECT pg_temp.assert_true((SELECT funding_available = 20000 AND dealer_paid = 0 FROM rewards_summary(:'campaign')), 'reversal releases campaign funding');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000003';
SELECT pg_temp.assert_true((SELECT points_balance = 200 FROM rewards_summary(:'campaign')), 'reversal returns the original points');
SELECT pg_temp.assert_true((SELECT count(*) = 3 FROM rewards_points WHERE campaign_id = :'campaign'), 'earned, redeemed and reversed entries are retained');
SELECT pg_temp.expect_error(format('SELECT rewards_resolve(%L, %L)', :'offer', 'confirmed'), 'no longer available');

SET LOCAL request.jwt.claim.sub = '93000000-0000-4000-8000-000000000002';
SELECT rewards_offer(:'campaign', :'other_farmer', 'invoice-2', 120000, true) AS canceled \gset
SELECT pg_temp.assert_true(rewards_resolve(:'canceled', 'canceled') = 'canceled', 'dealer cancels an unconfirmed offer');
SELECT pg_temp.assert_true(rewards_offer(:'campaign', :'farmer', 'invoice-3', 120000, true) IS NOT NULL, 'cancelation releases campaign capacity');
RESET ROLE;
SELECT pg_temp.expect_error(format('DELETE FROM rewards_request_events WHERE request_id = %L', :'offer'), 'history is append-only');
ROLLBACK;
