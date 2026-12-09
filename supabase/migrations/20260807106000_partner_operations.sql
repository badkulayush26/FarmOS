CREATE TABLE farmos_partner.operators (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE farmos_partner.operators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON farmos_partner.operators FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.sponsored_operator_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.release_feature_enabled('partner_portal')
    AND EXISTS (SELECT 1 FROM farmos_partner.operators WHERE user_id = auth.uid());
$$;

CREATE FUNCTION farmos_partner.require_operator()
RETURNS void LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT public.sponsored_operator_access() THEN
    RAISE EXCEPTION 'Partner operations access is required.' USING ERRCODE = '42501';
  END IF;
END;
$$;

CREATE FUNCTION public.sponsored_operator_catalog()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  RETURN jsonb_build_object(
    'companies', coalesce((SELECT jsonb_agg(to_jsonb(co) ORDER BY co.name, co.id) FROM farmos_partner.companies co), '[]'::jsonb),
    'campaigns', coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.ends_at DESC, c.id) FROM farmos_partner.campaigns c), '[]'::jsonb)
  );
END;
$$;

CREATE FUNCTION public.sponsored_create_company(p_id uuid, p_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  INSERT INTO farmos_partner.companies (id, name) VALUES (p_id, btrim(p_name))
  ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE FUNCTION public.sponsored_create_campaign(
  p_id uuid, p_company uuid, p_title text, p_terms text, p_starts timestamptz, p_ends timestamptz
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  INSERT INTO farmos_partner.campaigns (id, company_id, title, terms, starts_at, ends_at)
    VALUES (p_id, p_company, btrim(p_title), btrim(p_terms), p_starts, p_ends)
    ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE FUNCTION public.sponsored_set_staff(p_company uuid, p_user uuid, p_role text, p_enabled boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  IF p_enabled THEN
    IF NOT EXISTS (
      SELECT 1 FROM auth.users WHERE id = p_user AND (email_confirmed_at IS NOT NULL OR phone_confirmed_at IS NOT NULL)
    ) THEN
      RAISE EXCEPTION 'Choose a verified FarmOS account.';
    END IF;
    INSERT INTO farmos_partner.staff (company_id, user_id, role) VALUES (p_company, p_user, p_role)
      ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM farmos_partner.staff WHERE company_id = p_company AND user_id = p_user AND role = p_role;
  END IF;
END;
$$;

CREATE FUNCTION public.sponsored_add_audience(p_campaign uuid, p_org uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  PERFORM 1 FROM farmos_partner.campaigns WHERE id = p_campaign AND status = 'draft' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'The campaign audience can be set only while in draft.'; END IF;
  INSERT INTO farmos_partner.audience (campaign_id, organization_id) VALUES (p_campaign, p_org)
    ON CONFLICT DO NOTHING;
END;
$$;

CREATE FUNCTION public.sponsored_change_campaign(p_campaign uuid, p_action text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM farmos_partner.require_operator();
  IF p_action = 'publish' THEN
    PERFORM 1 FROM farmos_partner.campaigns WHERE id = p_campaign FOR UPDATE;
    UPDATE farmos_partner.campaigns c SET status = 'published'
      WHERE c.id = p_campaign AND c.status = 'draft' AND c.ends_at > clock_timestamp()
        AND EXISTS (SELECT 1 FROM farmos_partner.audience a WHERE a.campaign_id = c.id);
    IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active draft with an eligible audience.'; END IF;
  ELSIF p_action IN ('report', 'cancel') THEN
    PERFORM farmos_partner.finish_campaign(p_campaign, p_action = 'report');
  ELSE
    RAISE EXCEPTION 'Choose a campaign action.';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION farmos_partner.require_operator() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sponsored_operator_access(), public.sponsored_operator_catalog(),
  public.sponsored_create_company(uuid, text), public.sponsored_create_campaign(uuid, uuid, text, text, timestamptz, timestamptz),
  public.sponsored_set_staff(uuid, uuid, text, boolean), public.sponsored_add_audience(uuid, uuid),
  public.sponsored_change_campaign(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sponsored_operator_access(), public.sponsored_operator_catalog(),
  public.sponsored_create_company(uuid, text), public.sponsored_create_campaign(uuid, uuid, text, text, timestamptz, timestamptz),
  public.sponsored_set_staff(uuid, uuid, text, boolean), public.sponsored_add_audience(uuid, uuid),
  public.sponsored_change_campaign(uuid, text) TO authenticated;
