-- The pilot uses integer paise and an append-only points and redemption history.
-- Every write advances the campaign row before checking balances. Updating the row
-- also forces concurrent repeatable-read transactions to retry stale snapshots.

CREATE TABLE public.rewards_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  sponsor text NOT NULL CHECK (char_length(sponsor) BETWEEN 1 AND 100),
  eligible_products text NOT NULL CHECK (char_length(eligible_products) BETWEEN 1 AND 300),
  cap_paise integer NOT NULL CHECK (cap_paise >= 20000 AND cap_paise % 20000 = 0),
  write_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.rewards_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.rewards_campaigns(id),
  user_id uuid NOT NULL REFERENCES auth.users(id),
  role text NOT NULL CHECK (role IN ('admin', 'dealer', 'farmer')),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, id),
  UNIQUE (campaign_id, user_id)
);
CREATE INDEX rewards_participants_user ON public.rewards_participants(user_id);

CREATE TABLE public.rewards_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.rewards_campaigns(id),
  farmer_id uuid NOT NULL,
  dealer_id uuid NOT NULL,
  dealer_name text NOT NULL,
  invoice_reference text NOT NULL CHECK (char_length(invoice_reference) BETWEEN 1 AND 100),
  eligible_paise integer NOT NULL CHECK (eligible_paise >= 120000),
  discount_paise integer GENERATED ALWAYS AS (20000) STORED,
  payable_paise integer GENERATED ALWAYS AS (eligible_paise - 20000) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + interval '24 hours'),
  FOREIGN KEY (campaign_id, farmer_id) REFERENCES public.rewards_participants(campaign_id, id),
  FOREIGN KEY (campaign_id, dealer_id) REFERENCES public.rewards_participants(campaign_id, id),
  UNIQUE (campaign_id, id)
);
CREATE UNIQUE INDEX rewards_request_invoice ON public.rewards_requests(campaign_id, dealer_id, lower(invoice_reference));
CREATE INDEX rewards_requests_farmer ON public.rewards_requests(campaign_id, farmer_id);

CREATE TABLE public.rewards_request_events (
  request_id uuid NOT NULL REFERENCES public.rewards_requests(id),
  kind text NOT NULL CHECK (kind IN ('confirmed', 'canceled', 'settled', 'reversed')),
  actor_id uuid NOT NULL REFERENCES auth.users(id),
  reference text CHECK (char_length(reference) BETWEEN 1 AND 100),
  reason text CHECK (char_length(reason) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (request_id, kind),
  CHECK (kind <> 'settled' OR reference IS NOT NULL),
  CHECK (kind <> 'reversed' OR reason IS NOT NULL)
);

CREATE TABLE public.rewards_points (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.rewards_campaigns(id),
  farmer_id uuid NOT NULL,
  dealer_id uuid NOT NULL,
  request_id uuid,
  kind text NOT NULL CHECK (kind IN ('earned', 'redeemed', 'reversed')),
  points integer GENERATED ALWAYS AS (CASE WHEN kind = 'redeemed' THEN -200 ELSE 200 END) STORED,
  reference text NOT NULL CHECK (char_length(reference) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (campaign_id, farmer_id) REFERENCES public.rewards_participants(campaign_id, id),
  FOREIGN KEY (campaign_id, dealer_id) REFERENCES public.rewards_participants(campaign_id, id),
  FOREIGN KEY (campaign_id, request_id) REFERENCES public.rewards_requests(campaign_id, id),
  UNIQUE (request_id, kind),
  CHECK ((request_id IS NULL) = (kind = 'earned'))
);
CREATE UNIQUE INDEX rewards_earn_reference ON public.rewards_points(campaign_id, dealer_id, lower(reference)) WHERE kind = 'earned';
CREATE INDEX rewards_points_farmer ON public.rewards_points(campaign_id, farmer_id);

-- The tenant creator is the campaign owner. Campaign admins are explicitly
-- enrolled, independent of the operational farm roles.
CREATE FUNCTION public.rewards_is_owner(p_org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organizations o JOIN public.organization_members m
      ON m.organization_id = o.id AND m.user_id = o.created_by
    WHERE o.id = p_org AND o.created_by = auth.uid() AND m.role = 'owner'
  );
$$;

CREATE FUNCTION public.rewards_actor(p_campaign uuid) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT id FROM public.rewards_participants WHERE campaign_id = p_campaign AND user_id = auth.uid();
$$;

CREATE FUNCTION public.rewards_is_admin(p_campaign uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.rewards_campaigns c WHERE c.id = p_campaign
      AND (public.rewards_is_owner(c.organization_id) OR EXISTS (
        SELECT 1 FROM public.rewards_participants p
        WHERE p.campaign_id = c.id AND p.user_id = auth.uid() AND p.role = 'admin'
      ))
  );
$$;

ALTER TABLE public.rewards_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards_request_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards_points ENABLE ROW LEVEL SECURITY;

CREATE POLICY rewards_campaign_read ON public.rewards_campaigns FOR SELECT TO authenticated
USING (public.rewards_is_admin(id) OR public.rewards_actor(id) IS NOT NULL);
CREATE POLICY rewards_participant_read ON public.rewards_participants FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.rewards_is_admin(campaign_id));
CREATE POLICY rewards_request_read ON public.rewards_requests FOR SELECT TO authenticated
USING (public.rewards_is_admin(campaign_id) OR public.rewards_actor(campaign_id) IN (farmer_id, dealer_id));
CREATE POLICY rewards_event_read ON public.rewards_request_events FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.rewards_requests r WHERE r.id = request_id));
CREATE POLICY rewards_points_read ON public.rewards_points FOR SELECT TO authenticated
USING (public.rewards_is_admin(campaign_id) OR public.rewards_actor(campaign_id) IN (farmer_id, dealer_id));

CREATE VIEW public.rewards_redemptions WITH (security_invoker = true) AS
SELECT r.*,
  CASE
    WHEN reversal.request_id IS NOT NULL THEN 'reversed'
    WHEN settlement.request_id IS NOT NULL THEN 'settled'
    WHEN canceled.request_id IS NOT NULL THEN 'canceled'
    WHEN confirmed.request_id IS NOT NULL THEN 'confirmed'
    WHEN r.expires_at <= clock_timestamp() THEN 'expired'
    ELSE 'pending'
  END AS status,
  settlement.reference AS settlement_reference,
  reversal.reference AS recovery_reference,
  reversal.reason AS reversal_reason
FROM public.rewards_requests r
LEFT JOIN public.rewards_request_events confirmed ON confirmed.request_id = r.id AND confirmed.kind = 'confirmed'
LEFT JOIN public.rewards_request_events canceled ON canceled.request_id = r.id AND canceled.kind = 'canceled'
LEFT JOIN public.rewards_request_events settlement ON settlement.request_id = r.id AND settlement.kind = 'settled'
LEFT JOIN public.rewards_request_events reversal ON reversal.request_id = r.id AND reversal.kind = 'reversed';

REVOKE ALL ON public.rewards_campaigns, public.rewards_participants, public.rewards_requests,
  public.rewards_request_events, public.rewards_points, public.rewards_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.rewards_campaigns, public.rewards_participants, public.rewards_requests,
  public.rewards_request_events, public.rewards_points, public.rewards_redemptions TO authenticated;

CREATE FUNCTION public.rewards_keep_history() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Rewards history is append-only.';
END;
$$;
CREATE TRIGGER rewards_requests_immutable BEFORE UPDATE OR DELETE ON public.rewards_requests
FOR EACH ROW EXECUTE FUNCTION public.rewards_keep_history();
CREATE TRIGGER rewards_events_immutable BEFORE UPDATE OR DELETE ON public.rewards_request_events
FOR EACH ROW EXECUTE FUNCTION public.rewards_keep_history();
CREATE TRIGGER rewards_points_immutable BEFORE UPDATE OR DELETE ON public.rewards_points
FOR EACH ROW EXECUTE FUNCTION public.rewards_keep_history();

CREATE FUNCTION public.rewards_create_campaign(p_org uuid, p_name text, p_sponsor text, p_products text, p_redemptions integer)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.rewards_is_owner(p_org) THEN
    RAISE EXCEPTION 'Only the organization owner can create a campaign.';
  END IF;
  IF p_redemptions IS NULL OR p_redemptions NOT BETWEEN 1 AND 100000 THEN
    RAISE EXCEPTION 'Choose a redemption limit between 1 and 100,000.';
  END IF;
  INSERT INTO public.rewards_campaigns (organization_id, name, sponsor, eligible_products, cap_paise)
  VALUES (p_org, trim(p_name), trim(p_sponsor), trim(p_products), p_redemptions * 20000)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.rewards_enroll(p_campaign uuid, p_email text, p_role text, p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_org uuid; v_user uuid; v_participant public.rewards_participants;
BEGIN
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
  SELECT id INTO v_user FROM auth.users
  WHERE lower(email) = lower(trim(p_email)) AND email_confirmed_at IS NOT NULL;
  IF v_user IS NULL THEN RAISE EXCEPTION 'Use the email of an existing, verified account.'; END IF;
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

CREATE FUNCTION public.rewards_award(p_campaign uuid, p_farmer uuid, p_reference text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_dealer uuid; v_entry public.rewards_points;
BEGIN
  UPDATE public.rewards_campaigns SET write_version = write_version + 1 WHERE id = p_campaign;
  SELECT id INTO v_dealer FROM public.rewards_participants
  WHERE campaign_id = p_campaign AND user_id = auth.uid() AND role = 'dealer';
  IF v_dealer IS NULL THEN RAISE EXCEPTION 'An enrolled dealer must award points.'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rewards_participants WHERE campaign_id = p_campaign AND id = p_farmer AND role = 'farmer') THEN
    RAISE EXCEPTION 'Use the farmer code for this campaign.';
  END IF;
  SELECT * INTO v_entry FROM public.rewards_points WHERE campaign_id = p_campaign AND dealer_id = v_dealer
    AND kind = 'earned' AND lower(reference) = lower(trim(p_reference));
  IF FOUND THEN
    IF v_entry.farmer_id = p_farmer THEN RETURN v_entry.id; END IF;
    RAISE EXCEPTION 'This earning reference has already been used by this dealer.';
  END IF;
  INSERT INTO public.rewards_points (campaign_id, farmer_id, dealer_id, kind, reference)
  VALUES (p_campaign, p_farmer, v_dealer, 'earned', trim(p_reference)) RETURNING id INTO v_entry.id;
  RETURN v_entry.id;
END;
$$;

CREATE FUNCTION public.rewards_offer(p_campaign uuid, p_farmer uuid, p_invoice text, p_eligible_paise integer, p_eligible boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_cap integer; v_dealer public.rewards_participants; v_request public.rewards_requests;
  v_points bigint; v_held_points bigint; v_committed bigint;
BEGIN
  UPDATE public.rewards_campaigns SET write_version = write_version + 1
  WHERE id = p_campaign RETURNING cap_paise INTO v_cap;
  SELECT * INTO v_dealer FROM public.rewards_participants
  WHERE campaign_id = p_campaign AND user_id = auth.uid() AND role = 'dealer';
  IF v_dealer.id IS NULL THEN RAISE EXCEPTION 'An enrolled dealer must prepare a redemption.'; END IF;
  IF p_eligible IS DISTINCT FROM true OR p_eligible_paise IS NULL OR p_eligible_paise < 120000 THEN
    RAISE EXCEPTION 'Confirm that the invoice has at least ₹1,200 in eligible products.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rewards_participants WHERE campaign_id = p_campaign AND id = p_farmer AND role = 'farmer') THEN
    RAISE EXCEPTION 'Use the farmer code for this campaign.';
  END IF;
  SELECT * INTO v_request FROM public.rewards_requests WHERE campaign_id = p_campaign AND dealer_id = v_dealer.id
    AND lower(invoice_reference) = lower(trim(p_invoice));
  IF FOUND THEN
    IF v_request.farmer_id = p_farmer AND v_request.eligible_paise = p_eligible_paise THEN RETURN v_request.id; END IF;
    RAISE EXCEPTION 'This invoice reference already belongs to a different redemption.';
  END IF;
  SELECT COALESCE(sum(points), 0) INTO v_points FROM public.rewards_points WHERE campaign_id = p_campaign AND farmer_id = p_farmer;
  SELECT count(*) * 200 INTO v_held_points FROM public.rewards_redemptions
  WHERE campaign_id = p_campaign AND farmer_id = p_farmer AND status = 'pending';
  IF v_points - v_held_points < 200 THEN RAISE EXCEPTION 'The farmer needs 200 available points.'; END IF;
  SELECT COALESCE(sum(discount_paise), 0) INTO v_committed FROM public.rewards_redemptions
  WHERE campaign_id = p_campaign AND status IN ('pending', 'confirmed', 'settled');
  IF v_committed + 20000 > v_cap THEN RAISE EXCEPTION 'This campaign has reached its funded redemption limit.'; END IF;
  INSERT INTO public.rewards_requests (campaign_id, farmer_id, dealer_id, dealer_name, invoice_reference, eligible_paise)
  VALUES (p_campaign, p_farmer, v_dealer.id, v_dealer.display_name, trim(p_invoice), p_eligible_paise)
  RETURNING id INTO v_request.id;
  RETURN v_request.id;
END;
$$;

CREATE FUNCTION public.rewards_resolve(p_request uuid, p_kind text, p_reference text DEFAULT NULL, p_reason text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_campaign uuid; v_redemption public.rewards_redemptions; v_actor uuid;
  v_reference text := nullif(trim(p_reference), ''); v_reason text := nullif(trim(p_reason), '');
BEGIN
  SELECT campaign_id INTO v_campaign FROM public.rewards_requests WHERE id = p_request;
  UPDATE public.rewards_campaigns SET write_version = write_version + 1 WHERE id = v_campaign;
  SELECT * INTO v_redemption FROM public.rewards_redemptions WHERE id = p_request;
  v_actor := public.rewards_actor(v_campaign);
  CASE p_kind
    WHEN 'confirmed' THEN
      IF v_actor IS NULL OR v_actor IS DISTINCT FROM v_redemption.farmer_id THEN
        RAISE EXCEPTION 'Only the farmer can confirm this redemption.';
      END IF;
      IF v_redemption.status IN ('confirmed', 'settled') THEN RETURN v_redemption.status; END IF;
      IF v_redemption.status <> 'pending' THEN RAISE EXCEPTION 'This offer is no longer available.'; END IF;
      INSERT INTO public.rewards_points (campaign_id, farmer_id, dealer_id, request_id, kind, reference)
      VALUES (v_campaign, v_redemption.farmer_id, v_redemption.dealer_id, p_request, 'redeemed', v_redemption.invoice_reference);
    WHEN 'canceled' THEN
      IF (v_actor IS NULL OR v_actor NOT IN (v_redemption.farmer_id, v_redemption.dealer_id))
        AND NOT public.rewards_is_admin(v_campaign) THEN
        RAISE EXCEPTION 'Campaign access is required to cancel this offer.';
      END IF;
      IF v_redemption.status = 'canceled' THEN RETURN 'canceled'; END IF;
      IF v_redemption.status <> 'pending' THEN RAISE EXCEPTION 'Only pending offers can be canceled.'; END IF;
    WHEN 'settled' THEN
      IF NOT public.rewards_is_admin(v_campaign) THEN RAISE EXCEPTION 'Campaign administration access is required.'; END IF;
      IF v_reference IS NULL THEN RAISE EXCEPTION 'Enter the manual dealer payment reference.'; END IF;
      IF v_redemption.status = 'settled' AND v_redemption.settlement_reference = v_reference THEN RETURN 'settled'; END IF;
      IF v_redemption.status <> 'confirmed' THEN RAISE EXCEPTION 'Only confirmed redemptions can be settled.'; END IF;
    WHEN 'reversed' THEN
      IF NOT public.rewards_is_admin(v_campaign) THEN RAISE EXCEPTION 'Campaign administration access is required.'; END IF;
      IF v_redemption.status = 'reversed' AND v_redemption.reversal_reason = v_reason
        AND v_redemption.recovery_reference IS NOT DISTINCT FROM v_reference THEN RETURN 'reversed'; END IF;
      IF v_redemption.status NOT IN ('confirmed', 'settled') THEN RAISE EXCEPTION 'Only confirmed or settled redemptions can be reversed.'; END IF;
      IF v_reason IS NULL THEN RAISE EXCEPTION 'Enter the return or reversal reason.'; END IF;
      IF v_redemption.status = 'settled' AND v_reference IS NULL THEN
        RAISE EXCEPTION 'Record recovery of the dealer payment before reversing a settled redemption.';
      END IF;
      INSERT INTO public.rewards_points (campaign_id, farmer_id, dealer_id, request_id, kind, reference)
      VALUES (v_campaign, v_redemption.farmer_id, v_redemption.dealer_id, p_request, 'reversed', v_redemption.invoice_reference);
    ELSE RAISE EXCEPTION 'Choose a valid redemption action.';
  END CASE;
  INSERT INTO public.rewards_request_events (request_id, kind, actor_id, reference, reason)
  VALUES (p_request, p_kind, auth.uid(), v_reference, v_reason);
  RETURN p_kind;
END;
$$;

CREATE FUNCTION public.rewards_summary(p_campaign uuid)
RETURNS TABLE (points_balance bigint, points_on_hold bigint, funding_available bigint, dealer_due bigint, dealer_paid bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid := public.rewards_actor(p_campaign); v_admin boolean := public.rewards_is_admin(p_campaign);
BEGIN
  IF v_actor IS NULL AND NOT v_admin THEN RAISE EXCEPTION 'Campaign access is required.'; END IF;
  RETURN QUERY SELECT
    (SELECT COALESCE(sum(p.points), 0) FROM public.rewards_points p WHERE p.campaign_id = p_campaign AND p.farmer_id = v_actor),
    count(*) FILTER (WHERE r.farmer_id = v_actor AND r.status = 'pending') * 200,
    CASE WHEN v_admin THEN min(c.cap_paise) - COALESCE(sum(r.discount_paise) FILTER (WHERE r.status IN ('pending', 'confirmed', 'settled')), 0) END,
    COALESCE(sum(r.discount_paise) FILTER (WHERE (v_admin OR r.dealer_id = v_actor) AND r.status = 'confirmed'), 0),
    COALESCE(sum(r.discount_paise) FILTER (WHERE (v_admin OR r.dealer_id = v_actor) AND r.status = 'settled'), 0)
  FROM public.rewards_campaigns c LEFT JOIN public.rewards_redemptions r ON r.campaign_id = c.id
  WHERE c.id = p_campaign;
END;
$$;

REVOKE ALL ON FUNCTION public.rewards_keep_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rewards_is_owner(uuid), public.rewards_actor(uuid), public.rewards_is_admin(uuid),
  public.rewards_create_campaign(uuid, text, text, text, integer), public.rewards_enroll(uuid, text, text, text),
  public.rewards_award(uuid, uuid, text), public.rewards_offer(uuid, uuid, text, integer, boolean),
  public.rewards_resolve(uuid, text, text, text), public.rewards_summary(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rewards_is_owner(uuid), public.rewards_actor(uuid), public.rewards_is_admin(uuid),
  public.rewards_create_campaign(uuid, text, text, text, integer), public.rewards_enroll(uuid, text, text, text),
  public.rewards_award(uuid, uuid, text), public.rewards_offer(uuid, uuid, text, integer, boolean),
  public.rewards_resolve(uuid, text, text, text), public.rewards_summary(uuid) TO authenticated;
