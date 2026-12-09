'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select, Toast, useToast,
} from '@/components/kit';
import { formatDate, formatNumber } from '@/lib/constants';
import { farmDate } from '@/lib/farm-date';
import type { ActionResult } from '@/lib/actions';
import {
  recordHarvestLotAction, recordHarvestPaymentAction, recordHarvestSaleAction, updateCropStageAction,
} from '@/lib/harvest-actions';
import { cropStages, type CropStage, type HarvestFieldCrop, type HarvestLot, type HarvestSale,
  type HarvestUnit, type HarvestWarehouse } from '@/lib/harvest';

type Draft =
  | { kind: 'stage'; crop: HarvestFieldCrop }
  | { kind: 'lot'; id: string }
  | { kind: 'sale'; id: string; lot: HarvestLot }
  | { kind: 'payment'; id: string; sale: HarvestSale };

const titles = {
  stage: 'Update crop stage',
  lot: 'Record harvest lot',
  sale: 'Record crop sale',
  payment: 'Record buyer payment',
};

const messages = {
  stage: 'Crop stage updated.',
  lot: 'Harvest lot added to stock.',
  sale: 'Sale recorded and stock updated.',
  payment: 'Payment recorded in Finance.',
};

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const tableWrapper = 'overflow-x-auto rounded-2xl border border-farm-outline-variant/30 bg-white';
const tableHead = 'bg-farm-surface-container-low text-xs font-bold uppercase text-farm-on-surface-variant';
const cell = 'whitespace-nowrap px-4 py-3';

export function HarvestClient({
  fieldCrops, warehouses, lots, sales, seasonName, canEdit,
}: {
  fieldCrops: HarvestFieldCrop[];
  warehouses: HarvestWarehouse[];
  lots: HarvestLot[];
  sales: HarvestSale[];
  seasonName: string | null;
  canEdit: boolean;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pending, setPending] = useState(false);
  const [fieldSeasonId, setFieldSeasonId] = useState('');
  const { toast, clear, success, error } = useToast();

  const activeCrop = fieldCrops.find((crop) => crop.id === fieldSeasonId);
  const compatibleWarehouses = activeCrop ? warehouses.filter((warehouse) =>
    !warehouse.farm_id || warehouse.farm_id === activeCrop.field.farm_id
  ) : [];
  const hasCompatibleStorage = fieldCrops.some((crop) =>
    warehouses.some((warehouse) => !warehouse.farm_id || warehouse.farm_id === crop.field.farm_id)
  );
  const lotById = new Map(lots.map((lot) => [lot.id, lot]));

  function openLot() {
    const crop = fieldCrops.find((crop) =>
      warehouses.some((warehouse) => !warehouse.farm_id || warehouse.farm_id === crop.field.farm_id)
    );
    setFieldSeasonId(crop?.id ?? '');
    setDraft({ kind: 'lot', id: crypto.randomUUID() });
  }

  async function submit(e: FormEvent<HTMLFormElement>, current: Draft) {
    e.preventDefault();
    if (pending) return;
    setPending(true);

    const data = new FormData(e.currentTarget);
    const value = (name: string) => String(data.get(name) ?? '');
    let result: ActionResult;
    try {
      switch (current.kind) {
        case 'stage':
          result = await updateCropStageAction(current.crop.id, value('stage') as CropStage);
          break;
        case 'lot':
          result = await recordHarvestLotAction({
            id: current.id,
            fieldSeasonId,
            warehouseId: value('warehouse'),
            lotCode: value('lotCode'),
            harvestDate: value('date'),
            quantity: Number(value('quantity')),
            unit: value('unit') as HarvestUnit,
            moisturePercent: value('moisture') === '' ? null : Number(value('moisture')),
          });
          break;
        case 'sale':
          result = await recordHarvestSaleAction({
            id: current.id,
            lotId: current.lot.id,
            buyer: value('buyer'),
            soldOn: value('date'),
            quantity: Number(value('quantity')),
            amount: Number(value('amount')),
            received: Number(value('received')),
          });
          break;
        case 'payment':
          result = await recordHarvestPaymentAction({
            id: current.id,
            saleId: current.sale.id,
            paidOn: value('date'),
            amount: Number(value('amount')),
          });
          break;
      }
      if (result.ok) {
        success(messages[current.kind]);
        setDraft(null);
      } else {
        error(result.error);
      }
    } catch {
      error('Could not save the harvest record. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Harvest & Sales"
        subtitle="Track field crop stages, harvest stock and buyer payments."
        actions={canEdit && hasCompatibleStorage && <Button icon="add" onClick={openLot}>Record harvest lot</Button>}
      />

      <section className="mb-8 space-y-3" aria-labelledby="crop-stages">
        <div className="flex items-baseline gap-3">
          <h3 id="crop-stages" className="text-lg font-bold">Field crop stages</h3>
          {seasonName && <span className="text-sm text-farm-outline">{seasonName}</span>}
        </div>
        {fieldCrops.length === 0 ? (
          <EmptyState
            icon="grass"
            title={seasonName ? 'No field crops this season' : 'No active season'}
            description={seasonName ? 'Assign crops to fields before recording a harvest.' : 'Select an active season to manage field crops and log new lots.'}
            action={canEdit && <Link className="text-sm font-bold text-farm-primary" href={seasonName ? '/fields' : '/settings'}>
              {seasonName ? 'Open Fields' : 'Open Settings'}
            </Link>}
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {fieldCrops.map((crop) => (
              <li key={crop.id} className="rounded-xl border border-farm-outline-variant/30 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold">{crop.field.name}</p>
                    <p className="text-sm text-farm-on-surface-variant">{crop.crop}</p>
                  </div>
                  <Badge tone={crop.crop_stage === 'ready_to_harvest' ? 'success' : 'neutral'}>
                    {crop.crop_stage ? cropStages[crop.crop_stage] : 'Stage unrecorded'}
                  </Badge>
                </div>
                {canEdit && <Button variant="ghost" onClick={() => setDraft({ kind: 'stage', crop })}>
                  Update stage
                </Button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-8 space-y-3" aria-labelledby="harvest-lots">
        <h3 id="harvest-lots" className="text-lg font-bold">Harvest lots</h3>
        {canEdit && fieldCrops.length > 0 && !hasCompatibleStorage && (
          <p className="text-sm text-farm-on-surface-variant">
            Add a godown in <Link href="/inventory" className="font-bold text-farm-primary">Inventory</Link> before recording a lot.
          </p>
        )}
        {lots.length === 0 ? <EmptyState icon="warehouse" title="No harvest lots" description="Record a harvest to add produce to godown stock." /> : (
          <div className={tableWrapper}>
            <table className="w-full text-left text-sm">
              <thead className={tableHead}>
                <tr>
                  {['Lot', 'Field and season', 'Harvested', 'Godown', 'Intake', 'In stock', 'Moisture'].map((label) =>
                    <th key={label} scope="col" className={cell}>{label}</th>
                  )}
                  {canEdit && <th scope="col" className={cell}>Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/30">
                {lots.map((lot) => (
                  <tr key={lot.id} id={`lot-${lot.id}`}>
                    <th scope="row" className={cell}>
                      {lot.lot_code}
                      <span className="block font-normal text-farm-outline">{lot.crop}</span>
                    </th>
                    <td className={cell}>{lot.field_season.field.name}<span className="block text-farm-outline">{lot.field_season.season.name}</span></td>
                    <td className={cell}>{formatDate(lot.harvest_date)}</td>
                    <td className={cell}>{lot.warehouse.name}</td>
                    <td className={cell}>{formatNumber(lot.quantity, 2)} {lot.item.unit}</td>
                    <td className={cell}>{formatNumber(lot.item.balance.quantity, 2)} {lot.item.unit}</td>
                    <td className={cell}>{lot.moisture_percent === null ? '—' : `${formatNumber(lot.moisture_percent, 2)}%`}</td>
                    {canEdit && <td className={cell}>
                      {lot.item.balance.quantity > 0 && <Button
                        variant="secondary" onClick={() => setDraft({ kind: 'sale', id: crypto.randomUUID(), lot })}
                      >Record sale</Button>}
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="harvest-sales">
        <h3 id="harvest-sales" className="text-lg font-bold">Crop sales</h3>
        {sales.length === 0 ? <EmptyState icon="receipt_long" title="No crop sales" description="Record a sale from a harvest lot to track stock sold and the amount due." /> : (
          <div className={tableWrapper}>
            <table className="w-full text-left text-sm">
              <thead className={tableHead}>
                <tr>
                  {['Buyer', 'Sale date', 'Lot', 'Quantity', 'Sale amount', 'Received', 'Due'].map((label) =>
                    <th key={label} scope="col" className={cell}>{label}</th>
                  )}
                  {canEdit && <th scope="col" className={cell}>Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/30">
                {sales.map((sale) => {
                  const lot = lotById.get(sale.lot_id);
                  return (
                    <tr key={sale.id}>
                      <th scope="row" className={cell}>{sale.buyer}</th>
                      <td className={cell}>{formatDate(sale.sold_on)}</td>
                      <td className={cell}>{lot?.lot_code ?? '—'}</td>
                      <td className={cell}>{formatNumber(sale.quantity, 2)} {lot?.item.unit}</td>
                      <td className={cell}>{money.format(sale.amount)}</td>
                      <td className={cell}>{money.format(sale.received)}</td>
                      <td className={cell}>{sale.due > 0 ? <Badge tone="warning">{money.format(sale.due)}</Badge> : <Badge tone="success">Paid</Badge>}</td>
                      {canEdit && <td className={cell}>
                        {sale.due > 0 && <Button variant="secondary" onClick={() => setDraft({ kind: 'payment', id: crypto.randomUUID(), sale })}>
                          Record payment
                        </Button>}
                      </td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {draft && (
        <Modal open title={titles[draft.kind]} onClose={() => { if (!pending) setDraft(null); }}>
          <form onSubmit={(e) => void submit(e, draft)} className="space-y-4">
            {draft.kind === 'stage' && (
              <Field label={`${draft.crop.field.name} · ${draft.crop.crop}`} required>
                <Select name="stage" required defaultValue={draft.crop.crop_stage ?? ''}>
                  <option value="" disabled>Select a stage</option>
                  {Object.entries(cropStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Select>
              </Field>
            )}
            {draft.kind === 'lot' && (
              <>
                <Field label="Field crop" required>
                  <Select name="fieldCrop" value={fieldSeasonId} onChange={(e) => setFieldSeasonId(e.target.value)} required>
                    {fieldCrops.map((crop) => <option key={crop.id} value={crop.id}>{crop.field.name} · {crop.crop}</option>)}
                  </Select>
                </Field>
                <Field label="Godown" required>
                  <Select key={fieldSeasonId} name="warehouse" required>
                    {compatibleWarehouses.length === 0 && <option value="">No godown for this farm</option>}
                    {compatibleWarehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Lot code" required><Input name="lotCode" maxLength={64} required /></Field>
                  <Field label="Harvest date" required><Input type="date" name="date" defaultValue={farmDate()} required /></Field>
                  <Field label="Quantity" required><Input type="number" name="quantity" step="0.01" min="0.01" required /></Field>
                  <Field label="Unit" required>
                    <Select name="unit"><option value="kg">Kilograms</option><option value="quintal">Quintals</option></Select>
                  </Field>
                </div>
                <Field label="Moisture (%)"><Input type="number" name="moisture" step="0.01" min="0" max="100" /></Field>
              </>
            )}
            {draft.kind === 'sale' && (
              <>
                <p className="text-sm text-farm-on-surface-variant">
                  {draft.lot.lot_code} · {formatNumber(draft.lot.item.balance.quantity, 2)} {draft.lot.item.unit} in stock
                </p>
                <Field label="Buyer" required><Input name="buyer" maxLength={120} required /></Field>
                <Field label="Sale date" required>
                  <Input type="date" name="date" defaultValue={farmDate()} min={draft.lot.harvest_date} required />
                </Field>
                <Field label={`Quantity sold (${draft.lot.item.unit})`} required>
                  <Input type="number" name="quantity" step="0.01" min="0.01" max={draft.lot.item.balance.quantity} required />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Sale amount (₹)" required><Input type="number" name="amount" step="0.01" min="0.01" required /></Field>
                  <Field label="Received on sale date (₹)" hint="Enter 0 for an unpaid sale.">
                    <Input type="number" name="received" defaultValue="0" step="0.01" min="0" />
                  </Field>
                </div>
              </>
            )}
            {draft.kind === 'payment' && (
              <>
                <p className="text-sm text-farm-on-surface-variant">{draft.sale.buyer} · {money.format(draft.sale.due)} due</p>
                <Field label="Payment date" required>
                  <Input type="date" name="date" defaultValue={farmDate()} min={draft.sale.sold_on} required />
                </Field>
                <Field label="Amount received (₹)" required>
                  <Input type="number" name="amount" step="0.01" min="0.01" max={draft.sale.due} defaultValue={draft.sale.due} required />
                </Field>
              </>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={pending} onClick={() => setDraft(null)}>Cancel</Button>
              <Button type="submit" loading={pending}>{draft.kind === 'stage' ? 'Save stage' : titles[draft.kind]}</Button>
            </div>
          </form>
        </Modal>
      )}
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />
    </>
  );
}
