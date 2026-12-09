CREATE FUNCTION farmos_private.require_release_feature(p_feature text)
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT public.release_feature_enabled(p_feature) THEN
    RAISE EXCEPTION 'This FarmOS feature is currently unavailable.' USING ERRCODE = '42501';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION farmos_private.require_release_feature(text) FROM PUBLIC, anon, authenticated;

-- These policies also protect clients using Supabase directly. The Rewards
-- view is security-invoker and inherits the gates on the underlying tables.
CREATE POLICY rewards_release_enabled ON public.rewards_campaigns
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.release_feature_enabled('rewards'));
CREATE POLICY rewards_release_enabled ON public.rewards_participants
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.release_feature_enabled('rewards'));
CREATE POLICY rewards_release_enabled ON public.rewards_requests
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.release_feature_enabled('rewards'));
CREATE POLICY rewards_release_enabled ON public.rewards_request_events
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.release_feature_enabled('rewards'));
CREATE POLICY rewards_release_enabled ON public.rewards_points
  AS RESTRICTIVE FOR SELECT TO authenticated USING (public.release_feature_enabled('rewards'));

ALTER FUNCTION public.rewards_create_campaign(uuid, text, text, text, integer) SET SCHEMA farmos_private;
REVOKE ALL ON FUNCTION farmos_private.rewards_create_campaign(uuid, text, text, text, integer) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rewards_create_campaign(p_org uuid, p_name text, p_sponsor text, p_products text, p_redemptions integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  RETURN farmos_private.rewards_create_campaign(p_org, p_name, p_sponsor, p_products, p_redemptions);
END;
$$;
REVOKE ALL ON FUNCTION public.rewards_create_campaign(uuid, text, text, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_create_campaign(uuid, text, text, text, integer) TO authenticated;

ALTER FUNCTION public.rewards_award(uuid, uuid, text) SET SCHEMA farmos_private;
REVOKE ALL ON FUNCTION farmos_private.rewards_award(uuid, uuid, text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rewards_award(p_campaign uuid, p_farmer uuid, p_reference text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  RETURN farmos_private.rewards_award(p_campaign, p_farmer, p_reference);
END;
$$;
REVOKE ALL ON FUNCTION public.rewards_award(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_award(uuid, uuid, text) TO authenticated;

ALTER FUNCTION public.rewards_offer(uuid, uuid, text, integer, boolean) SET SCHEMA farmos_private;
REVOKE ALL ON FUNCTION farmos_private.rewards_offer(uuid, uuid, text, integer, boolean) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rewards_offer(p_campaign uuid, p_farmer uuid, p_invoice text, p_eligible_paise integer, p_eligible boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  RETURN farmos_private.rewards_offer(p_campaign, p_farmer, p_invoice, p_eligible_paise, p_eligible);
END;
$$;
REVOKE ALL ON FUNCTION public.rewards_offer(uuid, uuid, text, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_offer(uuid, uuid, text, integer, boolean) TO authenticated;

ALTER FUNCTION public.rewards_resolve(uuid, text, text, text) SET SCHEMA farmos_private;
REVOKE ALL ON FUNCTION farmos_private.rewards_resolve(uuid, text, text, text) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rewards_resolve(p_request uuid, p_kind text, p_reference text DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  RETURN farmos_private.rewards_resolve(p_request, p_kind, p_reference, p_reason);
END;
$$;
REVOKE ALL ON FUNCTION public.rewards_resolve(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_resolve(uuid, text, text, text) TO authenticated;

ALTER FUNCTION public.rewards_summary(uuid) SET SCHEMA farmos_private;
REVOKE ALL ON FUNCTION farmos_private.rewards_summary(uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.rewards_summary(p_campaign uuid)
RETURNS TABLE (points_balance bigint, points_on_hold bigint, funding_available bigint, dealer_due bigint, dealer_paid bigint) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  RETURN QUERY SELECT * FROM farmos_private.rewards_summary(p_campaign);
END;
$$;
REVOKE ALL ON FUNCTION public.rewards_summary(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_summary(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.rewards_enroll(p_campaign uuid, p_email text, p_role text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_org uuid; v_user uuid; v_participant public.rewards_participants;
BEGIN
  PERFORM farmos_private.require_release_feature('rewards');
  UPDATE public.rewards_campaigns SET write_version = write_version + 1
  WHERE id = p_campaign RETURNING organization_id INTO v_org;
  IF NOT public.rewards_is_admin(p_campaign) THEN
    RAISE EXCEPTION 'Campaign administration access is required.';
  END IF;
  IF p_role = 'admin' AND NOT public.rewards_is_owner(v_org) THEN
    RAISE EXCEPTION 'Only the organization owner can enroll another administrator.';
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('admin', 'dealer', 'farmer') THEN
    RAISE EXCEPTION 'Choose a valid campaign role.';
  END IF;
  -- Keep the original RPC parameter for existing clients. Accept a verified
  -- email or a verified E.164 phone number without returning either identifier.
  IF trim(p_email) ~ '^\+[1-9][0-9]{7,14}$' THEN
    SELECT id INTO v_user FROM auth.users
    WHERE phone IN (trim(p_email), substr(trim(p_email), 2)) AND phone_confirmed_at IS NOT NULL
    ORDER BY id LIMIT 1;
  ELSE
    SELECT id INTO v_user FROM auth.users
    WHERE lower(email) = lower(trim(p_email)) AND email_confirmed_at IS NOT NULL
    ORDER BY id LIMIT 1;
  END IF;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Use the verified email or phone of an existing account.'; END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE id = v_org AND created_by = v_user) THEN
    RAISE EXCEPTION 'The organization owner already administers this campaign.';
  END IF;
  SELECT * INTO v_participant FROM public.rewards_participants WHERE campaign_id = p_campaign AND user_id = v_user;
  IF FOUND THEN
    IF v_participant.role = p_role AND v_participant.display_name = trim(p_name) THEN RETURN v_participant.id; END IF;
    RAISE EXCEPTION 'This account is already enrolled in the campaign.';
  END IF;
  INSERT INTO public.rewards_participants (campaign_id, user_id, role, display_name)
  VALUES (p_campaign, v_user, p_role, trim(p_name)) RETURNING id INTO v_participant.id;
  RETURN v_participant.id;
END;
$$;
