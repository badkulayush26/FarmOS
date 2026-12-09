\set ON_ERROR_STOP on
\echo '--- Crop-season realized margin, collection timing, allocations and tenant isolation ---'

BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('07000000-0000-0000-0000-000000000001', 'margin-owner@example.test'),
  ('07000000-0000-0000-0000-000000000002', 'margin-viewer@example.test'),
  ('07000000-0000-0000-0000-000000000003', 'margin-outsider@example.test');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '07000000-0000-0000-0000-000000000001';
SELECT * FROM create_organization('Margin test organization', 'Main farm') \gset pilot_
UPDATE seasons SET start_date = '2026-06-01', end_date = '2026-06-30' WHERE id = :'pilot_season_id';
INSERT INTO seasons (organization_id, name, season_type, start_date)
VALUES (:'pilot_organization_id', 'Next season', 'kharif', '2026-07-01') RETURNING id \gset next_

INSERT INTO organization_members (organization_id, user_id, role)
VALUES (:'pilot_organization_id', '07000000-0000-0000-0000-000000000002', 'viewer');

INSERT INTO fields (organization_id, farm_id, id, name, code) VALUES
  (:'pilot_organization_id', :'pilot_farm_id', '07000000-0000-0000-0000-000000000010', 'River Field', 'North'),
  (:'pilot_organization_id', :'pilot_farm_id', '07000000-0000-0000-0000-000000000011', 'River Field', 'South'),
  (:'pilot_organization_id', :'pilot_farm_id', '07000000-0000-0000-0000-000000000012', 'Unused Field', NULL);

INSERT INTO field_seasons (organization_id, field_id, season_id, id, crop) VALUES
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', :'pilot_season_id', '07000000-0000-0000-0000-000000000020', 'Wheat'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000011', :'pilot_season_id', '07000000-0000-0000-0000-000000000021', 'Wheat'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', :'next_id', '07000000-0000-0000-0000-000000000022', 'Soybean');

SELECT id FROM warehouses WHERE organization_id = :'pilot_organization_id' \gset warehouse_
SELECT record_harvest_lot(
  '07000000-0000-0000-0000-000000000030', '07000000-0000-0000-0000-000000000020', :'warehouse_id',
  'M-2026-01', '2026-06-20', 10, 'quintal', 12
);
SELECT record_harvest_sale(
  '07000000-0000-0000-0000-000000000040', '07000000-0000-0000-0000-000000000030',
  'First buyer', '2026-06-30', 2, 100.50, 20.25
);
SELECT record_harvest_payment(
  '07000000-0000-0000-0000-000000000050', '07000000-0000-0000-0000-000000000040',
  '2026-07-04', 30.25
);
SELECT record_harvest_sale(
  '07000000-0000-0000-0000-000000000041', '07000000-0000-0000-0000-000000000030',
  'Second buyer', '2026-07-04', 3, 50, 10
);

-- Field ledger dates, including untagged and stale-tag entries, govern other receipts and direct costs.
INSERT INTO transactions (organization_id, field_id, season_id, kind, category, amount, occurred_on) VALUES
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', :'next_id', 'expense', 'Seed', 4.50, '2026-06-01'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', NULL, 'expense', 'Labour', 20, '2026-06-30'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', NULL, 'revenue', 'Crop Sale', 3, '2026-06-30'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000011', NULL, 'expense', 'Labour', 12, '2026-06-05'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000012', NULL, 'expense', 'Fuel', 15, '2026-06-05'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000012', NULL, 'revenue', 'Other', 2, '2026-06-30'),
  (:'pilot_organization_id', NULL, NULL, 'expense', 'Labour', 14.50, '2026-06-30'),
  (:'pilot_organization_id', NULL, NULL, 'revenue', 'Other', 5, '2026-06-05'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', :'pilot_season_id', 'expense', 'Seed', 100, '2026-05-31'),
  (:'pilot_organization_id', '07000000-0000-0000-0000-000000000010', :'pilot_season_id', 'expense', 'Seed', 80, '2026-07-01');

SELECT set_config('test.margin_org', :'pilot_organization_id', true),
       set_config('test.margin_season', :'pilot_season_id', true),
       set_config('test.margin_next', :'next_id', true);

SET LOCAL request.jwt.claim.sub = '07000000-0000-0000-0000-000000000002';

DO $$
DECLARE
  v_org uuid := current_setting('test.margin_org')::uuid;
  v_season uuid := current_setting('test.margin_season')::uuid;
  v_next uuid := current_setting('test.margin_next')::uuid;
  v_during jsonb := finance_field_season_statement(v_org, v_season, '2026-06-05');
  v_close jsonb := finance_field_season_statement(v_org, v_season, '2026-06-30');
  v_after jsonb := finance_field_season_statement(v_org, v_season, '2026-07-04');
  v_next_statement jsonb := finance_field_season_statement(v_org, v_next, '2026-07-04');
BEGIN
  ASSERT (v_during #>> '{totals,expenses}')::numeric = 16.50;
  ASSERT (v_during #>> '{totals,collected}')::numeric = 0;
  ASSERT (v_during #>> '{totals,margin}')::numeric = -16.50;

  ASSERT jsonb_array_length(v_close->'fields') = 2;
  ASSERT v_close #>> '{fields,0,field_code}' = 'North';
  ASSERT (v_close #>> '{fields,0,expenses}')::numeric = 24.50;
  ASSERT (v_close #>> '{fields,1,margin}')::numeric = -12;
  ASSERT (v_close #>> '{totals,sold}')::numeric = 100.50;
  ASSERT (v_close #>> '{totals,collected}')::numeric = 20.25;
  ASSERT (v_close #>> '{totals,due}')::numeric = 80.25;
  ASSERT (v_close #>> '{totals,other_receipts}')::numeric = 3;
  ASSERT (v_close #>> '{totals,margin}')::numeric = -13.25;
  ASSERT (v_close #>> '{unallocated,farm_expenses}')::numeric = 14.50;
  ASSERT (v_close #>> '{unallocated,uncropped_expenses}')::numeric = 15;
  ASSERT (v_close #>> '{unallocated,farm_receipts}')::numeric = 5;
  ASSERT (v_close #>> '{unallocated,uncropped_receipts}')::numeric = 2;
  ASSERT (v_close #>> '{unallocated,farm_expenses}')::numeric
    + (v_close #>> '{unallocated,uncropped_expenses}')::numeric
    + (v_close #>> '{totals,expenses}')::numeric
    = (finance_summary(v_org, '2026-06-01', '2026-06-30')->>'expense')::numeric;

  ASSERT (v_after #>> '{totals,sold}')::numeric = 150.50;
  ASSERT (v_after #>> '{totals,collected}')::numeric = 60.50;
  ASSERT (v_after #>> '{totals,due}')::numeric = 90;
  ASSERT (v_after #>> '{totals,expenses}')::numeric = 36.50;
  ASSERT (v_after #>> '{totals,margin}')::numeric = 27;

  ASSERT (v_next_statement #>> '{totals,collected}')::numeric = 0;
  ASSERT (v_next_statement #>> '{totals,other_receipts}')::numeric = 0;
  ASSERT (v_next_statement #>> '{totals,expenses}')::numeric = 80;
  ASSERT finance_field_season_statement(v_org, gen_random_uuid(), '2026-07-04') IS NULL;
END
$$;

SET LOCAL request.jwt.claim.sub = '07000000-0000-0000-0000-000000000003';
DO $$
BEGIN
  ASSERT finance_field_season_statement(
    current_setting('test.margin_org')::uuid, current_setting('test.margin_season')::uuid, '2026-07-04'
  ) IS NULL;
END
$$;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
