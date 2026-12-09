'use server';

import { redirect } from 'next/navigation';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseActionClient } from '@/lib/supabase-server';

const path = '/offers/partner/manage';

export async function changePartnerSetup(form: FormData) {
  await requireReleaseFeature('partner_portal');
  const field = (key: string) => String(form.get(key) ?? '').trim();
  const setup = {
    company: ['sponsored_create_company', { p_id: field('id'), p_name: field('name') }],
    campaign: ['sponsored_create_campaign', {
      p_id: field('id'), p_company: field('company'), p_title: field('title'), p_terms: field('terms'),
      p_starts: field('starts') + ':00+05:30', p_ends: field('ends') + ':00+05:30',
    }],
    staff: ['sponsored_set_staff', {
      p_company: field('company'), p_user: field('user'), p_role: field('role'), p_enabled: field('enabled') === 'true',
    }],
    audience: ['sponsored_add_audience', { p_campaign: field('campaign'), p_org: field('workspace') }],
    status: ['sponsored_change_campaign', { p_campaign: field('campaign'), p_action: field('status') }],
  } as const;
  const operation = field('operation');
  if (!Object.hasOwn(setup, operation) || (operation === 'status' && field('agree') !== 'on')) {
    redirect(path + '?change=failed');
  }
  const [rpc, args] = setup[operation as keyof typeof setup];
  const supabase = await createSupabaseActionClient();
  const { error } = await supabase.rpc(rpc, args);
  redirect(path + (error ? '?change=failed' : '?change=saved'));
}
