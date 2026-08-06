'use client';

import { useMemo, useState } from 'react';
import { saveBudgetAction, saveTransactionAction } from '@/lib/actions';
import {
  expenseCategories, formatDate, formatINR, formatNumber, revenueCategories,
} from '@/lib/constants';
import type { Budget, FieldWithCrop, Transaction, TransactionKind } from '@/lib/types';
import {
  Button, Field, Input, Modal, Select, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'summary' | 'byField' | 'entries' | 'budget';

type TransactionRow = Transaction & { field_name: string | null };

export function FinanceClient({
  transactions, budgets, fields, seasonName, canEdit, canSetBudget,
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
  const [budgetForm, setBudgetForm] = useState<{ category: string; amount: string } | null>(null);
  const [expandedField, setExpandedField] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | TransactionKind>('all');

  const [kind, setKind] = useState<TransactionKind>('expense');
  const [category, setCategory] = useState(expenseCategories[0]);
  const [amount, setAmount] = useState('');
  const [party, setParty] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [occurredOn, setOccurredOn] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const spent = transactions.filter((t) => t.kind === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0);
  const earned = transactions.filter((t) => t.kind === 'revenue')
    .reduce((s, t) => s + Number(t.amount), 0);
  const net = earned - spent;

  const totalAcres = fields.reduce((s, f) => s + Number(f.area_acres), 0);
  const perAcre = totalAcres > 0 ? spent / totalAcres : 0;

  /* Every roll-up below falls out of the optional field_id and season_id
     columns on transactions. Nothing here is hardcoded. */

  const byCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const t of transactions) {
      if (t.kind !== 'expense') continue;
      totals.set(t.category, (totals.get(t.category) ?? 0) + Number(t.amount));
    }
    const max = Math.max(1, ...totals.values());
    return [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, value]) => ({
        cat, value,
        pct: Math.round((value / max) * 100),
        share: spent > 0 ? Math.round((value / spent) * 100) : 0,
      }));
  }, [transactions, spent]);

  const byMonth = useMemo(() => {
    const totals = new Map<string, { expense: number; revenue: number }>();
    for (const t of transactions) {
      const key = t.occurred_on.slice(0, 7);
      const row = totals.get(key) ?? { expense: 0, revenue: 0 };
      row[t.kind] += Number(t.amount);
      totals.set(key, row);
    }
    const rows = [...totals.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-6);
    const max = Math.max(1, ...rows.flatMap(([, r]) => [r.expense, r.revenue]));
    return rows.map(([key, r]) => ({
      key,
      label: new Date(key + '-01').toLocaleDateString('en-IN', { month: 'short' }),
      ...r,
      expensePct: (r.expense / max) * 100,
      revenuePct: (r.revenue / max) * 100,
    }));
  }, [transactions]);

  const fieldCosts = useMemo(() => {
    return fields.map((f) => {
      const rows = transactions.filter((t) => t.field_id === f.id);
      const fExpense = rows.filter((t) => t.kind === 'expense')
        .reduce((s, t) => s + Number(t.amount), 0);
      const fRevenue = rows.filter((t) => t.kind === 'revenue')
        .reduce((s, t) => s + Number(t.amount), 0);

      const cats = new Map<string, number>();
      for (const t of rows) {
        if (t.kind !== 'expense') continue;
        cats.set(t.category, (cats.get(t.category) ?? 0) + Number(t.amount));
      }
      const acres = Number(f.area_acres);
      return {
        field: f,
        expense: fExpense,
        revenue: fRevenue,
        net: fRevenue - fExpense,
        perAcre: acres > 0 ? fExpense / acres : 0,
        categories: [...cats.entries()].sort((a, b) => b[1] - a[1]),
        rows: rows.slice(0, 8),
      };
    }).sort((a, b) => b.expense - a.expense);
  }, [fields, transactions]);

  const maxFieldExpense = Math.max(1, ...fieldCosts.map((f) => f.expense));

  /** Untagged spending never reaches per-field costs, so it gets called out. */
  const untagged = transactions.filter((t) => t.kind === 'expense' && !t.field_id)
    .reduce((s, t) => s + Number(t.amount), 0);

  const budgetRows = useMemo(() => {
    const actuals = new Map<string, number>();
    for (const t of transactions) {
      if (t.kind !== 'expense') continue;
      actuals.set(t.category, (actuals.get(t.category) ?? 0) + Number(t.amount));
    }
    const planned = new Map(budgets.map((b) => [b.category, Number(b.planned_amount)]));
    const cats = new Set([...planned.keys(), ...actuals.keys()]);
    return [...cats].map((cat) => {
      const plan = planned.get(cat) ?? 0;
      const actual = actuals.get(cat) ?? 0;
      return {
        cat, plan, actual,
        pct: plan > 0 ? Math.round((actual / plan) * 100) : null,
        over: plan > 0 && actual > plan,
      };
    }).sort((a, b) => b.actual - a.actual);
  }, [transactions, budgets]);

  const plannedTotal = budgets.reduce((s, b) => s + Number(b.planned_amount), 0);

  const visibleEntries = transactions.filter((t) => {
    if (kindFilter !== 'all' && t.kind !== kindFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [t.category, t.party ?? '', t.field_name ?? '', t.notes ?? '']
      .some((s) => s.toLowerCase().includes(q));
  });

  function resetForm() {
    setKind('expense'); setCategory(expenseCategories[0]); setAmount('');
    setParty(''); setFieldId(''); setNotes('');
    setOccurredOn(new Date().toISOString().slice(0, 10));
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!Number(amount)) return;
    run(
      () => saveTransactionAction({
        kind, category, amount: Number(amount), party,
        fieldId: fieldId || null, occurredOn, notes,
      }),
      {
        onSuccess: () => {
          success(kind === 'expense' ? 'Expense recorded.' : 'Income recorded.');
          setShowForm(false); resetForm();
        },
        onError: error,
      }
    );
  }

  function handleBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!budgetForm || !Number(budgetForm.amount)) return;
    run(
      () => saveBudgetAction({
        category: budgetForm.category,
        plannedAmount: Number(budgetForm.amount),
      }),
      { onSuccess: () => { success('Budget set.'); setBudgetForm(null); }, onError: error }
    );
  }

  const kpis = [
    { label: 'Spent', value: formatINR(spent, true), note: seasonName ?? 'all time', tone: 'text-farm-on-surface' },
    { label: 'Earned', value: formatINR(earned, true), note: earned ? 'from sales' : 'nothing yet', tone: 'text-farm-on-surface' },
    { label: net >= 0 ? 'Profit' : 'Loss', value: formatINR(Math.abs(net), true),
      note: earned ? 'income minus costs' : 'no income yet',
      tone: net >= 0 ? 'text-emerald-700' : 'text-farm-error' },
    { label: 'Cost per acre', value: formatINR(perAcre, true),
      note: `${formatNumber(totalAcres)} acres`, tone: 'text-farm-on-surface' },
  ];

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-lg">
        <div>
          <nav className="flex items-center gap-1.5 text-farm-outline text-xs uppercase tracking-widest mb-1">
            <span>Money</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-farm-primary font-bold">
              {tab === 'byField' ? 'Per field' : tab === 'entries' ? 'All entries' : tab === 'budget' ? 'Budget' : 'Summary'}
            </span>
          </nav>
          <h2 className="font-bold text-farm-on-surface tracking-tight" style={{ fontSize: '32px', lineHeight: '40px' }}>
            Money
          </h2>
          <p className="text-farm-on-surface-variant text-sm mt-1">
            {seasonName ? `${seasonName} — what went out, what came in` : 'What went out, what came in'}
          </p>
        </div>
        {canEdit && (
          <Button icon="add" onClick={() => { resetForm(); setShowForm(true); }}>
            Record money
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between mb-lg">
        <TabBar
          tabs={[
            { id: 'summary' as Tab, label: 'Summary' },
            { id: 'byField' as Tab, label: 'Per field' },
            { id: 'entries' as Tab, label: 'All entries' },
            { id: 'budget' as Tab, label: 'Budget' },
          ]}
          active={tab}
          onChange={setTab}
        />
        {tab === 'entries' && (
          <div className="flex gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-farm-outline">search</span>
              <input value={search} onChange={(e) => setSearch(e.target.value)}
                placeholder="Search entries…"
                className="w-full sm:w-52 bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 pl-9 pr-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm" />
            </div>
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as 'all' | TransactionKind)}
              className="bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm">
              <option value="all">Everything</option>
              <option value="expense">Only spending</option>
              <option value="revenue">Only income</option>
            </select>
          </div>
        )}
      </div>

      {/* ── Summary ── */}
      {tab === 'summary' && (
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
            <div className="col-span-12 lg:col-span-7 bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <div className="flex justify-between items-center mb-lg">
                <div>
                  <h3 className="text-lg font-bold text-farm-on-surface">Money in and out</h3>
                  <p className="text-sm text-farm-outline">Month by month</p>
                </div>
                <div className="flex gap-md items-center">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-farm-error/70" />
                    <span className="text-[12px] font-bold">Out</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-farm-primary" />
                    <span className="text-[12px] font-bold">In</span>
                  </div>
                </div>
              </div>

              {byMonth.length === 0 ? (
                <div className="h-56 flex flex-col items-center justify-center text-center">
                  <span className="material-symbols-outlined text-[40px] text-farm-outline-variant mb-2">bar_chart</span>
                  <p className="text-sm text-farm-outline">Nothing recorded yet.</p>
                </div>
              ) : (
                <div className="h-56 flex items-end justify-between gap-4 px-2">
                  {byMonth.map((m) => (
                    <div key={m.key} className="flex-1 flex flex-col items-center gap-2 h-full">
                      <div className="relative w-full flex items-end justify-center gap-1 flex-1">
                        <div className="w-5 bg-farm-error/60 rounded-t transition-all duration-500"
                          style={{ height: `${Math.max(1, m.expensePct)}%` }}
                          title={`Out ${formatINR(m.expense)}`} />
                        <div className="w-5 bg-farm-primary rounded-t transition-all duration-500"
                          style={{ height: `${Math.max(1, m.revenuePct)}%` }}
                          title={`In ${formatINR(m.revenue)}`} />
                      </div>
                      <span className="text-[11px] text-farm-outline font-bold uppercase">{m.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="col-span-12 lg:col-span-5 flex flex-col gap-lg">
              <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                <h3 className="text-base font-bold text-farm-on-surface mb-lg">Where the money went</h3>
                {byCategory.length === 0 ? (
                  <p className="text-sm text-farm-outline">No spending recorded yet.</p>
                ) : (
                  <div className="space-y-4">
                    {byCategory.slice(0, 7).map((row) => (
                      <div key={row.cat}>
                        <div className="flex justify-between text-xs font-bold mb-1">
                          <span className="text-farm-on-surface">{row.cat}</span>
                          <span className="text-farm-outline font-mono">
                            {formatINR(row.value, true)} · {row.share}%
                          </span>
                        </div>
                        <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                          <div className="h-full bg-farm-primary transition-all duration-700"
                            style={{ width: `${Math.max(4, row.pct)}%` }} />
                        </div>
                      </div>
                    ))}
                    <div className="pt-3 border-t border-farm-outline-variant/20 flex justify-between text-sm font-bold">
                      <span>Total spent</span>
                      <span className="font-mono">{formatINR(spent)}</span>
                    </div>
                  </div>
                )}
              </div>

              {untagged > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-lg flex items-start gap-md">
                  <span className="material-symbols-outlined text-amber-600 mt-0.5">info</span>
                  <div>
                    <h4 className="text-xs font-bold text-amber-900">
                      {formatINR(untagged)} not linked to any field
                    </h4>
                    <p className="text-[12px] text-amber-800/70 mt-1">
                      That spending will not show in per-field costs. Pick a field when
                      recording money to see the true cost of each one.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ── Per field ── */}
      {tab === 'byField' && (
        <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30">
            <h3 className="text-base font-bold text-farm-on-surface">Cost of each field</h3>
            <p className="text-[11px] text-farm-outline">Tap a field to see what the money went on</p>
          </div>

          {fieldCosts.length === 0 ? (
            <p className="p-12 text-center text-sm text-farm-outline">No fields yet.</p>
          ) : (
            <div className="divide-y divide-farm-outline-variant/10">
              {fieldCosts.map((fc) => {
                const open = expandedField === fc.field.id;
                return (
                  <div key={fc.field.id}>
                    <button onClick={() => setExpandedField(open ? null : fc.field.id)}
                      className="w-full text-left p-lg hover:bg-farm-surface-container-low/40 transition-colors">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`material-symbols-outlined text-farm-outline transition-transform ${open ? 'rotate-90' : ''}`}>
                            chevron_right
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-farm-on-surface truncate">{fc.field.name}</p>
                            <p className="text-xs text-farm-outline">
                              {formatNumber(Number(fc.field.area_acres))} acres
                              {fc.field.crop ? ` • ${fc.field.crop}` : ''}
                              {fc.perAcre > 0 && ` • ${formatINR(fc.perAcre, true)}/acre`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-lg font-bold font-mono text-farm-on-surface">
                            {formatINR(fc.expense, true)}
                          </p>
                          {fc.revenue > 0 && (
                            <p className={`text-[11px] font-bold ${fc.net >= 0 ? 'text-emerald-700' : 'text-farm-error'}`}>
                              {fc.net >= 0 ? '+' : '−'}{formatINR(Math.abs(fc.net), true)} net
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 bg-farm-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-farm-primary transition-all duration-700"
                          style={{ width: `${Math.max(1, (fc.expense / maxFieldExpense) * 100)}%` }} />
                      </div>
                    </button>

                    {open && (
                      <div className="px-lg pb-lg bg-farm-surface-container-low/30">
                        {fc.categories.length === 0 ? (
                          <p className="text-sm text-farm-outline py-4">
                            Nothing recorded against this field yet.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-lg pt-2">
                            <div>
                              <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-3">
                                What it went on
                              </h4>
                              <div className="space-y-3">
                                {fc.categories.map(([cat, value]) => (
                                  <div key={cat}>
                                    <div className="flex justify-between text-xs font-bold mb-1">
                                      <span className="text-farm-on-surface">{cat}</span>
                                      <span className="text-farm-outline font-mono">{formatINR(value)}</span>
                                    </div>
                                    <div className="h-1.5 bg-white rounded-full overflow-hidden">
                                      <div className="h-full bg-farm-tertiary"
                                        style={{ width: `${Math.max(4, (value / fc.expense) * 100)}%` }} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div>
                              <h4 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-3">
                                Recent entries
                              </h4>
                              <div className="space-y-2">
                                {fc.rows.map((t) => (
                                  <div key={t.id} className="flex items-center justify-between gap-3 text-xs py-1.5 border-b border-farm-outline-variant/10 last:border-0">
                                    <div className="min-w-0">
                                      <p className="font-semibold text-farm-on-surface truncate">{t.category}</p>
                                      <p className="text-farm-outline">
                                        {formatDate(t.occurred_on)}{t.party ? ` • ${t.party}` : ''}
                                      </p>
                                    </div>
                                    <span className={`font-mono font-bold shrink-0 ${
                                      t.kind === 'expense' ? 'text-farm-error' : 'text-emerald-700'
                                    }`}>
                                      {t.kind === 'expense' ? '−' : '+'}{formatINR(Number(t.amount))}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {untagged > 0 && (
            <div className="px-lg py-md bg-amber-50 border-t border-amber-200 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900">Not linked to any field</span>
              <span className="text-sm font-mono font-bold text-amber-900">{formatINR(untagged)}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Entries ── */}
      {tab === 'entries' && (
        <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex justify-between items-center">
            <h3 className="text-base font-bold text-farm-on-surface">
              All entries ({visibleEntries.length})
            </h3>
            <span className="text-xs font-mono font-bold text-farm-outline">
              out {formatINR(spent, true)} · in {formatINR(earned, true)}
            </span>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="p-12 text-center">
              <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">receipt_long</span>
              <p className="text-sm text-farm-outline mt-2">
                {transactions.length === 0 ? 'Nothing recorded yet.' : 'Nothing matches.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                    <th className="p-4">Date</th>
                    <th className="p-4">In or out</th>
                    <th className="p-4">What for</th>
                    <th className="p-4">Field</th>
                    <th className="p-4">Who</th>
                    <th className="p-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-farm-outline-variant/10">
                  {visibleEntries.map((t) => (
                    <tr key={t.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                      <td className="p-4 text-xs font-mono text-farm-outline">{formatDate(t.occurred_on)}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          t.kind === 'expense'
                            ? 'bg-farm-error-container/50 text-farm-on-error-container'
                            : 'bg-emerald-500/15 text-emerald-800'
                        }`}>
                          {t.kind === 'expense' ? 'Spent' : 'Earned'}
                        </span>
                      </td>
                      <td className="p-4 text-sm font-bold text-farm-on-surface">{t.category}</td>
                      <td className="p-4 text-xs text-farm-on-surface">{t.field_name ?? '—'}</td>
                      <td className="p-4 text-xs text-farm-outline">{t.party ?? '—'}</td>
                      <td className={`p-4 text-sm font-mono font-bold text-right ${
                        t.kind === 'expense' ? 'text-farm-error' : 'text-emerald-700'
                      }`}>
                        {t.kind === 'expense' ? '−' : '+'}{formatINR(Number(t.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── Budget ── */}
      {tab === 'budget' && (
        <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex justify-between items-center gap-3">
            <div>
              <h3 className="text-base font-bold text-farm-on-surface">Planned against actual</h3>
              <p className="text-[11px] text-farm-outline">
                {seasonName ? `For ${seasonName}` : 'Set a season in Settings to plan a budget'}
              </p>
            </div>
            {canSetBudget && seasonName && (
              <Button variant="secondary" icon="add"
                onClick={() => setBudgetForm({ category: expenseCategories[0], amount: '' })}>
                Set budget
              </Button>
            )}
          </div>

          {budgetRows.length === 0 ? (
            <div className="p-12 text-center">
              <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">savings</span>
              <p className="text-sm text-farm-outline mt-2 max-w-sm mx-auto">
                No budget set and nothing spent yet. Set a limit per category and this
                page will show how much of it you have used.
              </p>
            </div>
          ) : (
            <>
              <div className="p-lg space-y-lg">
                {budgetRows.map((b) => (
                  <div key={b.cat}>
                    <div className="flex justify-between items-baseline text-sm mb-1.5">
                      <span className="font-bold text-farm-on-surface">{b.cat}</span>
                      <span className="font-mono text-xs">
                        <span className={b.over ? 'text-farm-error font-bold' : 'text-farm-on-surface'}>
                          {formatINR(b.actual)}
                        </span>
                        <span className="text-farm-outline">
                          {b.plan > 0 ? ` of ${formatINR(b.plan)}` : ' · no budget set'}
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 bg-farm-surface-container rounded-full overflow-hidden">
                      <div className={`h-full transition-all duration-700 ${
                          b.over ? 'bg-farm-error' : b.pct != null && b.pct > 80 ? 'bg-amber-500' : 'bg-farm-primary'
                        }`}
                        style={{ width: `${Math.min(100, b.pct ?? 0)}%` }} />
                    </div>
                    {b.over && (
                      <p className="text-[11px] text-farm-error font-bold mt-1">
                        Over by {formatINR(b.actual - b.plan)}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="px-lg py-md bg-farm-surface-container-low border-t border-farm-outline-variant/20 flex justify-between text-sm font-bold">
                <span>Planned {formatINR(plannedTotal)}</span>
                <span className={spent > plannedTotal && plannedTotal > 0 ? 'text-farm-error' : ''}>
                  Spent {formatINR(spent)}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Record money */}
      <Modal open={showForm} onClose={() => setShowForm(false)} title="Record money">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'revenue'] as TransactionKind[]).map((k) => (
              <button key={k} type="button"
                onClick={() => {
                  setKind(k);
                  setCategory(k === 'expense' ? expenseCategories[0] : revenueCategories[0]);
                }}
                className={`py-3 rounded-xl text-sm font-bold border-2 transition-all ${
                  kind === k
                    ? k === 'expense'
                      ? 'border-farm-error bg-farm-error-container/30 text-farm-on-error-container'
                      : 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-farm-outline-variant/40 text-farm-on-surface-variant hover:border-farm-primary'
                }`}>
                {k === 'expense' ? 'Money went out' : 'Money came in'}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="What for" required>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {(kind === 'expense' ? expenseCategories : revenueCategories).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="How much" required>
              <Input required type="number" min="0.01" step="0.01" value={amount}
                onChange={(e) => setAmount(e.target.value)} placeholder="2500" />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Which field" hint="Needed for per-field costs.">
              <Select value={fieldId} onChange={(e) => setFieldId(e.target.value)}>
                <option value="">Whole farm</option>
                {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
            </Field>
            <Field label="Date">
              <Input type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
            </Field>
          </div>

          <Field label={kind === 'expense' ? 'Paid to' : 'Received from'}>
            <Input value={party} onChange={(e) => setParty(e.target.value)}
              placeholder={kind === 'expense' ? 'Sagar Beej Bhandar' : 'Mandi'} />
          </Field>

          <Field label="Note">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          <div className="flex gap-2 pt-2">
            <Button type="submit" loading={isPending}>Save</Button>
            <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </form>
      </Modal>

      {/* Set budget */}
      <Modal open={!!budgetForm} onClose={() => setBudgetForm(null)} title="Set a budget">
        {budgetForm && (
          <form onSubmit={handleBudget} className="space-y-4">
            <Field label="For what">
              <Select value={budgetForm.category}
                onChange={(e) => setBudgetForm({ ...budgetForm, category: e.target.value })}>
                {expenseCategories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Limit for the season" required>
              <Input required type="number" min="0" step="1" value={budgetForm.amount}
                onChange={(e) => setBudgetForm({ ...budgetForm, amount: e.target.value })}
                placeholder="50000" />
            </Field>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setBudgetForm(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function TabBar<T extends string>({
  tabs, active, onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="inline-flex items-center bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm overflow-x-auto">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all whitespace-nowrap ${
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
