\set ON_ERROR_STOP on
\echo '--- Planner saves and completion are atomic and safe to retry ---'

BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('03000000-0000-0000-0000-000000000001', 'planner-supervisor@example.test'),
  ('03000000-0000-0000-0000-000000000002', 'planner-viewer@example.test');

INSERT INTO organizations (id, name, slug) VALUES
  ('03000000-0000-0000-0000-000000000010', 'Planner test farm', 'planner-test-farm'),
  ('03000000-0000-0000-0000-000000000011', 'Other planner farm', 'other-planner-farm');

INSERT INTO organization_members (organization_id, user_id, role) VALUES
  ('03000000-0000-0000-0000-000000000010', '03000000-0000-0000-0000-000000000001', 'supervisor'),
  ('03000000-0000-0000-0000-000000000010', '03000000-0000-0000-0000-000000000002', 'viewer');

INSERT INTO farms (id, organization_id, name) VALUES
  ('03000000-0000-0000-0000-000000000020', '03000000-0000-0000-0000-000000000010', 'Planner test farm'),
  ('03000000-0000-0000-0000-000000000021', '03000000-0000-0000-0000-000000000011', 'Other planner farm');

INSERT INTO seasons (id, organization_id, name, season_type, start_date) VALUES
  ('03000000-0000-0000-0000-000000000022', '03000000-0000-0000-0000-000000000010', 'Planner season', 'kharif', CURRENT_DATE);

INSERT INTO resources (id, organization_id, name) VALUES
  ('03000000-0000-0000-0000-000000000031', '03000000-0000-0000-0000-000000000010', 'Tractor'),
  ('03000000-0000-0000-0000-000000000032', '03000000-0000-0000-0000-000000000010', 'Sprayer'),
  ('03000000-0000-0000-0000-000000000033', '03000000-0000-0000-0000-000000000011', 'Other farm machinery'),
  ('03000000-0000-0000-0000-000000000034', '03000000-0000-0000-0000-000000000010', 'Blocked machinery');

INSERT INTO inventory_items (id, organization_id, name) VALUES
  ('03000000-0000-0000-0000-000000000041', '03000000-0000-0000-0000-000000000010', 'Planner stock'),
  ('03000000-0000-0000-0000-000000000042', '03000000-0000-0000-0000-000000000011', 'Other farm stock');

-- These rows represent activities from before the completion guard existed.
ALTER TABLE activities DISABLE TRIGGER activities_guard_completion;
INSERT INTO activities (id, organization_id, farm_id, title, status, completed_at) VALUES
  ('03000000-0000-0000-0000-000000000052', '03000000-0000-0000-0000-000000000010',
   '03000000-0000-0000-0000-000000000020', 'Legacy completed', 'completed', NULL),
  ('03000000-0000-0000-0000-000000000053', '03000000-0000-0000-0000-000000000010',
   '03000000-0000-0000-0000-000000000020', 'Legacy reopened', 'in_progress', '2026-07-01 10:00:00+00'),
  ('03000000-0000-0000-0000-000000000055', '03000000-0000-0000-0000-000000000011',
   '03000000-0000-0000-0000-000000000021', 'Other farm work', 'planned', NULL);
ALTER TABLE activities ENABLE TRIGGER activities_guard_completion;

ALTER TABLE activity_resources ADD CONSTRAINT planner_test_link_failure
  CHECK (resource_id <> '03000000-0000-0000-0000-000000000034');

SET LOCAL request.jwt.claim.sub = '03000000-0000-0000-0000-000000000001';
SET LOCAL ROLE authenticated;

DO $$
DECLARE
  v_org uuid := '03000000-0000-0000-0000-000000000010';
  v_farm uuid := '03000000-0000-0000-0000-000000000020';
  v_season uuid := '03000000-0000-0000-0000-000000000022';
  v_tractor uuid := '03000000-0000-0000-0000-000000000031';
  v_sprayer uuid := '03000000-0000-0000-0000-000000000032';
  v_foreign_machine uuid := '03000000-0000-0000-0000-000000000033';
  v_blocked_machine uuid := '03000000-0000-0000-0000-000000000034';
  v_item uuid := '03000000-0000-0000-0000-000000000041';
  v_foreign_item uuid := '03000000-0000-0000-0000-000000000042';
  v_activity uuid := '03000000-0000-0000-0000-000000000051';
  v_failed_activity uuid := '03000000-0000-0000-0000-000000000054';
  v_completion_time timestamptz;
  v_consumed jsonb := jsonb_build_array(jsonb_build_object('item_id', v_item, 'quantity', 2));
BEGIN
  PERFORM save_activity(v_activity, true, v_org, v_farm, v_season, 'New work', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_tractor, v_tractor]);
  UPDATE activity_resources SET hours_used = 4 WHERE activity_id = v_activity;

  BEGIN
    PERFORM save_activity(v_failed_activity, true, v_org, v_farm, v_season, 'Failed create', 'spraying', 'normal',
      NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_blocked_machine]);
    RAISE EXCEPTION 'Creation should fail if assigning a machine fails';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  ASSERT NOT EXISTS (SELECT 1 FROM activities WHERE id = v_failed_activity);

  BEGIN
    PERFORM save_activity(v_activity, false, v_org, v_farm, v_season, 'Failed edit', 'spraying', 'normal',
      NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_blocked_machine]);
    RAISE EXCEPTION 'An edit should fail if replacing a machine fails';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  ASSERT (SELECT title = 'New work' FROM activities WHERE id = v_activity);
  ASSERT (SELECT resource_id = v_tractor AND hours_used = 4 FROM activity_resources WHERE activity_id = v_activity);

  BEGIN
    PERFORM save_activity(v_activity, false, v_org, v_farm, v_season, 'Cross-farm edit', 'spraying', 'normal',
      NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_foreign_machine]);
    RAISE EXCEPTION 'Machinery from another organization was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'A selected machine is unavailable.' THEN RAISE; END IF;
  END;

  PERFORM save_activity(v_activity, false, v_org, v_farm, NULL, 'Updated work', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_sprayer, v_tractor]);
  ASSERT (SELECT hours_used = 4 FROM activity_resources WHERE activity_id = v_activity AND resource_id = v_tractor);
  PERFORM save_activity(v_activity, false, v_org, v_farm, NULL, 'Updated work', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_sprayer]);
  PERFORM save_activity(v_activity, true, v_org, v_farm, v_season, 'Retry original create', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[v_tractor]);
  PERFORM save_activity(v_activity, false, v_org, v_farm, NULL, 'Updated work', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL);
  ASSERT (SELECT title = 'Updated work' AND season_id = v_season FROM activities WHERE id = v_activity);
  ASSERT (SELECT resource_id = v_sprayer FROM activity_resources WHERE activity_id = v_activity);

  PERFORM save_activity(v_activity, false, v_org, v_farm, NULL, 'Updated work', 'spraying', 'normal',
    NULL, NULL, NULL, NULL, NULL, NULL, ARRAY[]::uuid[]);
  ASSERT NOT EXISTS (SELECT 1 FROM activity_resources WHERE activity_id = v_activity);

  UPDATE activities SET status = 'in_progress', started_at = '2026-07-01 10:00:00+00' WHERE id = v_activity;
  BEGIN
    INSERT INTO activities (organization_id, farm_id, title, status) VALUES (v_org, v_farm, 'Direct insert', 'completed');
    RAISE EXCEPTION 'A direct insert should not create completed work';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Use the completion action to complete this work.' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE activities SET status = 'completed' WHERE id = v_activity;
    RAISE EXCEPTION 'A direct status write should not complete an activity';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Use the completion action to complete this work.' THEN RAISE; END IF;
  END;
  BEGIN
    UPDATE activities SET status = 'completed', completed_at = now() WHERE id = v_activity;
    RAISE EXCEPTION 'A direct timestamp write should not complete an activity';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  BEGIN
    PERFORM complete_activity('03000000-0000-0000-0000-000000000055');
    RAISE EXCEPTION 'A supervisor completed work in another organization';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Activity not found.' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM complete_activity(v_activity, jsonb_build_array(jsonb_build_object('item_id', v_foreign_item, 'quantity', 2)));
    RAISE EXCEPTION 'Stock from another organization was accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'A consumed stock item is unavailable.' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM complete_activity(v_activity, v_consumed, 10000000000);
    RAISE EXCEPTION 'An invalid expense should abort completion';
  EXCEPTION WHEN numeric_value_out_of_range THEN NULL;
  END;
  ASSERT (SELECT status = 'in_progress' AND completed_at IS NULL FROM activities WHERE id = v_activity);
  ASSERT (SELECT quantity = 0 FROM inventory_balances WHERE item_id = v_item);
  ASSERT NOT EXISTS (SELECT 1 FROM inventory_movements WHERE activity_id = v_activity);

  PERFORM complete_activity(v_activity, v_consumed, 25, 'Labour');
  SELECT completed_at INTO v_completion_time FROM activities WHERE id = v_activity;
  PERFORM complete_activity(v_activity, v_consumed, 25, 'Labour');
  ASSERT (SELECT status = 'completed' AND started_at = '2026-07-01 10:00:00+00'
    AND completed_at = v_completion_time FROM activities WHERE id = v_activity);
  ASSERT (SELECT count(*) = 1 FROM inventory_movements WHERE activity_id = v_activity);
  ASSERT (SELECT quantity = -2 FROM inventory_balances WHERE item_id = v_item);
  ASSERT (SELECT count(*) = 1 AND min(amount) = 25 AND bool_and(season_id = v_season)
    FROM transactions WHERE activity_id = v_activity);

  BEGIN
    UPDATE activities SET status = 'planned' WHERE id = v_activity;
    RAISE EXCEPTION 'Completed work was reopened';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Completed work cannot be reopened or have its completion time changed.' THEN RAISE; END IF;
  END;

  PERFORM complete_activity('03000000-0000-0000-0000-000000000052', v_consumed, 25);
  PERFORM complete_activity('03000000-0000-0000-0000-000000000053', v_consumed, 25);
  ASSERT (SELECT completed_at IS NULL FROM activities WHERE title = 'Legacy completed');
  ASSERT (SELECT status = 'completed' AND completed_at = '2026-07-01 10:00:00+00' FROM activities WHERE title = 'Legacy reopened');
  ASSERT (SELECT count(*) = 1 FROM inventory_movements WHERE organization_id = v_org);
  ASSERT (SELECT count(*) = 1 FROM transactions WHERE organization_id = v_org);
END $$;

SET LOCAL request.jwt.claim.sub = '03000000-0000-0000-0000-000000000002';
DO $$
BEGIN
  BEGIN
    PERFORM save_activity('03000000-0000-0000-0000-000000000051', false,
      '03000000-0000-0000-0000-000000000010', '03000000-0000-0000-0000-000000000020',
      NULL, 'Viewer edit', 'spraying', 'normal', NULL, NULL, NULL, NULL, NULL, NULL, NULL);
    RAISE EXCEPTION 'Viewer was able to edit work';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM complete_activity('03000000-0000-0000-0000-000000000051');
    RAISE EXCEPTION 'Viewer was able to call completion';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Activity not found.' THEN RAISE; END IF;
  END;
END $$;

ROLLBACK;
