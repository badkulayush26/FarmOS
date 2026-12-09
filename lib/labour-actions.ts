'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/actions';
import type { WorkerPaymentKind } from '@/lib/labour';
import { getMembership } from '@/lib/queries';
import { createSupabaseActionClient } from '@/lib/supabase-server';
import type { AttendanceStatus } from '@/lib/types';

export async function recordAttendanceAction(input: {
  workerId: string;
  date: string;
  status: AttendanceStatus;
}): Promise<ActionResult> {
  const membership = await getMembership();
  if (!membership || !['owner', 'manager', 'supervisor'].includes(membership.role)) {
    return { ok: false, error: 'Your role does not allow attendance changes.' };
  }

  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('record_worker_attendance', {
    p_org: membership.organization.id,
    p_worker: input.workerId,
    p_date: input.date,
    p_status: input.status,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath('/team');
  revalidatePath('/');
  return { ok: true };
}

export async function recordWorkerPaymentAction(input: {
  workerId: string;
  requestId: string;
  kind: WorkerPaymentKind;
  amount: string;
  date: string;
  notes: string;
}): Promise<ActionResult> {
  const membership = await getMembership();
  if (!membership || !['owner', 'manager'].includes(membership.role)) {
    return { ok: false, error: 'Your role does not allow worker payments.' };
  }
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(input.amount) || Number(input.amount) <= 0) {
    return { ok: false, error: 'Enter a positive amount with up to two decimal places.' };
  }

  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('record_worker_payment', {
    p_org: membership.organization.id,
    p_worker: input.workerId,
    p_request_id: input.requestId,
    p_kind: input.kind,
    p_amount: input.amount,
    p_paid_on: input.date,
    p_notes: input.notes,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath('/team');
  revalidatePath('/finance');
  revalidatePath('/reports');
  revalidatePath('/');
  return { ok: true };
}
