\set ON_ERROR_STOP on
BEGIN;

DO $$
BEGIN
  IF NOT public.release_feature_enabled('rewards') OR public.release_feature_enabled('missing') THEN
    RAISE EXCEPTION 'Unexpected release defaults';
  END IF;
END $$;

UPDATE farmos_private.release_features SET enabled = false WHERE feature = 'rewards';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
DO $$
BEGIN
  IF public.release_feature_enabled('rewards') OR EXISTS (SELECT 1 FROM public.rewards_campaigns) THEN
    RAISE EXCEPTION 'Disabled Rewards is readable';
  END IF;
  BEGIN
    PERFORM public.rewards_summary(gen_random_uuid());
    RAISE EXCEPTION 'Disabled Rewards accepted a direct request';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM public.rewards_enroll(gen_random_uuid(), 'holder@example.test', 'farmer', 'Farmer');
    RAISE EXCEPTION 'Disabled Rewards accepted a mutation';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
END $$;

ROLLBACK;
