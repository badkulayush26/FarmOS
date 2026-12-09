CREATE SCHEMA farmos_private;
REVOKE ALL ON SCHEMA farmos_private FROM PUBLIC, anon, authenticated;

CREATE TABLE farmos_private.release_features (
  feature text PRIMARY KEY,
  enabled boolean NOT NULL
);
ALTER TABLE farmos_private.release_features ENABLE ROW LEVEL SECURITY;

INSERT INTO farmos_private.release_features (feature, enabled) VALUES
  ('ask_farmos', true),
  ('reviewed_guidance', true),
  ('rewards', true),
  ('sponsored_offers', true),
  ('partner_portal', true),
  ('workspaces', true),
  ('offline_entry', true),
  ('phone_otp', false);

CREATE FUNCTION public.release_feature_enabled(p_feature text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((
    SELECT enabled FROM farmos_private.release_features WHERE feature = p_feature
  ), false);
$$;
REVOKE ALL ON FUNCTION public.release_feature_enabled(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.release_feature_enabled(text) TO anon, authenticated;

CREATE FUNCTION public.get_release_features()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_object_agg(feature, enabled), '{}'::jsonb)
  FROM farmos_private.release_features;
$$;
REVOKE ALL ON FUNCTION public.get_release_features() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_release_features() TO anon, authenticated;
