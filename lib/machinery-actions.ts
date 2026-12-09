'use server';

import { revalidatePath } from 'next/cache';
import type { ActionResult } from '@/lib/actions';
import { getMembership } from '@/lib/queries';
import { createSupabaseActionClient } from '@/lib/supabase-server';

async function requireMachineryEditor() {
  const membership = await getMembership();
  if (!membership || !['owner', 'manager', 'supervisor'].includes(membership.role)) {
    throw new Error('Your role does not allow machinery changes.');
  }
  return membership;
}

function inputText(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function parseDecimal(value: string, digits: number, decimals: number, label: string) {
  if (!new RegExp(`^(?:\\d{1,${digits}}(?:\\.\\d{1,${decimals}})?|\\.\\d{1,${decimals}})$`).test(value)) {
    throw new Error(`Enter a valid ${label} with up to ${decimals} decimal ${decimals === 1 ? 'place' : 'places'}.`);
  }
  return Number(value);
}

function refreshMachinery(id: string) {
  revalidatePath('/resources');
  revalidatePath(`/resources/${id}`);
}

export async function logDieselAction(resourceId: string, fillId: string, form: FormData): Promise<ActionResult> {
  try {
    const { organization, userId } = await requireMachineryEditor();
    const filledOn = inputText(form, 'filledOn');
    const date = new Date(`${filledOn}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(filledOn) || filledOn.startsWith('0000') ||
      !Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== filledOn
    ) {
      return { ok: false, error: 'Enter a valid fill date.' };
    }

    const litres = parseDecimal(inputText(form, 'litres'), 6, 2, 'volume in litres');
    if (litres <= 0) return { ok: false, error: 'Diesel volume must be above zero.' };

    const rate = inputText(form, 'rate');
    const meter = inputText(form, 'hourMeter');
    const activityId = inputText(form, 'activityId');
    const notes = inputText(form, 'notes');
    const supabase = await createSupabaseActionClient();
    const { data: machine, error: machineError } = await supabase
      .from('resources')
      .select('farm_id')
      .eq('organization_id', organization.id)
      .eq('id', resourceId)
      .maybeSingle();
    if (machineError) return { ok: false, error: machineError.message };
    if (!machine) return { ok: false, error: 'This machine is no longer available.' };

    if (activityId) {
      const jobQuery = supabase
        .from('activities')
        .select('id')
        .eq('organization_id', organization.id)
        .eq('id', activityId)
        .not('field_id', 'is', null)
        .neq('status', 'cancelled');
      if (machine.farm_id) jobQuery.eq('farm_id', machine.farm_id);
      const { data: job, error } = await jobQuery.maybeSingle();
      if (error) return { ok: false, error: error.message };
      if (!job) return { ok: false, error: 'Choose an available field job.' };
    }

    const { error } = await supabase.from('fuel_logs').upsert({
      id: fillId,
      organization_id: organization.id,
      resource_id: resourceId,
      activity_id: activityId || null,
      filled_on: filledOn,
      litres,
      rate_per_litre: rate ? parseDecimal(rate, 6, 2, 'diesel rate') : null,
      hour_meter: meter ? parseDecimal(meter, 9, 1, 'hour meter reading') : null,
      notes: notes || null,
      created_by: userId,
    }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) return { ok: false, error: error.message };

    refreshMachinery(resourceId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not save the diesel fill.' };
  }
}

export async function setMachineServiceAction(resourceId: string, form: FormData): Promise<ActionResult> {
  try {
    const { organization } = await requireMachineryEditor();
    const reading = inputText(form, 'serviceHour');
    const supabase = await createSupabaseActionClient();
    const { data, error } = await supabase
      .from('resources')
      .update({ next_service_hour: reading ? parseDecimal(reading, 9, 1, 'service meter reading') : null })
      .eq('organization_id', organization.id)
      .eq('id', resourceId)
      .select('id')
      .maybeSingle();
    if (error) return { ok: false, error: error.message };
    if (!data) return { ok: false, error: 'This machine is no longer available.' };

    refreshMachinery(resourceId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not set the service reminder.' };
  }
}

export async function saveMachineJobUsageAction(
  resourceId: string,
  existingActivityId: string | null,
  form: FormData,
): Promise<ActionResult> {
  try {
    const { organization } = await requireMachineryEditor();
    const activityId = existingActivityId ?? inputText(form, 'activityId');
    const ownership = inputText(form, 'ownership');
    if (!activityId) return { ok: false, error: 'Choose a field job.' };
    if (ownership !== 'owned' && ownership !== 'hired') {
      return { ok: false, error: 'Choose owned or hired for this job.' };
    }

    const hours = inputText(form, 'hoursWorked');
    const acres = inputText(form, 'acresWorked');
    const rental = ownership === 'hired' ? inputText(form, 'rentalCharge') : '';
    const hoursWorked = hours ? parseDecimal(hours, 6, 2, 'hours worked') : null;
    const acresWorked = acres ? parseDecimal(acres, 6, 2, 'acres worked') : null;
    const rentalCharge = rental ? parseDecimal(rental, 10, 2, 'rental charge') : null;
    if (hoursWorked === 0 || acresWorked === 0) {
      return { ok: false, error: 'Hours and acres worked must be above zero.' };
    }
    if (hoursWorked === null && acresWorked === null && rentalCharge === null) {
      return { ok: false, error: 'Enter hours worked, acres worked, or a rental charge.' };
    }

    const supabase = await createSupabaseActionClient();
    const usage = {
      ownership,
      hours_worked: hoursWorked,
      acres_worked: acresWorked,
      rental_charge: rentalCharge,
    };
    const { data, error } = await (existingActivityId
      ? supabase.from('machine_job_usage').update(usage)
        .eq('organization_id', organization.id).eq('resource_id', resourceId).eq('activity_id', activityId)
      : supabase.from('machine_job_usage').insert({
        ...usage, organization_id: organization.id, resource_id: resourceId, activity_id: activityId,
      })).select('activity_id').maybeSingle();
    if (error?.code === '23505') {
      return { ok: false, error: 'Usage for this job already exists. Edit it in Field job costs.' };
    }
    if (error) {
      return {
        ok: false,
        error: error.code === '42501' || error.code === '23503'
          ? 'Choose an available field job on this machine’s farm.'
          : error.message,
      };
    }
    if (!data) return { ok: false, error: 'This job usage is no longer available.' };

    refreshMachinery(resourceId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not save the machine usage.' };
  }
}
