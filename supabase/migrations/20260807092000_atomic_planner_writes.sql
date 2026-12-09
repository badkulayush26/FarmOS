-- Save the work and its machinery set in one transaction. The activity row
-- serializes edits and completion. Only this scoped RPC lets supervisors remove
-- stale machinery links as part of an edit.
CREATE FUNCTION public.save_activity(
  p_activity_id uuid,
  p_create boolean,
  p_organization_id uuid,
  p_farm_id uuid,
  p_season_id uuid,
  p_title text,
  p_activity_type public.activity_type,
  p_priority public.priority_level,
  p_field_id uuid,
  p_supervisor_worker_id uuid,
  p_planned_for date,
  p_start_time time,
  p_end_time time,
  p_notes text,
  p_resource_ids uuid[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid := p_activity_id;
  v_user uuid := auth.uid();
  v_resources uuid[] := array_remove(p_resource_ids, NULL);
BEGIN
  IF NOT public.auth_has_role(p_organization_id, ARRAY['owner', 'manager', 'supervisor']::public.member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow this change.' USING ERRCODE = '42501';
  END IF;

  IF p_create THEN
    v_id := coalesce(v_id, gen_random_uuid());
    IF EXISTS (SELECT 1 FROM public.activities
      WHERE id = v_id AND organization_id = p_organization_id AND created_by = v_user) THEN
      RETURN v_id;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.farms WHERE id = p_farm_id AND organization_id = p_organization_id) THEN
      RAISE EXCEPTION 'Farm not found.';
    END IF;
    IF p_season_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.seasons WHERE id = p_season_id AND organization_id = p_organization_id
    ) THEN
      RAISE EXCEPTION 'Season not found.';
    END IF;
  ELSE
    PERFORM 1 FROM public.activities WHERE id = v_id AND organization_id = p_organization_id FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Activity not found.';
    END IF;
  END IF;

  IF coalesce(btrim(p_title), '') = '' THEN
    RAISE EXCEPTION 'Title is required.';
  END IF;
  IF p_field_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.fields WHERE id = p_field_id AND organization_id = p_organization_id
  ) THEN
    RAISE EXCEPTION 'Field not found.';
  END IF;
  IF p_supervisor_worker_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.workers WHERE id = p_supervisor_worker_id AND organization_id = p_organization_id
  ) THEN
    RAISE EXCEPTION 'Supervisor not found.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_resources) AS requested(id)
    LEFT JOIN public.resources r ON r.id = requested.id AND r.organization_id = p_organization_id
    WHERE r.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A selected machine is unavailable.';
  END IF;

  IF p_create THEN
    INSERT INTO public.activities (
      id, organization_id, farm_id, season_id, title, activity_type, priority,
      field_id, supervisor_worker_id, planned_for, start_time, end_time, notes, created_by
    ) VALUES (
      v_id, p_organization_id, p_farm_id, p_season_id, btrim(p_title), p_activity_type, p_priority,
      p_field_id, p_supervisor_worker_id, p_planned_for, p_start_time, p_end_time, p_notes, v_user
    ) ON CONFLICT (id) DO NOTHING;

    IF NOT FOUND THEN
      IF EXISTS (SELECT 1 FROM public.activities
        WHERE id = v_id AND organization_id = p_organization_id AND created_by = v_user) THEN
        RETURN v_id;
      END IF;
      RAISE EXCEPTION 'Activity could not be created.';
    END IF;
  ELSE
    UPDATE public.activities
       SET title = btrim(p_title), activity_type = p_activity_type, priority = p_priority,
           field_id = p_field_id, supervisor_worker_id = p_supervisor_worker_id,
           planned_for = p_planned_for, start_time = p_start_time, end_time = p_end_time, notes = p_notes
     WHERE id = v_id
       AND (title, activity_type, priority, field_id, supervisor_worker_id, planned_for, start_time, end_time, notes)
           IS DISTINCT FROM (btrim(p_title), p_activity_type, p_priority, p_field_id, p_supervisor_worker_id,
                             p_planned_for, p_start_time, p_end_time, p_notes);
  END IF;

  -- NULL keeps the set. An empty array clears it. Existing links retain hours_used.
  IF v_resources IS NOT NULL THEN
    DELETE FROM public.activity_resources
     WHERE activity_id = v_id AND resource_id <> ALL(v_resources);

    INSERT INTO public.activity_resources (activity_id, resource_id, organization_id)
    SELECT v_id, requested.id, p_organization_id FROM unnest(v_resources) AS requested(id)
    ON CONFLICT (activity_id, resource_id) DO NOTHING;
  END IF;

  RETURN v_id;
END; $$;

REVOKE ALL ON FUNCTION public.save_activity(uuid, boolean, uuid, uuid, uuid, text, public.activity_type,
  public.priority_level, uuid, uuid, date, time, time, text, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_activity(uuid, boolean, uuid, uuid, uuid, text, public.activity_type,
  public.priority_level, uuid, uuid, date, time, time, text, uuid[]) TO authenticated;

-- Authenticated clients may update ordinary statuses directly. The timestamp
-- that admits a transition into completed is written through complete_activity.
REVOKE INSERT, UPDATE ON public.activities FROM authenticated;
GRANT INSERT (
  id, organization_id, farm_id, field_id, season_id, title, activity_type, status, priority, planned_for,
  start_time, end_time, started_at, supervisor_worker_id, notes, created_by, created_at, updated_at,
  checklist, template_id, latitude, longitude, location_accuracy
) ON public.activities TO authenticated;
GRANT UPDATE (
  id, organization_id, farm_id, field_id, season_id, title, activity_type, status, priority, planned_for,
  start_time, end_time, started_at, supervisor_worker_id, notes, created_by, created_at, updated_at,
  checklist, template_id, latitude, longitude, location_accuracy
) ON public.activities TO authenticated;

CREATE FUNCTION public.guard_activity_completion()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'completed' THEN
    IF NEW.status <> 'completed' OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
      RAISE EXCEPTION 'Completed work cannot be reopened or have its completion time changed.';
    END IF;
  ELSIF NEW.status = 'completed' AND NEW.completed_at IS NULL THEN
    RAISE EXCEPTION 'Use the completion action to complete this work.';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER activities_guard_completion
  BEFORE INSERT OR UPDATE OF status, completed_at ON public.activities
  FOR EACH ROW EXECUTE FUNCTION public.guard_activity_completion();

REVOKE ALL ON FUNCTION public.guard_activity_completion() FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.complete_activity(
  p_activity_id uuid,
  p_consumed jsonb DEFAULT '[]'::jsonb,
  p_expense_amount numeric DEFAULT NULL,
  p_expense_category text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_act public.activities%ROWTYPE;
  v_consumed jsonb := coalesce(p_consumed, '[]'::jsonb);
BEGIN
  SELECT * INTO v_act FROM public.activities
   WHERE id = p_activity_id
     AND public.auth_has_role(organization_id, ARRAY['owner', 'manager', 'supervisor']::public.member_role[])
   FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Activity not found.';
  END IF;

  IF v_act.status = 'completed' THEN
    RETURN;
  END IF;
  -- A status-only edit in earlier versions could reopen accounted work.
  IF v_act.completed_at IS NOT NULL THEN
    UPDATE public.activities SET status = 'completed' WHERE id = v_act.id;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_consumed) AS c(item_id uuid, quantity numeric)
    LEFT JOIN public.inventory_items i ON i.id = c.item_id AND i.organization_id = v_act.organization_id
    WHERE i.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A consumed stock item is unavailable.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_consumed) AS c(item_id uuid, quantity numeric)
    WHERE c.quantity IS NULL OR c.quantity = 'NaN'::numeric OR round(c.quantity, 2) = 0
  ) THEN
    RAISE EXCEPTION 'Each consumed quantity must be nonzero.';
  END IF;
  IF p_expense_amount = 'NaN'::numeric THEN
    RAISE EXCEPTION 'Expense amount must be a number.';
  END IF;

  -- Order the balance updates the same way for jobs that consume the same items.
  INSERT INTO public.inventory_movements (
    organization_id, item_id, activity_id, movement_type, quantity, created_by
  )
  SELECT v_act.organization_id, c.item_id, v_act.id, 'consumption', -abs(c.quantity), auth.uid()
  FROM jsonb_to_recordset(v_consumed) AS c(item_id uuid, quantity numeric)
  ORDER BY c.item_id;

  IF p_expense_amount > 0 THEN
    INSERT INTO public.transactions (
      organization_id, farm_id, field_id, season_id, activity_id,
      kind, category, amount, occurred_on, created_by
    ) VALUES (
      v_act.organization_id, v_act.farm_id, v_act.field_id, v_act.season_id,
      v_act.id, 'expense', coalesce(p_expense_category, 'Operations'),
      p_expense_amount, (now() AT TIME ZONE 'Asia/Kolkata')::date, auth.uid()
    );
  END IF;

  UPDATE public.activities
     SET status = 'completed', completed_at = now(), started_at = coalesce(started_at, now())
   WHERE id = v_act.id;
END; $$;

REVOKE ALL ON FUNCTION public.complete_activity(uuid, jsonb, numeric, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_activity(uuid, jsonb, numeric, text) TO authenticated;
