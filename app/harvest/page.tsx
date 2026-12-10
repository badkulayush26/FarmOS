import { AppShell } from '@/components/layout/app-shell';
import { resolveHarvestView } from '@/lib/harvest-view';
import { getHarvestData } from '@/lib/harvest-queries';
import { requireMembership } from '@/lib/queries';
import { HarvestClient } from './harvest-client';

export const dynamic = 'force-dynamic';

export default async function HarvestPage({ searchParams }: {
  searchParams: Promise<{ view?: string | string[] }>;
}) {
  const [membership, { view }] = await Promise.all([requireMembership(), searchParams]);
  const harvest = await getHarvestData(membership.organization.id, membership.activeSeason?.id);

  return (
    <AppShell membership={membership}>
      <HarvestClient
        {...harvest}
        view={resolveHarvestView(view)}
        seasonName={membership.activeSeason?.name ?? null}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
      />
    </AppShell>
  );
}
