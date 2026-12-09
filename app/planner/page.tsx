import { AppShell } from '@/components/layout/app-shell';
import { releaseFeatureEnabled } from '@/lib/release-features';
import {
  getActivities, getFields, getInventory, getResources, getWorkers,
  requireMembership,
} from '@/lib/queries';
import { PlannerClient } from './planner-client';

export const dynamic = 'force-dynamic';

export default async function PlannerPage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;

  const [activities, fields, workers, items, resources, dictation] = await Promise.all([
    getActivities(orgId),
    getFields(orgId, membership.activeSeason?.id),
    getWorkers(orgId),
    getInventory(orgId),
    getResources(orgId),
    releaseFeatureEnabled('ask_farmos'),
  ]);

  return (
    <AppShell membership={membership}>
      <PlannerClient
        activities={activities}
        fields={fields}
        workers={workers.filter((w) => w.is_active)}
        items={items.filter((item) => !item.harvest_lot_id)}
        resources={resources}
        dictation={dictation}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canDelete={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
