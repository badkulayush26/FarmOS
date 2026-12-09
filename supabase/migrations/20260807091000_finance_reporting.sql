-- Cash reporting uses the entry date for every source, including older
-- purchases and activity expenses whose season tags may be absent or stale.
CREATE INDEX IF NOT EXISTS transactions_org_period_ledger_idx
  ON public.transactions (organization_id, occurred_on DESC, id DESC);

CREATE OR REPLACE FUNCTION public.finance_summary(
  p_organization_id uuid,
  p_from date,
  p_through date,
  p_breakdown boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH period_entries AS (
    SELECT t.kind, t.amount, t.category, f.id AS field_id, t.occurred_on
    FROM public.transactions t
    LEFT JOIN public.fields f ON f.id = t.field_id AND f.organization_id = t.organization_id
    WHERE t.organization_id = p_organization_id
      AND (p_from IS NULL OR t.occurred_on >= p_from)
      AND (p_through IS NULL OR t.occurred_on <= p_through)
  ), totals AS (
    SELECT
      count(*) AS entry_count,
      coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0) AS expense,
      coalesce(sum(amount) FILTER (WHERE kind = 'revenue'), 0) AS revenue,
      coalesce(sum(amount) FILTER (WHERE kind = 'expense' AND field_id IS NULL), 0) AS unassigned_expense
    FROM period_entries
  )
  SELECT to_jsonb(totals) || CASE WHEN p_breakdown THEN jsonb_build_object(
    'categories', coalesce((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.expense DESC, c.category)
      FROM (
        SELECT category, sum(amount) AS expense FROM period_entries
        WHERE kind = 'expense' GROUP BY category
      ) c
    ), '[]'::jsonb),
    'months', coalesce((
      SELECT jsonb_agg(to_jsonb(m) ORDER BY m.month)
      FROM (
        SELECT to_char(date_trunc('month', occurred_on::timestamp), 'YYYY-MM') AS month,
          coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0) AS expense,
          coalesce(sum(amount) FILTER (WHERE kind = 'revenue'), 0) AS revenue
        FROM period_entries GROUP BY month ORDER BY month DESC LIMIT 6
      ) m
    ), '[]'::jsonb),
    'fields', coalesce((
      SELECT jsonb_agg(to_jsonb(f) ORDER BY f.expense DESC, f.field_id)
      FROM (
        SELECT field_id,
          sum(expense) AS expense,
          sum(revenue) AS revenue,
          coalesce(jsonb_agg(to_jsonb(fc) - 'field_id' - 'revenue'
            ORDER BY expense DESC, category) FILTER (WHERE expense > 0), '[]'::jsonb) AS categories
        FROM (
          SELECT field_id, category,
            coalesce(sum(amount) FILTER (WHERE kind = 'expense'), 0) AS expense,
            coalesce(sum(amount) FILTER (WHERE kind = 'revenue'), 0) AS revenue
          FROM period_entries WHERE field_id IS NOT NULL
          GROUP BY field_id, category
        ) fc GROUP BY field_id
      ) f
    ), '[]'::jsonb)
  ) ELSE '{}'::jsonb END
  FROM totals;
$$;

CREATE OR REPLACE FUNCTION public.finance_ledger(
  p_organization_id uuid,
  p_from date,
  p_through date,
  p_kind public.transaction_kind,
  p_field_id uuid,
  p_search text,
  p_page integer
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH matching AS NOT MATERIALIZED (
    SELECT t.id, t.occurred_on, t.kind, t.category, t.amount, t.party, t.notes,
      f.name AS field_name, f.code AS field_code
    FROM public.transactions t
    LEFT JOIN public.fields f ON f.id = t.field_id AND f.organization_id = t.organization_id
    WHERE t.organization_id = p_organization_id
      AND (p_from IS NULL OR t.occurred_on >= p_from)
      AND (p_through IS NULL OR t.occurred_on <= p_through)
      AND (p_kind IS NULL OR t.kind = p_kind)
      AND (p_field_id IS NULL OR f.id = p_field_id)
      AND (nullif(trim(p_search), '') IS NULL
        OR strpos(lower(t.category), lower(p_search)) > 0
        OR strpos(lower(t.party), lower(p_search)) > 0
        OR strpos(lower(f.name), lower(p_search)) > 0
        OR strpos(lower(f.code), lower(p_search)) > 0
        OR strpos(lower(t.notes), lower(p_search)) > 0)
  ), total AS (
    SELECT count(*) AS entry_count, (count(*) + 49) / 50 AS page_count FROM matching
  ), pagination AS (
    SELECT entry_count, page_count, greatest(1, least(p_page, page_count)) AS page
    FROM total
  ), page_entries AS (
    SELECT * FROM matching ORDER BY occurred_on DESC, id DESC
    LIMIT 50 OFFSET (SELECT (page - 1) * 50 FROM pagination)
  )
  SELECT jsonb_build_object('entry_count', pagination.entry_count, 'page', pagination.page,
    'page_count', pagination.page_count, 'entries', coalesce((
      SELECT jsonb_agg(to_jsonb(e) ORDER BY e.occurred_on DESC, e.id DESC) FROM page_entries e
    ), '[]'::jsonb))
  FROM pagination;
$$;

CREATE OR REPLACE FUNCTION public.report_completed_work(
  p_organization_id uuid,
  p_from date,
  p_through date
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(to_jsonb(w) ORDER BY w.count DESC, w.activity_type), '[]'::jsonb)
  FROM (
    SELECT a.activity_type, count(*) AS count
    FROM public.activities a
    WHERE a.organization_id = p_organization_id AND a.status = 'completed'
      AND (p_from IS NULL OR a.completed_at >= (p_from::timestamp AT TIME ZONE 'Asia/Kolkata'))
      AND (p_through IS NULL OR a.completed_at < ((p_through + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))
    GROUP BY a.activity_type
  ) w;
$$;

REVOKE ALL ON FUNCTION public.finance_summary(uuid, date, date, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finance_ledger(uuid, date, date, public.transaction_kind, uuid, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_completed_work(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_summary(uuid, date, date, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finance_ledger(uuid, date, date, public.transaction_kind, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_completed_work(uuid, date, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.finance_fields(p_organization_id uuid, p_season_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id, 'name', f.name, 'code', f.code, 'area_acres', f.area_acres, 'crop', fs.crop
  ) ORDER BY f.name, f.id), '[]'::jsonb)
  FROM public.fields f
  LEFT JOIN public.field_seasons fs ON fs.field_id = f.id
    AND fs.organization_id = f.organization_id AND fs.season_id = p_season_id
  WHERE f.organization_id = p_organization_id;
$$;

REVOKE ALL ON FUNCTION public.finance_fields(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_fields(uuid, uuid) TO authenticated;
