import { AppShell } from '@/components/layout/app-shell';
import { getFields, requireMembership } from '@/lib/queries';
import { FieldsClient } from './fields-client';

export const dynamic = 'force-dynamic';

export default async function FieldsPage() {
  const membership = await requireMembership();
  const fields = await getFields(membership.organization.id, membership.activeSeason?.id);

  return (
    <AppShell membership={membership}>
      <FieldsClient
        fields={fields}
        seasonName={membership.activeSeason?.name ?? null}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canDelete={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
