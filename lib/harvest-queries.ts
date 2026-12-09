import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { HarvestFieldCrop, HarvestLot, HarvestSale, HarvestWarehouse } from './harvest';

export async function getHarvestData(organizationId: string, seasonId?: string) {
  const supabase = await createSupabaseServerClient();

  const [crops, warehouses, lots, sales] = await Promise.all([
    seasonId
      ? supabase.from('field_seasons').select('id, crop, crop_stage, field:fields!inner(name, farm_id)')
        .eq('organization_id', organizationId).eq('season_id', seasonId)
        .eq('field.organization_id', organizationId)
      : { data: [], error: null },
    supabase.from('warehouses').select('id, name, farm_id')
      .eq('organization_id', organizationId).order('is_default', { ascending: false }).order('name'),
    supabase.from('harvest_lots')
      .select(`
        id, lot_code, crop, harvest_date, quantity, moisture_percent,
        warehouse:warehouses(name), field_season:field_seasons(field:fields(name), season:seasons(name)),
        item:inventory_items(unit, balance:inventory_balances(quantity))
      `)
      .eq('organization_id', organizationId).order('harvest_date', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase.from('harvest_sale_balances').select('id, lot_id, buyer, sold_on, quantity, amount, received, due')
      .eq('organization_id', organizationId).order('sold_on', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  const error = crops.error ?? warehouses.error ?? lots.error ?? sales.error;
  if (error) throw new Error(error.message);
  const fieldCrops = (crops.data ?? []) as unknown as HarvestFieldCrop[];

  return {
    fieldCrops: fieldCrops.sort((a, b) => a.field.name.localeCompare(b.field.name)),
    warehouses: (warehouses.data ?? []) as HarvestWarehouse[],
    lots: (lots.data ?? []) as unknown as HarvestLot[],
    sales: (sales.data ?? []) as HarvestSale[],
  };
}
