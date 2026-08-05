import { AppShell } from '@/components/layout/app-shell';
import { getOrgMembers, getSeasons, requireMembership } from '@/lib/queries';
import { SettingsClient } from './settings-client';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const membership = await requireMembership();
  const [members, seasons] = await Promise.all([
    getOrgMembers(membership.organization.id),
    getSeasons(membership.organization.id),
  ]);

  return (
    <AppShell membership={membership}>
      <SettingsClient
        membership={membership}
        members={members}
        seasons={seasons}
      />
    </AppShell>
  );
}
