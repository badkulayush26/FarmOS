-- Harvest lots use the existing inventory ledger. Only received money posts to
-- the cash ledger, and each receipt has its own date and transaction.
CREATE TYPE crop_stage AS ENUM (
  'sown', 'emerged', 'vegetative', 'flowering', 'maturing', 'ready_to_harvest', 'harvested'
);

ALTER TABLE field_seasons ADD COLUMN crop_stage crop_stage;

CREATE TABLE harvest_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  field_season_id uuid NOT NULL REFERENCES field_seasons(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  item_id uuid NOT NULL UNIQUE REFERENCES inventory_items(id),
  intake_movement_id uuid NOT NULL UNIQUE REFERENCES inventory_movements(id),
  lot_code text NOT NULL CHECK (char_length(lot_code) BETWEEN 1 AND 64),
  crop text NOT NULL,
  harvest_date date NOT NULL,
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  moisture_percent numeric(5, 2) CHECK (moisture_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX harvest_lots_org_code ON harvest_lots(organization_id, lower(lot_code));
CREATE INDEX harvest_lots_field_season_idx ON harvest_lots(field_season_id);
CREATE INDEX harvest_lots_warehouse_idx ON harvest_lots(warehouse_id);

CREATE TABLE harvest_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  lot_id uuid NOT NULL REFERENCES harvest_lots(id) ON DELETE CASCADE,
  movement_id uuid NOT NULL UNIQUE REFERENCES inventory_movements(id) DEFERRABLE INITIALLY DEFERRED,
  buyer text NOT NULL CHECK (char_length(buyer) BETWEEN 1 AND 120),
  sold_on date NOT NULL,
  quantity numeric(12, 2) NOT NULL CHECK (quantity > 0),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX harvest_sales_lot_idx ON harvest_sales(lot_id);
CREATE INDEX harvest_sales_org_idx ON harvest_sales(organization_id);

CREATE TABLE harvest_sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL REFERENCES harvest_sales(id) ON DELETE CASCADE,
  transaction_id uuid NOT NULL UNIQUE REFERENCES transactions(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX harvest_sale_payments_sale_idx ON harvest_sale_payments(sale_id);
CREATE INDEX harvest_sale_payments_org_idx ON harvest_sale_payments(organization_id);

ALTER TABLE harvest_lots ENABLE ROW LEVEL SECURITY;
ALTER TABLE harvest_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE harvest_sale_payments ENABLE ROW LEVEL SECURITY;

CREATE POLICY harvest_lots_select ON harvest_lots FOR SELECT TO authenticated
  USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY harvest_sales_select ON harvest_sales FOR SELECT TO authenticated
  USING (organization_id IN (SELECT auth_org_ids()));
CREATE POLICY harvest_sale_payments_select ON harvest_sale_payments FOR SELECT TO authenticated
  USING (organization_id IN (SELECT auth_org_ids()));

REVOKE ALL ON harvest_lots, harvest_sales, harvest_sale_payments FROM anon, authenticated;
GRANT SELECT ON harvest_lots, harvest_sales, harvest_sale_payments TO authenticated;

CREATE VIEW harvest_sale_balances WITH (security_invoker = true) AS
SELECT s.*,
  coalesce(sum(t.amount), 0) AS received,
  s.amount - coalesce(sum(t.amount), 0) AS due
FROM harvest_sales s
LEFT JOIN harvest_sale_payments p ON p.sale_id = s.id
LEFT JOIN transactions t ON t.id = p.transaction_id
GROUP BY s.id;

REVOKE ALL ON harvest_sale_balances FROM anon, authenticated;
GRANT SELECT ON harvest_sale_balances TO authenticated;

-- Keep regular inventory and finance workflows available for unrelated records.
-- Linked ledger rows can only be changed by the harvest functions below.
CREATE POLICY harvest_items_update ON inventory_items AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_items.id));
CREATE POLICY harvest_items_delete ON inventory_items AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_items.id));

CREATE POLICY harvest_movements_insert ON inventory_movements AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM inventory_items i
      WHERE i.id = inventory_movements.item_id AND i.organization_id = inventory_movements.organization_id)
    AND NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_movements.item_id)
  );
CREATE POLICY harvest_movements_update ON inventory_movements AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_movements.item_id))
  WITH CHECK (
    EXISTS (SELECT 1 FROM inventory_items i
      WHERE i.id = inventory_movements.item_id AND i.organization_id = inventory_movements.organization_id)
    AND NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_movements.item_id)
  );
CREATE POLICY harvest_movements_delete ON inventory_movements AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_lots l WHERE l.item_id = inventory_movements.item_id));

CREATE POLICY harvest_receipts_update ON transactions AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_sale_payments p WHERE p.transaction_id = transactions.id));
CREATE POLICY harvest_receipts_delete ON transactions AS RESTRICTIVE FOR DELETE TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM harvest_sale_payments p WHERE p.transaction_id = transactions.id));

-- Other stock RPCs also run as definers. Require a matching harvest sale
-- before they can create a movement against a managed lot item.
CREATE FUNCTION guard_harvest_stock_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_lot uuid;
BEGIN
  SELECT id INTO v_lot FROM harvest_lots WHERE item_id = NEW.item_id;
  IF FOUND AND NOT EXISTS (
    SELECT 1 FROM harvest_sales s
    WHERE s.lot_id = v_lot AND s.movement_id = NEW.id
      AND s.organization_id = NEW.organization_id AND NEW.movement_type = 'sale'
      AND s.quantity = -NEW.quantity
  ) THEN
    RAISE EXCEPTION 'Record movements for this lot in Harvest & Sales.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION guard_harvest_stock_movement() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER harvest_stock_movement_guard BEFORE INSERT ON inventory_movements
  FOR EACH ROW EXECUTE FUNCTION guard_harvest_stock_movement();

CREATE OR REPLACE FUNCTION update_field_crop_stage(p_field_season_id uuid, p_stage crop_stage)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_org uuid;
BEGIN
  SELECT fs.organization_id INTO v_org
  FROM field_seasons fs
  JOIN fields f ON f.id = fs.field_id AND f.organization_id = fs.organization_id
  JOIN seasons s ON s.id = fs.season_id AND s.organization_id = fs.organization_id
  WHERE fs.id = p_field_season_id AND s.is_active;
  IF NOT auth_has_role(v_org, ARRAY['owner','manager','supervisor']::member_role[]) THEN
    RAISE EXCEPTION 'Active field crop is unavailable.';
  END IF;
  IF p_stage IS NULL THEN
    RAISE EXCEPTION 'Select a crop stage.';
  END IF;
  UPDATE field_seasons SET crop_stage = p_stage WHERE id = p_field_season_id;
END;
$$;

CREATE OR REPLACE FUNCTION record_harvest_lot(
  p_id uuid, p_field_season_id uuid, p_warehouse_id uuid, p_lot_code text,
  p_harvest_date date, p_quantity numeric, p_unit text, p_moisture_percent numeric
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_field record;
  v_item uuid;
  v_movement uuid;
  v_existing harvest_lots%ROWTYPE;
  v_code text := btrim(p_lot_code);
BEGIN
  SELECT fs.organization_id, fs.crop, f.farm_id, s.is_active INTO v_field
  FROM field_seasons fs
  JOIN fields f ON f.id = fs.field_id AND f.organization_id = fs.organization_id
  JOIN seasons s ON s.id = fs.season_id AND s.organization_id = fs.organization_id
  WHERE fs.id = p_field_season_id
  FOR UPDATE OF fs;
  IF NOT auth_has_role(v_field.organization_id, ARRAY['owner','manager','supervisor']::member_role[]) THEN
    RAISE EXCEPTION 'Active field crop is unavailable.';
  END IF;

  SELECT * INTO v_existing FROM harvest_lots WHERE id = p_id;
  IF FOUND THEN
    IF v_existing.field_season_id <> p_field_season_id THEN
      RAISE EXCEPTION 'This request ID is already in use.';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF NOT v_field.is_active THEN
    RAISE EXCEPTION 'Select a crop in the active season.';
  END IF;
  IF p_id IS NULL OR NOT coalesce(char_length(v_code) BETWEEN 1 AND 64, false) THEN
    RAISE EXCEPTION 'Enter a lot code up to 64 characters.';
  END IF;
  IF p_harvest_date IS NULL OR NOT isfinite(p_harvest_date) THEN
    RAISE EXCEPTION 'Enter the harvest date.';
  END IF;
  IF p_unit IS NULL OR p_unit NOT IN ('kg', 'quintal') THEN
    RAISE EXCEPTION 'Select kilograms or quintals.';
  END IF;
  IF NOT coalesce(p_quantity BETWEEN 0.01 AND 9999999999.99 AND round(p_quantity, 2) = p_quantity, false) THEN
    RAISE EXCEPTION 'Enter a positive quantity with up to two decimal places.';
  END IF;
  IF p_moisture_percent IS NOT NULL AND
      NOT (p_moisture_percent BETWEEN 0 AND 100 AND round(p_moisture_percent, 2) = p_moisture_percent) THEN
    RAISE EXCEPTION 'Enter moisture between 0 and 100 percent, with up to two decimal places.';
  END IF;

  PERFORM 1 FROM warehouses
  WHERE id = p_warehouse_id AND organization_id = v_field.organization_id
    AND (farm_id IS NULL OR farm_id = v_field.farm_id)
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose a godown for this farm.'; END IF;

  IF EXISTS (SELECT 1 FROM harvest_lots
      WHERE organization_id = v_field.organization_id AND lower(lot_code) = lower(v_code)) THEN
    RAISE EXCEPTION 'This lot code is already in use.';
  END IF;

  INSERT INTO inventory_items(organization_id, farm_id, warehouse_id, name, unit, category)
  VALUES (v_field.organization_id, v_field.farm_id, p_warehouse_id, v_field.crop || ' · ' || v_code, p_unit, 'produce')
  RETURNING id INTO v_item;

  INSERT INTO inventory_movements(organization_id, item_id, movement_type, quantity, created_by, notes)
  VALUES (v_field.organization_id, v_item, 'harvest_in', p_quantity, auth.uid(), 'Harvest lot ' || v_code)
  RETURNING id INTO v_movement;

  INSERT INTO harvest_lots(
    id, organization_id, field_season_id, warehouse_id, item_id, intake_movement_id,
    lot_code, crop, harvest_date, quantity, moisture_percent
  ) VALUES (
    p_id, v_field.organization_id, p_field_season_id, p_warehouse_id, v_item, v_movement,
    v_code, v_field.crop, p_harvest_date, p_quantity, p_moisture_percent
  );
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION record_harvest_payment(
  p_id uuid, p_sale_id uuid, p_paid_on date, p_amount numeric
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_sale harvest_sales%ROWTYPE;
  v_existing harvest_sale_payments%ROWTYPE;
  v_field record;
  v_paid numeric;
  v_transaction uuid;
BEGIN
  SELECT * INTO v_sale FROM harvest_sales WHERE id = p_sale_id FOR UPDATE;
  IF NOT auth_has_role(v_sale.organization_id, ARRAY['owner','manager','supervisor']::member_role[]) THEN
    RAISE EXCEPTION 'Harvest sale is unavailable.';
  END IF;

  SELECT * INTO v_existing FROM harvest_sale_payments WHERE id = p_id;
  IF FOUND THEN
    IF v_existing.sale_id <> p_sale_id THEN
      RAISE EXCEPTION 'This request ID is already in use.';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF p_id IS NULL OR NOT coalesce(p_amount BETWEEN 0.01 AND 9999999999.99 AND round(p_amount, 2) = p_amount, false) THEN
    RAISE EXCEPTION 'Enter a positive payment with up to two decimal places.';
  END IF;
  IF p_paid_on IS NULL OR NOT isfinite(p_paid_on) OR p_paid_on < v_sale.sold_on THEN
    RAISE EXCEPTION 'Payment date must be on or after the sale date.';
  END IF;

  SELECT coalesce(sum(t.amount), 0) INTO v_paid
  FROM harvest_sale_payments p JOIN transactions t ON t.id = p.transaction_id
  WHERE p.sale_id = v_sale.id;
  IF p_amount > v_sale.amount - v_paid THEN
    RAISE EXCEPTION 'Payment exceeds the remaining amount due.';
  END IF;

  SELECT fs.field_id, fs.season_id, f.farm_id, l.lot_code INTO STRICT v_field
  FROM harvest_lots l
  JOIN field_seasons fs ON fs.id = l.field_season_id AND fs.organization_id = l.organization_id
  JOIN fields f ON f.id = fs.field_id AND f.organization_id = l.organization_id
  JOIN seasons s ON s.id = fs.season_id AND s.organization_id = l.organization_id
  WHERE l.id = v_sale.lot_id;

  INSERT INTO transactions(
    organization_id, farm_id, field_id, season_id, kind, category, amount, party, occurred_on, notes, created_by
  ) VALUES (
    v_sale.organization_id, v_field.farm_id, v_field.field_id, v_field.season_id, 'revenue',
    'Crop Sale', p_amount, v_sale.buyer, p_paid_on, 'Payment for harvest lot ' || v_field.lot_code, auth.uid()
  ) RETURNING id INTO v_transaction;

  INSERT INTO harvest_sale_payments(id, organization_id, sale_id, transaction_id)
  VALUES (p_id, v_sale.organization_id, v_sale.id, v_transaction);
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION record_harvest_sale(
  p_id uuid, p_lot_id uuid, p_buyer text, p_sold_on date,
  p_quantity numeric, p_amount numeric, p_received numeric DEFAULT 0
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_lot harvest_lots%ROWTYPE;
  v_existing harvest_sales%ROWTYPE;
  v_balance numeric;
  v_movement uuid;
  v_buyer text := btrim(p_buyer);
BEGIN
  SELECT * INTO v_lot FROM harvest_lots WHERE id = p_lot_id FOR UPDATE;
  IF NOT auth_has_role(v_lot.organization_id, ARRAY['owner','manager','supervisor']::member_role[]) THEN
    RAISE EXCEPTION 'Harvest lot is unavailable.';
  END IF;

  SELECT * INTO v_existing FROM harvest_sales WHERE id = p_id;
  IF FOUND THEN
    IF v_existing.lot_id <> p_lot_id THEN
      RAISE EXCEPTION 'This request ID is already in use.';
    END IF;
    RETURN v_existing.id;
  END IF;

  IF p_id IS NULL OR NOT coalesce(char_length(v_buyer) BETWEEN 1 AND 120, false) THEN
    RAISE EXCEPTION 'Enter a buyer name up to 120 characters.';
  END IF;
  IF p_sold_on IS NULL OR NOT isfinite(p_sold_on) OR p_sold_on < v_lot.harvest_date THEN
    RAISE EXCEPTION 'Sale date must be on or after the harvest date.';
  END IF;
  IF NOT coalesce(p_quantity BETWEEN 0.01 AND 9999999999.99 AND round(p_quantity, 2) = p_quantity, false) THEN
    RAISE EXCEPTION 'Enter a positive quantity with up to two decimal places.';
  END IF;
  IF NOT coalesce(p_amount BETWEEN 0.01 AND 9999999999.99 AND round(p_amount, 2) = p_amount, false) THEN
    RAISE EXCEPTION 'Enter a positive sale amount with up to two decimal places.';
  END IF;
  IF NOT coalesce(p_received BETWEEN 0 AND p_amount AND round(p_received, 2) = p_received, false) THEN
    RAISE EXCEPTION 'Amount received must be between zero and the sale amount.';
  END IF;

  SELECT quantity INTO STRICT v_balance FROM inventory_balances WHERE item_id = v_lot.item_id;
  IF p_quantity > v_balance THEN RAISE EXCEPTION 'Sale quantity exceeds stock available.'; END IF;

  v_movement := gen_random_uuid();
  INSERT INTO harvest_sales(id, organization_id, lot_id, movement_id, buyer, sold_on, quantity, amount)
  VALUES (p_id, v_lot.organization_id, v_lot.id, v_movement, v_buyer, p_sold_on, p_quantity, p_amount);

  INSERT INTO inventory_movements(id, organization_id, item_id, movement_type, quantity, created_by, notes)
  VALUES (v_movement, v_lot.organization_id, v_lot.item_id, 'sale', -p_quantity, auth.uid(), 'Harvest sale to ' || v_buyer);

  IF p_received > 0 THEN
    PERFORM record_harvest_payment(p_id, p_id, p_sold_on, p_received);
  END IF;
  RETURN p_id;
END;
$$;

REVOKE ALL ON FUNCTION update_field_crop_stage(uuid, crop_stage),
  record_harvest_lot(uuid, uuid, uuid, text, date, numeric, text, numeric),
  record_harvest_sale(uuid, uuid, text, date, numeric, numeric, numeric),
  record_harvest_payment(uuid, uuid, date, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_field_crop_stage(uuid, crop_stage),
  record_harvest_lot(uuid, uuid, uuid, text, date, numeric, text, numeric),
  record_harvest_sale(uuid, uuid, text, date, numeric, numeric, numeric),
  record_harvest_payment(uuid, uuid, date, numeric) TO authenticated;
