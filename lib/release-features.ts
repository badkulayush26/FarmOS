import { cache } from 'react';
import { notFound } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export type ReleaseFeature =
  | 'ask_farmos'
  | 'reviewed_guidance'
  | 'rewards'
  | 'sponsored_offers'
  | 'partner_portal'
  | 'workspaces'
  | 'offline_entry'
  | 'phone_otp';

export const getReleaseFeatures = cache(async (): Promise<Partial<Record<ReleaseFeature, boolean>>> => {
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc('get_release_features');
    return !error && data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
});

export async function releaseFeatureEnabled(feature: ReleaseFeature) {
  return (await getReleaseFeatures())[feature] === true;
}

export async function requireReleaseFeature(feature: ReleaseFeature) {
  if (!await releaseFeatureEnabled(feature)) notFound();
}
