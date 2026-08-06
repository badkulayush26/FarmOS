import { AppShell } from '@/components/layout/app-shell';
import {
  getActivities, getAttendanceRange, getTodayAttendance, getWorkers,
  requireMembership,
} from '@/lib/queries';
import { TeamClient } from './team-client';

export const dynamic = 'force-dynamic';

export default async function TeamPage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;

  const [workers, attendance, history, activities] = await Promise.all([
    getWorkers(orgId),
    getTodayAttendance(orgId),
    getAttendanceRange(orgId, 30),
    getActivities(orgId, 200),
  ]);

  return (
    <AppShell membership={membership}>
      <TeamClient
        workers={workers}
        attendance={attendance}
        history={history}
        activities={activities}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
      />
    </AppShell>
  );
}
