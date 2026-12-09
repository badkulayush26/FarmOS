\set ON_ERROR_STOP on
BEGIN;

INSERT INTO auth.users (id, email) VALUES
  ('88000000-0000-0000-0000-000000000001', 'harvest-owner@example.com'),
  ('88000000-0000-0000-0000-000000000002', 'harvest-outsider@example.com'),
  ('88000000-0000-0000-0000-000000000003', 'harvest-viewer@example.com');

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '88000000-0000-0000-0000-000000000002';
SELECT * FROM create_organization('Harvest other tenant', 'Other farm') \gset other_
SELECT set_config('test.other_org', :'other_organization_id', true);
SELECT id FROM warehouses WHERE organization_id = :'other_organization_id' \gset other_warehouse_

SET LOCAL request.jwt.claim.sub = '88000000-0000-0000-0000-000000000001';
SELECT * FROM create_organization('Harvest pilot', 'Harvest farm') \gset pilot_
INSERT INTO organization_members (organization_id, user_id, role)
VALUES (:'pilot_organization_id', '88000000-0000-0000-0000-000000000003', 'viewer');

INSERT INTO fields (organization_id, farm_id, name)
VALUES (:'pilot_organization_id', :'pilot_farm_id', 'South Field') RETURNING id \gset field_
INSERT INTO field_seasons (organization_id, field_id, season_id, crop)
VALUES (:'pilot_organization_id', :'field_id', :'pilot_season_id', 'Wheat') RETURNING id \gset crop_
SELECT id FROM warehouses WHERE organization_id = :'pilot_organization_id' \gset warehouse_

SELECT set_config('test.org', :'pilot_organization_id', true),
       set_config('test.crop', :'crop_id', true),
       set_config('test.warehouse', :'warehouse_id', true),
       set_config('test.foreign_warehouse', :'other_warehouse_id', true);

SELECT update_field_crop_stage(:'crop_id', 'ready_to_harvest');
SELECT record_harvest_lot(
  '88000000-0000-0000-0000-000000000010', :'crop_id', :'warehouse_id',
  'W-2026-01', '2026-08-01', 20.50, 'quintal', 12.25
);
-- Retrying a request does not duplicate the lot, stock intake, sale or receipt.
SELECT record_harvest_lot(
  '88000000-0000-0000-0000-000000000010', :'crop_id', :'warehouse_id',
  'W-2026-01', '2026-08-01', 20.50, 'quintal', 12.25
);
SELECT record_harvest_sale(
  '88000000-0000-0000-0000-000000000020', '88000000-0000-0000-0000-000000000010',
  'Grain Bank', '2026-08-02', 4.25, 6000.25, 0
);
SELECT record_harvest_sale(
  '88000000-0000-0000-0000-000000000021', '88000000-0000-0000-0000-000000000010',
  'Mill', '2026-08-02', 5, 7000, 2500
);
SELECT record_harvest_sale(
  '88000000-0000-0000-0000-000000000021', '88000000-0000-0000-0000-000000000010',
  'Mill', '2026-08-02', 5, 7000, 2500
);
SELECT record_harvest_payment(
  '88000000-0000-0000-0000-000000000030', '88000000-0000-0000-0000-000000000021', '2026-08-04', 4500
);
SELECT record_harvest_payment(
  '88000000-0000-0000-0000-000000000030', '88000000-0000-0000-0000-000000000021', '2026-08-04', 4500
);

DO $$
DECLARE
  v_org uuid := current_setting('test.org')::uuid;
  v_lot constant uuid := '88000000-0000-0000-0000-000000000010';
  v_unpaid constant uuid := '88000000-0000-0000-0000-000000000020';
  v_paid constant uuid := '88000000-0000-0000-0000-000000000021';
  v_item uuid;
  v_qty numeric;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM field_seasons WHERE id = current_setting('test.crop')::uuid
      AND crop_stage = 'ready_to_harvest') THEN
    RAISE EXCEPTION 'Crop stage was not recorded';
  END IF;

  SELECT item_id INTO STRICT v_item FROM harvest_lots WHERE id = v_lot AND moisture_percent = 12.25;
  PERFORM set_config('test.harvest_item', v_item::text, true);
  SELECT quantity INTO STRICT v_qty FROM inventory_balances WHERE item_id = v_item;
  IF v_qty <> 11.25 OR (SELECT count(*) FROM inventory_movements WHERE item_id = v_item) <> 3 THEN
    RAISE EXCEPTION 'Unexpected lot stock or duplicated movement';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM harvest_sale_balances WHERE id = v_unpaid AND received = 0 AND due = 6000.25)
      OR NOT EXISTS (SELECT 1 FROM harvest_sale_balances WHERE id = v_paid AND received = 7000 AND due = 0) THEN
    RAISE EXCEPTION 'Receivables and collected totals are incorrect';
  END IF;
  IF (SELECT count(*) FROM transactions WHERE organization_id = v_org AND category = 'Crop Sale') <> 2
      OR NOT EXISTS (
        SELECT 1 FROM transactions WHERE organization_id = v_org AND amount = 4500
          AND occurred_on = '2026-08-04' AND kind = 'revenue' AND season_id IS NOT NULL AND field_id IS NOT NULL
      ) THEN
    RAISE EXCEPTION 'Payments must post once on their receipt dates';
  END IF;

  BEGIN
    PERFORM record_harvest_sale(gen_random_uuid(), v_lot, 'Oversold', '2026-08-02', 11.26, 1, 0);
    RAISE EXCEPTION 'Expected oversale to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Sale quantity exceeds stock available.' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM record_harvest_sale(gen_random_uuid(), v_lot, 'Overpaid', '2026-08-02', 1, 100, 101);
    RAISE EXCEPTION 'Expected immediate overpayment to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Amount received must be between zero and the sale amount.' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM record_harvest_payment(gen_random_uuid(), v_unpaid, '2026-08-04', 6000.26);
    RAISE EXCEPTION 'Expected later overpayment to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Payment exceeds the remaining amount due.' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM record_harvest_lot(
      gen_random_uuid(), current_setting('test.crop')::uuid, current_setting('test.foreign_warehouse')::uuid,
      'FOREIGN', '2026-08-01', 2, 'kg', NULL
    );
    RAISE EXCEPTION 'Expected a foreign warehouse to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Choose a godown for this farm.' THEN RAISE; END IF;
  END;

  BEGIN
    PERFORM record_stock_purchase(v_item, 1, 10, 'Other supplier');
    RAISE EXCEPTION 'Expected an ordinary stock purchase against a harvest lot to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Record movements for this lot in Harvest & Sales.' THEN RAISE; END IF;
  END;
  IF (SELECT count(*) FROM harvest_sales WHERE lot_id = v_lot) <> 2
      OR (SELECT quantity FROM inventory_balances WHERE item_id = v_item) <> 11.25
      OR (SELECT count(*) FROM transactions WHERE organization_id = v_org) <> 2 THEN
    RAISE EXCEPTION 'Failed writes changed the stock, sales or cash ledger';
  END IF;

  UPDATE transactions SET amount = 1 WHERE organization_id = v_org;
  IF FOUND THEN RAISE EXCEPTION 'An ordinary ledger edit changed a harvest receipt'; END IF;
END
$$;

SET LOCAL request.jwt.claim.sub = '88000000-0000-0000-0000-000000000002';
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM harvest_lots) OR EXISTS (SELECT 1 FROM harvest_sale_balances) THEN
    RAISE EXCEPTION 'An outside tenant could read harvest data';
  END IF;
  BEGIN
    PERFORM record_harvest_sale(gen_random_uuid(), '88000000-0000-0000-0000-000000000010',
      'Outside tenant', '2026-08-02', 1, 100, 0);
    RAISE EXCEPTION 'Expected an outside tenant write to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Harvest lot is unavailable.' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO inventory_movements (organization_id, item_id, movement_type, quantity)
    VALUES (current_setting('test.other_org')::uuid, current_setting('test.harvest_item')::uuid, 'consumption', -1);
    RAISE EXCEPTION 'Expected cross-tenant stock movement to fail';
  EXCEPTION WHEN insufficient_privilege OR raise_exception THEN
    IF SQLSTATE <> '42501' AND SQLERRM <> 'Record movements for this lot in Harvest & Sales.' THEN RAISE; END IF;
  END;
END
$$;

SET LOCAL request.jwt.claim.sub = '88000000-0000-0000-0000-000000000003';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM harvest_sale_balances WHERE buyer = 'Mill' AND received = 7000) THEN
    RAISE EXCEPTION 'A farm viewer could not read harvest sales';
  END IF;
  BEGIN
    PERFORM record_harvest_payment(gen_random_uuid(), '88000000-0000-0000-0000-000000000020', '2026-08-04', 30);
    RAISE EXCEPTION 'Expected a viewer payment to fail';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Harvest sale is unavailable.' THEN RAISE; END IF;
  END;
END
$$;

SET CONSTRAINTS ALL IMMEDIATE;
ROLLBACK;
