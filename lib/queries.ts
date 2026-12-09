import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { farmDate } from '@/lib/farm-date';
import { releaseFeatureEnabled } from '@/lib/release-features';
import { findWorkspaceMembership, workspaceCookie, workspaceIdPattern } from '@/lib/workspace-memberships';
import type {
  Activity, ActivityWithRefs, Attendance, Budget, Farm, Field, FieldWithCrop,
  InventoryItemWithBalance, InventoryMovement, Membership, MemberRole,
  ActivityTemplate, Attachment, AttachmentEntity, AuditEntry, Crop, FuelLog,
  FuelLogWithRefs, MachineFuelStats,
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
  const supabase = await createSupabaseServerClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const cookieValue = (await cookies()).get(workspaceCookie)?.value;
  const [preferredUser, preferredOrganization] = cookieValue?.split(':') ?? [];
  const preferred = preferredUser === user.id && workspaceIdPattern.test(preferredOrganization ?? '')
    && await releaseFeatureEnabled('workspaces')
    ? await findWorkspaceMembership(supabase, user.id, preferredOrganization)
    : null;
  const member = preferred ?? await findWorkspaceMembership(supabase, user.id);
  if (!member) return null;
  const { organization } = member;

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
    role: member.role,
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
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    redirect(user ? '/onboarding' : '/auth');
  }
  return membership;
}

// ── Fields ──────────────────────────────────────────────────

export async function getFields(orgId: string, seasonId?: string | null) {
  const supabase = await createSupabaseServerClient();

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
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from('fields').select('*').eq('id', id).maybeSingle();
  return (data as Field) ?? null;
}

// ── Workers, attendance, machines ───────────────────────────

export async function getWorkers(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('workers')
    .select('*')
    .eq('organization_id', orgId)
    .order('is_active', { ascending: false })
    .order('name');
  return (data ?? []) as Worker[];
}

export async function getTodayAttendance(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const today = farmDate();
  const { data } = await supabase
    .from('attendance')
    .select('*')
    .eq('organization_id', orgId)
    .eq('work_date', today);
  return (data ?? []) as Attendance[];
}

/** Attendance over a window, for the weekly trend and payment history. */
export async function getAttendanceRange(orgId: string, days = 30) {
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('inventory_items')
    .select('*, balance:inventory_balances(quantity), lot:harvest_lots(id)')
    .eq('organization_id', orgId)
    .order('category')
    .order('name');

  return (data ?? []).map((row) => {
    const { balance, lot, ...rest } = row as Record<string, unknown>;
    const b = Array.isArray(balance) ? balance[0] : balance;
    const linkedLot = Array.isArray(lot) ? lot[0] : lot;
    return {
      ...(rest as InventoryItemWithBalance),
      quantity: Number((b as { quantity?: number } | null)?.quantity ?? 0),
      harvest_lot_id: (linkedLot as { id?: string } | null)?.id ?? null,
    };
  }) as InventoryItemWithBalance[];
}

export async function getMovements(orgId: string, limit = 100) {
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();
  let q = supabase.from('budgets').select('*').eq('organization_id', orgId);
  if (seasonId) q = q.eq('season_id', seasonId);
  const { data } = await q;
  return (data ?? []) as Budget[];
}

export async function getSeasons(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('seasons')
    .select('*')
    .eq('organization_id', orgId)
    .order('start_date', { ascending: false });
  return (data ?? []) as Season[];
}

// ── Settings ────────────────────────────────────────────────

export async function getOrgMembers(orgId: string) {
  const supabase = await createSupabaseServerClient();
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
  const supabase = await createSupabaseServerClient();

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

// ── Schema v1.1 reads ───────────────────────────────────────

export async function getCrops(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('crop_master')
    .select('*')
    .eq('organization_id', orgId)
    .eq('is_active', true)
    .order('name');
  return (data ?? []) as Crop[];
}

export async function getTemplates(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('activity_templates')
    .select('*')
    .eq('organization_id', orgId)
    .order('times_used', { ascending: false })
    .order('name');
  return (data ?? []) as ActivityTemplate[];
}

export async function getAttachments(
  orgId: string,
  entityType?: AttachmentEntity,
  entityId?: string
) {
  const supabase = await createSupabaseServerClient();
  let q = supabase
    .from('attachments')
    .select('*')
    .eq('organization_id', orgId)
    .order('created_at', { ascending: false });

  if (entityType) q = q.eq('entity_type', entityType);
  if (entityId) q = q.eq('entity_id', entityId);

  const { data } = await q;
  return (data ?? []) as Attachment[];
}

export async function getFuelLogs(orgId: string, limit = 200) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('fuel_logs')
    .select('*, resource:resources(name), worker:workers(name)')
    .eq('organization_id', orgId)
    .order('filled_on', { ascending: false })
    .limit(limit);

  return (data ?? []).map((row) => {
    const { resource, worker, ...rest } = row as Record<string, unknown>;
    const r = (Array.isArray(resource) ? resource[0] : resource) as { name: string } | null;
    const w = (Array.isArray(worker) ? worker[0] : worker) as { name: string } | null;
    return {
      ...(rest as FuelLog),
      litres: Number((rest as FuelLog).litres),
      resource_name: r?.name ?? 'Unknown',
      worker_name: w?.name ?? null,
    };
  }) as FuelLogWithRefs[];
}

/**
 * Efficiency per machine. Litres per hour and km per litre need two readings
 * to mean anything, so they stay null until the second fill-up — a made-up
 * figure from one data point is worse than no figure.
 */
export function fuelStats(logs: FuelLogWithRefs[]): Map<string, MachineFuelStats> {
  const byMachine = new Map<string, FuelLogWithRefs[]>();
  for (const l of logs) {
    const list = byMachine.get(l.resource_id) ?? [];
    list.push(l);
    byMachine.set(l.resource_id, list);
  }

  const out = new Map<string, MachineFuelStats>();
  for (const [resourceId, rows] of byMachine) {
    // Oldest first so meter readings increase across the window.
    const asc = [...rows].sort((a, b) => a.filled_on.localeCompare(b.filled_on));
    const litres = asc.reduce((s, r) => s + Number(r.litres), 0);
    const cost = asc.reduce(
      (s, r) => s + Number(r.litres) * Number(r.rate_per_litre ?? 0), 0
    );

    const hourRows = asc.filter((r) => r.hour_meter != null);
    const odoRows = asc.filter((r) => r.odometer_km != null);

    // Fuel burned between the first and last reading — exclude the first
    // fill, which filled the tank before any of the measured running.
    const burnedAfterFirst = (rows: FuelLogWithRefs[]) =>
      rows.slice(1).reduce((s, r) => s + Number(r.litres), 0);

    const hoursRun = hourRows.length > 1
      ? Number(hourRows[hourRows.length - 1].hour_meter) - Number(hourRows[0].hour_meter)
      : 0;
    const kmRun = odoRows.length > 1
      ? Number(odoRows[odoRows.length - 1].odometer_km) - Number(odoRows[0].odometer_km)
      : 0;

    const hourLitres = burnedAfterFirst(hourRows);
    const odoLitres = burnedAfterFirst(odoRows);

    out.set(resourceId, {
      resourceId,
      litres,
      cost,
      fills: asc.length,
      litresPerHour: hoursRun > 0 && hourLitres > 0 ? hourLitres / hoursRun : null,
      kmPerLitre: kmRun > 0 && odoLitres > 0 ? kmRun / odoLitres : null,
      lastFilledOn: asc[asc.length - 1]?.filled_on ?? null,
    });
  }
  return out;
}

/** Owner and manager only — RLS enforces it, this just shapes the rows. */
export async function getAuditLog(orgId: string, limit = 100) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('audit_logs')
    .select('*')
    .eq('organization_id', orgId)
    .order('changed_at', { ascending: false })
    .limit(limit);

  const rows = (data ?? []) as AuditEntry[];
  const userIds = [...new Set(rows.map((r) => r.changed_by).filter(Boolean))] as string[];
  if (userIds.length === 0) return rows.map((r) => ({ ...r, actor_name: null }));

  const { data: people } = await supabase
    .from('profiles').select('id, full_name').in('id', userIds);
  const names = new Map((people ?? []).map((p) => [p.id, p.full_name]));

  return rows.map((r) => ({
    ...r,
    actor_name: r.changed_by ? names.get(r.changed_by) ?? null : null,
  }));
}
