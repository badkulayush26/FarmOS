'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import type { ActionResult } from '@/lib/actions';
import { getMembership } from '@/lib/queries';
import { releaseFeatureEnabled } from '@/lib/release-features';
import { createSupabaseActionClient } from '@/lib/supabase-server';
import type { ActivityType, AttendanceStatus, SeasonType } from '@/lib/types';
import { findWorkspaceMembership, workspaceCookie, workspaceIdPattern } from '@/lib/workspace-memberships';
import { workspaceBatchLimit, workspaceOperatorRoles } from '@/lib/workspaces';

async function selectWorkspace(userId: string, organizationId: string) {
  (await cookies()).set(workspaceCookie, `${userId}:${organizationId}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath('/', 'layout');
}

export async function switchWorkspaceAction(organizationId: string): Promise<ActionResult<string>> {
  if (!await releaseFeatureEnabled('workspaces')) return { ok: false, error: 'Farm workspaces are unavailable.' };
  if (!workspaceIdPattern.test(organizationId)) return { ok: false, error: 'Choose a farm you can access.' };
  const supabase = await createSupabaseActionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sign in to switch farms.' };
  const membership = await findWorkspaceMembership(supabase, user.id, organizationId);
  if (!membership) return { ok: false, error: 'You no longer have access to this farm.' };
  await selectWorkspace(user.id, membership.organization.id);
  return { ok: true, data: membership.organization.id };
}

export async function createWorkspaceAction(name: string, seasonType: SeasonType): Promise<ActionResult<string>> {
  if (!await releaseFeatureEnabled('workspaces')) return { ok: false, error: 'Farm workspaces are unavailable.' };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 120) {
    return { ok: false, error: 'Enter a farm name with up to 120 characters.' };
  }
  const supabase = await createSupabaseActionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Sign in to create a farm.' };
  const { data, error } = await supabase.rpc('create_farm_workspace', {
    p_name: name.trim(),
    p_season_type: seasonType,
  });
  if (error) return { ok: false, error: error.message };
  if (typeof data !== 'string' || !workspaceIdPattern.test(data)) {
    return { ok: false, error: 'The new farm could not be selected. Refresh the farm list.' };
  }
  await selectWorkspace(user.id, data);
  return { ok: true, data };
}

async function workspaceWriteAccess(expectedOrganization: string) {
  if (!await releaseFeatureEnabled('workspaces')) return { error: 'Farm workspaces are unavailable.' };
  const membership = await getMembership();
  if (!membership || membership.organization.id !== expectedOrganization) {
    return { error: 'Your active farm changed. Refresh this page before saving.' };
  }
  if (!workspaceOperatorRoles.includes(membership.role)) {
    return { error: 'Your role does not allow this change.' };
  }
  return { membership };
}

export async function planFieldWorkBatchAction(input: {
  organizationId: string;
  seasonId: string | null;
  title: string;
  type: ActivityType;
  workDate: string;
  notes: string;
  entries: { activity_id: string; field_id: string }[];
}): Promise<ActionResult<number>> {
  const access = await workspaceWriteAccess(input.organizationId);
  if (!access.membership) return { ok: false, error: access.error };
  if (!Array.isArray(input.entries) || input.entries.length < 1 || input.entries.length > workspaceBatchLimit) {
    return { ok: false, error: `Choose between 1 and ${workspaceBatchLimit} fields.` };
  }
  if ((access.membership.activeSeason?.id ?? null) !== input.seasonId) {
    return { ok: false, error: 'The active season changed. Refresh this page before planning work.' };
  }
  const supabase = await createSupabaseActionClient();
  const { data, error } = await supabase.rpc('plan_field_work_batch', {
    p_org: access.membership.organization.id,
    p_season: input.seasonId,
    p_title: input.title,
    p_type: input.type,
    p_work_date: input.workDate,
    p_notes: input.notes,
    p_entries: input.entries,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/planner');
  revalidatePath('/');
  return { ok: true, data };
}

export async function recordAttendanceBatchAction(input: {
  organizationId: string;
  workDate: string;
  entries: { worker_id: string; status: AttendanceStatus }[];
}): Promise<ActionResult<number>> {
  const access = await workspaceWriteAccess(input.organizationId);
  if (!access.membership) return { ok: false, error: access.error };
  if (!Array.isArray(input.entries) || input.entries.length < 1 || input.entries.length > workspaceBatchLimit) {
    return { ok: false, error: `Choose attendance for between 1 and ${workspaceBatchLimit} workers.` };
  }
  const supabase = await createSupabaseActionClient();
  const { data, error } = await supabase.rpc('record_attendance_batch', {
    p_org: access.membership.organization.id,
    p_date: input.workDate,
    p_entries: input.entries,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/team');
  revalidatePath('/');
  return { ok: true, data };
}

export async function approveCompletedActivityAction(input: {
  organizationId: string;
  activityId: string;
  updatedAt: string;
  notes: string;
}): Promise<ActionResult> {
  const access = await workspaceWriteAccess(input.organizationId);
  if (!access.membership) return { ok: false, error: access.error };
  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('approve_completed_activity', {
    p_org: access.membership.organization.id,
    p_activity: input.activityId,
    p_updated_at: input.updatedAt,
    p_notes: input.notes,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath('/workspaces');
  return { ok: true };
}
