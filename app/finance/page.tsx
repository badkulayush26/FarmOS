import { AppShell } from '@/components/layout/app-shell';
import {
  getBudgets, getFields, getTransactions, requireMembership,
} from '@/lib/queries';
import { FinanceClient } from './finance-client';

export const dynamic = 'force-dynamic';

export default async function FinancePage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const seasonId = membership.activeSeason?.id;

  const [transactions, budgets, fields] = await Promise.all([
    getTransactions(orgId, seasonId),
    getBudgets(orgId, seasonId),
    getFields(orgId, seasonId),
  ]);

  return (
    <AppShell membership={membership}>
      <FinanceClient
        transactions={transactions}
        budgets={budgets}
        fields={fields}
        seasonName={membership.activeSeason?.name ?? null}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canSetBudget={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
