\set ON_ERROR_STOP on
\echo '--- Finance totals, date boundaries, ledger pagination and organization isolation ---'

BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('04000000-0000-0000-0000-000000000001', 'finance-viewer@example.test');
INSERT INTO organizations (id, name, slug) VALUES
  ('04000000-0000-0000-0000-000000000010', 'Finance test farm', 'finance-test-farm'),
  ('04000000-0000-0000-0000-000000000011', 'Other finance farm', 'other-finance-farm');
INSERT INTO organization_members (organization_id, user_id, role) VALUES
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000001', 'viewer');
INSERT INTO farms (id, organization_id, name) VALUES
  ('04000000-0000-0000-0000-000000000020', '04000000-0000-0000-0000-000000000010', 'Finance test farm');
INSERT INTO seasons (id, organization_id, name, season_type, start_date, end_date) VALUES
  ('04000000-0000-0000-0000-000000000021', '04000000-0000-0000-0000-000000000010', 'Earlier season', 'zaid', '2026-04-01', '2026-05-31'),
  ('04000000-0000-0000-0000-000000000022', '04000000-0000-0000-0000-000000000010', 'Reporting season', 'kharif', '2026-06-01', '2026-07-31');
INSERT INTO fields (id, organization_id, farm_id, name, code, area_acres) VALUES
  ('04000000-0000-0000-0000-000000000030', '04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000020', 'River Field', 'North', 5),
  ('04000000-0000-0000-0000-000000000031', '04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000020', 'River Field', 'South', 6);
INSERT INTO field_seasons (organization_id, field_id, season_id, crop) VALUES
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000030', '04000000-0000-0000-0000-000000000021', 'Wheat'),
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000030', '04000000-0000-0000-0000-000000000022', 'Soybean');

INSERT INTO transactions (organization_id, field_id, kind, category, amount, occurred_on, notes)
SELECT '04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000030', 'expense', 'Labour', 1.25, '2026-07-01',
  CASE WHEN i = 1 THEN 'paid 100% upfront' END
FROM generate_series(1, 503) i;

-- The dates govern cash reports even if the season tag disagrees with the date.
INSERT INTO transactions (organization_id, field_id, season_id, kind, category, amount, occurred_on) VALUES
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000031', '04000000-0000-0000-0000-000000000021', 'expense', 'Labour', 20, '2026-07-31'),
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000031', NULL, 'revenue', 'Crop Sales', 70, '2026-07-31'),
  ('04000000-0000-0000-0000-000000000010', NULL, NULL, 'expense', 'Fuel', 10, '2026-06-01'),
  ('04000000-0000-0000-0000-000000000010', NULL, '04000000-0000-0000-0000-000000000022', 'expense', 'Fuel', 999, '2026-05-31'),
  ('04000000-0000-0000-0000-000000000010', NULL, '04000000-0000-0000-0000-000000000022', 'expense', 'Fuel', 999, '2026-08-01'),
  ('04000000-0000-0000-0000-000000000011', NULL, NULL, 'expense', 'Fuel', 1000, '2026-07-31');

INSERT INTO activities (organization_id, farm_id, title, activity_type, status, completed_at) VALUES
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000020', 'At start of season', 'sowing', 'completed', '2026-05-31 18:30:00+00'),
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000020', 'Last second of season', 'harvesting', 'completed', '2026-07-31 18:29:59+00'),
  ('04000000-0000-0000-0000-000000000010', '04000000-0000-0000-0000-000000000020', 'After season ends', 'irrigation', 'completed', '2026-07-31 18:30:00+00');

SET LOCAL request.jwt.claim.sub = '04000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_org uuid := '04000000-0000-0000-0000-000000000010';
  v_other_org uuid := '04000000-0000-0000-0000-000000000011';
  v_field uuid := '04000000-0000-0000-0000-000000000030';
  v_season uuid := '04000000-0000-0000-0000-000000000022';
  v_start date := '2026-06-01';
  v_end date := '2026-07-31';
  v_summary jsonb := finance_summary(v_org, v_start, v_end, true);
  v_first_page jsonb := finance_ledger(v_org, v_start, v_end, 'expense', v_field, '', 1);
  v_second_page jsonb := finance_ledger(v_org, v_start, v_end, 'expense', v_field, '', 2);
  v_last_page jsonb := finance_ledger(v_org, v_start, v_end, 'expense', v_field, '', 999);
  v_work jsonb := report_completed_work(v_org, v_start, v_end);
BEGIN
  ASSERT (v_summary->>'entry_count')::int = 506;
  ASSERT (v_summary->>'expense')::numeric = 658.75;
  ASSERT (v_summary->>'revenue')::numeric = 70;
  ASSERT (v_summary->>'unassigned_expense')::numeric = 10;
  ASSERT (v_summary #>> '{categories,0,expense}')::numeric = 648.75;
  ASSERT v_summary #>> '{months,0,month}' = '2026-06';
  ASSERT (v_summary #>> '{months,1,expense}')::numeric = 648.75;
  ASSERT jsonb_array_length(v_summary->'fields') = 2;
  ASSERT (v_summary #>> '{fields,0,expense}')::numeric = 628.75;
  ASSERT (v_summary #>> '{fields,0,categories,0,expense}')::numeric = 628.75;
  ASSERT (v_summary #>> '{fields,1,revenue}')::numeric = 70;
  ASSERT (finance_summary(v_org, NULL, NULL)->>'entry_count')::int = 508;
  ASSERT (finance_summary(v_other_org, NULL, NULL)->>'entry_count')::int = 0;
  ASSERT NOT has_function_privilege('anon', 'public.finance_summary(uuid,date,date,boolean)', 'EXECUTE');

  ASSERT (v_first_page->>'entry_count')::int = 503;
  ASSERT jsonb_array_length(v_first_page->'entries') = 50;
  ASSERT (v_first_page #>> '{entries,49,id}')::uuid > (v_second_page #>> '{entries,0,id}')::uuid;
  ASSERT (v_last_page->>'page')::int = 11;
  ASSERT (v_last_page->>'page_count')::int = 11;
  ASSERT jsonb_array_length(v_last_page->'entries') = 3;
  ASSERT (finance_ledger(v_org, v_start, v_end, NULL, NULL, '%', 1)->>'entry_count')::int = 1;
  ASSERT (finance_ledger(v_org, v_start, v_end, 'revenue', NULL, 'river field', 1)->>'entry_count')::int = 1;
  ASSERT (finance_ledger(v_other_org, NULL, NULL, NULL, NULL, '', 1)->>'entry_count')::int = 0;

  ASSERT jsonb_array_length(finance_fields(v_org, v_season)) = 2;
  ASSERT finance_fields(v_org, v_season) @> '[{"id":"04000000-0000-0000-0000-000000000030","crop":"Soybean"}]';
  ASSERT finance_fields(v_other_org, v_season) = '[]'::jsonb;
  ASSERT v_work @> '[{"activity_type":"sowing","count":1},{"activity_type":"harvesting","count":1}]';
  ASSERT jsonb_array_length(v_work) = 2;
  ASSERT jsonb_array_length(report_completed_work(v_org, NULL, NULL)) = 3;
END;
$$;

ROLLBACK;
