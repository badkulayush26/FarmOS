-- Historical attendance stored calculated earnings under a misleading name.
-- Renaming preserves the recorded amounts without creating cash entries.
ALTER TABLE attendance RENAME COLUMN wage_paid TO wage_earned;
ALTER TABLE attendance RENAME CONSTRAINT attendance_wage_paid_check TO attendance_wage_earned_check;
ALTER TABLE attendance ADD COLUMN daily_rate numeric(10, 2) CHECK (daily_rate >= 0);

ALTER TABLE workers ADD UNIQUE (organization_id, id);
ALTER TABLE attendance ADD CONSTRAINT attendance_worker_org_fkey
  FOREIGN KEY (organization_id, worker_id) REFERENCES workers(organization_id, id)
  ON DELETE CASCADE NOT VALID;

-- Both writes take the same worker lock. A payment therefore sees any
-- attendance or settlement that finished before it acquired the lock.
REVOKE INSERT, UPDATE ON TABLE attendance FROM authenticated;
DROP POLICY attendance_insert ON attendance;
DROP POLICY attendance_update ON attendance;

CREATE FUNCTION record_worker_attendance(
  p_org uuid, p_worker uuid, p_date date, p_status attendance_status
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_worker workers%ROWTYPE;
  v_previous attendance%ROWTYPE;
  v_rate numeric;
BEGIN
  IF NOT auth_has_role(p_org, ARRAY['owner', 'manager', 'supervisor']::member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow attendance changes' USING ERRCODE = '42501';
  END IF;
  IF p_date IS NULL OR p_date < DATE '0001-01-01'
    OR p_date > (now() AT TIME ZONE 'Asia/Kolkata')::date OR p_status IS NULL THEN
    RAISE EXCEPTION 'Choose a valid attendance date and status';
  END IF;

  SELECT * INTO v_worker FROM workers
  WHERE id = p_worker AND organization_id = p_org
  FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker not found';
  END IF;

  SELECT * INTO v_previous FROM attendance
  WHERE worker_id = p_worker AND work_date = p_date;
  IF FOUND THEN
    IF v_previous.organization_id <> p_org THEN
      RAISE EXCEPTION 'Attendance already exists for this worker and date';
    END IF;
    IF v_previous.status = p_status AND (
      v_previous.wage_earned IS NOT NULL OR v_worker.daily_wage IS NULL
      OR p_status NOT IN ('present', 'half_day')
    ) THEN
      RETURN;
    END IF;
  END IF;

  -- A legacy full-day amount also gives us its historical rate.
  v_rate := COALESCE(
    v_previous.daily_rate,
    CASE WHEN v_previous.status = 'present' THEN v_previous.wage_earned END,
    v_worker.daily_wage
  );
  INSERT INTO attendance (organization_id, worker_id, work_date, status, wage_earned, daily_rate)
  VALUES (
    p_org, p_worker, p_date, p_status,
    CASE p_status WHEN 'present' THEN v_rate WHEN 'half_day' THEN round(v_rate / 2, 2) ELSE 0 END,
    v_rate
  )
  ON CONFLICT (worker_id, work_date) DO UPDATE
  SET status = EXCLUDED.status, wage_earned = EXCLUDED.wage_earned, daily_rate = EXCLUDED.daily_rate;
END;
$$;

CREATE TYPE worker_payment_kind AS ENUM ('payment', 'advance');

CREATE TABLE worker_payments (
  -- A cash entry and its Finance transaction share an immutable identifier.
  id uuid PRIMARY KEY REFERENCES transactions(id) DEFERRABLE INITIALLY DEFERRED,
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  worker_id uuid NOT NULL,
  kind worker_payment_kind NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  paid_on date NOT NULL,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, worker_id) REFERENCES workers(organization_id, id)
);

CREATE INDEX worker_payments_org_date_idx ON worker_payments(organization_id, paid_on DESC, created_at DESC, id);
CREATE INDEX worker_payments_worker_idx ON worker_payments(organization_id, worker_id);

ALTER TABLE worker_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY worker_payments_select ON worker_payments FOR SELECT TO authenticated
  USING (organization_id IN (SELECT auth_org_ids()));
REVOKE ALL ON worker_payments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON worker_payments TO authenticated;

CREATE POLICY worker_payment_transaction_update ON transactions AS RESTRICTIVE
  FOR UPDATE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM worker_payments WHERE id = transactions.id));
CREATE POLICY worker_payment_transaction_delete ON transactions AS RESTRICTIVE
  FOR DELETE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM worker_payments WHERE id = transactions.id));

CREATE TRIGGER worker_payments_audit AFTER INSERT OR DELETE ON worker_payments
  FOR EACH ROW EXECUTE FUNCTION write_audit_log();

CREATE FUNCTION get_worker_payables(p_org uuid)
RETURNS TABLE (
  worker_id uuid, earned numeric, paid numeric, advanced numeric,
  outstanding numeric, credit numeric
)
LANGUAGE sql SECURITY INVOKER STABLE SET search_path = public AS $$
  WITH earnings AS (
    SELECT worker_id, sum(wage_earned) AS amount
    FROM attendance
    WHERE organization_id = p_org
    GROUP BY worker_id
  ), disbursements AS (
    SELECT worker_id,
      sum(amount) FILTER (WHERE kind = 'payment') AS paid,
      sum(amount) FILTER (WHERE kind = 'advance') AS advanced
    FROM worker_payments
    WHERE organization_id = p_org
    GROUP BY worker_id
  ), totals AS (
    SELECT w.id, coalesce(e.amount, 0) AS earned,
      coalesce(d.paid, 0) AS paid,
      coalesce(d.advanced, 0) AS advanced
    FROM workers w
    LEFT JOIN earnings e ON e.worker_id = w.id
    LEFT JOIN disbursements d ON d.worker_id = w.id
    WHERE w.organization_id = p_org
  )
  SELECT t.id, t.earned, t.paid, t.advanced,
    greatest(t.earned - t.paid - t.advanced, 0), greatest(t.paid + t.advanced - t.earned, 0)
  FROM totals t;
$$;

CREATE FUNCTION record_worker_payment(
  p_org uuid, p_worker uuid, p_request_id uuid, p_kind worker_payment_kind,
  p_amount numeric, p_paid_on date, p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_worker workers%ROWTYPE;
  v_previous worker_payments%ROWTYPE;
  v_outstanding numeric;
  v_season uuid;
  v_notes text := nullif(btrim(p_notes), '');
BEGIN
  IF NOT auth_has_role(p_org, ARRAY['owner', 'manager']::member_role[]) THEN
    RAISE EXCEPTION 'Your role does not allow worker payments' USING ERRCODE = '42501';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 9999999999.99
    OR p_amount <> round(p_amount, 2) THEN
    RAISE EXCEPTION 'Enter a positive amount with up to two decimal places';
  END IF;
  IF p_kind IS NULL OR p_request_id IS NULL THEN
    RAISE EXCEPTION 'Payment type and request ID are required';
  END IF;
  IF p_paid_on IS NULL OR p_paid_on < DATE '0001-01-01'
    OR p_paid_on > (now() AT TIME ZONE 'Asia/Kolkata')::date THEN
    RAISE EXCEPTION 'Choose a payment date on or before today';
  END IF;

  SELECT * INTO v_worker FROM workers
  WHERE id = p_worker AND organization_id = p_org
  FOR NO KEY UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Worker not found';
  END IF;

  SELECT * INTO v_previous FROM worker_payments WHERE id = p_request_id;
  IF FOUND THEN
    IF v_previous.organization_id = p_org AND v_previous.worker_id = p_worker
      AND v_previous.kind = p_kind AND v_previous.amount = p_amount
      AND v_previous.paid_on = p_paid_on AND v_previous.notes IS NOT DISTINCT FROM v_notes THEN
      RETURN v_previous.id;
    END IF;
    RAISE EXCEPTION 'This payment request was already recorded with different details';
  END IF;

  IF p_kind = 'payment' THEN
    SELECT greatest(
      coalesce((SELECT sum(wage_earned) FROM attendance WHERE organization_id = p_org AND worker_id = p_worker), 0)
        - coalesce((SELECT sum(amount) FROM worker_payments WHERE organization_id = p_org AND worker_id = p_worker), 0),
      0
    ) INTO v_outstanding;
    IF p_amount > v_outstanding THEN
      RAISE EXCEPTION 'Payment exceeds outstanding wages. Record any excess as an advance.';
    END IF;
  END IF;

  SELECT id INTO v_season
  FROM seasons
  WHERE organization_id = p_org
    AND (is_active OR (p_paid_on >= start_date AND (end_date IS NULL OR p_paid_on <= end_date)))
  ORDER BY (p_paid_on >= start_date AND (end_date IS NULL OR p_paid_on <= end_date)) DESC,
    start_date DESC, id
  LIMIT 1;

  INSERT INTO transactions (
    id, organization_id, farm_id, season_id, kind, category, amount, party, occurred_on, notes, created_by
  ) VALUES (
    p_request_id, p_org, v_worker.farm_id, v_season, 'expense', 'Labour', p_amount, v_worker.name, p_paid_on,
    concat_ws(' · ', CASE p_kind WHEN 'advance' THEN 'Worker advance' ELSE 'Wage payment' END, v_notes),
    auth.uid()
  );
  INSERT INTO worker_payments (id, organization_id, worker_id, kind, amount, paid_on, notes, created_by)
  VALUES (p_request_id, p_org, p_worker, p_kind, p_amount, p_paid_on, v_notes, auth.uid());

  RETURN p_request_id;
END;
$$;

REVOKE ALL ON FUNCTION record_worker_attendance(uuid, uuid, date, attendance_status) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION get_worker_payables(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION record_worker_payment(uuid, uuid, uuid, worker_payment_kind, numeric, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_worker_attendance(uuid, uuid, date, attendance_status) TO authenticated;
GRANT EXECUTE ON FUNCTION get_worker_payables(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION record_worker_payment(uuid, uuid, uuid, worker_payment_kind, numeric, date, text) TO authenticated;
