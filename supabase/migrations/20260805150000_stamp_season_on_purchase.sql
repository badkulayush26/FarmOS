/*
  Fix: stock purchases were not carrying a season.

  The Finance page filters transactions by the active season. Because
  record_stock_purchase() left season_id NULL, every seed/fertiliser/diesel
  purchase silently disappeared from the season's books — which for most
  farms is the single largest expense line.

  Money must never vanish from a ledger, so the purchase now stamps the
  organisation's active season, the same way complete_activity() already
  inherits the season from its activity.

  Also backfills the rows written before this fix.
*/

CREATE OR REPLACE FUNCTION record_stock_purchase(
  p_item_id     uuid,
  p_quantity    numeric,
  p_unit_price  numeric DEFAULT NULL,
  p_supplier    text    DEFAULT NULL,
  p_occurred_on date    DEFAULT CURRENT_DATE
)
RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_item   inventory_items%ROWTYPE;
  v_season uuid;
BEGIN
  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  SELECT * INTO v_item FROM inventory_items WHERE id = p_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Item not found';
  END IF;

  -- Prefer the season the purchase date actually falls in; fall back to the
  -- one flagged active. Both are scoped to the item's organisation, and RLS
  -- keeps a caller from reaching another tenant's seasons anyway.
  SELECT id INTO v_season
  FROM seasons
  WHERE organization_id = v_item.organization_id
    AND p_occurred_on >= start_date
    AND (end_date IS NULL OR p_occurred_on <= end_date)
  ORDER BY start_date DESC
  LIMIT 1;

  IF v_season IS NULL THEN
    SELECT id INTO v_season
    FROM seasons
    WHERE organization_id = v_item.organization_id AND is_active
    ORDER BY start_date DESC
    LIMIT 1;
  END IF;

  INSERT INTO inventory_movements (
    organization_id, item_id, movement_type, quantity, unit_price, notes, created_by
  ) VALUES (
    v_item.organization_id, p_item_id, 'purchase', abs(p_quantity),
    p_unit_price, p_supplier, auth.uid()
  );

  IF p_unit_price IS NOT NULL AND p_unit_price > 0 THEN
    INSERT INTO transactions (
      organization_id, farm_id, season_id, kind, category, amount,
      party, occurred_on, created_by
    ) VALUES (
      v_item.organization_id, v_item.farm_id, v_season, 'expense',
      initcap(v_item.category::text), abs(p_quantity) * p_unit_price,
      p_supplier, p_occurred_on, auth.uid()
    );
  END IF;
END; $$;

REVOKE ALL ON FUNCTION record_stock_purchase(uuid, numeric, numeric, text, date) FROM public;
GRANT EXECUTE ON FUNCTION record_stock_purchase(uuid, numeric, numeric, text, date) TO authenticated;

-- Backfill: attach orphaned expenses to whichever season covers their date.
UPDATE transactions t
SET season_id = s.id
FROM seasons s
WHERE t.season_id IS NULL
  AND s.organization_id = t.organization_id
  AND t.occurred_on >= s.start_date
  AND (s.end_date IS NULL OR t.occurred_on <= s.end_date);
