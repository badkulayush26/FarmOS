import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { farmDate } from '@/lib/farm-date';
import { cropGuidance, type CropObservation } from '@/lib/farm-ai-guidance';
import { publishCropGuidance, submitCropObservation, updateCropReviewer } from '@/lib/farm-ai-observation-actions';
import { getFields, getOrgMembers, requireMembership } from '@/lib/queries';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { ObservationForm } from './observation-form';

export const dynamic = 'force-dynamic';
const panel = 'space-y-3 rounded-xl border border-farm-outline-variant/30 bg-white p-4 sm:p-6';
const input = 'mt-1 block w-full rounded border p-2';

export default async function ObservationsPage({ searchParams }: { searchParams: Promise<{ submitted?: string }> }) {
  await requireReleaseFeature('ask_farmos');
  await requireReleaseFeature('reviewed_guidance');
  const { submitted } = await searchParams;
  const membership = await requireMembership();
  const { organization, role, userId } = membership;
  const supabase = await createSupabaseServerClient();
  const [fields, observations, reviewers, members] = await Promise.all([
    getFields(organization.id, membership.activeSeason?.id),
    supabase.from('crop_observations').select('id,field_id,crop,observed_on,notes,guidance,reviewed_at')
      .eq('organization_id', organization.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('crop_observation_reviewers').select('user_id').eq('organization_id', organization.id),
    role === 'owner' ? getOrgMembers(organization.id) : [],
  ]);
  const isReviewer = role !== 'viewer' && reviewers.data?.some(row => row.user_id === userId);
  const reviewerIds = new Set(reviewers.data?.map(row => row.user_id));
  return <AppShell membership={membership}>
    <section className="mx-auto max-w-3xl space-y-5 p-gutter">
      <Link href="/ask" className="text-farm-primary underline">Ask FarmOS</Link>
      <h1 className="text-3xl font-bold">Crop observations</h1>
      {submitted === '1' && <p role="status">Observation submitted for review.</p>}
      {(observations.error || reviewers.error) && <p role="alert">Some review records could not be loaded.</p>}
      {role !== 'viewer' && (fields.length ? <div className={panel}>
        <h2 className="text-lg font-bold">Submit an observation</h2>
        <ObservationForm action={submitCropObservation} label="Submit for review" dictate>
          <input name="submission_id" type="hidden" value={crypto.randomUUID()} />
          <label className="block">Field
            <select name="field_id" required className={input}>
              <option value="">Choose a field</option>
              {fields.map(field => <option key={field.id} value={field.id}>{field.name}</option>)}
            </select>
          </label>
          <label className="block">Crop<input required name="crop" maxLength={80} className={input} /></label>
          <label className="block">Date<input required name="observed_on" type="date" defaultValue={farmDate()} max={farmDate()} className={input} /></label>
        </ObservationForm>
      </div> : <p>Add a field before submitting an observation.</p>)}
      {role === 'owner' && <div className={panel}>
        <h2 className="text-lg font-bold">Reviewer access</h2>
        {members.filter(member => member.role !== 'viewer').map(member =>
          <ObservationForm key={member.id} action={updateCropReviewer} label={reviewerIds.has(member.user_id) ? 'Remove reviewer' : 'Assign reviewer'}>
            <p>{member.full_name || 'Farm member'}</p>
            <input type="hidden" name="member_id" value={member.user_id} />
            <input type="hidden" name="access" value={reviewerIds.has(member.user_id) ? 'remove' : 'grant'} />
          </ObservationForm>)}
      </div>}
      <h2 className="text-lg font-bold">Recent observations</h2>
      {observations.data?.length === 0 && <p>No observations yet.</p>}
      {(observations.data as CropObservation[] | null)?.map(row => <article key={row.id} className={panel}>
        <h3 className="font-bold">{row.crop} · {fields.find(field => field.id === row.field_id)?.name ?? 'Field'}</h3>
        <p className="text-sm">{row.observed_on}</p>
        <p className="whitespace-pre-wrap break-words">{row.notes}</p>
        {row.guidance ? <div className="rounded bg-farm-surface-container p-3">
          <p className="font-semibold">{cropGuidance[row.guidance].label}</p>
          <p>{cropGuidance[row.guidance].detail}</p>
        </div> : isReviewer ? <ObservationForm action={publishCropGuidance} label="Publish guidance">
          <input name="observation_id" type="hidden" value={row.id} />
          <label className="block">Reviewed next step
            <select name="guidance" required className={input}>
              <option value="">Choose guidance</option>
              {Object.entries(cropGuidance).map(([key, item]) => <option value={key} key={key}>{item.label}</option>)}
            </select>
          </label>
        </ObservationForm> : <p className="text-sm">Awaiting review</p>}
      </article>)}
    </section>
  </AppShell>;
}
