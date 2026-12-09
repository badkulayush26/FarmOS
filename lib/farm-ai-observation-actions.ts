'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { farmDate } from '@/lib/farm-date';
import { cropGuidance } from '@/lib/farm-ai-guidance';
import { requireMembership } from '@/lib/queries';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseActionClient } from '@/lib/supabase-server';

type ObservationResult = { error?: string; message?: string } | null;
const observationsPath = '/ask/observations';
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function formText(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === 'string' ? value.trim() : '';
}

async function requireObservationMembership() {
  await requireReleaseFeature('ask_farmos');
  await requireReleaseFeature('reviewed_guidance');
  return requireMembership();
}

export async function submitCropObservation(_previous: ObservationResult, form: FormData): Promise<ObservationResult> {
  const { organization, role } = await requireObservationMembership();
  if (role === 'viewer') return { error: 'This farm account has read-only access.' };

  const submissionId = formText(form, 'submission_id');
  const fieldId = formText(form, 'field_id');
  const crop = formText(form, 'crop');
  const notes = formText(form, 'notes');
  const observedOn = formText(form, 'observed_on');
  if (!uuidPattern.test(submissionId) || !uuidPattern.test(fieldId)) return { error: 'Choose a field on your farm.' };
  if (!crop || crop.length > 80) return { error: 'Enter a crop name of up to 80 characters.' };
  if (!notes || notes.length > 1000) return { error: 'Enter an observation of up to 1,000 characters.' };

  const date = new Date(`${observedOn}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(observedOn) || Number.isNaN(date.getTime())
    || date.toISOString().slice(0, 10) !== observedOn || observedOn > farmDate()) {
    return { error: 'Use an observation date on or before today.' };
  }

  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('submit_crop_observation', {
    p_org: organization.id,
    p_submission: submissionId,
    p_field: fieldId,
    p_crop: crop,
    p_observed_on: observedOn,
    p_notes: notes,
  });
  if (error) return { error: 'The observation could not be submitted. Check your field and date, then try again.' };

  revalidatePath(observationsPath);
  redirect(`${observationsPath}?submitted=1`);
}

export async function publishCropGuidance(_previous: ObservationResult, form: FormData): Promise<ObservationResult> {
  const { organization } = await requireObservationMembership();
  const id = formText(form, 'observation_id');
  const guidance = formText(form, 'guidance');
  if (!uuidPattern.test(id) || !Object.hasOwn(cropGuidance, guidance)) return { error: 'Choose guidance for this observation.' };

  const supabase = await createSupabaseActionClient();
  const { data, error } = await supabase.rpc('review_crop_observation', {
    p_org: organization.id,
    p_id: id,
    p_guidance: guidance,
  });
  if (error) return { error: 'Guidance could not be published. Check your reviewer access and try again.' };
  revalidatePath(observationsPath);
  return data ? { message: 'Guidance published.' } : { error: 'This observation is no longer awaiting review.' };
}

export async function updateCropReviewer(_previous: ObservationResult, form: FormData): Promise<ObservationResult> {
  const { organization, role } = await requireObservationMembership();
  if (role !== 'owner') return { error: 'Only the farm owner can manage crop reviewers.' };

  const memberId = formText(form, 'member_id');
  const access = formText(form, 'access');
  if (!uuidPattern.test(memberId) || (access !== 'grant' && access !== 'remove')) return { error: 'Choose a farm member and an action.' };

  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc('set_crop_observation_reviewer', {
    p_org: organization.id,
    p_user: memberId,
    p_enabled: access === 'grant',
  });
  if (error) return { error: 'Reviewer access could not be updated. Choose an eligible farm member and try again.' };

  revalidatePath(observationsPath);
  return { message: access === 'grant' ? 'Reviewer access assigned.' : 'Reviewer access removed.' };
}
