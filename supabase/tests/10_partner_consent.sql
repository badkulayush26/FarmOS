\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
  ('99999999-0000-4000-8000-000000000001', 'operator@example.test', now()),
  ('99999999-0000-4000-8000-000000000002', 'supplier@example.test', now()),
  ('99999999-0000-4000-8000-000000000003', 'analyst@example.test', now());
INSERT INTO farmos_partner.operators (user_id) VALUES ('99999999-0000-4000-8000-000000000001');
SELECT set_config('test.offer_farm', id::text, true) FROM public.organizations WHERE slug = 'ramesh-patel-farm';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '99999999-0000-4000-8000-000000000001', true);
SELECT public.sponsored_create_company('99999999-0000-4000-8000-000000000010', 'Test sponsor');
SELECT public.sponsored_create_campaign('99999999-0000-4000-8000-000000000011', '99999999-0000-4000-8000-000000000010',
  'Test offer', 'Test offer terms', now() - interval '1 day', now() + interval '1 day');
SELECT public.sponsored_add_audience('99999999-0000-4000-8000-000000000011', current_setting('test.offer_farm')::uuid);
SELECT public.sponsored_set_staff('99999999-0000-4000-8000-000000000010', '99999999-0000-4000-8000-000000000002', 'supplier', true);
SELECT public.sponsored_set_staff('99999999-0000-4000-8000-000000000010', '99999999-0000-4000-8000-000000000003', 'analyst', true);
SELECT public.sponsored_change_campaign('99999999-0000-4000-8000-000000000011', 'publish');

SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.sponsored_farmer_offers() WHERE NOT reporting_opt_in AND NOT callback_pending) THEN
    RAISE EXCEPTION 'Consent must be an affirmative choice';
  END IF;
  BEGIN
    PERFORM public.sponsored_operator_catalog();
    RAISE EXCEPTION 'Farmer received platform operations access';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;
SELECT public.sponsored_grant_reporting('99999999-0000-4000-8000-000000000011', current_setting('test.offer_farm')::uuid, true);
SELECT public.sponsored_request_callback('99999999-0000-4000-8000-000000000011', current_setting('test.offer_farm')::uuid,
  '99999999-0000-4000-8000-000000000012', '+919000000000', true);

SELECT set_config('request.jwt.claim.sub', '99999999-0000-4000-8000-000000000003', true);
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.sponsored_partner_callback('99999999-0000-4000-8000-000000000012')) OR
    EXISTS (SELECT 1 FROM public.sponsored_partner_reports() WHERE opted_in_farms IS NOT NULL OR callback_farms IS NOT NULL) THEN
    RAISE EXCEPTION 'Analyst can see phone contacts or unpublished counts';
  END IF;
END $$;

SELECT set_config('request.jwt.claim.sub', '99999999-0000-4000-8000-000000000002', true);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.sponsored_partner_callback('99999999-0000-4000-8000-000000000012') WHERE phone = '+919000000000') THEN
    RAISE EXCEPTION 'Consented contact is missing for supplier';
  END IF;
END $$;

RESET ROLE;
UPDATE farmos_private.release_features SET enabled = false WHERE feature = 'sponsored_offers';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
SELECT public.sponsored_cancel_callback('99999999-0000-4000-8000-000000000012');
SELECT public.sponsored_withdraw_reporting(id) FROM public.sponsored_my_choices()
  WHERE campaign_id = '99999999-0000-4000-8000-000000000011' AND kind = 'reporting';
RESET ROLE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM farmos_partner.callbacks
    WHERE id = '99999999-0000-4000-8000-000000000012' AND (phone IS NOT NULL OR status <> 'canceled')) OR
    EXISTS (SELECT 1 FROM farmos_partner.reporting_choices
      WHERE campaign_id = '99999999-0000-4000-8000-000000000011' AND revoked_at IS NULL) THEN
    RAISE EXCEPTION 'Module shutdown prevented withdrawal or phone removal';
  END IF;
END $$;

ROLLBACK;
