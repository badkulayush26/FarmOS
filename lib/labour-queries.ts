import { paymentPageSize, shiftFarmDate, type WorkerPayable, type WorkerPayment } from '@/lib/labour';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { Attendance } from '@/lib/types';

const pageSize = 500;

export async function getLabourAttendance(orgId: string, today: string) {
  const supabase = await createSupabaseServerClient();
  const result: Attendance[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('attendance')
      .select('id, worker_id, work_date, status, wage_earned, notes')
      .eq('organization_id', orgId)
      .gte('work_date', shiftFarmDate(today, -29))
      .lte('work_date', today)
      .order('work_date', { ascending: false })
      .order('id')
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);

    result.push(...data as Attendance[]);
    if (data.length < pageSize) return result;
  }
}

export async function getWorkerPayables(orgId: string) {
  const supabase = await createSupabaseServerClient();
  const result: WorkerPayable[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .rpc('get_worker_payables', { p_org: orgId })
      .order('worker_id')
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);

    result.push(...data as WorkerPayable[]);
    if (data.length < pageSize) return result;
  }
}

export async function getWorkerPayments(orgId: string, page: number, workerId?: string) {
  const supabase = await createSupabaseServerClient();
  const offset = (page - 1) * paymentPageSize;
  let query = supabase
    .from('worker_payments')
    .select('id, worker_id, kind, paid_on, amount, notes', { count: 'exact' })
    .eq('organization_id', orgId);

  if (workerId) query = query.eq('worker_id', workerId);

  const { data, count, error } = await query
    .order('paid_on', { ascending: false })
    .order('created_at', { ascending: false })
    .order('id')
    .range(offset, offset + paymentPageSize - 1);
  if (error?.code === 'PGRST103' && page > 1) return { rows: [], count: 0 };
  if (error) throw new Error(error.message);

  return { rows: data as WorkerPayment[], count: count ?? 0 };
}
