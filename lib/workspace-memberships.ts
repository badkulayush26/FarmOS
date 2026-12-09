import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { MemberRole, Organization } from '@/lib/types';

export const workspaceCookie = 'farmos_workspace';
export const workspaceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function membershipQuery(client: Awaited<ReturnType<typeof createSupabaseServerClient>>, userId: string) {
  return client.from('organization_members')
    .select('role, organization:organizations!inner(id, name, slug)')
    .eq('user_id', userId);
}

type MembershipRow = { role: MemberRole; organization: Organization | Organization[] };

function normalizeMembership(row: MembershipRow) {
  return {
    role: row.role,
    organization: Array.isArray(row.organization) ? row.organization[0] : row.organization,
  };
}

export async function findWorkspaceMembership(
  client: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
  organizationId?: string,
) {
  const query = membershipQuery(client, userId);
  if (organizationId) query.eq('organization_id', organizationId);
  const { data, error } = await query.order('created_at').order('organization_id').limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? normalizeMembership(data as MembershipRow) : null;
}

export const listWorkspaceMemberships = cache(async (userId: string) => {
  const client = await createSupabaseServerClient();
  const { data, error } = await membershipQuery(client, userId)
    .order('created_at').order('organization_id');
  if (error) throw new Error(error.message);
  return (data as MembershipRow[]).map(normalizeMembership);
});
