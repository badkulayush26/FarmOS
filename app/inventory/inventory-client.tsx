'use client';

import { useState } from 'react';
import {
  recordMovementAction, recordPurchaseAction, saveInventoryItemAction,
} from '@/lib/actions';
import {
  commonUnits, formatDate, formatINR, formatNumber,
  inventoryCategoryLabels, movementTypeLabels,
} from '@/lib/constants';
import type {
  InventoryCategory, InventoryItemWithBalance, MovementType,
} from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Tabs, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'stock' | 'history';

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

type ItemDraft = {
  id?: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  reorderLevel: string;
  storageLocation: string;
};

const emptyItem: ItemDraft = {
  name: '',
  category: 'fertilizer',
  unit: 'kg',
  reorderLevel: '',
  storageLocation: '',
};

export function InventoryClient({
  items,
  movements,
  canEdit,
}: {
  items: InventoryItemWithBalance[];
  movements: MovementRow[];
  canEdit: boolean;
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('stock');
  const [query, setQuery] = useState('');
  const [itemDraft, setItemDraft] = useState<ItemDraft | null>(null);
  const [stockIn, setStockIn] = useState<InventoryItemWithBalance | null>(null);
  const [stockOut, setStockOut] = useState<InventoryItemWithBalance | null>(null);

  // Purchase form
  const [inQty, setInQty] = useState('');
  const [inPrice, setInPrice] = useState('');
  const [inSupplier, setInSupplier] = useState('');

  // Issue / wastage form
  const [outQty, setOutQty] = useState('');
  const [outType, setOutType] = useState<'consumption' | 'sale' | 'wastage'>('consumption');
  const [outNotes, setOutNotes] = useState('');

  const lowStock = items.filter(
    (i) => i.reorder_level != null && i.quantity <= Number(i.reorder_level)
  );

  const visible = items.filter(
    (i) => !query || i.name.toLowerCase().includes(query.toLowerCase())
  );

  function handleSaveItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemDraft) return;

    run(
      () =>
        saveInventoryItemAction({
          id: itemDraft.id,
          name: itemDraft.name,
          category: itemDraft.category,
          unit: itemDraft.unit,
          reorderLevel: itemDraft.reorderLevel ? Number(itemDraft.reorderLevel) : null,
          storageLocation: itemDraft.storageLocation,
        }),
      {
        onSuccess: () => {
          success(itemDraft.id ? 'Item updated.' : 'Item added.');
          setItemDraft(null);
        },
        onError: error,
      }
    );
  }

  function handleStockIn(e: React.FormEvent) {
    e.preventDefault();
    if (!stockIn) return;

    run(
      () =>
        recordPurchaseAction({
          itemId: stockIn.id,
          quantity: Number(inQty),
          unitPrice: inPrice ? Number(inPrice) : null,
          supplier: inSupplier,
        }),
      {
        onSuccess: () => {
          success(
            inPrice
              ? 'Stock added and the expense recorded in Money.'
              : 'Stock added.'
          );
          setStockIn(null);
          setInQty('');
          setInPrice('');
          setInSupplier('');
        },
        onError: error,
      }
    );
  }

  function handleStockOut(e: React.FormEvent) {
    e.preventDefault();
    if (!stockOut) return;

    run(
      () =>
        recordMovementAction({
          itemId: stockOut.id,
          quantity: Number(outQty),
          movementType: outType,
          notes: outNotes,
        }),
      {
        onSuccess: () => {
          success('Recorded.');
          setStockOut(null);
          setOutQty('');
          setOutNotes('');
        },
        onError: error,
      }
    );
  }

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Store room"
        title="Inventory"
        subtitle="Seed, fertiliser, pesticide, diesel and harvested produce"
        actions={
          canEdit ? (
            <Button icon="add" onClick={() => setItemDraft({ ...emptyItem })}>
              Add item
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-xl">
        <StatCard label="Items tracked" value={items.length} icon="inventory_2" />
        <StatCard
          label="Running low"
          value={lowStock.length}
          icon="warning"
          tone={lowStock.length > 0 ? 'danger' : 'success'}
        />
        <StatCard
          label="Out of stock"
          value={items.filter((i) => i.quantity <= 0).length}
          icon="production_quantity_limits"
        />
        <StatCard label="Entries logged" value={movements.length} icon="receipt_long" />
      </div>

      {lowStock.length > 0 && (
        <div className="mb-lg bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <span className="material-symbols-outlined text-red-600">error</span>
          <div className="text-sm">
            <p className="font-bold text-red-900">Time to buy more</p>
            <p className="text-red-800 text-xs mt-0.5">
              {lowStock
                .map((i) => `${i.name} (${formatNumber(i.quantity)} ${i.unit} left)`)
                .join(', ')}
            </p>
          </div>
        </div>
      )}

      <div className="mb-lg">
        <Tabs<Tab>
          tabs={[
            { id: 'stock', label: 'What is in store' },
            { id: 'history', label: 'In and out log' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon="inventory_2"
          title="Nothing in store yet"
          description="Add the things you buy and use — urea, DAP, seed, diesel. Then record every purchase and every use, and the balance stays correct on its own."
          action={
            canEdit ? (
              <Button icon="add" onClick={() => setItemDraft({ ...emptyItem })}>
                Add your first item
              </Button>
            ) : undefined
          }
        />
      ) : tab === 'stock' ? (
        <div className="space-y-3">
          <Input
            placeholder="Search item…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
            {visible.map((item) => {
              const low =
                item.reorder_level != null && item.quantity <= Number(item.reorder_level);
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-lg space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold truncate">{item.name}</h3>
                      <p className="text-xs text-farm-outline">
                        {inventoryCategoryLabels[item.category]}
                        {item.storage_location && ` • ${item.storage_location}`}
                      </p>
                    </div>
                    {low && <Badge tone="danger">Low</Badge>}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span
                      className={`text-3xl font-bold ${
                        item.quantity <= 0
                          ? 'text-red-600'
                          : low
                            ? 'text-amber-600'
                            : 'text-farm-on-surface'
                      }`}
                    >
                      {formatNumber(item.quantity)}
                    </span>
                    <span className="text-sm font-semibold text-farm-outline">
                      {item.unit}
                    </span>
                  </div>

                  {item.reorder_level != null && (
                    <p className="text-[11px] text-farm-outline">
                      Buy more below {formatNumber(Number(item.reorder_level))} {item.unit}
                    </p>
                  )}

                  {canEdit && (
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="primary"
                        icon="add"
                        className="flex-1 h-9 text-xs"
                        onClick={() => setStockIn(item)}
                      >
                        Bought
                      </Button>
                      <Button
                        variant="secondary"
                        icon="remove"
                        className="flex-1 h-9 text-xs"
                        onClick={() => setStockOut(item)}
                      >
                        Used
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-9 w-9 px-0"
                        aria-label={`Edit ${item.name}`}
                        onClick={() =>
                          setItemDraft({
                            id: item.id,
                            name: item.name,
                            category: item.category,
                            unit: item.unit,
                            reorderLevel:
                              item.reorder_level != null ? String(item.reorder_level) : '',
                            storageLocation: item.storage_location ?? '',
                          })
                        }
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : movements.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title="No entries yet"
          description="Every purchase and use shows here, newest first."
        />
      ) : (
        <div className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-farm-surface-container-low">
                <tr className="text-left text-[11px] uppercase tracking-wider text-farm-outline">
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Item</th>
                  <th className="px-4 py-3 font-bold">What happened</th>
                  <th className="px-4 py-3 font-bold text-right">Quantity</th>
                  <th className="px-4 py-3 font-bold text-right">Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/20">
                {movements.map((m) => (
                  <tr key={m.id} className="hover:bg-farm-surface-container-low/50">
                    <td className="px-4 py-3 text-farm-outline whitespace-nowrap">
                      {formatDate(m.created_at)}
                    </td>
                    <td className="px-4 py-3 font-semibold">{m.item_name}</td>
                    <td className="px-4 py-3">
                      <Badge tone={m.quantity > 0 ? 'success' : 'warning'}>
                        {movementTypeLabels[m.movement_type]}
                      </Badge>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                        m.quantity > 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {m.quantity > 0 ? '+' : ''}
                      {formatNumber(Number(m.quantity))} {m.item_unit}
                    </td>
                    <td className="px-4 py-3 text-right text-farm-outline whitespace-nowrap">
                      {m.unit_price ? formatINR(Number(m.unit_price)) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / edit item */}
      <Modal
        open={!!itemDraft}
        title={itemDraft?.id ? 'Edit item' : 'Add item'}
        onClose={() => setItemDraft(null)}
      >
        {itemDraft && (
          <form onSubmit={handleSaveItem} className="space-y-4">
            <Field label="Item name" required>
              <Input
                required
                autoFocus
                value={itemDraft.name}
                onChange={(e) => setItemDraft({ ...itemDraft, name: e.target.value })}
                placeholder="Urea"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Type">
                <Select
                  value={itemDraft.category}
                  onChange={(e) =>
                    setItemDraft({
                      ...itemDraft,
                      category: e.target.value as InventoryCategory,
                    })
                  }
                >
                  {(Object.keys(inventoryCategoryLabels) as InventoryCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {inventoryCategoryLabels[c]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Measured in">
                <Select
                  value={itemDraft.unit}
                  onChange={(e) => setItemDraft({ ...itemDraft, unit: e.target.value })}
                >
                  {commonUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Warn me below" hint="Leave blank for no warning.">
                <Input
                  type="number"
                  min="0"
                  inputMode="decimal"
                  value={itemDraft.reorderLevel}
                  onChange={(e) =>
                    setItemDraft({ ...itemDraft, reorderLevel: e.target.value })
                  }
                  placeholder="100"
                />
              </Field>
              <Field label="Kept where">
                <Input
                  value={itemDraft.storageLocation}
                  onChange={(e) =>
                    setItemDraft({ ...itemDraft, storageLocation: e.target.value })
                  }
                  placeholder="Store room"
                />
              </Field>
            </div>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                {itemDraft.id ? 'Save changes' : 'Add item'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setItemDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stock in */}
      <Modal
        open={!!stockIn}
        title={`Bought ${stockIn?.name ?? ''}`}
        description="Enter the rate and this also gets recorded as an expense."
        onClose={() => setStockIn(null)}
      >
        {stockIn && (
          <form onSubmit={handleStockIn} className="space-y-4">
            <Field label={`How much (${stockIn.unit})`} required>
              <Input
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                autoFocus
                value={inQty}
                onChange={(e) => setInQty(e.target.value)}
                placeholder="50"
              />
            </Field>
            <Field label={`Rate per ${stockIn.unit}`} hint="Leave blank if you do not want an expense entry.">
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={inPrice}
                onChange={(e) => setInPrice(e.target.value)}
                placeholder="270"
              />
            </Field>
            <Field label="Bought from">
              <Input
                value={inSupplier}
                onChange={(e) => setInSupplier(e.target.value)}
                placeholder="Sagar Krishi Kendra"
              />
            </Field>

            {inQty && inPrice && (
              <p className="text-sm bg-farm-surface-container-low rounded-lg p-3">
                Total:{' '}
                <strong className="text-farm-primary">
                  {formatINR(Number(inQty) * Number(inPrice))}
                </strong>
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                Record purchase
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStockIn(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stock out */}
      <Modal
        open={!!stockOut}
        title={`Used ${stockOut?.name ?? ''}`}
        onClose={() => setStockOut(null)}
      >
        {stockOut && (
          <form onSubmit={handleStockOut} className="space-y-4">
            <p className="text-sm text-farm-outline">
              In store now:{' '}
              <strong className="text-farm-on-surface">
                {formatNumber(stockOut.quantity)} {stockOut.unit}
              </strong>
            </p>

            <Field label={`How much (${stockOut.unit})`} required>
              <Input
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                autoFocus
                value={outQty}
                onChange={(e) => setOutQty(e.target.value)}
                placeholder="20"
              />
            </Field>

            <Field label="Reason">
              <Select
                value={outType}
                onChange={(e) =>
                  setOutType(e.target.value as 'consumption' | 'sale' | 'wastage')
                }
              >
                <option value="consumption">Used on the farm</option>
                <option value="sale">Sold</option>
                <option value="wastage">Spoiled or wasted</option>
              </Select>
            </Field>

            <Field label="Note">
              <Textarea
                rows={2}
                value={outNotes}
                onChange={(e) => setOutNotes(e.target.value)}
                placeholder="Sprayed on Tala field"
              />
            </Field>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                Record
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStockOut(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
