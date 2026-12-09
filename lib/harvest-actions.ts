'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/actions';
import { getMembership } from '@/lib/queries';
import { createSupabaseActionClient } from '@/lib/supabase-server';
import type { CropStage, HarvestUnit } from './harvest';

async function writeHarvest(
  procedure: string,
  parameters: Record<string, string | number | null>,
  refresh: string[],
): Promise<ActionResult> {
  try {
    const membership = await getMembership();
    if (!membership || !['owner', 'manager', 'supervisor'].includes(membership.role)) {
      return { ok: false, error: 'Your role does not allow this change.' };
    }
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.rpc(procedure, parameters);
    if (error) return { ok: false, error: error.message };
    ['/harvest', ...refresh].forEach((path) => revalidatePath(path));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not save the harvest record.' };
  }
}

export async function updateCropStageAction(fieldSeasonId: string, stage: CropStage) {
  return writeHarvest('update_field_crop_stage', { p_field_season_id: fieldSeasonId, p_stage: stage }, ['/fields']);
}

export async function recordHarvestLotAction(input: {
  id: string;
  fieldSeasonId: string;
  warehouseId: string;
  lotCode: string;
  harvestDate: string;
  quantity: number;
  unit: HarvestUnit;
  moisturePercent: number | null;
}) {
  return writeHarvest('record_harvest_lot', {
    p_id: input.id,
    p_field_season_id: input.fieldSeasonId,
    p_warehouse_id: input.warehouseId,
    p_lot_code: input.lotCode,
    p_harvest_date: input.harvestDate,
    p_quantity: input.quantity,
    p_unit: input.unit,
    p_moisture_percent: input.moisturePercent,
  }, ['/inventory', '/']);
}

export async function recordHarvestSaleAction(input: {
  id: string;
  lotId: string;
  buyer: string;
  soldOn: string;
  quantity: number;
  amount: number;
  received: number;
}) {
  return writeHarvest('record_harvest_sale', {
    p_id: input.id,
    p_lot_id: input.lotId,
    p_buyer: input.buyer,
    p_sold_on: input.soldOn,
    p_quantity: input.quantity,
    p_amount: input.amount,
    p_received: input.received,
  }, ['/inventory', '/finance', '/reports', '/']);
}

export async function recordHarvestPaymentAction(input: {
  id: string;
  saleId: string;
  paidOn: string;
  amount: number;
}) {
  return writeHarvest('record_harvest_payment', {
    p_id: input.id,
    p_sale_id: input.saleId,
    p_paid_on: input.paidOn,
    p_amount: input.amount,
  }, ['/finance', '/reports', '/']);
}
