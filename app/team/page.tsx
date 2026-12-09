import { AppShell } from '@/components/layout/app-shell';
import { farmDate } from '@/lib/farm-date';
import { getLabourAttendance, getWorkerPayables, getWorkerPayments } from '@/lib/labour-queries';
import { getActivities, getWorkers, requireMembership } from '@/lib/queries';
import { TeamClient } from './team-client';

export const dynamic = 'force-dynamic';

export default async function TeamPage({
  searchParams: routeSearchParams,
}: {
  searchParams: Promise<{ tab?: string; paymentPage?: string; paymentWorker?: string }>;
}) {
  const searchParams = await routeSearchParams;
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const today = farmDate();
  const requestedPage = Number(searchParams.paymentPage);
  const paymentPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1000000
    ? requestedPage : 1;
  const paymentWorker = typeof searchParams.paymentWorker === 'string'
    && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(searchParams.paymentWorker)
    ? searchParams.paymentWorker : undefined;

  const [workers, history, activities, payables, payments] = await Promise.all([
    getWorkers(orgId),
    getLabourAttendance(orgId, today),
    getActivities(orgId, 200),
    getWorkerPayables(orgId),
    getWorkerPayments(orgId, paymentPage, paymentWorker),
  ]);

  return (
    <AppShell membership={membership}>
      <TeamClient
        key={`${searchParams.tab ?? 'today'}:${paymentPage}:${paymentWorker ?? ''}`}
        workers={workers}
        today={today}
        history={history}
        activities={activities}
        payables={payables}
        payments={payments.rows}
        paymentCount={payments.count}
        paymentPage={paymentPage}
        paymentWorker={paymentWorker}
        initialTab={searchParams.tab === 'wages' ? 'wages' : 'today'}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canPay={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
