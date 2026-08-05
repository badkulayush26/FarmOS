import { AppShell } from '@/components/layout/app-shell';
import {
  getInventory, getMovements, getWarehouses, requireMembership,
} from '@/lib/queries';
import { InventoryClient } from './inventory-client';

export const dynamic = 'force-dynamic';

export default async function InventoryPage() {
  const membership = await requireMembership();
  const [items, movements, warehouses] = await Promise.all([
    getInventory(membership.organization.id),
    getMovements(membership.organization.id),
    getWarehouses(membership.organization.id),
  ]);

  return (
    <AppShell membership={membership}>
      <InventoryClient
        items={items}
        movements={movements}
        warehouses={warehouses}
        canEdit={['owner', 'manager', 'supervisor'].includes(membership.role)}
        canManageStores={['owner', 'manager'].includes(membership.role)}
      />
    </AppShell>
  );
}
