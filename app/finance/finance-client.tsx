'use client';

import { useMemo, useState } from 'react';
import { saveBudgetAction, saveTransactionAction } from '@/lib/actions';
import {
  expenseCategories, formatDate, formatINR, formatNumber, revenueCategories,
} from '@/lib/constants';
import type { Budget, FieldWithCrop, Transaction, TransactionKind } from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Tabs, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'summary' | 'byField' | 'entries' | 'budget';

type TransactionRow = Transaction & { field_name: string | null };

export function FinanceClient({
  transactions,
  budgets,
  fields,
  seasonName,
  canEdit,
  canSetBudget,
}: {
  transactions: TransactionRow[];
  budgets: Budget[];
  fields: FieldWithCrop[];
  seasonName: string | null;
  canEdit: boolean;
  canSetBudget: boolean;
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('summary');
  const [showForm, setShowForm] = useState(false);
  const [budgetForm, setBudgetForm] = useState<{ category: string; amount: string } | null>(
    null
  );

  const [kind, setKind] = useState<TransactionKind>('expense');
  const [category, setCategory] = useState('Seed');
  const [amount, setAmount] = useState('');
  const [party, setParty] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [occurredOn, setOccurredOn] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const totals = useMemo(() => {
    const expense = transactions
      .filter((t) => t.kind === 'expense')
      .reduce((s, t) => s + Number(t.amount), 0);
    const revenue = transactions
      .filter((t) => t.kind === 'revenue')
      .reduce((s, t) => s + Number(t.amount), 0);
    return { expense, revenue, profit: revenue - expense };
  }, [transactions]);

  /* Per-category and per-field roll-ups fall straight out of the optional
     field_id / season_id columns on transactions. Nothing is hardcoded. */
  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    transactions
      .filter((t) => t.kind === 'expense')
      .forEach((t) => map.set(t.category, (map.get(t.category) ?? 0) + Number(t.amount)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [transactions]);

  const byField = useMemo(() => {
    const map = new Map<string, { expense: number; revenue: number }>();
    transactions.forEach((t) => {
      const key = t.field_name ?? 'Whole farm';
      const entry = map.get(key) ?? { expense: 0, revenue: 0 };
      if (t.kind === 'expense') entry.expense += Number(t.amount);
      else entry.revenue += Number(t.amount);
      map.set(key, entry);
    });
    return [...map.entries()].sort((a, b) => b[1].expense - a[1].expense);
  }, [transactions]);

  const budgetRows = useMemo(
    () =>
      budgets
        .map((b) => {
          const spent = transactions
            .filter((t) => t.kind === 'expense' && t.category === b.category)
            .reduce((s, t) => s + Number(t.amount), 0);
          return { ...b, spent, planned: Number(b.planned_amount) };
        })
        .sort((a, b) => b.planned - a.planned),
    [budgets, transactions]
  );

  function resetForm() {
    setAmount('');
    setParty('');
    setNotes('');
    setFieldId('');
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        saveTransactionAction({
          kind,
          category,
          amount: Number(amount),
          party,
          fieldId: fieldId || null,
          occurredOn,
          notes,
        }),
      {
        onSuccess: () => {
          success(kind === 'expense' ? 'Expense saved.' : 'Income saved.');
          setShowForm(false);
          resetForm();
        },
        onError: error,
      }
    );
  }

  const categories = kind === 'expense' ? expenseCategories : revenueCategories;

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow={seasonName ?? 'All time'}
        title="Money"
        subtitle="What went out, what came in, and where"
        actions={
          canEdit ? (
            <Button
              icon="add"
              onClick={() => {
                setKind('expense');
                setCategory('Seed');
                setShowForm(true);
              }}
            >
              Add entry
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-md mb-xl">
        <StatCard
          label="Spent"
          value={formatINR(totals.expense, true)}
          icon="trending_down"
          tone="danger"
          footer={`${transactions.filter((t) => t.kind === 'expense').length} entries`}
        />
        <StatCard
          label="Earned"
          value={formatINR(totals.revenue, true)}
          icon="trending_up"
          tone="success"
          footer={`${transactions.filter((t) => t.kind === 'revenue').length} entries`}
        />
        <StatCard
          label={totals.profit >= 0 ? 'Profit' : 'Loss'}
          value={formatINR(Math.abs(totals.profit), true)}
          icon="account_balance"
          tone={totals.profit >= 0 ? 'success' : 'danger'}
          footer={seasonName ? `for ${seasonName}` : undefined}
        />
      </div>

      <div className="mb-lg">
        <Tabs<Tab>
          tabs={[
            { id: 'summary', label: 'Where it went' },
            { id: 'byField', label: 'Field by field' },
            { id: 'entries', label: 'All entries' },
            { id: 'budget', label: 'Budget' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {transactions.length === 0 && tab !== 'budget' ? (
        <EmptyState
          icon="account_balance_wallet"
          title="No money recorded yet"
          description="Add what you spend on seed, fertiliser, labour and diesel, and what you earn from selling. Buying stock or finishing a job also creates entries here on its own."
          action={
            canEdit ? (
              <Button icon="add" onClick={() => setShowForm(true)}>
                Add your first entry
              </Button>
            ) : undefined
          }
        />
      ) : tab === 'summary' ? (
        <div className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
          <h3 className="font-bold mb-4">Spending by head</h3>
          {byCategory.length === 0 ? (
            <p className="text-sm text-farm-outline">No expenses recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {byCategory.map(([cat, value]) => {
                const pct = totals.expense > 0 ? (value / totals.expense) * 100 : 0;
                return (
                  <div key={cat}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-semibold">{cat}</span>
                      <span className="text-farm-outline">
                        {formatINR(value)}{' '}
                        <span className="text-xs">({pct.toFixed(0)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                      <div
                        className="h-full bg-farm-primary rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : tab === 'byField' ? (
        <div className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-farm-surface-container-low">
                <tr className="text-left text-[11px] uppercase tracking-wider text-farm-outline">
                  <th className="px-4 py-3 font-bold">Field</th>
                  <th className="px-4 py-3 font-bold text-right">Spent</th>
                  <th className="px-4 py-3 font-bold text-right">Earned</th>
                  <th className="px-4 py-3 font-bold text-right">Net</th>
                  <th className="px-4 py-3 font-bold text-right">Per acre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/20">
                {byField.map(([name, value]) => {
                  const net = value.revenue - value.expense;
                  const field = fields.find((f) => f.name === name);
                  const acres = field ? Number(field.area_acres) : 0;
                  return (
                    <tr key={name} className="hover:bg-farm-surface-container-low/50">
                      <td className="px-4 py-3 font-semibold">{name}</td>
                      <td className="px-4 py-3 text-right text-red-700">
                        {formatINR(value.expense)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700">
                        {value.revenue > 0 ? formatINR(value.revenue) : '—'}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-bold ${
                          net >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {formatINR(net)}
                      </td>
                      <td className="px-4 py-3 text-right text-farm-outline">
                        {acres > 0 ? formatINR(value.expense / acres) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'entries' ? (
        <div className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-farm-surface-container-low">
                <tr className="text-left text-[11px] uppercase tracking-wider text-farm-outline">
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Head</th>
                  <th className="px-4 py-3 font-bold">Field</th>
                  <th className="px-4 py-3 font-bold">Who</th>
                  <th className="px-4 py-3 font-bold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/20">
                {transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-farm-surface-container-low/50">
                    <td className="px-4 py-3 text-farm-outline whitespace-nowrap">
                      {formatDate(t.occurred_on)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Badge tone={t.kind === 'expense' ? 'danger' : 'success'}>
                          {t.kind === 'expense' ? 'Out' : 'In'}
                        </Badge>
                        <span className="font-semibold">{t.category}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-farm-outline">{t.field_name ?? '—'}</td>
                    <td className="px-4 py-3 text-farm-outline">{t.party ?? '—'}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold whitespace-nowrap ${
                        t.kind === 'expense' ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {t.kind === 'expense' ? '−' : '+'}
                      {formatINR(Number(t.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold">Budget vs actual</h3>
              <p className="text-xs text-farm-outline">
                {seasonName
                  ? `Planned amounts for ${seasonName}`
                  : 'Create a season first'}
              </p>
            </div>
            {canSetBudget && seasonName && (
              <Button
                variant="secondary"
                icon="add"
                className="h-9 text-xs"
                onClick={() => setBudgetForm({ category: 'Seed', amount: '' })}
              >
                Set budget
              </Button>
            )}
          </div>

          {budgetRows.length === 0 ? (
            <p className="text-sm text-farm-outline">
              No budgets set. Decide how much you plan to spend on each head, and
              this page will warn you when you go over.
            </p>
          ) : (
            <div className="space-y-4">
              {budgetRows.map((row) => {
                const pct = row.planned > 0 ? (row.spent / row.planned) * 100 : 0;
                const over = row.spent > row.planned;
                return (
                  <div key={row.id}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-semibold">{row.category}</span>
                      <span className={over ? 'text-red-700 font-bold' : 'text-farm-outline'}>
                        {formatINR(row.spent)} of {formatINR(row.planned)}
                        {over && ' • over'}
                      </span>
                    </div>
                    <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-red-500' : 'bg-farm-primary'
                        }`}
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add entry */}
      <Modal
        open={showForm}
        title="Add money entry"
        onClose={() => setShowForm(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'revenue'] as TransactionKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setKind(k);
                  setCategory(k === 'expense' ? 'Seed' : 'Crop Sale');
                }}
                className={`h-11 rounded-lg text-sm font-bold transition-all ${
                  kind === k
                    ? k === 'expense'
                      ? 'bg-red-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'bg-farm-surface-container text-farm-on-surface-variant'
                }`}
              >
                {k === 'expense' ? 'Money went out' : 'Money came in'}
              </button>
            ))}
          </div>

          <Field label="Amount" required>
            <Input
              type="number"
              required
              min="1"
              inputMode="numeric"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="5000"
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="What for">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date">
              <Input
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Which field" hint="Gives you per-field costs.">
              <Select value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
                <option value="">Whole farm</option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={kind === 'expense' ? 'Paid to' : 'Received from'}>
              <Input
                value={party}
                onChange={(e) => setParty(e.target.value)}
                placeholder="Krishi Kendra"
              />
            </Field>
          </div>

          <Field label="Note">
            <Textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Two bags of urea"
            />
          </Field>

          <div className="flex gap-2 pt-2">
            <Button type="submit" loading={isPending} className="flex-1">
              Save entry
            </Button>
            <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Set budget */}
      <Modal
        open={!!budgetForm}
        title="Set a budget"
        description={seasonName ? `For ${seasonName}` : undefined}
        onClose={() => setBudgetForm(null)}
      >
        {budgetForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              run(
                () =>
                  saveBudgetAction({
                    category: budgetForm.category,
                    plannedAmount: Number(budgetForm.amount),
                  }),
                {
                  onSuccess: () => {
                    success('Budget saved.');
                    setBudgetForm(null);
                  },
                  onError: error,
                }
              );
            }}
            className="space-y-4"
          >
            <Field label="Head">
              <Select
                value={budgetForm.category}
                onChange={(e) =>
                  setBudgetForm({ ...budgetForm, category: e.target.value })
                }
              >
                {expenseCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Planned amount" required>
              <Input
                type="number"
                required
                min="0"
                inputMode="numeric"
                autoFocus
                value={budgetForm.amount}
                onChange={(e) => setBudgetForm({ ...budgetForm, amount: e.target.value })}
                placeholder="20000"
              />
            </Field>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                Save budget
              </Button>
              <Button type="button" variant="secondary" onClick={() => setBudgetForm(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
