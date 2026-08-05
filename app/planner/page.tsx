import { AppShell } from '@/components/layout/app-shell';
import {
  getActivities, getFields, getInventory, getWorkers, requireMembership,
} from '@/lib/queries';
import { PlannerClient } from './planner-client';

export const dynamic = 'force-dynamic';

export default async function PlannerPage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;

  const [activities, fields, workers, items] = await Promise.all([
    getActivities(orgId),
    getFields(orgId, membership.activeSeason?.id),
    getWorkers(orgId),
    getInventory(orgId),
  ]);

  return (
    <AppShell membership={membership}>
      <PlannerClient
        activities={activities}
        fields={fields}
        workers={workers.filter((w) => w.is_active)}
        items={items}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canDelete={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
