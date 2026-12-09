ALTER TABLE resources ADD COLUMN ownership text CHECK (ownership IN ('owned', 'hired'));

CREATE TABLE machine_job_usage (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  ownership text NOT NULL CHECK (ownership IN ('owned', 'hired')),
  hours_worked numeric(8, 2) CHECK (hours_worked > 0 AND hours_worked < 'Infinity'::numeric),
  acres_worked numeric(8, 2) CHECK (acres_worked > 0 AND acres_worked < 'Infinity'::numeric),
  rental_charge numeric(12, 2) CHECK (rental_charge >= 0 AND rental_charge < 'Infinity'::numeric),
  PRIMARY KEY (resource_id, activity_id),
  CHECK (ownership = 'hired' OR rental_charge IS NULL),
  CHECK (hours_worked IS NOT NULL OR acres_worked IS NOT NULL OR rental_charge IS NOT NULL)
);

CREATE INDEX machine_job_usage_organization_idx ON machine_job_usage(organization_id);
CREATE INDEX machine_job_usage_activity_idx ON machine_job_usage(activity_id);
CREATE INDEX fuel_logs_job_resource_idx ON fuel_logs(activity_id, resource_id) WHERE activity_id IS NOT NULL;

ALTER TABLE machine_job_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON machine_job_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON machine_job_usage TO authenticated;

CREATE POLICY machine_job_usage_select ON machine_job_usage FOR SELECT TO authenticated
USING (organization_id IN (SELECT auth_org_ids()));

CREATE POLICY machine_job_usage_write ON machine_job_usage FOR ALL TO authenticated
USING (auth_has_role(organization_id, ARRAY['owner', 'manager', 'supervisor']::member_role[]))
WITH CHECK (
  auth_has_role(organization_id, ARRAY['owner', 'manager', 'supervisor']::member_role[])
  AND EXISTS (
    SELECT 1
    FROM resources r
    JOIN activities a ON a.organization_id = r.organization_id
      AND (r.farm_id IS NULL OR a.farm_id = r.farm_id)
    WHERE r.id = machine_job_usage.resource_id
      AND a.id = machine_job_usage.activity_id
      AND r.organization_id = machine_job_usage.organization_id
      AND a.field_id IS NOT NULL
      AND a.status <> 'cancelled'
  )
);

CREATE VIEW machinery_job_costs WITH (security_invoker = true) AS
SELECT j.organization_id,
       j.resource_id,
       j.activity_id,
       a.title AS job_title,
       a.planned_for,
       f.name AS field_name,
       j.ownership,
       j.hours_worked,
       j.acres_worked,
       j.rental_charge,
       fuel.recorded_fuel_cost,
       fuel.unpriced_fills,
       cost.recorded_cost,
       round(cost.recorded_cost / j.hours_worked, 2) AS cost_per_hour,
       round(cost.recorded_cost / j.acres_worked, 2) AS cost_per_acre
FROM machine_job_usage j
JOIN activities a ON a.id = j.activity_id AND a.organization_id = j.organization_id
JOIN resources r ON r.id = j.resource_id AND r.organization_id = j.organization_id
LEFT JOIN fields f ON f.id = a.field_id AND f.organization_id = j.organization_id AND f.farm_id = a.farm_id
CROSS JOIN LATERAL (
  SELECT sum(round(fl.litres * fl.rate_per_litre, 2)) AS recorded_fuel_cost,
         count(*) FILTER (WHERE fl.rate_per_litre IS NULL) AS unpriced_fills
  FROM fuel_logs fl
  WHERE fl.activity_id = j.activity_id AND fl.resource_id = j.resource_id
    AND fl.organization_id = j.organization_id
) fuel
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN fuel.unpriced_fills > 0 THEN NULL
    WHEN j.ownership = 'hired' AND j.rental_charge IS NULL THEN NULL
    WHEN fuel.recorded_fuel_cost IS NULL AND j.rental_charge IS NULL THEN NULL
    ELSE coalesce(fuel.recorded_fuel_cost, 0) + coalesce(j.rental_charge, 0)
  END AS recorded_cost
) cost;

REVOKE ALL ON machinery_job_costs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON machinery_job_costs TO authenticated;

CREATE FUNCTION get_machinery_cost_summaries(p_organization_id uuid, p_resource_id uuid DEFAULT NULL)
RETURNS TABLE (
  resource_id uuid,
  rental_charges numeric,
  cost_per_hour numeric,
  cost_per_acre numeric
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT j.resource_id, sum(j.rental_charge),
         round(sum(j.recorded_cost) FILTER (WHERE j.hours_worked IS NOT NULL)
           / sum(j.hours_worked) FILTER (WHERE j.recorded_cost IS NOT NULL), 2),
         round(sum(j.recorded_cost) FILTER (WHERE j.acres_worked IS NOT NULL)
           / sum(j.acres_worked) FILTER (WHERE j.recorded_cost IS NOT NULL), 2)
  FROM machinery_job_costs j
  WHERE j.organization_id = p_organization_id
    AND (p_resource_id IS NULL OR j.resource_id = p_resource_id)
  GROUP BY j.resource_id;
$$;

REVOKE ALL ON FUNCTION get_machinery_cost_summaries(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_machinery_cost_summaries(uuid, uuid) TO authenticated;
