import { AppShell } from '@/components/layout/app-shell';
import { getTodayAttendance, getWorkers, requireMembership } from '@/lib/queries';
import { TeamClient } from './team-client';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const membership = await requireMembership();
  const [workers, attendance] = await Promise.all([
    getWorkers(membership.organization.id),
    getTodayAttendance(membership.organization.id),
  ]);

  return (
    <AppShell membership={membership}>
      <TeamClient
        workers={workers}
        attendance={attendance}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
      />
    </AppShell>
  );
}
