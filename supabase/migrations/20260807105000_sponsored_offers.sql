-- Sponsored offers are independent of Rewards. Pilot operators provision the
-- company, staff, campaign, and audience through a trusted database session.
CREATE SCHEMA farmos_partner;
REVOKE ALL ON SCHEMA farmos_partner FROM PUBLIC, anon, authenticated;

CREATE TABLE farmos_partner.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100)
);

CREATE TABLE farmos_partner.staff (
  company_id uuid NOT NULL REFERENCES farmos_partner.companies(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('analyst', 'supplier')),
  PRIMARY KEY (company_id, user_id, role)
);

CREATE TABLE farmos_partner.campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES farmos_partner.companies(id),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  terms text NOT NULL CHECK (length(trim(terms)) BETWEEN 1 AND 1200),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed', 'canceled')),
  CHECK (starts_at < ends_at)
);

CREATE TABLE farmos_partner.audience (
  campaign_id uuid NOT NULL REFERENCES farmos_partner.campaigns(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  PRIMARY KEY (campaign_id, organization_id)
);

-- Store the accepted disclosure version on each affirmative event. A new
-- choice after withdrawal gets a new record.
CREATE TABLE farmos_partner.reporting_choices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  disclosure_version smallint NOT NULL DEFAULT 1 CHECK (disclosure_version > 0),
  granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  revoked_at timestamptz,
  FOREIGN KEY (campaign_id, organization_id)
    REFERENCES farmos_partner.audience(campaign_id, organization_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX sponsored_one_reporting_choice
  ON farmos_partner.reporting_choices (campaign_id, organization_id, user_id)
  WHERE revoked_at IS NULL;
CREATE INDEX sponsored_reporting_history ON farmos_partner.reporting_choices(user_id, granted_at DESC);

CREATE TABLE farmos_partner.callbacks (
  id uuid PRIMARY KEY,
  campaign_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  disclosure_version smallint NOT NULL DEFAULT 1 CHECK (disclosure_version > 0),
  phone text,
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL,
  resolved_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'canceled', 'expired')),
  FOREIGN KEY (campaign_id, organization_id)
    REFERENCES farmos_partner.audience(campaign_id, organization_id) ON DELETE CASCADE,
  CHECK ((status = 'pending' AND phone ~ '^\+?[0-9]{10,15}$' AND phone IS NOT NULL AND resolved_at IS NULL)
      OR (status <> 'pending' AND phone IS NULL AND resolved_at IS NOT NULL)),
  CHECK (requested_at < expires_at)
);

CREATE UNIQUE INDEX sponsored_one_pending_callback
  ON farmos_partner.callbacks(campaign_id, organization_id, user_id)
  WHERE status = 'pending';
CREATE INDEX sponsored_callback_history ON farmos_partner.callbacks(user_id, requested_at DESC);

CREATE TABLE farmos_partner.reports (
  campaign_id uuid PRIMARY KEY REFERENCES farmos_partner.campaigns(id) ON DELETE CASCADE,
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  opted_in_farms bigint,
  callback_farms bigint
);

ALTER TABLE farmos_partner.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.audience ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.reporting_choices ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.callbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE farmos_partner.reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA farmos_partner FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.sponsored_farmer_offers()
RETURNS TABLE (
  campaign_id uuid, organization_id uuid, farm_name text, company_name text, title text,
  terms text, ends_at timestamptz, reporting_opt_in boolean, callback_pending boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, a.organization_id, o.name, co.name, c.title, c.terms, c.ends_at,
    EXISTS (SELECT 1 FROM farmos_partner.reporting_choices r WHERE r.campaign_id = c.id
      AND r.organization_id = a.organization_id AND r.user_id = auth.uid() AND r.revoked_at IS NULL),
    EXISTS (SELECT 1 FROM farmos_partner.callbacks r WHERE r.campaign_id = c.id
      AND r.organization_id = a.organization_id AND r.user_id = auth.uid()
      AND r.status = 'pending' AND r.expires_at > statement_timestamp())
  FROM farmos_partner.campaigns c
  JOIN farmos_partner.audience a ON a.campaign_id = c.id
  JOIN public.organizations o ON o.id = a.organization_id
  JOIN farmos_partner.companies co ON co.id = c.company_id
  WHERE public.release_feature_enabled('sponsored_offers') IS TRUE
    AND public.auth_has_role(a.organization_id, ARRAY['owner','manager']::public.member_role[])
    AND c.status = 'published' AND statement_timestamp() >= c.starts_at AND statement_timestamp() < c.ends_at
  ORDER BY c.ends_at, c.id, a.organization_id;
$$;

CREATE FUNCTION public.sponsored_my_choices()
RETURNS TABLE (
  id uuid, campaign_id uuid, company_name text, title text, kind text, status text,
  recorded_at timestamptz, resolved_at timestamptz, expires_at timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT h.id, h.campaign_id, co.name, c.title, h.kind, h.status, h.recorded_at, h.resolved_at, h.expires_at
  FROM (
    SELECT r.id, r.campaign_id, 'reporting'::text AS kind,
      CASE WHEN r.revoked_at IS NULL THEN 'granted' ELSE 'withdrawn' END AS status,
      r.granted_at AS recorded_at, r.revoked_at AS resolved_at, NULL::timestamptz AS expires_at
    FROM farmos_partner.reporting_choices r WHERE r.user_id = auth.uid()
    UNION ALL
    SELECT r.id, r.campaign_id, 'callback',
      CASE WHEN r.status = 'pending' AND r.expires_at <= statement_timestamp() THEN 'expired' ELSE r.status END,
      r.requested_at, r.resolved_at, r.expires_at
    FROM farmos_partner.callbacks r WHERE r.user_id = auth.uid()
  ) h
  JOIN farmos_partner.campaigns c ON c.id = h.campaign_id
  JOIN farmos_partner.companies co ON co.id = c.company_id
  ORDER BY h.recorded_at DESC, h.id DESC;
$$;

-- Affirmative operations require a current farm role, an explicit campaign
-- audience, and an open campaign window. Lock the campaign against closure.
CREATE FUNCTION farmos_partner.require_open_campaign(p_campaign uuid, p_org uuid)
RETURNS timestamptz
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_end timestamptz;
BEGIN
  IF public.release_feature_enabled('sponsored_offers') IS NOT TRUE
    OR NOT public.auth_has_role(p_org, ARRAY['owner','manager']::public.member_role[]) THEN
    RAISE EXCEPTION 'This offer is unavailable.' USING ERRCODE = '42501';
  END IF;
  SELECT c.ends_at INTO v_end
  FROM farmos_partner.campaigns c
  JOIN farmos_partner.audience a ON a.campaign_id = c.id
  WHERE c.id = p_campaign AND a.organization_id = p_org AND c.status = 'published'
    AND clock_timestamp() >= c.starts_at AND clock_timestamp() < c.ends_at
  FOR SHARE OF c;
  IF v_end IS NULL OR clock_timestamp() >= v_end THEN
    RAISE EXCEPTION 'This offer is unavailable.' USING ERRCODE = '42501';
  END IF;
  RETURN v_end;
END;
$$;

CREATE FUNCTION public.sponsored_grant_reporting(p_campaign uuid, p_org uuid, p_accept boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_accept IS NOT TRUE THEN
    RAISE EXCEPTION 'Confirm your choice before opting in.';
  END IF;
  PERFORM farmos_partner.require_open_campaign(p_campaign, p_org);
  INSERT INTO farmos_partner.reporting_choices (campaign_id, organization_id, user_id)
  VALUES (p_campaign, p_org, auth.uid())
  ON CONFLICT (campaign_id, organization_id, user_id) WHERE revoked_at IS NULL DO NOTHING;
END;
$$;

CREATE FUNCTION public.sponsored_withdraw_reporting(p_choice uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE farmos_partner.reporting_choices SET revoked_at = clock_timestamp()
  WHERE id = p_choice AND user_id = auth.uid() AND revoked_at IS NULL;
END;
$$;

CREATE FUNCTION public.sponsored_request_callback(
  p_campaign uuid, p_org uuid, p_request uuid, p_phone text, p_accept boolean
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_end timestamptz;
  v_phone text := regexp_replace(trim(p_phone), '[ ()-]', '', 'g');
BEGIN
  IF p_request IS NULL OR p_accept IS NOT TRUE OR v_phone IS NULL OR v_phone !~ '^\+?[0-9]{10,15}$' THEN
    RAISE EXCEPTION 'Enter a valid phone number and confirm that you want a callback.';
  END IF;
  IF public.release_feature_enabled('partner_portal') IS NOT TRUE THEN
    RAISE EXCEPTION 'Callbacks are unavailable.' USING ERRCODE = '42501';
  END IF;
  v_end := farmos_partner.require_open_campaign(p_campaign, p_org);

  UPDATE farmos_partner.callbacks SET status = 'expired', phone = NULL, resolved_at = clock_timestamp()
  WHERE campaign_id = p_campaign AND organization_id = p_org AND user_id = auth.uid()
    AND status = 'pending' AND expires_at <= clock_timestamp();

  -- A retry of the same signed-in user's submitted form cannot create a new callback.
  IF EXISTS (SELECT 1 FROM farmos_partner.callbacks
    WHERE id = p_request AND user_id = auth.uid() AND campaign_id = p_campaign AND organization_id = p_org) THEN
    RETURN;
  END IF;
  INSERT INTO farmos_partner.callbacks (id, campaign_id, organization_id, user_id, phone, expires_at)
  VALUES (p_request, p_campaign, p_org, auth.uid(), v_phone, LEAST(v_end, clock_timestamp() + interval '7 days'))
  ON CONFLICT DO NOTHING;
  IF NOT FOUND AND NOT EXISTS (
    SELECT 1 FROM farmos_partner.callbacks WHERE user_id = auth.uid() AND campaign_id = p_campaign
      AND organization_id = p_org AND (id = p_request OR (status = 'pending' AND phone = v_phone))
  ) THEN
    RAISE EXCEPTION 'An open callback request already exists. Cancel it before changing the number.';
  END IF;
END;
$$;

CREATE FUNCTION public.sponsored_cancel_callback(p_request uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE farmos_partner.callbacks
    SET status = CASE WHEN expires_at <= clock_timestamp() THEN 'expired' ELSE 'canceled' END,
      phone = NULL, resolved_at = clock_timestamp()
  WHERE id = p_request AND user_id = auth.uid() AND status = 'pending';
END;
$$;

CREATE FUNCTION public.sponsored_partner_access()
RETURNS TABLE (analyst boolean, supplier boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(bool_or(s.role = 'analyst'), false), coalesce(bool_or(s.role = 'supplier'), false)
  FROM farmos_partner.staff s
  WHERE s.user_id = auth.uid() AND public.release_feature_enabled('partner_portal') IS TRUE;
$$;

CREATE FUNCTION public.sponsored_partner_reports()
RETURNS TABLE (
  campaign_id uuid, company_name text, title text, status text, starts_at timestamptz,
  ends_at timestamptz, published_at timestamptz, opted_in_farms bigint, callback_farms bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.id, co.name, c.title,
    CASE WHEN c.status = 'published' AND c.ends_at <= statement_timestamp() THEN 'ended' ELSE c.status END,
    c.starts_at, c.ends_at, r.published_at, r.opted_in_farms, r.callback_farms
  FROM farmos_partner.campaigns c
  JOIN farmos_partner.companies co ON co.id = c.company_id
  LEFT JOIN farmos_partner.reports r ON r.campaign_id = c.id AND c.status = 'closed'
  WHERE public.release_feature_enabled('partner_portal') IS TRUE AND c.status <> 'draft'
    AND EXISTS (SELECT 1 FROM farmos_partner.staff s
      WHERE s.company_id = c.company_id AND s.user_id = auth.uid() AND s.role = 'analyst')
  ORDER BY c.ends_at DESC, c.id;
$$;

CREATE FUNCTION farmos_partner.can_handle_callback(p_company uuid)
RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT public.release_feature_enabled('partner_portal') IS TRUE
    AND public.release_feature_enabled('sponsored_offers') IS TRUE
    AND EXISTS (SELECT 1 FROM farmos_partner.staff s
      WHERE s.company_id = p_company AND s.user_id = auth.uid() AND s.role = 'supplier');
$$;

CREATE FUNCTION public.sponsored_partner_callback_queue()
RETURNS TABLE (id uuid, company_name text, title text, requested_at timestamptz, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, co.name, c.title, r.requested_at, r.expires_at
  FROM farmos_partner.callbacks r
  JOIN farmos_partner.campaigns c ON c.id = r.campaign_id
  JOIN farmos_partner.companies co ON co.id = c.company_id
  WHERE r.status = 'pending' AND r.expires_at > statement_timestamp() AND c.status = 'published'
    AND farmos_partner.can_handle_callback(c.company_id)
    AND EXISTS (SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = r.organization_id AND m.user_id = r.user_id
        AND m.role IN ('owner', 'manager'))
  ORDER BY r.requested_at, r.id;
$$;

CREATE FUNCTION public.sponsored_partner_callback(p_request uuid)
RETURNS TABLE (id uuid, company_name text, title text, expires_at timestamptz, phone text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT r.id, q.company_name, q.title, q.expires_at, r.phone
  FROM farmos_partner.callbacks r
  JOIN public.sponsored_partner_callback_queue() q ON q.id = r.id
  WHERE r.id = p_request;
$$;

CREATE FUNCTION public.sponsored_complete_callback(p_request uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE farmos_partner.callbacks r
    SET status = 'completed', phone = NULL, resolved_at = clock_timestamp()
  FROM public.sponsored_partner_callback_queue() q
  WHERE r.id = p_request AND q.id = r.id AND r.status = 'pending'
    AND r.expires_at > clock_timestamp();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This callback is unavailable.' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Only the trusted pilot operator can close a campaign or publish its one
-- fixed report. Eligibility is based on distinct farms of consenting users.
-- Suppress callback counts when either response group contains fewer than ten.
CREATE FUNCTION farmos_partner.finish_campaign(p_campaign uuid, p_publish_report boolean)
RETURNS void
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_campaign farmos_partner.campaigns%ROWTYPE;
  v_opted_in bigint;
  v_callbacks bigint;
BEGIN
  SELECT * INTO v_campaign FROM farmos_partner.campaigns WHERE id = p_campaign FOR UPDATE;
  IF NOT FOUND OR v_campaign.status NOT IN ('draft', 'published') THEN
    RAISE EXCEPTION 'This campaign cannot be closed.';
  END IF;
  IF p_publish_report IS TRUE THEN
    IF v_campaign.status <> 'published' OR clock_timestamp() < v_campaign.ends_at THEN
      RAISE EXCEPTION 'Only an ended campaign can publish a report.';
    END IF;
    SELECT count(DISTINCT r.organization_id), count(DISTINCT r.organization_id) FILTER (WHERE EXISTS (
        SELECT 1 FROM farmos_partner.callbacks q WHERE q.campaign_id = r.campaign_id
          AND q.organization_id = r.organization_id AND q.user_id = r.user_id
          AND q.status IN ('pending', 'completed', 'expired')
      ))
    INTO v_opted_in, v_callbacks
    FROM farmos_partner.reporting_choices r
    JOIN public.organization_members m ON m.user_id = r.user_id AND m.organization_id = r.organization_id
      AND m.role IN ('owner', 'manager')
    WHERE r.campaign_id = p_campaign AND r.revoked_at IS NULL;

    INSERT INTO farmos_partner.reports (campaign_id, opted_in_farms, callback_farms)
    VALUES (p_campaign, CASE WHEN v_opted_in >= 10 THEN v_opted_in / 10 * 10 END,
      CASE WHEN v_callbacks >= 10 AND v_opted_in - v_callbacks >= 10 THEN v_callbacks / 10 * 10 END);
  END IF;

  UPDATE farmos_partner.campaigns SET status = CASE WHEN p_publish_report IS TRUE THEN 'closed' ELSE 'canceled' END
  WHERE id = p_campaign;
  UPDATE farmos_partner.callbacks
    SET status = CASE WHEN expires_at <= clock_timestamp() THEN 'expired' ELSE 'canceled' END,
      phone = NULL, resolved_at = clock_timestamp()
  WHERE campaign_id = p_campaign AND status = 'pending';
END;
$$;

-- Operators can erase expired phones even when a campaign is still open.
CREATE FUNCTION farmos_partner.expire_callbacks()
RETURNS void
LANGUAGE sql SET search_path = '' AS $$
  UPDATE farmos_partner.callbacks SET status = 'expired', phone = NULL, resolved_at = clock_timestamp()
  WHERE status = 'pending' AND expires_at <= clock_timestamp();
$$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA farmos_partner FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.sponsored_farmer_offers(), public.sponsored_my_choices(),
  public.sponsored_grant_reporting(uuid, uuid, boolean), public.sponsored_withdraw_reporting(uuid),
  public.sponsored_request_callback(uuid, uuid, uuid, text, boolean), public.sponsored_cancel_callback(uuid),
  public.sponsored_partner_access(), public.sponsored_partner_reports(), public.sponsored_partner_callback_queue(),
  public.sponsored_partner_callback(uuid), public.sponsored_complete_callback(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sponsored_farmer_offers(), public.sponsored_my_choices(),
  public.sponsored_grant_reporting(uuid, uuid, boolean), public.sponsored_withdraw_reporting(uuid),
  public.sponsored_request_callback(uuid, uuid, uuid, text, boolean), public.sponsored_cancel_callback(uuid),
  public.sponsored_partner_access(), public.sponsored_partner_reports(), public.sponsored_partner_callback_queue(),
  public.sponsored_partner_callback(uuid), public.sponsored_complete_callback(uuid) TO authenticated;
