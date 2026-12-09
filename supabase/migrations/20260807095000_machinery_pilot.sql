ALTER TABLE resources ADD COLUMN next_service_hour numeric(10, 1)
  CHECK (next_service_hour >= 0 AND next_service_hour < 'Infinity'::numeric);

-- The existing write policy checks the role. These predicates also scope
-- linked records for writes made directly through PostgREST.
CREATE POLICY fuel_logs_scoped_links ON fuel_logs AS RESTRICTIVE
FOR ALL TO authenticated
USING (true)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM resources r
    WHERE r.id = fuel_logs.resource_id
      AND r.organization_id = fuel_logs.organization_id
      AND (
        fuel_logs.activity_id IS NULL
        OR EXISTS (
          SELECT 1
          FROM activities a
          WHERE a.id = fuel_logs.activity_id
            AND a.organization_id = r.organization_id
            AND (r.farm_id IS NULL OR a.farm_id = r.farm_id)
        )
      )
  )
);

CREATE FUNCTION get_machinery_summaries(p_organization_id uuid, p_resource_id uuid DEFAULT NULL)
RETURNS TABLE (
  resource_id uuid,
  litres numeric,
  logged_cost numeric,
  unpriced_fills bigint,
  hours_logged numeric,
  latest_meter numeric,
  next_service_hour numeric
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH scoped_logs AS (
    SELECT fl.*
    FROM fuel_logs fl
    WHERE fl.organization_id = p_organization_id
      AND (p_resource_id IS NULL OR fl.resource_id = p_resource_id)
  ), fuel_totals AS (
    SELECT fl.resource_id,
           sum(fl.litres) AS litres,
           sum(round(fl.litres * fl.rate_per_litre, 2)) AS logged_cost,
           count(*) FILTER (WHERE fl.rate_per_litre IS NULL) AS unpriced_fills
    FROM scoped_logs fl
    GROUP BY fl.resource_id
  ), meter_history AS (
    SELECT fl.resource_id, fl.hour_meter,
           lag(fl.hour_meter) OVER (
             PARTITION BY fl.resource_id ORDER BY fl.filled_on, fl.created_at, fl.id
           ) AS previous_meter,
           row_number() OVER (
             PARTITION BY fl.resource_id ORDER BY fl.filled_on DESC, fl.created_at DESC, fl.id DESC
           ) AS latest_rank
    FROM scoped_logs fl
    WHERE fl.hour_meter IS NOT NULL
  ), meter_totals AS (
    -- A lower reading begins a new meter sequence. Its preceding interval
    -- has unknown hours. Track observed increases on either side of it.
    SELECT mh.resource_id,
           sum(mh.hour_meter - mh.previous_meter)
             FILTER (WHERE mh.hour_meter >= mh.previous_meter) AS hours_logged,
           max(mh.hour_meter) FILTER (WHERE mh.latest_rank = 1) AS latest_meter
    FROM meter_history mh
    GROUP BY mh.resource_id
  )
  SELECT r.id, coalesce(ft.litres, 0), ft.logged_cost, coalesce(ft.unpriced_fills, 0),
         mt.hours_logged, mt.latest_meter, r.next_service_hour
  FROM resources r
  LEFT JOIN fuel_totals ft ON ft.resource_id = r.id
  LEFT JOIN meter_totals mt ON mt.resource_id = r.id
  WHERE r.organization_id = p_organization_id
    AND (p_resource_id IS NULL OR r.id = p_resource_id);
$$;

REVOKE ALL ON FUNCTION get_machinery_summaries(uuid, uuid) FROM public;
GRANT EXECUTE ON FUNCTION get_machinery_summaries(uuid, uuid) TO authenticated;
