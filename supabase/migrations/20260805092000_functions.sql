/*
  FarmOS — triggers and RPCs

  Anything that must be atomic across several tables lives here rather than
  in the browser. A client doing three sequential supabase.from() calls has
  no transaction: a dropped connection halfway through leaves stock or books
  wrong. These functions run as one statement.
*/

-- ============================================================
-- 1. New signup -> profile row
-- ============================================================

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    NEW.raw_user_meta_data ->> 'phone'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- 2. Onboarding — create org + owner membership + farm + season
--
-- SECURITY DEFINER because a brand new user belongs to no organization
-- yet, so no RLS policy can admit their first insert. The function pins
-- ownership to auth.uid(), so a caller cannot create an org for someone else.
-- ============================================================

CREATE OR REPLACE FUNCTION create_organization(
  p_org_name    text,
  p_farm_name   text,
  p_village     text DEFAULT NULL,
  p_district    text DEFAULT NULL,
  p_state       text DEFAULT NULL,
  p_total_acres numeric DEFAULT 0,
  p_season_name text DEFAULT NULL,
  p_season_type season_type DEFAULT 'kharif'
)
RETURNS TABLE (organization_id uuid, farm_id uuid, season_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_org     uuid;
  v_farm    uuid;
  v_season  uuid;
  v_slug    text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF coalesce(trim(p_org_name), '') = '' OR coalesce(trim(p_farm_name), '') = '' THEN
    RAISE EXCEPTION 'Organisation and farm name are required';
  END IF;

  -- Slug must be unique across all tenants; suffix until it is.
  v_slug := regexp_replace(lower(trim(p_org_name)), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from v_slug);
  IF v_slug = '' THEN v_slug := 'farm'; END IF;
  IF EXISTS (SELECT 1 FROM organizations WHERE slug = v_slug) THEN
    v_slug := v_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  END IF;

  INSERT INTO organizations (name, slug, created_by)
  VALUES (trim(p_org_name), v_slug, v_uid)
  RETURNING id INTO v_org;

  INSERT INTO organization_members (organization_id, user_id, role)
  VALUES (v_org, v_uid, 'owner');

  INSERT INTO farms (organization_id, name, village, district, state, total_acres)
  VALUES (v_org, trim(p_farm_name), p_village, p_district, p_state, COALESCE(p_total_acres, 0))
  RETURNING id INTO v_farm;

  INSERT INTO seasons (organization_id, name, season_type, start_date, is_active)
  VALUES (
    v_org,
    COALESCE(NULLIF(trim(p_season_name), ''),
             initcap(p_season_type::text) || ' ' || to_char(CURRENT_DATE, 'YYYY')),
    p_season_type,
    CURRENT_DATE,
    true
  )
  RETURNING id INTO v_season;

  RETURN QUERY SELECT v_org, v_farm, v_season;
END; $$;

REVOKE ALL ON FUNCTION create_organization(text, text, text, text, text, numeric, text, season_type) FROM public;
GRANT EXECUTE ON FUNCTION create_organization(text, text, text, text, text, numeric, text, season_type) TO authenticated;

-- ============================================================
-- 3. Add an existing user to the org by email
--
-- Needs DEFINER to look up auth.users, which is never client-readable.
-- Authorisation is checked explicitly against the caller's role.
-- ============================================================

CREATE OR REPLACE FUNCTION add_member_by_email(
  p_org uuid,
  p_email text,
  p_role member_role DEFAULT 'worker'
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
BEGIN
  IF NOT auth_has_role(p_org, ARRAY['owner', 'manager']::member_role[]) THEN
    RAISE EXCEPTION 'Only an owner or manager can add members';
  END IF;

  IF p_role = 'owner' AND NOT auth_has_role(p_org, ARRAY['owner']::member_role[]) THEN
    RAISE EXCEPTION 'Only an owner can grant owner access';
  END IF;

  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_email));

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'No FarmOS account found for %. Ask them to sign up first.', p_email;
  END IF;

  INSERT INTO organization_members (organization_id, user_id, role)
  VALUES (p_org, v_user, p_role)
  ON CONFLICT (organization_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  RETURN v_user;
END; $$;

REVOKE ALL ON FUNCTION add_member_by_email(uuid, text, member_role) FROM public;
GRANT EXECUTE ON FUNCTION add_member_by_email(uuid, text, member_role) TO authenticated;

-- ============================================================
-- 4. Complete an activity — status + stock consumed + cost, atomically
--
-- SECURITY INVOKER on purpose: the caller's own RLS decides whether they
-- may touch these rows, so a worker cannot close someone else's books.
-- ============================================================

CREATE OR REPLACE FUNCTION complete_activity(
  p_activity_id      uuid,
  p_consumed         jsonb   DEFAULT '[]'::jsonb,  -- [{"item_id":uuid,"quantity":number}]
  p_expense_amount   numeric DEFAULT NULL,
  p_expense_category text    DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_act activities%ROWTYPE;
  v_row jsonb;
BEGIN
  SELECT * INTO v_act FROM activities WHERE id = p_activity_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Activity not found';
  END IF;

  UPDATE activities
     SET status = 'completed',
         completed_at = now(),
         started_at = COALESCE(started_at, now())
   WHERE id = p_activity_id;

  -- Stock consumed is recorded as negative ledger entries; the balance
  -- trigger picks them up.
  FOR v_row IN SELECT * FROM jsonb_array_elements(COALESCE(p_consumed, '[]'::jsonb))
  LOOP
    INSERT INTO inventory_movements (
      organization_id, item_id, activity_id, movement_type, quantity, created_by
    ) VALUES (
      v_act.organization_id,
      (v_row ->> 'item_id')::uuid,
      p_activity_id,
      'consumption',
      -abs((v_row ->> 'quantity')::numeric),
      auth.uid()
    );
  END LOOP;

  IF p_expense_amount IS NOT NULL AND p_expense_amount > 0 THEN
    INSERT INTO transactions (
      organization_id, farm_id, field_id, season_id, activity_id,
      kind, category, amount, occurred_on, created_by
    ) VALUES (
      v_act.organization_id, v_act.farm_id, v_act.field_id, v_act.season_id,
      p_activity_id, 'expense', COALESCE(p_expense_category, 'Operations'),
      p_expense_amount, CURRENT_DATE, auth.uid()
    );
  END IF;
END; $$;

REVOKE ALL ON FUNCTION complete_activity(uuid, jsonb, numeric, text) FROM public;
GRANT EXECUTE ON FUNCTION complete_activity(uuid, jsonb, numeric, text) TO authenticated;

-- ============================================================
-- 5. Record a stock purchase — ledger entry + expense together
-- ============================================================

CREATE OR REPLACE FUNCTION record_stock_purchase(
  p_item_id     uuid,
  p_quantity    numeric,
  p_unit_price  numeric DEFAULT NULL,
  p_supplier    text    DEFAULT NULL,
  p_occurred_on date    DEFAULT CURRENT_DATE
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_item inventory_items%ROWTYPE;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  SELECT * INTO v_item FROM inventory_items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item not found';
  END IF;

  INSERT INTO inventory_movements (
    organization_id, item_id, movement_type, quantity, unit_price, notes, created_by
  ) VALUES (
    v_item.organization_id, p_item_id, 'purchase', abs(p_quantity),
    p_unit_price, p_supplier, auth.uid()
  );

  IF p_unit_price IS NOT NULL AND p_unit_price > 0 THEN
    INSERT INTO transactions (
      organization_id, farm_id, kind, category, amount, party, occurred_on, created_by
    ) VALUES (
      v_item.organization_id, v_item.farm_id, 'expense',
      initcap(v_item.category::text), abs(p_quantity) * p_unit_price,
      p_supplier, p_occurred_on, auth.uid()
    );
  END IF;
END; $$;

REVOKE ALL ON FUNCTION record_stock_purchase(uuid, numeric, numeric, text, date) FROM public;
GRANT EXECUTE ON FUNCTION record_stock_purchase(uuid, numeric, numeric, text, date) TO authenticated;

-- ============================================================
-- 6. Starter data for a brand new farm
--
-- A first-time user landing on an empty dashboard has nothing to react to.
-- This seeds the handful of items every Indian smallholding tracks, so the
-- app is usable from minute one and they can edit rather than create.
-- ============================================================

CREATE OR REPLACE FUNCTION seed_starter_data(p_org uuid, p_farm uuid)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF NOT auth_has_role(p_org, ARRAY['owner', 'manager']::member_role[]) THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  INSERT INTO inventory_items (organization_id, farm_id, name, category, unit, reorder_level)
  VALUES
    (p_org, p_farm, 'Urea',           'fertilizer', 'kg',    100),
    (p_org, p_farm, 'DAP',            'fertilizer', 'kg',    100),
    (p_org, p_farm, 'Diesel',         'fuel',       'litre', 50),
    (p_org, p_farm, 'Seed (general)', 'seed',       'kg',    25)
  ON CONFLICT DO NOTHING;

  INSERT INTO resources (organization_id, farm_id, name, category, status)
  VALUES (p_org, p_farm, 'Tractor', 'tractor', 'available')
  ON CONFLICT DO NOTHING;
END; $$;

REVOKE ALL ON FUNCTION seed_starter_data(uuid, uuid) FROM public;
GRANT EXECUTE ON FUNCTION seed_starter_data(uuid, uuid) TO authenticated;
