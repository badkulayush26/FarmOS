DROP POLICY org_members_insert ON organization_members;
CREATE POLICY org_members_insert ON organization_members FOR INSERT TO authenticated
WITH CHECK (
  auth_has_role(organization_id, ARRAY['owner']::member_role[])
  OR (role <> 'owner' AND auth_has_role(organization_id, ARRAY['manager']::member_role[]))
);

DROP POLICY org_members_update ON organization_members;
CREATE POLICY org_members_update ON organization_members FOR UPDATE TO authenticated
USING (role <> 'owner' AND auth_has_role(organization_id, ARRAY['owner']::member_role[]))
WITH CHECK (auth_has_role(organization_id, ARRAY['owner']::member_role[]));

REVOKE UPDATE ON organization_members FROM authenticated;
GRANT UPDATE (role) ON organization_members TO authenticated;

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
    RAISE EXCEPTION 'Only an owner or manager can add members' USING ERRCODE = '42501';
  END IF;

  IF p_role = 'owner' AND NOT auth_has_role(p_org, ARRAY['owner']::member_role[]) THEN
    RAISE EXCEPTION 'Only an owner can grant owner access' USING ERRCODE = '42501';
  END IF;

  SELECT id INTO v_user FROM auth.users WHERE lower(email) = lower(trim(p_email));
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'No FarmOS account found for %. Ask them to sign up first.', p_email;
  END IF;

  INSERT INTO organization_members (organization_id, user_id, role)
  VALUES (p_org, v_user, p_role)
  ON CONFLICT (organization_id, user_id) DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This account is already a farm member. An owner can edit member roles in Settings.';
  END IF;
  RETURN v_user;
END; $$;
