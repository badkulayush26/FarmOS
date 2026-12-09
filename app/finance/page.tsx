import { AppShell } from '@/components/layout/app-shell';
import { getFinanceFields, getFinanceLedger, getFinanceSummary } from '@/lib/finance-queries';
import { getBudgets, requireMembership } from '@/lib/queries';
import type { TransactionKind } from '@/lib/types';
import { FinanceClient, type FinanceTab } from './finance-client';

export const dynamic = 'force-dynamic';

export default async function FinancePage({ searchParams: routeSearchParams }: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await routeSearchParams;
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const activeSeason = membership.activeSeason;
  const season = searchParams.period === 'all' ? null : activeSeason;
  const requestedTab = searchParams.tab;
  const tab: FinanceTab = requestedTab === 'byField' || requestedTab === 'entries' || (requestedTab === 'budget' && season)
    ? requestedTab
    : 'summary';
  const field = searchParams.field;
  const fieldId = typeof field === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(field)
    ? field.toLowerCase()
    : undefined;
  const kind: TransactionKind | undefined = searchParams.kind === 'expense' || searchParams.kind === 'revenue'
    ? searchParams.kind
    : undefined;
  const query = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 150) : '';
  const page = typeof searchParams.page === 'string' ? Number(searchParams.page) : 1;
  const filters = { fieldId, query, kind, page: Number.isInteger(page) && page > 0 && page <= 2147483647 ? page : 1 };

  const [summary, ledger, budgets, fields] = await Promise.all([
    getFinanceSummary(orgId, season, true),
    tab === 'entries' ? getFinanceLedger(orgId, season, filters) : null,
    tab === 'budget' && season ? getBudgets(orgId, season.id) : [],
    getFinanceFields(orgId, season?.id),
  ]);

  return (
    <AppShell membership={membership}>
      <FinanceClient
        summary={summary}
        ledger={ledger}
        filters={filters}
        tab={tab}
        budgets={budgets}
        fields={fields}
        season={season}
        activeSeason={activeSeason}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canSetBudget={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
