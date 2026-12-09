import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { MachineCostSummary, MachineFieldJob, MachineFill, MachineJobCost, MachineSummary } from '@/lib/machinery';
import type { Resource } from '@/lib/types';

export const fuelHistoryPageSize = 25;
const jobUsagePageSize = 25;

export async function getMachinerySummaries(orgId: string, resourceId?: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_machinery_summaries', {
    p_organization_id: orgId,
    p_resource_id: resourceId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as MachineSummary[];
}

export async function getMachineryCostSummaries(orgId: string, resourceId?: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('get_machinery_cost_summaries', {
    p_organization_id: orgId,
    p_resource_id: resourceId ?? null,
  });
  if (error) throw new Error(error.message);
  return data as MachineCostSummary[];
}

export async function getMachineJobCosts(machine: Resource, page: number) {
  const supabase = await createSupabaseServerClient();
  const offset = (page - 1) * jobUsagePageSize;
  const { data, error } = await supabase
    .from('machinery_job_costs')
    .select('*')
    .eq('organization_id', machine.organization_id)
    .eq('resource_id', machine.id)
    .order('planned_for', { ascending: false, nullsFirst: false })
    .order('activity_id')
    .range(offset, offset + jobUsagePageSize);
  if (error) throw new Error(error.message);
  return { jobs: data.slice(0, jobUsagePageSize) as MachineJobCost[], hasMore: data.length > jobUsagePageSize };
}

export async function getMachine(orgId: string, id: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('resources')
    .select('*')
    .eq('organization_id', orgId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Resource | null;
}

export async function getMachineFills(machine: Resource, page: number) {
  const supabase = await createSupabaseServerClient();
  const offset = (page - 1) * fuelHistoryPageSize;
  const { data, error } = await supabase
    .from('fuel_logs')
    .select('id, filled_on, litres, rate_per_litre, hour_meter, notes, job:activities(title)')
    .eq('organization_id', machine.organization_id)
    .eq('resource_id', machine.id)
    .order('filled_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + fuelHistoryPageSize);
  if (error) throw new Error(error.message);

  const fills = data.slice(0, fuelHistoryPageSize).map(({ job, ...row }) => ({
    ...row,
    job: Array.isArray(job) ? job[0] ?? null : job,
  })) as MachineFill[];

  return { fills, hasMore: data.length > fuelHistoryPageSize };
}

export async function getMachineFieldJobs(machine: Resource) {
  const supabase = await createSupabaseServerClient();
  const query = supabase
    .from('activities')
    .select('id, title, planned_for, field:fields(name)')
    .eq('organization_id', machine.organization_id)
    .not('field_id', 'is', null)
    .neq('status', 'cancelled')
    .order('planned_for', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(200);
  if (machine.farm_id) query.eq('farm_id', machine.farm_id);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data.map(({ field, ...job }) => ({
    ...job,
    field: Array.isArray(field) ? field[0] ?? null : field,
  })) as MachineFieldJob[];
}
