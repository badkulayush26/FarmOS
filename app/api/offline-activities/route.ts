import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { activityTypeLabels } from '@/lib/constants';
import { getMembership } from '@/lib/queries';
import { releaseFeatureEnabled } from '@/lib/release-features';
import { createSupabaseActionClient } from '@/lib/supabase-server';

const roles = ['owner', 'manager', 'supervisor'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function currentContext() {
  if (!await releaseFeatureEnabled('offline_entry')) {
    return { error: json({ error: 'unavailable' }, 404) };
  }
  const membership = await getMembership();
  if (!membership?.farm || !roles.includes(membership.role)) {
    return { error: json({ error: 'sign-in' }, 403) };
  }
  return {
    scope: {
      userId: membership.userId,
      organizationId: membership.organization.id,
      farmId: membership.farm.id,
      seasonId: membership.activeSeason?.id ?? null,
    },
  };
}

export async function GET() {
  const context = await currentContext();
  return context.error ?? json(context.scope);
}

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json'
    || request.headers.get('sec-fetch-site') === 'cross-site') {
    return json({ error: 'invalid' }, 400);
  }

  const context = await currentContext();
  if (context.error) return context.error;

  const input: Record<string, unknown> | null = await request.json().catch(() => null);
  if (!input || typeof input.id !== 'string' || !uuid.test(input.id)
    || typeof input.title !== 'string' || !input.title.trim() || input.title.length > 160
    || typeof input.activityType !== 'string' || !Object.hasOwn(activityTypeLabels, input.activityType)
    || !isDate(input.date)
    || !(input.seasonId === null || typeof input.seasonId === 'string' && uuid.test(input.seasonId))) {
    return json({ error: 'invalid' }, 400);
  }

  const { userId, organizationId, farmId } = context.scope;
  if (input.userId !== userId || input.organizationId !== organizationId || input.farmId !== farmId) {
    return json({ error: 'different-account' }, 409);
  }

  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('save_activity', {
    p_activity_id: input.id,
    p_create: true,
    p_organization_id: organizationId,
    p_farm_id: farmId,
    p_season_id: input.seasonId,
    p_title: input.title.trim(),
    p_activity_type: input.activityType,
    p_priority: 'normal',
    p_field_id: null,
    p_supervisor_worker_id: null,
    p_planned_for: input.date,
    p_start_time: null,
    p_end_time: null,
    p_notes: null,
    p_resource_ids: null,
  });
  if (error) {
    return /^\d{5}$/.test(error.code) || error.code === 'P0001'
      ? json({ error: 'rejected' }, 422)
      : json({ error: 'retry' }, 503);
  }

  for (const path of ['/planner', '/', '/reports']) revalidatePath(path);
  return json({ id: input.id });
}
