'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';

import Link from 'next/link';
import { useState } from 'react';
import { saveBudgetAction, saveTransactionAction } from '@/lib/actions';
import {
  expenseCategories, formatNumber, revenueCategories,
} from '@/lib/constants';
import { financePeriodLabel, financeToday, formatFinanceDate, formatRecordedINR } from '@/lib/finance-period';
import type { FinanceField, FinanceLedger, FinanceSummary } from '@/lib/finance-queries';
import type { Budget, Season, TransactionKind } from '@/lib/types';
import {
  Button, Field, Input, Modal, Select, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

export type FinanceTab = 'summary' | 'byField' | 'entries' | 'budget';

const tabs: { id: FinanceTab; label: string }[] = [
  { id: 'summary', label: 'Summary' },
  { id: 'byField', label: 'Per field' },
  { id: 'entries', label: 'All entries' },
  { id: 'budget', label: 'Budget' },
];

export function FinanceClient({
  summary, ledger, filters, tab, budgets, fields, season, activeSeason, canEdit, canSetBudget,
}: {
  summary: FinanceSummary;
  ledger: FinanceLedger | null;
  filters: { fieldId?: string; kind?: TransactionKind; query: string };
  tab: FinanceTab;
  budgets: Budget[];
  fields: FinanceField[];
  season: Season | null;
  activeSeason: Season | null;
  canEdit: boolean;
  canSetBudget: boolean;
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [showForm, setShowForm] = useState(false);
  const [budgetForm, setBudgetForm] = useState<{ category: string; amount: string } | null>(null);
  const [expandedField, setExpandedField] = useState<string | null>(null);

  const [kind, setKind] = useState<TransactionKind>('expense');
  const [category, setCategory] = useState(expenseCategories[0]);
  const [amount, setAmount] = useState('');
  const [party, setParty] = useState('');
  const [fieldId, setFieldId] = useState('');
  const [occurredOn, setOccurredOn] = useState(financeToday);
  const [notes, setNotes] = useState('');

  const { expense: spent, revenue: earned, unassigned_expense: untagged } = summary;
  const net = earned - spent;
  const totalAcres = fields.reduce((sum, field) => sum + Number(field.area_acres), 0);
  const perAcre = totalAcres > 0 ? spent / totalAcres : null;

  const maxCategory = summary.categories[0]?.expense ?? 1;
  const byCategory = summary.categories.map(({ category, expense }) => ({
    cat: category,
    value: expense,
    pct: (expense / maxCategory) * 100,
    share: Math.round((expense / spent) * 100),
  }));

  const maxMonthly = Math.max(1, ...summary.months.flatMap((month) => [month.expense, month.revenue]));
  const byMonth = summary.months.map(({ month, expense, revenue }) => ({
    key: month,
    label: new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', {
      month: 'short', year: '2-digit', timeZone: 'UTC',
    }),
    expense,
    revenue,
    expensePct: (expense / maxMonthly) * 100,
    revenuePct: (revenue / maxMonthly) * 100,
  }));

  const totalsByField = new Map(summary.fields.map((field) => [field.field_id, field]));
  const fieldCosts = fields.map((field) => {
    const { expense, revenue, categories } = totalsByField.get(field.id) ?? { expense: 0, revenue: 0, categories: [] };
    const acres = Number(field.area_acres);
    return { field, expense, revenue, categories, perAcre: acres > 0 ? expense / acres : null };
  }).sort((a, b) => b.expense - a.expense);
  const maxFieldExpense = Math.max(1, fieldCosts[0]?.expense ?? 0);

  const actuals = new Map(summary.categories.map(({ category, expense }) => [category, expense]));
  const planned = new Map(budgets.map((budget) => [budget.category, Number(budget.planned_amount)]));
  const budgetRows = [...new Set([...planned.keys(), ...actuals.keys()])].map((cat) => {
    const plan = planned.get(cat) ?? 0;
    const actual = actuals.get(cat) ?? 0;
    return {
      cat, plan, actual, hasPlan: planned.has(cat),
      pct: plan > 0 ? Math.round((actual / plan) * 100) : null,
      over: planned.has(cat) && actual > plan,
    };
  }).sort((a, b) => b.actual - a.actual);
  const plannedTotal = budgets.reduce((sum, budget) => sum + Number(budget.planned_amount), 0);
  const budgetCategories = [...new Set([...expenseCategories, ...planned.keys(), ...actuals.keys()])];
  const viewingAll = Boolean(activeSeason && !season);
  const filteredField = fields.find((field) => field.id === filters.fieldId);

  function financeUrl(nextTab: FinanceTab, options: {
    allTime?: boolean; fieldId?: string; page?: number; query?: string; kind?: TransactionKind;
  } = {}) {
    const params = new URLSearchParams();
    if (nextTab !== 'summary') params.set('tab', nextTab);
    if (options.allTime ?? viewingAll) params.set('period', 'all');
    if (options.fieldId) params.set('field', options.fieldId);
    if (options.query) params.set('q', options.query);
    if (options.kind) params.set('kind', options.kind);
    if (options.page && options.page > 1) params.set('page', String(options.page));
    const query = params.toString();
    return `/finance${query ? `?${query}` : ''}`;
  }

  function resetForm() {
    setKind('expense'); setCategory(expenseCategories[0]); setAmount('');
    setParty(''); setFieldId(''); setNotes('');
    setOccurredOn(financeToday());
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!Number(amount)) return;
    run(
      () => saveTransactionAction({
        expectedOrganization,
        kind, category, amount: Number(amount), party,
        fieldId: fieldId || null, occurredOn, notes,
      }),
      {
        onSuccess: () => {
          const outsidePeriod = season && (occurredOn < season.start_date || Boolean(season.end_date && occurredOn > season.end_date));
          const message = kind === 'expense' ? 'Expense recorded.' : 'Income recorded.';
          success(outsidePeriod ? `${message} Find this dated entry under All time.` : message);
          setShowForm(false); resetForm();
        },
        onError: error,
      }
    );
  }

  function handleBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!budgetForm || budgetForm.amount === '' || Number(budgetForm.amount) < 0) return;
    run(
      () => saveBudgetAction({
        expectedOrganization,
        category: budgetForm.category,
        plannedAmount: Number(budgetForm.amount),
      }),
      { onSuccess: () => { success('Budget set.'); setBudgetForm(null); }, onError: error }
    );
  }

  const kpis = [
    { label: 'Recorded expenses', value: formatRecordedINR(spent), note: 'Money paid out', tone: 'text-farm-on-surface' },
    { label: 'Recorded income', value: formatRecordedINR(earned), note: 'Money received', tone: 'text-farm-on-surface' },
    { label: 'Recorded balance', value: formatRecordedINR(net),
      note: 'Recorded income less expenses', tone: net >= 0 ? 'text-emerald-700' : 'text-farm-error' },
    { label: 'Cost per mapped acre', value: perAcre === null ? '—' : formatRecordedINR(perAcre),
      note: `${formatNumber(totalAcres)} mapped acres`, tone: 'text-farm-on-surface' },
  ];

  return (
    <div className="p-4 sm:p-gutter max-w-[1600px] mx-auto w-full">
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
            {financePeriodLabel(season)}
          </p>
        </div>
        {canEdit && (
          <Button icon="add" onClick={() => { resetForm(); setShowForm(true); }}>
            Record money
          </Button>
        )}
      </div>

      <p className="text-sm text-farm-on-surface-variant mb-md">
        Figures reflect recorded payments and receipts. Unpaid sales are tracked in{' '}
        <Link href="/harvest" className="font-semibold text-farm-primary hover:underline">Harvest</Link>.
      </p>
      {activeSeason && (
        <div className="mb-md flex gap-4 text-sm font-semibold">
          <Link href={financeUrl(tab, { ...filters, allTime: false })} aria-current={season ? 'page' : undefined}
            className={season ? 'text-farm-primary underline' : 'text-farm-outline hover:underline'}>Active season</Link>
          <Link href={financeUrl(tab === 'budget' ? 'summary' : tab, { ...filters, allTime: true })} aria-current={viewingAll ? 'page' : undefined}
            className={viewingAll ? 'text-farm-primary underline' : 'text-farm-outline hover:underline'}>All time</Link>
        </div>
      )}
      <div className="flex flex-wrap gap-3 items-start sm:items-center justify-between mb-lg">
        <nav aria-label="Money views" className="flex max-w-full min-w-0 flex-wrap items-center gap-1 bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm">
          {tabs.filter(({ id }) => id !== 'budget' || season).map(({ id, label }) => (
            <Link key={id} href={financeUrl(id)} aria-current={tab === id ? 'page' : undefined}
              className={`flex min-h-11 items-center px-2 sm:px-4 text-xs font-bold rounded-lg whitespace-nowrap ${tab === id
                ? 'bg-white shadow-sm text-farm-primary'
                : 'text-farm-on-surface-variant hover:bg-farm-surface-container-high/50'}`}>
              {label}
            </Link>
          ))}
        </nav>
        {tab === 'entries' && (
          <form action="/finance" method="get" key={`${filters.query}/${filters.kind ?? ''}/${filters.fieldId ?? ''}`} className="flex flex-wrap gap-2 w-full sm:w-auto">
            <input type="hidden" name="tab" value="entries" />
            {viewingAll && <input type="hidden" name="period" value="all" />}
            {filters.fieldId && <input type="hidden" name="field" value={filters.fieldId} />}
            <div className="w-full sm:w-44">
              <Input name="q" defaultValue={filters.query} maxLength={150} placeholder="Search entries…" aria-label="Search entries" />
            </div>
            <div className="flex-1 sm:flex-none sm:w-36">
              <Select name="kind" defaultValue={filters.kind ?? ''} aria-label="Entry type">
                <option value="">Everything</option>
                <option value="expense">Only expenses</option>
                <option value="revenue">Only income</option>
              </Select>
            </div>
            <Button type="submit" variant="secondary" icon="search">Filter</Button>
          </form>
        )}
      </div>

      {/* ── Summary ── */}
      {tab === 'summary' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-md mb-xl">
            {kpis.map((k) => (
              <div key={k.label} className="min-w-0 bg-white p-3 sm:p-lg rounded-xl border border-farm-outline-variant/30">
                <span className="text-xs text-farm-outline uppercase tracking-wider font-medium">{k.label}</span>
                <p className={`text-lg sm:text-2xl font-bold mt-1 [overflow-wrap:anywhere] ${k.tone}`}>{k.value}</p>
                <p className="text-[12px] text-farm-outline mt-1">{k.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-12 gap-lg">
            <div className="col-span-12 lg:col-span-7 bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <div className="flex justify-between items-center mb-lg">
                <div>
                  <h3 className="text-lg font-bold text-farm-on-surface">Money in and out</h3>
                  <p className="text-sm text-farm-outline">Latest six months with entries</p>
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
                          style={{ height: `${m.expensePct}%` }}
                          title={`Out ${formatRecordedINR(m.expense)}`} />
                        <div className="w-5 bg-farm-primary rounded-t transition-all duration-500"
                          style={{ height: `${m.revenuePct}%` }}
                          title={`In ${formatRecordedINR(m.revenue)}`} />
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
                    {byCategory.map((row) => (
                      <div key={row.cat}>
                        <div className="flex justify-between text-xs font-bold mb-1">
                          <span className="text-farm-on-surface">{row.cat}</span>
                          <span className="text-farm-outline font-mono">
                            {formatRecordedINR(row.value)} · {row.share}%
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
                      <span className="font-mono">{formatRecordedINR(spent)}</span>
                    </div>
                  </div>
                )}
              </div>

              {untagged > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-lg flex items-start gap-md">
                  <span className="material-symbols-outlined text-amber-600 mt-0.5">info</span>
                  <div>
                    <h4 className="text-xs font-bold text-amber-900">
                      {formatRecordedINR(untagged)} not linked to any field
                    </h4>
                    <p className="text-[12px] text-amber-800/70 mt-1">
                      Whole-farm expenses are included in the totals above. Choose a field when recording a field expense.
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
            <p className="text-[11px] text-farm-outline">Open a field to see its recorded income, expenses and entries</p>
            <Link href="/reports/field-margin" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-farm-primary hover:underline">
              Field-season margin statement
            </Link>
          </div>

          {fieldCosts.length === 0 ? (
            <p className="p-12 text-center text-sm text-farm-outline">No fields yet.</p>
          ) : (
            <div className="divide-y divide-farm-outline-variant/10">
              {fieldCosts.map((fc) => {
                const open = expandedField === fc.field.id;
                return (
                  <div key={fc.field.id}>
                    <button onClick={() => setExpandedField(open ? null : fc.field.id)} aria-expanded={open}
                      className="w-full text-left p-lg hover:bg-farm-surface-container-low/40 transition-colors">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`material-symbols-outlined text-farm-outline transition-transform ${open ? 'rotate-90' : ''}`}>
                            chevron_right
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-farm-on-surface truncate">{fc.field.name}{fc.field.code ? ` · ${fc.field.code}` : ''}</p>
                            <p className="text-xs text-farm-outline">
                              {formatNumber(Number(fc.field.area_acres))} acres
                              {fc.field.crop ? ` • ${fc.field.crop}` : ''}
                              {fc.perAcre !== null && fc.perAcre > 0 && ` • ${formatRecordedINR(fc.perAcre)}/acre`}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-lg font-bold font-mono text-farm-on-surface">
                            {formatRecordedINR(fc.expense)}
                          </p>
                          {fc.revenue > 0 && (
                            <p className="text-[11px] font-bold text-emerald-700">{formatRecordedINR(fc.revenue)} income</p>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 h-1.5 bg-farm-surface-container rounded-full overflow-hidden">
                        <div className="h-full bg-farm-primary transition-all duration-700"
                          style={{ width: `${(fc.expense / maxFieldExpense) * 100}%` }} />
                      </div>
                    </button>

                    {open && (
                      <div className="px-lg pb-lg bg-farm-surface-container-low/30">
                        {fc.categories.length > 0 && (
                          <div className="space-y-3 py-4">
                            {fc.categories.map(({ category, expense }) => (
                              <div key={category}>
                                <div className="flex justify-between text-xs font-bold mb-1">
                                  <span className="text-farm-on-surface">{category}</span>
                                  <span className="text-farm-outline font-mono">{formatRecordedINR(expense)}</span>
                                </div>
                                <div className="h-1.5 bg-white rounded-full overflow-hidden">
                                  <div className="h-full bg-farm-tertiary" style={{ width: `${(expense / fc.expense) * 100}%` }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {fc.expense > 0 || fc.revenue > 0 ? (
                          <Link href={financeUrl('entries', { fieldId: fc.field.id })} className="inline-block py-2 text-sm font-semibold text-farm-primary hover:underline">
                            View this field’s entries
                          </Link>
                        ) : (
                          <p className="text-sm text-farm-outline py-4">Nothing recorded against this field yet.</p>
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
              <span className="text-sm font-mono font-bold text-amber-900">{formatRecordedINR(untagged)}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Entries ── */}
      {ledger && (
        <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex justify-between items-center">
            <h3 className="text-base font-bold text-farm-on-surface">
              {filteredField ? `${filteredField.name}${filteredField.code ? ` · ${filteredField.code}` : ''} entries` : 'All entries'} ({ledger.entry_count})
            </h3>
            {filters.fieldId && (
              <Link href={financeUrl('entries', { query: filters.query, kind: filters.kind })} className="text-sm font-semibold text-farm-primary hover:underline">
                Clear field filter
              </Link>
            )}
          </div>

          {ledger.entries.length === 0 ? (
            <div className="p-12 text-center">
              <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">receipt_long</span>
              <p className="text-sm text-farm-outline mt-2">
                {summary.entry_count === 0 ? 'Nothing recorded for this period yet.' : 'No matching entries.'}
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
                  {ledger.entries.map((t) => (
                    <tr key={t.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                      <td className="p-4 text-xs font-mono text-farm-outline">{formatFinanceDate(t.occurred_on)}</td>
                      <td className="p-4">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          t.kind === 'expense'
                            ? 'bg-farm-error-container/50 text-farm-on-error-container'
                            : 'bg-emerald-500/15 text-emerald-800'
                        }`}>
                          {t.kind === 'expense' ? 'Expense' : 'Income'}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-farm-on-surface">
                        <p className="font-bold">{t.category}</p>
                        {t.notes && <p className="mt-1 text-xs text-farm-outline break-words max-w-64">{t.notes}</p>}
                      </td>
                      <td className="p-4 text-xs text-farm-on-surface">
                        {t.field_name ?? '—'}{t.field_code ? ` · ${t.field_code}` : ''}
                      </td>
                      <td className="p-4 text-xs text-farm-outline">{t.party ?? '—'}</td>
                      <td className={`p-4 text-sm font-mono font-bold text-right ${
                        t.kind === 'expense' ? 'text-farm-error' : 'text-emerald-700'
                      }`}>
                        {t.kind === 'expense' ? '−' : '+'}{formatRecordedINR(Number(t.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {ledger.page_count > 1 && (
            <nav aria-label="Entry pages" className="px-lg py-md border-t border-farm-outline-variant/20 flex items-center justify-between gap-3 text-sm">
              <span className="text-farm-outline">Page {ledger.page} of {ledger.page_count}</span>
              <div className="flex gap-4 font-semibold text-farm-primary">
                {ledger.page > 1 && <Link href={financeUrl('entries', { ...filters, page: ledger.page - 1 })} className="hover:underline">Previous</Link>}
                {ledger.page < ledger.page_count && <Link href={financeUrl('entries', { ...filters, page: ledger.page + 1 })} className="hover:underline">Next</Link>}
              </div>
            </nav>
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
                {financePeriodLabel(season)}
              </p>
            </div>
            {canSetBudget && season && (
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
                          {formatRecordedINR(b.actual)}
                        </span>
                        <span className="text-farm-outline">
                          {b.hasPlan ? ` of ${formatRecordedINR(b.plan)}` : ' · no budget set'}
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
                        Over by {formatRecordedINR(b.actual - b.plan)}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <div className="px-lg py-md bg-farm-surface-container-low border-t border-farm-outline-variant/20 flex justify-between text-sm font-bold">
                <span>Planned {formatRecordedINR(plannedTotal)}</span>
                <span className={spent > plannedTotal && plannedTotal > 0 ? 'text-farm-error' : ''}>
                  Spent {formatRecordedINR(spent)}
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
                {fields.map((f) => <option key={f.id} value={f.id}>{f.name}{f.code ? ` · ${f.code}` : ''}</option>)}
              </Select>
            </Field>
            <Field label="Payment date" required>
              <Input required type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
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
                {budgetCategories.map((c) => <option key={c} value={c}>{c}</option>)}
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
