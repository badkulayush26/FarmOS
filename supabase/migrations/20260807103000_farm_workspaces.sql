-- Organizations remain the isolation boundary for separately managed farms.
CREATE FUNCTION public.create_farm_workspace(p_name text, p_season_type public.season_type)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  v_org uuid;
BEGIN
  IF NOT public.release_feature_enabled('workspaces') THEN
    RAISE EXCEPTION 'Farm workspaces are unavailable.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(btrim(p_name)), 0) NOT BETWEEN 1 AND 120 OR p_season_type IS NULL THEN
    RAISE EXCEPTION 'Enter a farm name and choose a season.';
  END IF;

  SELECT result.organization_id INTO v_org
  FROM public.create_organization(btrim(p_name), btrim(p_name), p_season_type => p_season_type) AS result;
  RETURN v_org;
END;
$$;

CREATE FUNCTION public.plan_field_work_batch(
  p_org uuid, p_season uuid, p_title text, p_type public.activity_type,
  p_work_date date, p_notes text, p_entries jsonb
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_entry record;
  v_farm uuid;
  v_user uuid := auth.uid();
  v_title text := btrim(p_title);
  v_notes text := nullif(btrim(p_notes), '');
BEGIN
  IF NOT public.release_feature_enabled('workspaces')
    OR NOT public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor']::public.member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow bulk work planning.' USING ERRCODE = '42501';
  END IF;
  IF coalesce(length(v_title), 0) NOT BETWEEN 1 AND 120 OR length(v_notes) > 2000 OR p_type IS NULL
    OR p_work_date IS NULL OR p_work_date NOT BETWEEN DATE '0001-01-01' AND DATE '9999-12-31' THEN
    RAISE EXCEPTION 'Enter a title, work type and valid planned date.';
  END IF;
  IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Choose between 1 and 100 fields.';
  END IF;
  IF jsonb_array_length(p_entries) NOT BETWEEN 1 AND 100 OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_entries) AS r(activity_id uuid, field_id uuid)
    WHERE activity_id IS NULL OR field_id IS NULL
  ) OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_entries) AS r(activity_id uuid, field_id uuid)
    HAVING count(DISTINCT activity_id) <> count(*) OR count(DISTINCT field_id) <> count(*)
  ) THEN
    RAISE EXCEPTION 'Choose between 1 and 100 different fields.';
  END IF;
  IF p_season IS NOT NULL THEN
    PERFORM 1 FROM public.seasons WHERE id = p_season AND organization_id = p_org FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Season not found in this farm.';
    END IF;
  END IF;

  -- A stable order for inserts and row locks keeps overlapping batches consistent.
  FOR v_entry IN
    SELECT * FROM jsonb_to_recordset(p_entries) AS r(activity_id uuid, field_id uuid) ORDER BY activity_id
  LOOP
    SELECT f.farm_id INTO v_farm FROM public.fields f
    JOIN public.farms farm ON farm.id = f.farm_id AND farm.organization_id = p_org
    WHERE f.id = v_entry.field_id AND f.organization_id = p_org
    FOR SHARE OF f, farm;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A selected field is unavailable in this farm.';
    END IF;

    INSERT INTO public.activities (
      id, organization_id, farm_id, field_id, season_id, title, activity_type, planned_for, notes, created_by
    ) VALUES (
      v_entry.activity_id, p_org, v_farm, v_entry.field_id, p_season, v_title, p_type, p_work_date, v_notes, v_user
    ) ON CONFLICT (id) DO NOTHING;
    IF NOT FOUND AND NOT EXISTS (
      SELECT 1 FROM public.activities a WHERE a.id = v_entry.activity_id
        AND (a.organization_id, a.farm_id, a.field_id, a.season_id, a.title, a.activity_type,
             a.planned_for, a.notes, a.created_by)
          IS NOT DISTINCT FROM
            (p_org, v_farm, v_entry.field_id, p_season, v_title, p_type, p_work_date, v_notes, v_user)
    ) THEN
      RAISE EXCEPTION 'This work request already has different details.';
    END IF;
  END LOOP;
  RETURN jsonb_array_length(p_entries);
END;
$$;

CREATE FUNCTION public.record_attendance_batch(p_org uuid, p_date date, p_entries jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_entry record;
BEGIN
  IF NOT public.release_feature_enabled('workspaces')
    OR NOT public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor']::public.member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow bulk attendance changes.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_entries) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Choose attendance for between 1 and 100 workers.';
  END IF;
  IF jsonb_array_length(p_entries) NOT BETWEEN 1 AND 100 OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_entries) AS r(worker_id uuid, status public.attendance_status)
    WHERE worker_id IS NULL OR status IS NULL
  ) OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_entries) AS r(worker_id uuid, status public.attendance_status)
    HAVING count(DISTINCT worker_id) <> count(*)
  ) THEN
    RAISE EXCEPTION 'Choose attendance for between 1 and 100 different workers.';
  END IF;

  -- Same worker lock as single attendance and payroll. A consistent order
  -- serializes overlapping batches without reversing worker locks.
  FOR v_entry IN
    SELECT * FROM jsonb_to_recordset(p_entries) AS r(worker_id uuid, status public.attendance_status)
    ORDER BY worker_id
  LOOP
    PERFORM 1 FROM public.workers WHERE id = v_entry.worker_id AND organization_id = p_org
      AND is_active FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A selected worker is inactive or unavailable in this farm.';
    END IF;
    PERFORM public.record_worker_attendance(p_org, v_entry.worker_id, p_date, v_entry.status);
  END LOOP;
  RETURN jsonb_array_length(p_entries);
END;
$$;

-- An approval signs off on the activity revision that the reviewer saw.
-- Activity edits invalidate the current approval and leave a history entry.
ALTER TABLE public.activities ADD UNIQUE (organization_id, id);

CREATE TABLE public.activity_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL,
  activity_updated_at timestamptz NOT NULL,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz NOT NULL DEFAULT now(),
  notes text CHECK (length(notes) <= 2000),
  UNIQUE (activity_id, activity_updated_at),
  FOREIGN KEY (organization_id, activity_id) REFERENCES public.activities(organization_id, id) ON DELETE CASCADE
);

ALTER TABLE public.activity_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activity_approvals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.activity_approvals TO authenticated;
CREATE POLICY activity_approvals_select ON public.activity_approvals FOR SELECT TO authenticated
  USING (public.release_feature_enabled('workspaces')
    AND public.auth_has_role(organization_id, ARRAY['owner', 'manager', 'supervisor']::public.member_role[]));
CREATE TRIGGER activity_approvals_audit AFTER INSERT OR DELETE ON public.activity_approvals
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE FUNCTION public.approve_completed_activity(
  p_org uuid, p_activity uuid, p_updated_at timestamptz, p_notes text
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_activity public.activities%ROWTYPE;
  v_notes text := nullif(btrim(p_notes), '');
BEGIN
  IF NOT public.release_feature_enabled('workspaces')
    OR NOT public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor']::public.member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow work approvals.' USING ERRCODE = '42501';
  END IF;
  IF length(v_notes) > 2000 THEN
    RAISE EXCEPTION 'Approval notes cannot exceed 2,000 characters.';
  END IF;

  SELECT * INTO v_activity FROM public.activities WHERE id = p_activity AND organization_id = p_org
    FOR NO KEY UPDATE;
  IF NOT FOUND OR v_activity.status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed work from this farm can be approved.';
  END IF;
  IF p_updated_at IS DISTINCT FROM v_activity.updated_at THEN
    RAISE EXCEPTION 'This work changed. Refresh and review it again before approving.';
  END IF;

  INSERT INTO public.activity_approvals (organization_id, activity_id, activity_updated_at, approved_by, notes)
  VALUES (p_org, p_activity, p_updated_at, auth.uid(), v_notes)
  ON CONFLICT (activity_id, activity_updated_at) DO NOTHING;
END;
$$;

CREATE INDEX activities_completed_review_idx ON public.activities (organization_id, completed_at DESC NULLS LAST, id)
  WHERE status = 'completed';

CREATE FUNCTION public.workspace_review_queue(p_org uuid, p_approved boolean, p_offset integer)
RETURNS TABLE (
  id uuid, title text, activity_type public.activity_type, notes text, field_name text,
  completed_at timestamptz, updated_at timestamptz, approved_at timestamptz,
  approver_name text, approval_notes text
)
LANGUAGE sql SECURITY INVOKER STABLE SET search_path = '' AS $$
  SELECT a.id, a.title, a.activity_type, a.notes, f.name,
    a.completed_at, a.updated_at, approval.approved_at, reviewer.full_name, approval.notes
  FROM public.activities a
  LEFT JOIN public.fields f ON f.id = a.field_id AND f.organization_id = a.organization_id
  LEFT JOIN public.activity_approvals approval ON approval.activity_id = a.id
    AND approval.organization_id = a.organization_id AND approval.activity_updated_at = a.updated_at
  LEFT JOIN public.profiles reviewer ON reviewer.id = approval.approved_by
  WHERE a.organization_id = p_org AND a.status = 'completed'
    AND public.release_feature_enabled('workspaces')
    AND public.auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor']::public.member_role[])
    AND (approval.id IS NOT NULL) = p_approved
  ORDER BY a.completed_at DESC NULLS LAST, a.id
  LIMIT 21 OFFSET greatest(p_offset, 0);
$$;

REVOKE ALL ON FUNCTION public.create_farm_workspace(text, public.season_type),
  public.plan_field_work_batch(uuid, uuid, text, public.activity_type, date, text, jsonb),
  public.record_attendance_batch(uuid, date, jsonb),
  public.approve_completed_activity(uuid, uuid, timestamptz, text),
  public.workspace_review_queue(uuid, boolean, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_farm_workspace(text, public.season_type),
  public.plan_field_work_batch(uuid, uuid, text, public.activity_type, date, text, jsonb),
  public.record_attendance_batch(uuid, date, jsonb),
  public.approve_completed_activity(uuid, uuid, timestamptz, text),
  public.workspace_review_queue(uuid, boolean, integer) TO authenticated;
