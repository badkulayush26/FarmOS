CREATE TYPE public.crop_observation_guidance AS ENUM (
  'document_changes', 'gather_details', 'request_field_visit'
);

CREATE TABLE public.crop_observation_reviewers (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (organization_id, user_id),
  FOREIGN KEY (organization_id, user_id)
    REFERENCES public.organization_members(organization_id, user_id) ON DELETE CASCADE
);

CREATE TABLE public.crop_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submission_id uuid NOT NULL,
  crop text NOT NULL CHECK (char_length(btrim(crop)) BETWEEN 1 AND 80),
  observed_on date NOT NULL,
  notes text NOT NULL CHECK (char_length(btrim(notes)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  guidance public.crop_observation_guidance,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  UNIQUE (organization_id, created_by, submission_id),
  CHECK ((guidance IS NULL) = (reviewed_at IS NULL)),
  CHECK (reviewed_by IS NULL OR reviewed_at IS NOT NULL)
);

CREATE INDEX crop_observations_org_created_idx ON public.crop_observations (organization_id, created_at DESC);
CREATE INDEX crop_observations_org_pending_idx ON public.crop_observations (organization_id, created_at) WHERE reviewed_at IS NULL;
CREATE INDEX crop_observations_field_idx ON public.crop_observations (field_id);

ALTER TABLE public.crop_observation_reviewers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_observations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.crop_observation_reviewers, public.crop_observations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.crop_observation_reviewers, public.crop_observations TO authenticated;

CREATE POLICY crop_observation_reviewers_select ON public.crop_observation_reviewers
FOR SELECT TO authenticated USING (
  public.release_feature_enabled('ask_farmos') AND public.release_feature_enabled('reviewed_guidance')
  AND public.auth_is_member(organization_id)
  AND (user_id = auth.uid() OR public.auth_has_role(organization_id, ARRAY['owner']::public.member_role[]))
);

CREATE POLICY crop_observations_select ON public.crop_observations
FOR SELECT TO authenticated USING (
  public.release_feature_enabled('ask_farmos') AND public.release_feature_enabled('reviewed_guidance')
  AND public.auth_is_member(organization_id)
  AND (
    created_by = auth.uid()
    OR public.auth_has_role(organization_id, ARRAY['owner', 'manager']::public.member_role[])
    OR (public.auth_has_role(organization_id, ARRAY['supervisor', 'worker']::public.member_role[]) AND EXISTS (
      SELECT 1 FROM public.crop_observation_reviewers reviewer
      WHERE reviewer.organization_id = crop_observations.organization_id AND reviewer.user_id = auth.uid()
    ))
  )
);

CREATE FUNCTION public.submit_crop_observation(
  p_org uuid, p_submission uuid, p_field uuid, p_crop text, p_observed_on date, p_notes text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.release_feature_enabled('ask_farmos') OR NOT public.release_feature_enabled('reviewed_guidance')
    OR NOT public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor', 'worker']::public.member_role[]) THEN
    RAISE EXCEPTION 'Crop observation submission is unavailable.' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.crop_observations
    WHERE organization_id = p_org AND created_by = auth.uid() AND submission_id = p_submission
  ) THEN
    RETURN;
  END IF;

  IF p_field IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.fields WHERE id = p_field AND organization_id = p_org FOR KEY SHARE
  ) THEN
    RAISE EXCEPTION 'Choose a field on this farm.' USING ERRCODE = '23514';
  END IF;

  IF p_observed_on > (now() AT TIME ZONE 'Asia/Kolkata')::date OR NOT isfinite(p_observed_on) THEN
    RAISE EXCEPTION 'Use an observation date on or before today.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.crop_observations (organization_id, created_by, submission_id, field_id, crop, observed_on, notes)
  VALUES (p_org, auth.uid(), p_submission, p_field, btrim(p_crop), p_observed_on, btrim(p_notes))
  ON CONFLICT (organization_id, created_by, submission_id) DO NOTHING;
END;
$$;

CREATE FUNCTION public.set_crop_observation_reviewer(p_org uuid, p_user uuid, p_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.release_feature_enabled('ask_farmos') OR NOT public.release_feature_enabled('reviewed_guidance')
    OR NOT public.auth_has_role(p_org, ARRAY['owner']::public.member_role[]) THEN
    RAISE EXCEPTION 'Crop reviewer access requires the farm owner.' USING ERRCODE = '42501';
  END IF;

  IF p_enabled IS NULL THEN
    RAISE EXCEPTION 'Choose whether to assign or remove reviewer access.' USING ERRCODE = '23514';
  ELSIF p_enabled THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_id = p_org AND user_id = p_user AND role <> 'viewer' FOR SHARE
    ) THEN
      RAISE EXCEPTION 'Choose an eligible farm member.' USING ERRCODE = '23514';
    END IF;
    INSERT INTO public.crop_observation_reviewers (organization_id, user_id)
    VALUES (p_org, p_user) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.crop_observation_reviewers WHERE organization_id = p_org AND user_id = p_user;
  END IF;
END;
$$;

CREATE FUNCTION public.review_crop_observation(p_org uuid, p_id uuid, p_guidance public.crop_observation_guidance)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.release_feature_enabled('ask_farmos') OR NOT public.release_feature_enabled('reviewed_guidance')
    OR NOT public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor', 'worker']::public.member_role[])
    OR NOT EXISTS (
      SELECT 1 FROM public.crop_observation_reviewers
      WHERE organization_id = p_org AND user_id = auth.uid() FOR KEY SHARE
    ) THEN
    RAISE EXCEPTION 'An assigned crop reviewer is required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.crop_observations
  SET guidance = p_guidance, reviewed_at = now(), reviewed_by = auth.uid()
  WHERE organization_id = p_org AND id = p_id AND reviewed_at IS NULL;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_crop_observation(uuid, uuid, uuid, text, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_crop_observation_reviewer(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_crop_observation(uuid, uuid, public.crop_observation_guidance) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_crop_observation(uuid, uuid, uuid, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_crop_observation_reviewer(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_crop_observation(uuid, uuid, public.crop_observation_guidance) TO authenticated;
