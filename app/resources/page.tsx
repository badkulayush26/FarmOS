import { AppShell } from '@/components/layout/app-shell';
import { getResources, requireMembership } from '@/lib/queries';
import { ResourcesClient } from './resources-client';

export const dynamic = 'force-dynamic';

export default async function ResourcesPage() {
  const membership = await requireMembership();
  const resources = await getResources(membership.organization.id);

  return (
    <AppShell membership={membership}>
      <ResourcesClient
        resources={resources}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canDelete={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
