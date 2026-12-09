import Link from 'next/link';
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
      <div className="mx-auto mb-xl max-w-5xl px-gutter">
        <Link href="/offers/privacy" className="text-sm font-semibold text-farm-primary underline underline-offset-4">
          Sponsored offer privacy and consent
        </Link>
      </div>
    </AppShell>
  );
}
