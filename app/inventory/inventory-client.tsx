'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  deleteBinAction, recordMovementAction, recordPurchaseAction,
  saveBinAction, saveInventoryItemAction, saveWarehouseAction,
} from '@/lib/actions';
import {
  commonUnits, formatDate, formatINR, formatNumber,
  inventoryCategoryLabels, movementTypeLabels,
} from '@/lib/constants';
import type {
  InventoryCategory, InventoryItemWithBalance, MovementType,
  WarehouseKind, WarehouseWithBins,
} from '@/lib/types';
import {
  Button, Field, Input, Modal, Select, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'overview' | 'storage' | 'ledger';

type MovementRow = {
  id: string;
  item_name: string;
  item_unit: string;
  movement_type: MovementType;
  quantity: number;
  unit_price: number | null;
  notes: string | null;
  created_at: string;
};

const warehouseKinds: { id: WarehouseKind; label: string; icon: string }[] = [
  { id: 'godown', label: 'Godown / shed', icon: 'warehouse' },
  { id: 'silo', label: 'Silo', icon: 'database' },
  { id: 'tank', label: 'Tank', icon: 'propane_tank' },
  { id: 'open_yard', label: 'Open yard', icon: 'yard' },
  { id: 'cold_store', label: 'Cold store', icon: 'ac_unit' },
];

const kindIcon = (k: WarehouseKind) =>
  warehouseKinds.find((w) => w.id === k)?.icon ?? 'warehouse';

/** Grain starts spoiling above roughly 14%. */
const MOISTURE_SAFE = 14;

function fillTone(pct: number) {
  if (pct >= 90) return { bar: 'bg-farm-error', text: 'text-farm-error' };
  if (pct >= 60) return { bar: 'bg-farm-primary', text: 'text-farm-primary' };
  if (pct > 0) return { bar: 'bg-amber-500', text: 'text-amber-600' };
  return { bar: 'bg-farm-outline-variant', text: 'text-farm-outline' };
}

export function InventoryClient({
  items, movements, warehouses, canEdit, canManageStores,
}: {
  items: InventoryItemWithBalance[];
  movements: MovementRow[];
  warehouses: WarehouseWithBins[];
  canEdit: boolean;
  canManageStores: boolean;
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const allBins = warehouses.flatMap((w) => w.bins);
  const harvestStock = items.filter((item) => item.harvest_lot_id && item.quantity > 0);
  const storageInUse = warehouses.length > 1 || allBins.length > 0 || harvestStock.length > 0;

  const [tab, setTab] = useState<Tab>('overview');
  const [search, setSearch] = useState('');
  const [warehouseFilter, setWarehouseFilter] = useState('all');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState(warehouses[0]?.id ?? '');
  const [selectedBinId, setSelectedBinId] = useState<string | null>(allBins[0]?.id ?? null);

  const [itemDraft, setItemDraft] = useState<null | {
    id?: string; name: string; category: InventoryCategory; unit: string;
    reorderLevel: string; warehouseId: string;
  }>(null);
  const [buying, setBuying] = useState<InventoryItemWithBalance | null>(null);
  const [using, setUsing] = useState<InventoryItemWithBalance | null>(null);
  const [storeDraft, setStoreDraft] = useState<null | {
    id?: string; name: string; kind: WarehouseKind; capacity: string;
    capacityUnit: string; location: string;
  }>(null);
  const [binDraft, setBinDraft] = useState<null | {
    id?: string; warehouseId: string; code: string; crop: string;
    quantity: string; capacity: string; unit: string; moisture: string; notes: string;
  }>(null);

  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [party, setParty] = useState('');

  const selectedWarehouse =
    warehouses.find((w) => w.id === selectedWarehouseId) ?? warehouses[0] ?? null;
  const selectedHarvestStock = harvestStock.filter((item) => item.warehouse_id === selectedWarehouse?.id);
  const selectedBin =
    allBins.find((b) => b.id === selectedBinId) ?? selectedWarehouse?.bins[0] ?? null;

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (warehouseFilter !== 'all' && i.warehouse_id !== warehouseFilter) return false;
      if (!q) return true;
      return i.name.toLowerCase().includes(q)
        || inventoryCategoryLabels[i.category].toLowerCase().includes(q);
    });
  }, [items, search, warehouseFilter]);

  const lowStock = items.filter(
    (i) => i.reorder_level != null && i.quantity <= Number(i.reorder_level)
  );
  const outOfStock = items.filter((i) => i.quantity <= 0);
  const wetBins = allBins.filter(
    (b) => b.moisture_pct != null && Number(b.moisture_pct) > MOISTURE_SAFE
  );

  const spend = movements
    .filter((m) => m.movement_type === 'purchase' && m.unit_price)
    .reduce((s, m) => s + Math.abs(Number(m.quantity)) * Number(m.unit_price), 0);

  const spendByCategory = useMemo(() => {
    const byItem = new Map(items.map((i) => [i.name, i.category]));
    const totals = new Map<InventoryCategory, number>();
    for (const m of movements) {
      if (m.movement_type !== 'purchase' || !m.unit_price) continue;
      const cat = byItem.get(m.item_name);
      if (!cat) continue;
      totals.set(cat, (totals.get(cat) ?? 0) + Math.abs(Number(m.quantity)) * Number(m.unit_price));
    }
    const max = Math.max(1, ...totals.values());
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amount]) => ({ cat, amount, pct: Math.round((amount / max) * 100) }));
  }, [items, movements]);

  function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemDraft) return;
    run(
      () => saveInventoryItemAction({
        expectedOrganization,
        id: itemDraft.id,
        name: itemDraft.name,
        category: itemDraft.category,
        unit: itemDraft.unit,
        reorderLevel: itemDraft.reorderLevel ? Number(itemDraft.reorderLevel) : null,
        warehouseId: itemDraft.warehouseId || null,
      }),
      {
        onSuccess: () => { success(itemDraft.id ? 'Item updated.' : 'Item added.'); setItemDraft(null); },
        onError: error,
      }
    );
  }

  function handleBuy(e: React.FormEvent) {
    e.preventDefault();
    if (!buying || !Number(qty)) return;
    run(
      () => recordPurchaseAction({
        itemId: buying.id,
        quantity: Number(qty),
        unitPrice: price ? Number(price) : null,
        supplier: party || undefined,
      }),
      {
        onSuccess: () => {
          success(`${qty} ${buying.unit} added. Expense recorded too.`);
          setBuying(null); setQty(''); setPrice(''); setParty('');
        },
        onError: error,
      }
    );
  }

  function handleUse(e: React.FormEvent) {
    e.preventDefault();
    if (!using || !Number(qty)) return;
    run(
      () => recordMovementAction({
        itemId: using.id,
        movementType: 'consumption',
        quantity: Number(qty),
        notes: party || undefined,
      }),
      {
        onSuccess: () => {
          success(`${qty} ${using.unit} taken out.`);
          setUsing(null); setQty(''); setParty('');
        },
        onError: error,
      }
    );
  }

  function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    if (!storeDraft) return;
    run(
      () => saveWarehouseAction({
        expectedOrganization,
        id: storeDraft.id,
        name: storeDraft.name,
        kind: storeDraft.kind,
        capacity: storeDraft.capacity ? Number(storeDraft.capacity) : null,
        capacityUnit: storeDraft.capacityUnit,
        location: storeDraft.location,
      }),
      {
        onSuccess: () => { success('Store saved.'); setStoreDraft(null); setTab('storage'); },
        onError: error,
      }
    );
  }

  function handleSaveBin(e: React.FormEvent) {
    e.preventDefault();
    if (!binDraft) return;
    run(
      () => saveBinAction({
        expectedOrganization,
        id: binDraft.id,
        warehouseId: binDraft.warehouseId,
        code: binDraft.code,
        crop: binDraft.crop,
        quantity: binDraft.quantity ? Number(binDraft.quantity) : 0,
        capacity: binDraft.capacity ? Number(binDraft.capacity) : null,
        unit: binDraft.unit,
        moisturePct: binDraft.moisture ? Number(binDraft.moisture) : null,
        notes: binDraft.notes,
      }),
      {
        onSuccess: () => { success('Bin saved.'); setBinDraft(null); setTab('storage'); },
        onError: error,
      }
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'overview', label: 'Stock' },
    ...(storageInUse ? [{ id: 'storage' as Tab, label: 'Storage' }] : []),
    { id: 'ledger', label: 'Ledger' },
  ];

  const kpis = [
    { label: 'Items tracked', value: String(items.length),
      note: `${new Set(items.map((i) => i.category)).size} kinds`, tone: 'text-farm-on-surface' },
    { label: 'Running low', value: String(lowStock.length),
      note: outOfStock.length ? `${outOfStock.length} finished` : 'nothing urgent',
      tone: lowStock.length ? 'text-farm-error' : 'text-farm-on-surface' },
    { label: 'Spent on stock', value: formatINR(spend, true),
      note: `${movements.filter((m) => m.movement_type === 'purchase').length} purchases`,
      tone: 'text-farm-on-surface' },
    { label: 'Stores', value: String(warehouses.length),
      note: allBins.length ? `${allBins.length} bins` : 'main store',
      tone: 'text-farm-on-surface' },
  ];

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-lg">
        <div>
          <nav className="flex items-center gap-1.5 text-farm-outline text-xs uppercase tracking-widest mb-1">
            <span>Stock</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-farm-primary font-bold">
              {tab === 'storage' ? 'Storage' : tab === 'ledger' ? 'Ledger' : 'Overview'}
            </span>
          </nav>
          <h2 className="font-bold text-farm-on-surface tracking-tight" style={{ fontSize: '32px', lineHeight: '40px' }}>
            Stock &amp; storage
          </h2>
          <p className="text-farm-on-surface-variant text-sm mt-1">
            Seed, fertiliser, chemicals and diesel — what came in, what went out, what is left.
          </p>
        </div>

        {canEdit && (
          <div className="flex gap-2">
            <Button variant="secondary" icon="add"
              onClick={() => setItemDraft({
                name: '', category: 'fertilizer', unit: 'kg', reorderLevel: '',
                warehouseId: warehouses.find((w) => w.is_default)?.id ?? warehouses[0]?.id ?? '',
              })}>
              Add item
            </Button>
            {canManageStores && (
              <Button variant="secondary" icon="warehouse"
                onClick={() => setStoreDraft({
                  name: '', kind: 'godown', capacity: '', capacityUnit: 'quintal', location: '',
                })}>
                Add store
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Tabs + filters */}
      <div className="flex min-w-0 flex-wrap gap-3 items-start justify-between mb-lg">
        <TabBar tabs={tabs} active={tab} onChange={setTab} />
        <div className="flex min-w-0 w-full gap-2 xl:w-auto">
          <div className="relative min-w-0 flex-1 xl:flex-none">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-farm-outline">search</span>
            <input value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search stock…"
              className="w-full xl:w-56 bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 pl-9 pr-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm" />
          </div>
          {warehouses.length > 1 && (
            <select value={warehouseFilter} onChange={(e) => setWarehouseFilter(e.target.value)}
              className="max-w-[45%] bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm">
              <option value="all">All stores</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {/* ── Overview ── */}
      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
            {kpis.map((k) => (
              <div key={k.label} className="bg-white p-lg rounded-xl border border-farm-outline-variant/30">
                <span className="text-xs text-farm-outline uppercase tracking-wider font-medium">{k.label}</span>
                <p className={`text-[28px] font-bold mt-1 ${k.tone}`}>{k.value}</p>
                <p className="text-[12px] text-farm-outline mt-1">{k.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-12 gap-lg">
            <div className="col-span-12 lg:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
              <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30">
                <h3 className="text-base font-bold text-farm-on-surface">What is in stock</h3>
              </div>

              {filteredItems.length === 0 ? (
                <div className="p-12 text-center">
                  <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">inventory_2</span>
                  <p className="text-sm text-farm-outline mt-2">
                    {items.length === 0 ? 'No stock added yet.' : 'Nothing matches that search.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-farm-outline-variant/10">
                  {filteredItems.map((i) => {
                    const reorder = i.reorder_level != null ? Number(i.reorder_level) : null;
                    const pct = reorder && reorder > 0
                      ? Math.min(100, Math.round((i.quantity / (reorder * 3)) * 100)) : null;
                    const low = reorder != null && i.quantity <= reorder;
                    const store = warehouses.find((w) => w.id === i.warehouse_id);

                    return (
                      <div key={i.id} className="p-lg hover:bg-farm-surface-container-low/40 transition-colors">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="text-sm font-bold text-farm-on-surface">{i.name}</h4>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-farm-surface-container text-farm-on-surface-variant">
                                {inventoryCategoryLabels[i.category]}
                              </span>
                              {low && (
                                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-farm-error-container/50 text-farm-on-error-container">
                                  {i.quantity <= 0 ? 'Finished' : 'Running low'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-farm-outline mt-1">
                              {store ? store.name : 'No store'}
                              {reorder != null && ` • reorder at ${formatNumber(reorder)} ${i.unit}`}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="text-xl font-bold text-farm-on-surface">
                              {formatNumber(i.quantity, i.harvest_lot_id ? 2 : 1)}
                              <span className="text-xs text-farm-outline font-medium ml-1">{i.unit}</span>
                            </p>
                            {i.harvest_lot_id && (
                              <Link href={`/harvest#lot-${i.harvest_lot_id}`}
                                className="mt-2 inline-block text-xs font-bold text-farm-primary hover:underline">
                                View harvest lot
                              </Link>
                            )}
                            {canEdit && !i.harvest_lot_id && (
                              <div className="flex gap-1 mt-2 justify-end">
                                <button onClick={() => { setBuying(i); setQty(''); setPrice(''); setParty(''); }}
                                  className="px-2 py-1 rounded text-[11px] font-bold bg-farm-primary text-white hover:brightness-110">
                                  Add
                                </button>
                                <button onClick={() => { setUsing(i); setQty(''); setParty(''); }}
                                  className="px-2 py-1 rounded text-[11px] font-bold bg-white border border-farm-outline-variant/40 hover:bg-farm-surface-container-low">
                                  Use
                                </button>
                                <button onClick={() => setItemDraft({
                                  id: i.id, name: i.name, category: i.category, unit: i.unit,
                                  reorderLevel: reorder != null ? String(reorder) : '',
                                  warehouseId: i.warehouse_id ?? '',
                                })}
                                  className="p-1 rounded text-farm-outline hover:text-farm-primary" aria-label="Edit">
                                  <span className="material-symbols-outlined text-[16px]">edit</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {pct !== null && (
                          <div className="mt-3 h-1.5 bg-farm-surface-container rounded-full overflow-hidden">
                            <div className={`h-full transition-all duration-500 ${low ? 'bg-farm-error' : 'bg-farm-primary'}`}
                              style={{ width: `${Math.max(3, pct)}%` }} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="col-span-12 lg:col-span-4 flex flex-col gap-lg">
              <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                  Needs buying
                </h3>
                {lowStock.length === 0 && wetBins.length === 0 ? (
                  <div className="p-md rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-md">
                    <span className="material-symbols-outlined text-emerald-600 mt-0.5">check_circle</span>
                    <div>
                      <h4 className="text-xs font-bold text-emerald-900">Everything is stocked</h4>
                      <p className="text-[12px] text-emerald-800/70">Nothing below its reorder level.</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-md">
                    {lowStock.map((i) => (
                      <div key={i.id} className="p-md rounded-lg bg-farm-error-container/40 border border-farm-error/10 flex items-start gap-md">
                        <span className="material-symbols-outlined text-farm-error mt-0.5">inventory_2</span>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-farm-on-error-container">{i.name}</h4>
                          <p className="text-[12px] text-farm-on-error-container/70">
                            {formatNumber(i.quantity)} {i.unit} left, reorder at {formatNumber(Number(i.reorder_level))}
                          </p>
                          {canEdit && (
                            <button onClick={() => { setBuying(i); setQty(''); setPrice(''); setParty(''); }}
                              className="mt-sm text-[11px] font-bold uppercase text-farm-error hover:underline">
                              Buy now
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {wetBins.map((b) => (
                      <div key={b.id} className="p-md rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-md">
                        <span className="material-symbols-outlined text-amber-600 mt-0.5">humidity_high</span>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-xs font-bold text-amber-900">Bin {b.code} is damp</h4>
                          <p className="text-[12px] text-amber-800/70">
                            {b.moisture_pct}% moisture — above {MOISTURE_SAFE}%, grain can spoil.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!storageInUse && canManageStores && (
                <div className="bg-white rounded-xl border border-dashed border-farm-outline-variant/50 p-lg text-center">
                  <span className="material-symbols-outlined text-[32px] text-farm-outline-variant">warehouse</span>
                  <p className="text-sm font-bold text-farm-on-surface mt-2">More than one store?</p>
                  <p className="text-xs text-farm-outline mt-1 mb-3">
                    Add another godown or silo, or split one into bins, and a storage
                    view will appear here.
                  </p>
                  <Button variant="secondary" icon="add"
                    onClick={() => setStoreDraft({ name: '', kind: 'godown', capacity: '', capacityUnit: 'quintal', location: '' })}>
                    Add a store
                  </Button>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Storage ── */}
      {tab === 'storage' && (
        <div className="space-y-lg">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-md">
            {warehouses.map((w) => {
              const pct = w.bins.length > 0 && w.capacity && w.capacity > 0
                ? Math.min(100, Math.round((w.stored / w.capacity) * 100)) : null;
              const tone = fillTone(pct ?? 0);
              const active = w.id === selectedWarehouse?.id;

              return (
                <button key={w.id}
                  onClick={() => { setSelectedWarehouseId(w.id); setSelectedBinId(w.bins[0]?.id ?? null); }}
                  className={`text-left bg-white rounded-xl border p-lg transition-all ${
                    active
                      ? 'border-farm-primary ring-1 ring-farm-primary/30 shadow-md'
                      : 'border-farm-outline-variant/30 hover:border-farm-primary/50 hover:shadow-sm'
                  }`}>
                  <div className="flex items-start justify-between">
                    <div className="w-9 h-9 rounded-lg bg-farm-primary/10 text-farm-primary flex items-center justify-center">
                      <span className="material-symbols-outlined text-[20px]">{kindIcon(w.kind)}</span>
                    </div>
                    {w.is_default && (
                      <span className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-farm-secondary-fixed text-farm-on-secondary-fixed-variant">
                        Main
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-farm-on-surface mt-3 truncate">{w.name}</p>
                  <p className="text-[11px] text-farm-outline">
                    {w.bins.length} {w.bins.length === 1 ? 'bin' : 'bins'}
                    {w.location ? ` • ${w.location}` : ''}
                  </p>

                  {pct !== null ? (
                    <>
                      <div className="mt-3 h-1.5 bg-farm-surface-container rounded-full overflow-hidden">
                        <div className={`h-full transition-all duration-700 ${tone.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className={`text-[11px] font-bold mt-1.5 ${tone.text}`}>
                        {pct}% from bins · {formatNumber(w.stored)} of {formatNumber(w.capacity!)} {w.capacity_unit}
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-farm-outline mt-3">
                      {w.stored > 0 ? `${formatNumber(w.stored)} ${w.capacity_unit} in bins` : (
                        w.capacity ? `${formatNumber(w.capacity)} ${w.capacity_unit} capacity` : 'Capacity not set'
                      )}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {selectedHarvestStock.length > 0 && (
            <section className="rounded-xl border border-farm-outline-variant/30 bg-white p-lg">
              <h3 className="text-base font-bold">Harvest stock in {selectedWarehouse?.name}</h3>
              <ul className="mt-2 divide-y divide-farm-outline-variant/20">
                {selectedHarvestStock.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                    <Link href={`/harvest#lot-${item.harvest_lot_id}`} className="font-bold text-farm-primary hover:underline">
                      {item.name}
                    </Link>
                    <span>{formatNumber(item.quantity, 2)} {item.unit}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {selectedWarehouse && (
            <div className="grid grid-cols-12 gap-lg">
              <div className="col-span-12 lg:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
                <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-farm-on-surface truncate">{selectedWarehouse.name}</h3>
                    <p className="text-[11px] text-farm-outline">Tap a bin to see what is inside</p>
                  </div>
                  {canEdit && (
                    <Button variant="secondary" icon="add"
                      onClick={() => setBinDraft({
                        warehouseId: selectedWarehouse.id, code: '', crop: '',
                        quantity: '', capacity: '', unit: selectedWarehouse.capacity_unit,
                        moisture: '', notes: '',
                      })}>
                      Add bin
                    </Button>
                  )}
                </div>

                {selectedWarehouse.bins.length === 0 ? (
                  <div className="p-12 text-center">
                    <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">grid_view</span>
                    <p className="text-sm text-farm-outline mt-2 max-w-xs mx-auto">
                      No bins in this store yet. Add one for each compartment you want
                      to track separately.
                    </p>
                  </div>
                ) : (
                  <div className="p-lg grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
                    {selectedWarehouse.bins.map((b) => {
                      const pct = b.capacity && Number(b.capacity) > 0
                        ? Math.min(100, Math.round((Number(b.quantity) / Number(b.capacity)) * 100)) : 0;
                      const tone = fillTone(pct);
                      const active = b.id === selectedBin?.id;
                      const damp = b.moisture_pct != null && Number(b.moisture_pct) > MOISTURE_SAFE;

                      return (
                        <button key={b.id} onClick={() => setSelectedBinId(b.id)}
                          className={`relative aspect-square rounded-lg border-2 p-2 flex flex-col justify-between transition-all overflow-hidden ${
                            active
                              ? 'border-farm-primary ring-2 ring-farm-primary/30 shadow-md scale-[1.03]'
                              : 'border-farm-outline-variant/30 hover:border-farm-primary/60 hover:shadow-sm'
                          }`}
                          title={`${b.code}${b.crop ? ` · ${b.crop}` : ''} — ${pct}% full`}>
                          {/* fills from the bottom, like a real bin */}
                          <div className={`absolute inset-x-0 bottom-0 ${tone.bar} opacity-20 transition-all duration-500`}
                            style={{ height: `${pct}%` }} />
                          <div className="relative flex items-start justify-between">
                            <span className="text-[10px] font-mono font-bold text-farm-on-surface">{b.code}</span>
                            {damp && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
                          </div>
                          <div className="relative">
                            <p className="text-[10px] font-bold text-farm-on-surface truncate">{b.crop ?? '—'}</p>
                            <p className={`text-[10px] font-bold ${tone.text}`}>{pct}%</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="col-span-12 lg:col-span-4">
                {selectedBin ? (
                  <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg space-y-lg">
                    <div>
                      <p className="text-xs font-bold text-farm-outline uppercase tracking-widest">
                        Bin {selectedBin.code}
                      </p>
                      <h3 className="text-xl font-bold text-farm-on-surface mt-1">
                        {selectedBin.crop ?? 'Empty bin'}
                      </h3>
                      <p className="text-xs text-farm-outline mt-1">
                        Last updated {formatDate(selectedBin.updated_at)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-farm-surface-container rounded-lg">
                        <p className="text-[10px] text-farm-outline uppercase font-bold">In bin</p>
                        <p className="text-lg font-bold text-farm-on-surface">
                          {formatNumber(Number(selectedBin.quantity))}
                          <span className="text-[10px] text-farm-outline font-medium ml-1">{selectedBin.unit}</span>
                        </p>
                      </div>
                      <div className="p-3 bg-farm-surface-container rounded-lg">
                        <p className="text-[10px] text-farm-outline uppercase font-bold">Holds</p>
                        <p className="text-lg font-bold text-farm-on-surface">
                          {selectedBin.capacity ? formatNumber(Number(selectedBin.capacity)) : '—'}
                          {selectedBin.capacity && (
                            <span className="text-[10px] text-farm-outline font-medium ml-1">{selectedBin.unit}</span>
                          )}
                        </p>
                      </div>
                    </div>

                    {selectedBin.capacity && Number(selectedBin.capacity) > 0 && (() => {
                      const pct = Math.min(100, Math.round((Number(selectedBin.quantity) / Number(selectedBin.capacity)) * 100));
                      const tone = fillTone(pct);
                      return (
                        <div>
                          <div className="flex justify-between text-[11px] font-bold mb-1">
                            <span className="text-farm-outline uppercase tracking-wider">Fill</span>
                            <span className={tone.text}>{pct}%</span>
                          </div>
                          <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                            <div className={`h-full transition-all duration-700 ${tone.bar}`} style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })()}

                    <div>
                      <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-2">Moisture</h4>
                      {selectedBin.moisture_pct == null ? (
                        <p className="text-sm text-farm-outline">Not measured.</p>
                      ) : (
                        <>
                          <div className="flex items-baseline gap-2">
                            <span className={`text-2xl font-bold ${
                              Number(selectedBin.moisture_pct) > MOISTURE_SAFE ? 'text-amber-600' : 'text-farm-primary'
                            }`}>
                              {selectedBin.moisture_pct}%
                            </span>
                            <span className="text-xs text-farm-outline">safe below {MOISTURE_SAFE}%</span>
                          </div>
                          <div className="mt-2 h-2 bg-farm-surface-container rounded-full overflow-hidden relative">
                            <div className={`h-full ${Number(selectedBin.moisture_pct) > MOISTURE_SAFE ? 'bg-amber-500' : 'bg-farm-primary'}`}
                              style={{ width: `${Math.min(100, (Number(selectedBin.moisture_pct) / 25) * 100)}%` }} />
                            <div className="absolute top-0 bottom-0 w-px bg-farm-on-surface/40"
                              style={{ left: `${(MOISTURE_SAFE / 25) * 100}%` }} />
                          </div>
                          {Number(selectedBin.moisture_pct) > MOISTURE_SAFE && (
                            <p className="text-[11px] text-amber-700 mt-2 font-medium">
                              Too damp — dry it or the grain will spoil.
                            </p>
                          )}
                        </>
                      )}
                    </div>

                    {selectedBin.notes && (
                      <div>
                        <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-1">Note</h4>
                        <p className="text-sm text-farm-on-surface-variant">{selectedBin.notes}</p>
                      </div>
                    )}

                    {canEdit && (
                      <div className="flex gap-2 pt-2 border-t border-farm-outline-variant/20">
                        <Button variant="secondary"
                          onClick={() => setBinDraft({
                            id: selectedBin.id, warehouseId: selectedBin.warehouse_id,
                            code: selectedBin.code, crop: selectedBin.crop ?? '',
                            quantity: String(selectedBin.quantity),
                            capacity: selectedBin.capacity != null ? String(selectedBin.capacity) : '',
                            unit: selectedBin.unit,
                            moisture: selectedBin.moisture_pct != null ? String(selectedBin.moisture_pct) : '',
                            notes: selectedBin.notes ?? '',
                          })}>
                          Update reading
                        </Button>
                        <Button variant="ghost" loading={isPending}
                          onClick={() => run(() => deleteBinAction(selectedBin.id), {
                            onSuccess: () => { success('Bin removed.'); setSelectedBinId(null); },
                            onError: error,
                          })}>
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg text-center">
                    <span className="material-symbols-outlined text-[32px] text-farm-outline-variant">touch_app</span>
                    <p className="text-sm text-farm-outline mt-2">Pick a bin to see its details.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Ledger ── */}
      {tab === 'ledger' && (
        <div className="grid grid-cols-12 gap-lg">
          <div className="col-span-12 lg:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
            <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30">
              <h3 className="text-base font-bold text-farm-on-surface">Everything that moved</h3>
            </div>
            {movements.length === 0 ? (
              <div className="p-12 text-center">
                <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">receipt_long</span>
                <p className="text-sm text-farm-outline mt-2">Nothing has moved yet.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                      <th className="p-4">Item</th>
                      <th className="p-4">What happened</th>
                      <th className="p-4 text-right">Quantity</th>
                      <th className="p-4 text-right">Value</th>
                      <th className="p-4">Note</th>
                      <th className="p-4">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-farm-outline-variant/10">
                    {movements.map((m) => {
                      const inward = Number(m.quantity) > 0;
                      return (
                        <tr key={m.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                          <td className="p-4 text-sm font-bold text-farm-on-surface">{m.item_name}</td>
                          <td className="p-4">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                              inward ? 'bg-emerald-500/15 text-emerald-800' : 'bg-amber-500/15 text-amber-800'
                            }`}>
                              {movementTypeLabels[m.movement_type]}
                            </span>
                          </td>
                          <td className={`p-4 text-sm font-mono font-bold text-right ${inward ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {inward ? '+' : ''}{formatNumber(Number(m.quantity))} {m.item_unit}
                          </td>
                          <td className="p-4 text-sm font-mono text-right text-farm-on-surface">
                            {m.unit_price ? formatINR(Math.abs(Number(m.quantity)) * Number(m.unit_price)) : '—'}
                          </td>
                          <td className="p-4 text-xs text-farm-outline">{m.notes ?? '—'}</td>
                          <td className="p-4 text-xs font-mono text-farm-outline">{formatDate(m.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="col-span-12 lg:col-span-4">
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <h3 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-lg">
                Spending by kind
              </h3>
              {spendByCategory.length === 0 ? (
                <p className="text-sm text-farm-outline">No purchases recorded yet.</p>
              ) : (
                <div className="space-y-4">
                  {spendByCategory.map((row) => (
                    <div key={row.cat}>
                      <div className="flex justify-between text-xs font-bold mb-1">
                        <span className="text-farm-on-surface">{inventoryCategoryLabels[row.cat]}</span>
                        <span className="text-farm-outline font-mono">{formatINR(row.amount, true)}</span>
                      </div>
                      <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-farm-primary transition-all duration-700"
                          style={{ width: `${Math.max(4, row.pct)}%` }} />
                      </div>
                    </div>
                  ))}
                  <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-between text-sm font-bold">
                    <span>Total</span>
                    <span className="font-mono">{formatINR(spend)}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modals ── */}
      <Modal open={!!itemDraft} onClose={() => setItemDraft(null)} title={itemDraft?.id ? 'Edit item' : 'Add stock item'}>
        {itemDraft && (
          <form onSubmit={handleSaveItem} className="space-y-4">
            <Field label="Name" required>
              <Input required value={itemDraft.name}
                onChange={(e) => setItemDraft({ ...itemDraft, name: e.target.value })}
                placeholder="Soybean seed" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kind">
                <Select value={itemDraft.category}
                  onChange={(e) => setItemDraft({ ...itemDraft, category: e.target.value as InventoryCategory })}>
                  {(Object.keys(inventoryCategoryLabels) as InventoryCategory[]).map((c) => (
                    <option key={c} value={c}>{inventoryCategoryLabels[c]}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Measured in">
                <Select value={itemDraft.unit}
                  onChange={(e) => setItemDraft({ ...itemDraft, unit: e.target.value })}>
                  {commonUnits.map((u) => <option key={u} value={u}>{u}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Warn me at" hint="Leave empty for no warning.">
                <Input type="number" min="0" step="0.01" value={itemDraft.reorderLevel}
                  onChange={(e) => setItemDraft({ ...itemDraft, reorderLevel: e.target.value })}
                  placeholder="50" />
              </Field>
              <Field label="Kept in">
                <Select value={itemDraft.warehouseId}
                  onChange={(e) => setItemDraft({ ...itemDraft, warehouseId: e.target.value })}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setItemDraft(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!buying} onClose={() => setBuying(null)} title={`Add ${buying?.name ?? ''}`}>
        {buying && (
          <form onSubmit={handleBuy} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label={`How much (${buying.unit})`} required>
                <Input required type="number" min="0.01" step="0.01" value={qty}
                  onChange={(e) => setQty(e.target.value)} placeholder="100" />
              </Field>
              <Field label="Rate per unit" hint="Leave empty if not buying.">
                <Input type="number" min="0" step="0.01" value={price}
                  onChange={(e) => setPrice(e.target.value)} placeholder="85" />
              </Field>
            </div>
            <Field label="Bought from">
              <Input value={party} onChange={(e) => setParty(e.target.value)} placeholder="Sagar Beej Bhandar" />
            </Field>
            {Number(qty) > 0 && Number(price) > 0 && (
              <p className="text-sm bg-farm-surface-container-low rounded-lg p-3">
                Total <strong>{formatINR(Number(qty) * Number(price))}</strong> — this gets added
                to your season expenses automatically.
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Add to stock</Button>
              <Button type="button" variant="ghost" onClick={() => setBuying(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!using} onClose={() => setUsing(null)} title={`Take out ${using?.name ?? ''}`}>
        {using && (
          <form onSubmit={handleUse} className="space-y-4">
            <p className="text-sm text-farm-on-surface-variant">
              {formatNumber(using.quantity)} {using.unit} in stock right now.
            </p>
            <Field label={`How much (${using.unit})`} required>
              <Input required type="number" min="0.01" step="0.01" max={using.quantity} value={qty}
                onChange={(e) => setQty(e.target.value)} placeholder="10" />
            </Field>
            <Field label="What for">
              <Textarea rows={2} value={party} onChange={(e) => setParty(e.target.value)}
                placeholder="Sprayed in Tala" />
            </Field>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Take out</Button>
              <Button type="button" variant="ghost" onClick={() => setUsing(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!storeDraft} onClose={() => setStoreDraft(null)} title={storeDraft?.id ? 'Edit store' : 'Add a store'}>
        {storeDraft && (
          <form onSubmit={handleSaveStore} className="space-y-4">
            <Field label="Name" required>
              <Input required value={storeDraft.name}
                onChange={(e) => setStoreDraft({ ...storeDraft, name: e.target.value })}
                placeholder="Godown near Tala" />
            </Field>
            <Field label="What kind">
              <Select value={storeDraft.kind}
                onChange={(e) => setStoreDraft({ ...storeDraft, kind: e.target.value as WarehouseKind })}>
                {warehouseKinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="How much it holds" hint="Leave empty if unsure.">
                <Input type="number" min="0" step="0.01" value={storeDraft.capacity}
                  onChange={(e) => setStoreDraft({ ...storeDraft, capacity: e.target.value })}
                  placeholder="500" />
              </Field>
              <Field label="Measured in">
                <Select value={storeDraft.capacityUnit}
                  onChange={(e) => setStoreDraft({ ...storeDraft, capacityUnit: e.target.value })}>
                  {commonUnits.map((u) => <option key={u} value={u}>{u}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Where it is">
              <Input value={storeDraft.location}
                onChange={(e) => setStoreDraft({ ...storeDraft, location: e.target.value })}
                placeholder="Behind the main house" />
            </Field>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setStoreDraft(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!binDraft} onClose={() => setBinDraft(null)} title={binDraft?.id ? `Bin ${binDraft.code}` : 'Add a bin'}>
        {binDraft && (
          <form onSubmit={handleSaveBin} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bin number" required>
                <Input required value={binDraft.code}
                  onChange={(e) => setBinDraft({ ...binDraft, code: e.target.value })}
                  placeholder="B-01" />
              </Field>
              <Field label="In which store">
                <Select value={binDraft.warehouseId}
                  onChange={(e) => setBinDraft({ ...binDraft, warehouseId: e.target.value })}>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="What is inside">
              <Input value={binDraft.crop}
                onChange={(e) => setBinDraft({ ...binDraft, crop: e.target.value })}
                placeholder="Soybean" />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="How much">
                <Input type="number" min="0" step="0.01" value={binDraft.quantity}
                  onChange={(e) => setBinDraft({ ...binDraft, quantity: e.target.value })}
                  placeholder="120" />
              </Field>
              <Field label="Holds up to">
                <Input type="number" min="0" step="0.01" value={binDraft.capacity}
                  onChange={(e) => setBinDraft({ ...binDraft, capacity: e.target.value })}
                  placeholder="200" />
              </Field>
              <Field label="Unit">
                <Select value={binDraft.unit}
                  onChange={(e) => setBinDraft({ ...binDraft, unit: e.target.value })}>
                  {commonUnits.map((u) => <option key={u} value={u}>{u}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Moisture %" hint={`Above ${MOISTURE_SAFE}% grain can spoil.`}>
              <Input type="number" min="0" max="100" step="0.1" value={binDraft.moisture}
                onChange={(e) => setBinDraft({ ...binDraft, moisture: e.target.value })}
                placeholder="12.5" />
            </Field>
            <Field label="Note">
              <Textarea rows={2} value={binDraft.notes}
                onChange={(e) => setBinDraft({ ...binDraft, notes: e.target.value })} />
            </Field>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setBinDraft(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

/** Local pill switcher, matching the planner's header. */
function TabBar<T extends string>({
  tabs, active, onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="inline-flex items-center bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
            active === t.id
              ? 'bg-white shadow-sm text-farm-primary'
              : 'text-farm-on-surface-variant hover:text-farm-on-surface hover:bg-farm-surface-container-high/50'
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
