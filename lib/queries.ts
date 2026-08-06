import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import type {
  Activity, ActivityWithRefs, Attendance, Budget, Farm, Field, FieldWithCrop,
  InventoryItemWithBalance, InventoryMovement, Membership, MemberRole,
  Organization, Resource, Season, StorageBin, Transaction, Warehouse,
  WarehouseWithBins, Worker,
} from '@/lib/types';

/*
  Read side of the app. These run in Server Components, so the data reaches
  the browser as HTML — no anon-key round trip, no loading spinner, and RLS
  still scopes every row to the caller's organisation.

  cache() dedupes within a single request: a page and its layout can both
  call getMembership() and only one query is issued.
*/

export const getMembership = cache(async (): Promise<Membership | null> => {
  const supabase = createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: member } = await supabase
    .from('organization_members')
    .select('role, organization:organizations(id, name, slug)')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  if (!member?.organization) return null;

  // Supabase types an embedded to-one join as an array; normalise it.
  const organization = (
    Array.isArray(member.organization) ? member.organization[0] : member.organization
  ) as Organization;

  const [{ data: farm }, { data: season }] = await Promise.all([
    supabase
      .from('farms')
      .select('*')
      .eq('organization_id', organization.id)
      .order('created_at')
      .limit(1)
      .maybeSingle(),
    supabase
      .from('seasons')
      .select('*')
      .eq('organization_id', organization.id)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle(),
  ]);

  return {
    userId: user.id,
    organization,
    role: member.role as MemberRole,
    farm: (farm as Farm) ?? null,
    activeSeason: (season as Season) ?? null,
  };
});

/**
 * For pages that cannot render without a farm. Sends a signed-in user with
 * no organisation to onboarding, and a signed-out one to login.
 */
export async function requireMembership(): Promise<Membership> {
  const membership = await getMembership();
  if (!membership) {
    const supabase = createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    redirect(user ? '/onboarding' : '/auth');
  }
  return membership;
}

// ── Fields ──────────────────────────────────────────────────

export async function getFields(orgId: string, seasonId?: string | null) {
  const supabase = createSupabaseServerClient();

  const { data: fields } = await supabase
    .from('fields')
    .select('*')
    .eq('organization_id', orgId)
    .order('name');

  const rows = (fields ?? []) as Field[];
  const blank = { crop: null, variety: null, expectedYield: null, actualYield: null };
  if (!seasonId || rows.length === 0) {
    return rows.map((f) => ({ ...f, ...blank })) as FieldWithCrop[];
  }

  const { data: crops } = await supabase
    .from('field_seasons')
    .select('field_id, crop, variety, expected_yield_quintal, actual_yield_quintal')
    .eq('season_id', seasonId);

  const byField = new Map((crops ?? []).map((c) => [c.field_id, c]));
  return rows.map((f) => {
    const fs = byField.get(f.id);
    return {
      ...f,
      crop: fs?.crop ?? null,
      variety: fs?.variety ?? null,
      expectedYield: fs?.expected_yield_quintal != null ? Number(fs.expected_yield_quintal) : null,
      actualYield: fs?.actual_yield_quintal != null ? Number(fs.actual_yield_quintal) : null,
    };
  }) as FieldWithCrop[];
}

export async function getField(id: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase.from('fields').select('*').eq('id', id).maybeSingle();
  return (data as Field) ?? null;
}

// ── Workers, attendance, machines ───────────────────────────

export async function getWorkers(orgId: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('workers')
    .select('*')
    .eq('organization_id', orgId)
    .order('is_active', { ascending: false })
    .order('name');
  return (data ?? []) as Worker[];
}

export async function getTodayAttendance(orgId: string) {
  const supabase = createSupabaseServerClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from('attendance')
    .select('*')
    .eq('organization_id', orgId)
    .eq('work_date', today);
  return (data ?? []) as Attendance[];
}

/** Attendance over a window, for the weekly trend and payment history. */
export async function getAttendanceRange(orgId: string, days = 30) {
  const supabase = createSupabaseServerClient();
  const from = new Date();
  from.setDate(from.getDate() - days);

  const { data } = await supabase
    .from('attendance')
    .select('*')
    .eq('organization_id', orgId)
    .gte('work_date', from.toISOString().slice(0, 10))
    .order('work_date', { ascending: false });
  return (data ?? []) as Attendance[];
}

export async function getResources(orgId: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('resources')
    .select('*')
    .eq('organization_id', orgId)
    .order('category')
    .order('name');
  return (data ?? []) as Resource[];
}

// ── Activities ──────────────────────────────────────────────

export async function getActivities(orgId: string, limit = 200) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('activities')
    .select(`
      *,
      field:fields(id, name),
      supervisor:workers!activities_supervisor_worker_id_fkey(id, name),
      activity_resources(resource:resources(id, name, category))
    `)
    .eq('organization_id', orgId)
    .order('planned_for', { ascending: false, nullsFirst: false })
    .limit(limit);

  // Normalise the embedded to-one joins, which arrive as arrays.
  return (data ?? []).map((row) => {
    const { field, supervisor, activity_resources, ...rest } =
      row as Record<string, unknown>;
    const links = (activity_resources ?? []) as { resource: unknown }[];
    return {
      ...(rest as Activity),
      field: Array.isArray(field) ? field[0] ?? null : field ?? null,
      supervisor: Array.isArray(supervisor) ? supervisor[0] ?? null : supervisor ?? null,
      resources: links
        .map((l) => (Array.isArray(l.resource) ? l.resource[0] : l.resource))
        .filter(Boolean),
    };
  }) as ActivityWithRefs[];
}

// ── Inventory ───────────────────────────────────────────────

export async function getInventory(orgId: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('inventory_items')
    .select('*, balance:inventory_balances(quantity)')
    .eq('organization_id', orgId)
    .order('category')
    .order('name');

  return (data ?? []).map((row) => {
    const { balance, ...rest } = row as Record<string, unknown>;
    const b = Array.isArray(balance) ? balance[0] : balance;
    return {
      ...(rest as InventoryItemWithBalance),
      quantity: Number((b as { quantity?: number } | null)?.quantity ?? 0),
    };
  }) as InventoryItemWithBalance[];
}

export async function getMovements(orgId: string, limit = 100) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('inventory_movements')
    .select('*, item:inventory_items(name, unit)')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => {
    const { item, ...rest } = row as Record<string, unknown>;
    const i = (Array.isArray(item) ? item[0] : item) as
      | { name: string; unit: string }
      | null;
    return {
      ...(rest as InventoryMovement),
      item_name: i?.name ?? 'Unknown item',
      item_unit: i?.unit ?? '',
    };
  });
}

// ── Finance ─────────────────────────────────────────────────

export async function getTransactions(orgId: string, seasonId?: string | null) {
  const supabase = createSupabaseServerClient();
  let q = supabase
    .from('transactions')
    .select('*, field:fields(id, name)')
    .eq('organization_id', orgId)
    .order('occurred_on', { ascending: false })
    .limit(500);

  if (seasonId) q = q.eq('season_id', seasonId);

  const { data } = await q;
  return (data ?? []).map((row) => {
    const { field, ...rest } = row as Record<string, unknown>;
    const f = (Array.isArray(field) ? field[0] : field) as { name: string } | null;
    return { ...(rest as Transaction), field_name: f?.name ?? null };
  });
}

export async function getBudgets(orgId: string, seasonId?: string | null) {
  const supabase = createSupabaseServerClient();
  let q = supabase.from('budgets').select('*').eq('organization_id', orgId);
  if (seasonId) q = q.eq('season_id', seasonId);
  const { data } = await q;
  return (data ?? []) as Budget[];
}

export async function getSeasons(orgId: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('seasons')
    .select('*')
    .eq('organization_id', orgId)
    .order('start_date', { ascending: false });
  return (data ?? []) as Season[];
}

// ── Settings ────────────────────────────────────────────────

export async function getOrgMembers(orgId: string) {
  const supabase = createSupabaseServerClient();
  const { data } = await supabase
    .from('organization_members')
    .select('id, role, user_id, created_at, profile:profiles(id, full_name, phone)')
    .eq('organization_id', orgId)
    .order('created_at');

  return (data ?? []).map((row) => {
    const { profile, ...rest } = row as Record<string, unknown>;
    const p = (Array.isArray(profile) ? profile[0] : profile) as
      | { id: string; full_name: string; phone: string | null }
      | null;
    return {
      ...(rest as { id: string; role: MemberRole; user_id: string; created_at: string }),
      full_name: p?.full_name || 'Unnamed',
      phone: p?.phone ?? null,
    };
  });
}

/**
 * Warehouses with their bins nested. A farm with one shed gets a single
 * default row here; the UI uses that to decide whether to show storage at all.
 */
export async function getWarehouses(orgId: string): Promise<WarehouseWithBins[]> {
  const supabase = createSupabaseServerClient();

  const [{ data: houses }, { data: bins }] = await Promise.all([
    supabase.from('warehouses').select('*').eq('organization_id', orgId)
      .order('is_default', { ascending: false }).order('name'),
    supabase.from('storage_bins').select('*').eq('organization_id', orgId).order('code'),
  ]);

  const byWarehouse = new Map<string, StorageBin[]>();
  for (const b of (bins ?? []) as StorageBin[]) {
    const list = byWarehouse.get(b.warehouse_id) ?? [];
    list.push({ ...b, quantity: Number(b.quantity) });
    byWarehouse.set(b.warehouse_id, list);
  }

  return ((houses ?? []) as Warehouse[]).map((w) => {
    const list = byWarehouse.get(w.id) ?? [];
    return {
      ...w,
      capacity: w.capacity != null ? Number(w.capacity) : null,
      bins: list,
      stored: list.reduce((s, b) => s + Number(b.quantity), 0),
    };
  });
}
