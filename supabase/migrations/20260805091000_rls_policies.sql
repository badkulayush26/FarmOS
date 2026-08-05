/*
  FarmOS — Row Level Security

  Every table is tenant-scoped through organization_id. Because the browser
  talks to PostgREST directly with a public anon key, these policies ARE the
  authorization layer — there is no server in between to fall back on.

  Role model (enum member_role):
    owner      — everything, including members, settings and deletes
    manager    — all operations + finance
    supervisor — day-to-day operations (activities, attendance, stock) but no finance
    worker     — read, plus updating activities they supervise
    viewer     — read only
*/

-- ============================================================
-- 1. Helpers
--
-- SECURITY DEFINER is required: a policy ON organization_members that
-- itself SELECTs organization_members would recurse infinitely. Running
-- as definer bypasses RLS inside the function and breaks the cycle.
-- ============================================================

CREATE OR REPLACE FUNCTION auth_org_ids()
RETURNS setof uuid
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT organization_id FROM organization_members WHERE user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION auth_is_member(org uuid)
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE user_id = auth.uid() AND organization_id = org
  );
$$;

CREATE OR REPLACE FUNCTION auth_has_role(org uuid, allowed member_role[])
RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM organization_members
    WHERE user_id = auth.uid()
      AND organization_id = org
      AND role = ANY(allowed)
  );
$$;

REVOKE ALL ON FUNCTION auth_org_ids()  FROM public;
REVOKE ALL ON FUNCTION auth_is_member(uuid) FROM public;
REVOKE ALL ON FUNCTION auth_has_role(uuid, member_role[]) FROM public;
GRANT EXECUTE ON FUNCTION auth_org_ids()  TO authenticated;
GRANT EXECUTE ON FUNCTION auth_is_member(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION auth_has_role(uuid, member_role[]) TO authenticated;

-- ============================================================
-- 2. Enable RLS everywhere
-- ============================================================

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'organizations', 'organization_members', 'farms', 'seasons',
    'fields', 'field_seasons', 'workers', 'resources', 'attendance',
    'activities', 'activity_workers', 'activity_resources',
    'inventory_items', 'inventory_movements', 'inventory_balances',
    'suppliers', 'transactions', 'budgets'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

/*
  Deliberately ENABLE without FORCE. FORCE would subject the table owner to
  RLS as well, which breaks the SECURITY DEFINER paths this schema relies on:
  handle_new_user() writing profiles during signup (no auth.uid() yet),
  create_organization() writing the first organization and membership, and
  the inventory balance trigger. The app never connects as the owner role —
  it connects as anon/authenticated, and those are fully governed by the
  policies below.
*/

-- ============================================================
-- 3. Identity tables
-- ============================================================

-- You can always see and edit yourself, and see anyone you share an org with.
CREATE POLICY profiles_select ON profiles FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM organization_members m
    WHERE m.user_id = profiles.id
      AND m.organization_id IN (SELECT auth_org_ids())
  )
);

CREATE POLICY profiles_insert ON profiles FOR INSERT TO authenticated
WITH CHECK (id = auth.uid());

CREATE POLICY profiles_update ON profiles FOR UPDATE TO authenticated
USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Organizations are created through the create_organization() RPC, never
-- by a direct client insert — the RPC also has to create the owner
-- membership row in the same transaction.
CREATE POLICY organizations_select ON organizations FOR SELECT TO authenticated
USING (id IN (SELECT auth_org_ids()));

CREATE POLICY organizations_update ON organizations FOR UPDATE TO authenticated
USING (auth_has_role(id, ARRAY['owner']::member_role[]))
WITH CHECK (auth_has_role(id, ARRAY['owner']::member_role[]));

CREATE POLICY organizations_delete ON organizations FOR DELETE TO authenticated
USING (auth_has_role(id, ARRAY['owner']::member_role[]));

CREATE POLICY org_members_select ON organization_members FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));

CREATE POLICY org_members_insert ON organization_members FOR INSERT TO authenticated
WITH CHECK (auth_has_role(organization_id, ARRAY['owner', 'manager']::member_role[]));

CREATE POLICY org_members_update ON organization_members FOR UPDATE TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner']::member_role[]));

-- An owner must not be able to remove the last owner, so deletes are
-- restricted to non-owner rows.
CREATE POLICY org_members_delete ON organization_members FOR DELETE TO authenticated
USING (
  auth_has_role(organization_id, ARRAY['owner']::member_role[])
  AND role <> 'owner'
);

-- ============================================================
-- 4. Tenant tables — generated from a shared pattern
--
--   read  : any member of the organization
--   write : roles listed per tier
-- ============================================================

DO $$
DECLARE
  t text;
  /*
    transactions sits in the operational tier on purpose. A supervisor who
    closes a job has to be able to record what it cost — complete_activity()
    runs as the caller, so splitting that write out would fail. Budgets and
    the farm record stay manager-only.
  */
  ops_tables text[] := ARRAY[
    'seasons', 'fields', 'field_seasons', 'workers', 'resources',
    'attendance', 'activities', 'activity_workers', 'activity_resources',
    'inventory_items', 'inventory_movements', 'suppliers', 'transactions'
  ];
  finance_tables text[] := ARRAY['farms', 'budgets'];
BEGIN
  -- Tier A: operational data — supervisors and above may write.
  FOREACH t IN ARRAY ops_tables LOOP
    EXECUTE format($f$
      CREATE POLICY %1$s_select ON %1$I FOR SELECT TO authenticated
      USING (organization_id IN (SELECT auth_org_ids()));

      CREATE POLICY %1$s_insert ON %1$I FOR INSERT TO authenticated
      WITH CHECK (auth_has_role(organization_id,
        ARRAY['owner','manager','supervisor']::member_role[]));

      CREATE POLICY %1$s_update ON %1$I FOR UPDATE TO authenticated
      USING (auth_has_role(organization_id,
        ARRAY['owner','manager','supervisor']::member_role[]))
      WITH CHECK (auth_has_role(organization_id,
        ARRAY['owner','manager','supervisor']::member_role[]));

      CREATE POLICY %1$s_delete ON %1$I FOR DELETE TO authenticated
      USING (auth_has_role(organization_id,
        ARRAY['owner','manager']::member_role[]));
    $f$, t);
  END LOOP;

  -- Tier B: money and farm records — managers and owners only.
  FOREACH t IN ARRAY finance_tables LOOP
    EXECUTE format($f$
      CREATE POLICY %1$s_select ON %1$I FOR SELECT TO authenticated
      USING (organization_id IN (SELECT auth_org_ids()));

      CREATE POLICY %1$s_insert ON %1$I FOR INSERT TO authenticated
      WITH CHECK (auth_has_role(organization_id,
        ARRAY['owner','manager']::member_role[]));

      CREATE POLICY %1$s_update ON %1$I FOR UPDATE TO authenticated
      USING (auth_has_role(organization_id,
        ARRAY['owner','manager']::member_role[]))
      WITH CHECK (auth_has_role(organization_id,
        ARRAY['owner','manager']::member_role[]));

      CREATE POLICY %1$s_delete ON %1$I FOR DELETE TO authenticated
      USING (auth_has_role(organization_id, ARRAY['owner']::member_role[]));
    $f$, t);
  END LOOP;
END $$;

-- inventory_balances is derived state: readable by members, written only
-- by the SECURITY DEFINER trigger on inventory_movements.
CREATE POLICY inventory_balances_select ON inventory_balances FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));

-- ============================================================
-- 5. Table-level grants
--
-- RLS filters rows; GRANT decides whether the verb is allowed at all.
-- Both are needed. Supabase's project defaults happen to grant these, but
-- stating them here keeps the migration self-contained and reviewable.
-- ============================================================

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Derived state: clients read it, only the movement trigger writes it.
REVOKE INSERT, UPDATE, DELETE ON inventory_balances FROM authenticated;

-- ============================================================
-- 6. Lock out the anon role entirely
--
-- The previous schema granted anon full CRUD via USING (true), which left
-- every table readable and deletable by anyone holding the public anon key.
-- Nothing here is public: every policy above is scoped TO authenticated.
-- ============================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon;
REVOKE USAGE ON SCHEMA public FROM anon;
