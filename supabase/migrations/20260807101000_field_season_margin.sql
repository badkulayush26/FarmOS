CREATE INDEX IF NOT EXISTS field_seasons_org_season_field_idx
  ON public.field_seasons (organization_id, season_id, field_id);

CREATE OR REPLACE FUNCTION public.finance_field_season_statement(
  p_organization_id uuid,
  p_season_id uuid,
  p_as_of date
)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  WITH season_scope AS (
    SELECT s.id, s.organization_id, s.name, s.start_date, s.end_date,
      least(p_as_of, (now() AT TIME ZONE 'Asia/Kolkata')::date) AS as_of
    FROM public.seasons s
    WHERE s.organization_id = p_organization_id AND s.id = p_season_id
      AND p_as_of IS NOT NULL AND isfinite(p_as_of)
  ), crops AS (
    SELECT fs.id, fs.field_id, fs.crop, f.name AS field_name, f.code AS field_code
    FROM season_scope s
    JOIN public.field_seasons fs ON fs.season_id = s.id AND fs.organization_id = s.organization_id
    JOIN public.fields f ON f.id = fs.field_id AND f.organization_id = s.organization_id
  ), period_money AS (
    -- The payment date governs ordinary ledger entries, as in Finance.
    -- Harvest receipts use the lot's crop season and are counted below.
    SELECT f.id AS field_id, c.id AS crop_id, t.kind, t.amount
    FROM season_scope s
    JOIN public.transactions t ON t.organization_id = s.organization_id
      AND t.occurred_on >= s.start_date AND t.occurred_on <= least(s.end_date, s.as_of)
    LEFT JOIN public.fields f ON f.id = t.field_id AND f.organization_id = s.organization_id
    LEFT JOIN crops c ON c.field_id = f.id
    LEFT JOIN public.harvest_sale_payments p ON p.transaction_id = t.id AND p.organization_id = s.organization_id
    WHERE p.id IS NULL
  ), crop_money AS (
    SELECT crop_id, sum(amount) FILTER (WHERE kind = 'expense') AS expenses,
      sum(amount) FILTER (WHERE kind = 'revenue') AS other_receipts
    FROM period_money WHERE crop_id IS NOT NULL GROUP BY crop_id
  ), unallocated AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE kind = 'expense' AND field_id IS NULL), 0) AS farm_expenses,
      coalesce(sum(amount) FILTER (WHERE kind = 'expense' AND field_id IS NOT NULL), 0) AS uncropped_expenses,
      coalesce(sum(amount) FILTER (WHERE kind = 'revenue' AND field_id IS NULL), 0) AS farm_receipts,
      coalesce(sum(amount) FILTER (WHERE kind = 'revenue' AND field_id IS NOT NULL), 0) AS uncropped_receipts
    FROM period_money WHERE crop_id IS NULL
  ), sales AS (
    SELECT hs.id, hs.amount, hs.organization_id, c.id AS crop_id, s.as_of
    FROM crops c
    JOIN public.harvest_lots l ON l.field_season_id = c.id AND l.organization_id = p_organization_id
    JOIN season_scope s ON s.organization_id = l.organization_id
    JOIN public.harvest_sales hs ON hs.lot_id = l.id AND hs.organization_id = l.organization_id
      AND hs.sold_on <= s.as_of
  ), sale_receipts AS (
    SELECT hs.id, sum(t.amount) AS received
    FROM sales hs
    JOIN public.harvest_sale_payments p ON p.sale_id = hs.id AND p.organization_id = hs.organization_id
    JOIN public.transactions t ON t.id = p.transaction_id AND t.organization_id = hs.organization_id
      AND t.occurred_on <= hs.as_of AND t.kind = 'revenue'
    GROUP BY hs.id
  ), crop_sales AS (
    SELECT hs.crop_id, sum(hs.amount) AS sold, sum(sr.received) AS collected
    FROM sales hs LEFT JOIN sale_receipts sr ON sr.id = hs.id
    GROUP BY hs.crop_id
  ), crop_totals AS (
    SELECT c.*, coalesce(cs.sold, 0) AS sold, coalesce(cs.collected, 0) AS collected,
      coalesce(cm.other_receipts, 0) AS other_receipts, coalesce(cm.expenses, 0) AS expenses
    FROM crops c
    LEFT JOIN crop_money cm ON cm.crop_id = c.id
    LEFT JOIN crop_sales cs ON cs.crop_id = c.id
  ), field_rows AS (
    SELECT *, sold - collected AS due, collected + other_receipts - expenses AS margin
    FROM crop_totals
  ), totals AS (
    SELECT coalesce(sum(sold), 0) AS sold, coalesce(sum(collected), 0) AS collected,
      coalesce(sum(other_receipts), 0) AS other_receipts, coalesce(sum(expenses), 0) AS expenses,
      coalesce(sum(due), 0) AS due, coalesce(sum(margin), 0) AS margin
    FROM field_rows
  )
  SELECT jsonb_build_object(
    'season', to_jsonb(s) - 'organization_id',
    'unallocated', to_jsonb(u),
    'totals', to_jsonb(t),
    'fields', coalesce((
      SELECT jsonb_agg(to_jsonb(f) ORDER BY f.field_name, f.field_code, f.field_id) FROM field_rows f
    ), '[]'::jsonb)
  )
  FROM season_scope s CROSS JOIN unallocated u CROSS JOIN totals t;
$$;

REVOKE ALL ON FUNCTION public.finance_field_season_statement(uuid, uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finance_field_season_statement(uuid, uuid, date) TO authenticated;
