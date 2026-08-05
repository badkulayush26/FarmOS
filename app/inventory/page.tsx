import { AppShell } from '@/components/layout/app-shell';
import { getInventory, getMovements, requireMembership } from '@/lib/queries';
import { InventoryClient } from './inventory-client';

export const dynamic = 'force-dynamic';

export default async function InventoryPage() {
  const membership = await requireMembership();
  const [items, movements] = await Promise.all([
    getInventory(membership.organization.id),
    getMovements(membership.organization.id),
  ]);

  return (
    <AppShell membership={membership}>
      <InventoryClient
        items={items}
        movements={movements}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
      />
    </AppShell>
  );
}
