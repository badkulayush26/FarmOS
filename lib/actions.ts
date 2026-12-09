'use server';

import { revalidatePath } from 'next/cache';
import { farmDate } from '@/lib/farm-date';
import type { MachineOwnership } from '@/lib/machinery';
import { createSupabaseActionClient } from '@/lib/supabase-server';
import { getMembership } from '@/lib/queries';
import type {
  ActivityStatus, ActivityType, FieldStatus, InventoryCategory,
  MemberRole, PriorityLevel, ResourceCategory, ResourceStatus, SeasonType,
  TransactionKind, WarehouseKind, WorkerType,
} from '@/lib/types';

/*
  Write side of the app. Everything runs on the server so that:
    - the organisation_id is taken from the session, never from the client
    - multi-table writes go through one RPC inside a transaction
    - a failed write returns a message the UI can show, instead of throwing

  RLS still applies on top of all of this; these actions are a convenience
  and a validation layer, not the security boundary.
*/

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

function fail(error: unknown): ActionResult<never> {
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : (error as { message?: string })?.message ?? 'Something went wrong';
  return { ok: false, error: message };
}

/** Resolves the caller's org and rejects roles that may not write. */
async function requireWriteAccess(allowed: MemberRole[] = ['owner', 'manager', 'supervisor']) {
  const membership = await getMembership();
  if (!membership) throw new Error('You are not part of a farm yet.');
  if (!allowed.includes(membership.role)) {
    throw new Error('Your role does not allow this change.');
  }
  return membership;
}

function refresh(...paths: string[]) {
  paths.forEach((p) => revalidatePath(p));
}

// ============================================================
// Onboarding
// ============================================================

export async function createOrganizationAction(input: {
  orgName: string;
  farmName: string;
  village?: string;
  district?: string;
  state?: string;
  totalAcres?: number;
  seasonType?: SeasonType;
  seedStarterData?: boolean;
}): Promise<ActionResult<{ organizationId: string }>> {
  try {
    const supabase = await createSupabaseActionClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return fail('Please sign in first.');

    if (!input.orgName?.trim() || !input.farmName?.trim()) {
      return fail('Farm name is required.');
    }

    const { data, error } = await supabase.rpc('create_organization', {
      p_org_name: input.orgName.trim(),
      p_farm_name: input.farmName.trim(),
      p_village: input.village?.trim() || null,
      p_district: input.district?.trim() || null,
      p_state: input.state?.trim() || null,
      p_total_acres: input.totalAcres ?? 0,
      p_season_name: null,
      p_season_type: input.seasonType ?? 'kharif',
    });
    if (error) return fail(error);

    const row = Array.isArray(data) ? data[0] : data;
    const organizationId = row?.organization_id as string;

    if (input.seedStarterData && organizationId && row?.farm_id) {
      // Best effort: a failed seed must not block onboarding.
      await supabase.rpc('seed_starter_data', {
        p_org: organizationId,
        p_farm: row.farm_id,
      });
    }

    refresh('/', '/settings');
    return { ok: true, data: { organizationId } };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Fields
// ============================================================

export async function saveFieldAction(input: {
  expectedOrganization: string;
  id?: string;
  name: string;
  areaAcres: number;
  status: FieldStatus;
  soilType?: string;
  crop?: string;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const { organization, farm, activeSeason } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!farm) return fail('Add a farm first.');
    if (!input.name?.trim()) return fail('Field name is required.');
    if (input.areaAcres < 0) return fail('Area cannot be negative.');

    const supabase = await createSupabaseActionClient();
    const payload = {
      organization_id: organization.id,
      farm_id: farm.id,
      name: input.name.trim(),
      area_acres: input.areaAcres,
      status: input.status,
      soil_type: input.soilType?.trim() || null,
      notes: input.notes?.trim() || null,
    };

    let fieldId = input.id;
    if (fieldId) {
      const { error } = await supabase.from('fields').update(payload).eq('id', fieldId).eq('organization_id', organization.id).select('id').single();
      if (error) return fail(error);
    } else {
      const { data, error } = await supabase
        .from('fields').insert(payload).select('id').single();
      if (error) return fail(error);
      fieldId = data.id;
    }

    // Crop is per season, so it lands in field_seasons rather than on the field.
    if (input.crop?.trim() && activeSeason && fieldId) {
      const { error } = await supabase.from('field_seasons').upsert(
        {
          organization_id: organization.id,
          field_id: fieldId,
          season_id: activeSeason.id,
          crop: input.crop.trim(),
        },
        { onConflict: 'field_id,season_id' }
      );
      if (error) return fail(error);
    }

    refresh('/fields', '/', '/reports');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteFieldAction(id: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.from('fields').delete().eq('id', id).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);
    refresh('/fields', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Workers & attendance
// ============================================================

export async function saveWorkerAction(input: {
  expectedOrganization: string;
  id?: string;
  name: string;
  role: string;
  workerType: WorkerType;
  phone?: string;
  dailyWage?: number | null;
  isActive?: boolean;
}): Promise<ActionResult> {
  try {
    const { organization, farm } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.name?.trim()) return fail('Worker name is required.');

    const supabase = await createSupabaseActionClient();
    const payload = {
      organization_id: organization.id,
      farm_id: farm?.id ?? null,
      name: input.name.trim(),
      role: input.role?.trim() || 'Field Worker',
      worker_type: input.workerType,
      phone: input.phone?.trim() || null,
      daily_wage: input.dailyWage ?? null,
      is_active: input.isActive ?? true,
    };

    const { error } = input.id
      ? await supabase.from('workers').update(payload).eq('id', input.id).eq('organization_id', organization.id).select('id').single()
      : await supabase.from('workers').insert(payload);
    if (error) return fail(error);

    refresh('/team', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Resources
// ============================================================

export async function saveResourceAction(input: {
  expectedOrganization: string;
  id?: string;
  name: string;
  category: ResourceCategory;
  status: ResourceStatus;
  ownership?: MachineOwnership | null;
  location?: string;
  unitCount?: number;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const { organization, farm } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.name?.trim()) return fail('Name is required.');
    if (input.ownership != null && input.ownership !== 'owned' && input.ownership !== 'hired') {
      return fail('Choose owned or hired.');
    }

    const supabase = await createSupabaseActionClient();
    const payload = {
      name: input.name.trim(),
      category: input.category,
      status: input.status,
      location: input.location?.trim() || null,
      unit_count: Math.max(1, input.unitCount ?? 1),
      notes: input.notes?.trim() || null,
      ...(input.ownership !== undefined && { ownership: input.ownership }),
    };

    const { data, error } = await (input.id
      ? supabase.from('resources').update(payload).eq('id', input.id).eq('organization_id', organization.id)
      : supabase.from('resources').insert({
        ...payload, organization_id: organization.id, farm_id: farm?.id ?? null,
      })).select('id').maybeSingle();
    if (error) return fail(error);
    if (!data) return fail('This machine is no longer available.');

    refresh('/resources', `/resources/${data.id}`, '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteResourceAction(id: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    const supabase = await createSupabaseActionClient();
    const { data, error } = await supabase.from('resources').delete()
      .eq('id', id).eq('organization_id', organization.id).select('id').maybeSingle();
    if (error) return fail(error);
    if (!data) return fail('This machine is no longer available.');
    refresh('/resources');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Activities
// ============================================================

export async function saveActivityAction(input: {
  expectedOrganization: string;
  id?: string;
  requestId?: string;
  title: string;
  activityType: ActivityType;
  fieldId?: string | null;
  supervisorWorkerId?: string | null;
  plannedFor?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  priority?: PriorityLevel;
  notes?: string;
  resourceIds?: string[];
}): Promise<ActionResult> {
  try {
    const { organization, farm, activeSeason } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!farm) return fail('Add a farm first.');
    if (!input.title?.trim()) return fail('Title is required.');

    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.rpc('save_activity', {
      p_activity_id: input.id ?? input.requestId ?? null,
      p_create: !input.id,
      p_organization_id: organization.id,
      p_farm_id: farm.id,
      p_season_id: activeSeason?.id ?? null,
      p_title: input.title.trim(),
      p_activity_type: input.activityType,
      p_priority: input.priority ?? 'normal',
      p_field_id: input.fieldId || null,
      p_supervisor_worker_id: input.supervisorWorkerId || null,
      p_planned_for: input.plannedFor || null,
      p_start_time: input.startTime || null,
      p_end_time: input.endTime || null,
      p_notes: input.notes?.trim() || null,
      p_resource_ids: input.resourceIds?.filter(Boolean) ?? null,
    });
    if (error) return fail(error);

    refresh('/planner', '/', '/reports');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setActivityStatusAction(
  id: string,
  status: Exclude<ActivityStatus, 'completed'>
): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    if (!['planned', 'in_progress', 'cancelled'].includes(status)) {
      return fail('Use the finish form to complete this work.');
    }
    const supabase = await createSupabaseActionClient();

    const patch: Record<string, unknown> = { status };
    if (status === 'in_progress') patch.started_at = new Date().toISOString();

    const { error } = await supabase.from('activities').update(patch)
      .eq('id', id).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);

    refresh('/planner', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Closes an activity, its stock consumption and its cost in one transaction. */
export async function completeActivityAction(input: {
  activityId: string;
  consumed?: { item_id: string; quantity: number }[];
  expenseAmount?: number | null;
  expenseCategory?: string | null;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    const supabase = await createSupabaseActionClient();
    const { error: scopeError } = await supabase.from('activities').select('id')
      .eq('id', input.activityId).eq('organization_id', organization.id).single();
    if (scopeError) return fail('This record is unavailable in the current farm.');


    const { error } = await supabase.rpc('complete_activity', {
      p_activity_id: input.activityId,
      p_consumed: input.consumed ?? [],
      p_expense_amount: input.expenseAmount ?? null,
      p_expense_category: input.expenseCategory ?? null,
    });
    if (error) return fail(error);

    refresh('/planner', '/', '/inventory', '/finance', '/reports');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteActivityAction(id: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.from('activities').delete().eq('id', id).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);
    refresh('/planner', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Inventory
// ============================================================

export async function saveInventoryItemAction(input: {
  expectedOrganization: string;
  id?: string;
  name: string;
  category: InventoryCategory;
  unit: string;
  reorderLevel?: number | null;
  warehouseId?: string | null;
}): Promise<ActionResult> {
  try {
    const { organization, farm } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.name?.trim()) return fail('Item name is required.');

    const supabase = await createSupabaseActionClient();
    const payload = {
      organization_id: organization.id,
      farm_id: farm?.id ?? null,
      name: input.name.trim(),
      category: input.category,
      unit: input.unit?.trim() || 'kg',
      reorder_level: input.reorderLevel ?? null,
      warehouse_id: input.warehouseId || null,
    };

    const { error } = input.id
      ? await supabase.from('inventory_items').update(payload).eq('id', input.id).eq('organization_id', organization.id).select('id').single()
      : await supabase.from('inventory_items').insert(payload);
    if (error) return fail(error);

    refresh('/inventory');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Stock in + matching expense, atomically. */
export async function recordPurchaseAction(input: {
  itemId: string;
  quantity: number;
  unitPrice?: number | null;
  supplier?: string;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    if (!input.quantity || input.quantity <= 0) {
      return fail('Enter a quantity greater than zero.');
    }

    const supabase = await createSupabaseActionClient();
    const { error: scopeError } = await supabase.from('inventory_items').select('id')
      .eq('id', input.itemId).eq('organization_id', organization.id).single();
    if (scopeError) return fail('This record is unavailable in the current farm.');

    const { error } = await supabase.rpc('record_stock_purchase', {
      p_item_id: input.itemId,
      p_quantity: input.quantity,
      p_unit_price: input.unitPrice ?? null,
      p_supplier: input.supplier?.trim() || null,
      p_occurred_on: farmDate(),
    });
    if (error) return fail(error);

    refresh('/inventory', '/finance', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Stock out with no linked activity — spillage, manual issue, correction. */
export async function recordMovementAction(input: {
  itemId: string;
  quantity: number;
  movementType: 'consumption' | 'sale' | 'adjustment' | 'wastage' | 'harvest_in';
  notes?: string;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    if (!input.quantity || input.quantity === 0) {
      return fail('Enter a quantity.');
    }

    const outward = ['consumption', 'sale', 'wastage'].includes(input.movementType);
    const signed = outward ? -Math.abs(input.quantity) : input.quantity;

    const supabase = await createSupabaseActionClient();
    const { data: { user } } = await supabase.auth.getUser();

    const { error } = await supabase.from('inventory_movements').insert({
      organization_id: organization.id,
      item_id: input.itemId,
      movement_type: input.movementType,
      quantity: signed,
      notes: input.notes?.trim() || null,
      created_by: user?.id ?? null,
    });
    if (error) return fail(error);

    refresh('/inventory', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Finance
// ============================================================

export async function saveTransactionAction(input: {
  expectedOrganization: string;
  kind: TransactionKind;
  category: string;
  amount: number;
  party?: string;
  fieldId?: string | null;
  occurredOn?: string;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const { organization, farm, activeSeason } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.amount || input.amount <= 0) return fail('Enter an amount greater than zero.');
    if (!input.category?.trim()) return fail('Choose a category.');

    const supabase = await createSupabaseActionClient();
    if (input.fieldId) {
      const { error: scopeError } = await supabase.from('fields').select('id')
        .eq('id', input.fieldId).eq('organization_id', organization.id).single();
      if (scopeError) return fail('Choose a field from the current farm.');
    }
    const { data: { user } } = await supabase.auth.getUser();

    const { error } = await supabase.from('transactions').insert({
      organization_id: organization.id,
      farm_id: farm?.id ?? null,
      field_id: input.fieldId || null,
      season_id: activeSeason?.id ?? null,
      kind: input.kind,
      category: input.category.trim(),
      amount: input.amount,
      party: input.party?.trim() || null,
      occurred_on: input.occurredOn || farmDate(),
      notes: input.notes?.trim() || null,
      created_by: user?.id ?? null,
    });
    if (error) return fail(error);

    refresh('/finance', '/reports', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveBudgetAction(input: {
  expectedOrganization: string;
  category: string;
  plannedAmount: number;
}): Promise<ActionResult> {
  try {
    const { organization, activeSeason } = await requireWriteAccess(['owner', 'manager']);
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!activeSeason) return fail('Create a season first.');

    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.from('budgets').upsert(
      {
        organization_id: organization.id,
        season_id: activeSeason.id,
        category: input.category.trim(),
        planned_amount: input.plannedAmount,
      },
      { onConflict: 'season_id,category' }
    );
    if (error) return fail(error);

    refresh('/finance');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ============================================================
// Seasons & settings
// ============================================================

export async function createSeasonAction(input: {
  expectedOrganization: string;
  name: string;
  seasonType: SeasonType;
  startDate: string;
  makeActive?: boolean;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.name?.trim()) return fail('Season name is required.');

    const supabase = await createSupabaseActionClient();

    if (input.makeActive) {
      await supabase
        .from('seasons')
        .update({ is_active: false })
        .eq('organization_id', organization.id);
    }

    const { error } = await supabase.from('seasons').insert({
      organization_id: organization.id,
      name: input.name.trim(),
      season_type: input.seasonType,
      start_date: input.startDate,
      is_active: input.makeActive ?? false,
    });
    if (error) return fail(error);

    refresh('/settings', '/finance', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function activateSeasonAction(seasonId: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    const supabase = await createSupabaseActionClient();

    await supabase
      .from('seasons')
      .update({ is_active: false })
      .eq('organization_id', organization.id);

    const { error } = await supabase
      .from('seasons')
      .update({ is_active: true })
      .eq('id', seasonId);
    if (error) return fail(error);

    refresh('/settings', '/finance', '/fields', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateFarmProfileAction(input: {
  expectedOrganization: string;
  orgName?: string;
  farmName?: string;
  village?: string;
  district?: string;
  state?: string;
  totalAcres?: number;
}): Promise<ActionResult> {
  try {
    const { organization, farm } = await requireWriteAccess(['owner', 'manager']);
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    const supabase = await createSupabaseActionClient();

    if (input.orgName?.trim()) {
      const { error } = await supabase
        .from('organizations')
        .update({ name: input.orgName.trim() })
        .eq('id', organization.id);
      if (error) return fail(error);
    }

    if (farm) {
      const { error } = await supabase
        .from('farms')
        .update({
          name: input.farmName?.trim() || farm.name,
          village: input.village?.trim() || null,
          district: input.district?.trim() || null,
          state: input.state?.trim() || null,
          total_acres: input.totalAcres ?? farm.total_acres,
        })
        .eq('id', farm.id);
      if (error) return fail(error);
    }

    refresh('/settings', '/');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addMemberAction(input: {
  expectedOrganization: string;
  email: string;
  role: MemberRole;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.email?.trim()) return fail('Enter an email address.');

    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.rpc('add_member_by_email', {
      p_org: organization.id,
      p_email: input.email.trim(),
      p_role: input.role,
    });
    if (error) return fail(error);

    refresh('/settings');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateMemberRoleAction(
  memberId: string,
  role: MemberRole
): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner']);
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase
      .from('organization_members')
      .update({ role })
      .eq('id', memberId).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);
    refresh('/settings');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function removeMemberAction(memberId: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner']);
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase
      .from('organization_members')
      .delete()
      .eq('id', memberId).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);
    refresh('/settings');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ── Storage: warehouses and bins ────────────────────────────

export async function saveWarehouseAction(input: {
  expectedOrganization: string;
  id?: string;
  name: string;
  kind: WarehouseKind;
  capacity?: number | null;
  capacityUnit?: string;
  location?: string;
}): Promise<ActionResult> {
  try {
    const { organization, farm } = await requireWriteAccess(['owner', 'manager']);
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.name?.trim()) return fail('Give the store a name.');

    const supabase = await createSupabaseActionClient();
    const payload = {
      organization_id: organization.id,
      farm_id: farm?.id ?? null,
      name: input.name.trim(),
      kind: input.kind,
      capacity: input.capacity ?? null,
      capacity_unit: input.capacityUnit?.trim() || 'quintal',
      location: input.location?.trim() || null,
    };

    const { error } = input.id
      ? await supabase.from('warehouses').update(payload).eq('id', input.id).eq('organization_id', organization.id).select('id').single()
      : await supabase.from('warehouses').insert(payload);
    if (error) return fail(error);

    refresh('/inventory');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteWarehouseAction(id: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess(['owner', 'manager']);
    const supabase = await createSupabaseActionClient();

    // The default store is where unassigned stock lands; removing it would
    // leave new items with nowhere to go.
    const { data: w } = await supabase
      .from('warehouses').select('is_default').eq('id', id).eq('organization_id', organization.id).maybeSingle();
    if (w?.is_default) return fail('This is your main store, so it cannot be removed.');

    const { error } = await supabase.from('warehouses').delete().eq('id', id).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);

    refresh('/inventory');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function saveBinAction(input: {
  expectedOrganization: string;
  id?: string;
  warehouseId: string;
  code: string;
  itemId?: string | null;
  crop?: string;
  quantity?: number;
  capacity?: number | null;
  unit?: string;
  moisturePct?: number | null;
  notes?: string;
}): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    if (organization.id !== input.expectedOrganization) return fail('Your active farm changed. Reopen this form.');
    if (!input.code?.trim()) return fail('Give the bin a number or name.');
    if (!input.warehouseId) return fail('Pick which store this bin is in.');

    const supabase = await createSupabaseActionClient();
    const payload = {
      organization_id: organization.id,
      warehouse_id: input.warehouseId,
      code: input.code.trim(),
      item_id: input.itemId || null,
      crop: input.crop?.trim() || null,
      quantity: input.quantity ?? 0,
      capacity: input.capacity ?? null,
      unit: input.unit?.trim() || 'quintal',
      moisture_pct: input.moisturePct ?? null,
      notes: input.notes?.trim() || null,
    };

    const { error } = input.id
      ? await supabase.from('storage_bins').update(payload).eq('id', input.id).eq('organization_id', organization.id).select('id').single()
      : await supabase.from('storage_bins').insert(payload);
    if (error) return fail(error);

    refresh('/inventory');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteBinAction(id: string): Promise<ActionResult> {
  try {
    const { organization } = await requireWriteAccess();
    const supabase = await createSupabaseActionClient();
    const { error } = await supabase.from('storage_bins').delete().eq('id', id).eq('organization_id', organization.id).select('id').single();
    if (error) return fail(error);
    refresh('/inventory');
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
