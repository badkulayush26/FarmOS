import { AppShell } from '@/components/layout/app-shell';
import { getMachineryCostSummaries, getMachinerySummaries } from '@/lib/machinery-queries';
import { getResources, requireMembership } from '@/lib/queries';
import { ResourcesClient } from './resources-client';

export const dynamic = 'force-dynamic';

export default async function ResourcesPage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const [resources, summaries, costSummaries] = await Promise.all([
    getResources(orgId),
    getMachinerySummaries(orgId),
    getMachineryCostSummaries(orgId),
  ]);

  return (
    <AppShell membership={membership}>
      <ResourcesClient
        resources={resources}
        summaries={Object.fromEntries(summaries.map((summary) => [summary.resource_id, summary]))}
        costSummaries={Object.fromEntries(costSummaries.map((summary) => [summary.resource_id, summary]))}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canDelete={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
