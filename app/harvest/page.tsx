import { AppShell } from '@/components/layout/app-shell';
import { getHarvestData } from '@/lib/harvest-queries';
import { requireMembership } from '@/lib/queries';
import { HarvestClient } from './harvest-client';

export const dynamic = 'force-dynamic';

export default async function HarvestPage() {
  const membership = await requireMembership();
  const harvest = await getHarvestData(membership.organization.id, membership.activeSeason?.id);

  return (
    <AppShell membership={membership}>
      <HarvestClient
        {...harvest}
        seasonName={membership.activeSeason?.name ?? null}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
      />
    </AppShell>
  );
}
