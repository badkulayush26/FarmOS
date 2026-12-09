'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createSupabaseActionClient } from '@/lib/supabase-server';
import { requireReleaseFeature } from '@/lib/release-features';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function value(form: FormData, field: string) {
  const supplied = form.get(field);
  return typeof supplied === 'string' ? supplied.trim() : '';
}

function finish(campaign: string, notice: string, success: boolean): never {
  const params = new URLSearchParams({ [success ? 'notice' : 'error']: notice });
  if (uuidPattern.test(campaign)) params.set('campaign', campaign);
  if (success) revalidatePath('/rewards');
  redirect(`/rewards?${params}`);
}

async function run(campaign: string, name: string, params: Record<string, string | number | boolean | null>, message: string) {
  await requireReleaseFeature('rewards');
  const supabase = await createSupabaseActionClient();
  const { data, error } = await supabase.rpc(name, params);
  if (error) {
    const safeMessage = error.code === 'P0001' ? error.message : 'The change could not be saved. Check the entered details and try again.';
    finish(campaign, safeMessage, false);
  }
  finish(name === 'rewards_create_campaign' && typeof data === 'string' ? data : campaign, message, true);
}

function requireCode(campaign: string, code: string, message: string) {
  if (!uuidPattern.test(code)) finish(campaign, message, false);
}

export async function createCampaign(form: FormData) {
  const org = value(form, 'organization');
  requireCode('', org, 'Choose an organization.');
  const count = Number(value(form, 'redemptions'));
  if (!Number.isInteger(count) || count < 1 || count > 100000) finish('', 'Choose a redemption limit between 1 and 100,000.', false);
  return run('', 'rewards_create_campaign', {
    p_org: org,
    p_name: value(form, 'name'),
    p_sponsor: value(form, 'sponsor'),
    p_products: value(form, 'products'),
    p_redemptions: count,
  }, 'Campaign created.');
}

export async function enrollParticipant(form: FormData) {
  const campaign = value(form, 'campaign');
  requireCode(campaign, campaign, 'Choose a campaign.');
  return run(campaign, 'rewards_enroll', {
    p_campaign: campaign,
    p_email: value(form, 'email'),
    p_name: value(form, 'name'),
    p_role: value(form, 'role'),
  }, 'Participant enrolled.');
}

export async function awardPoints(form: FormData) {
  const campaign = value(form, 'campaign');
  const farmer = value(form, 'farmer');
  requireCode(campaign, campaign, 'Choose a campaign.');
  requireCode(campaign, farmer, 'Enter the farmer code shown in this campaign.');
  return run(campaign, 'rewards_award', {
    p_campaign: campaign,
    p_farmer: farmer,
    p_reference: value(form, 'reference'),
  }, 'Point award recorded.');
}

export async function prepareRedemption(form: FormData) {
  const campaign = value(form, 'campaign');
  const farmer = value(form, 'farmer');
  requireCode(campaign, campaign, 'Choose a campaign.');
  requireCode(campaign, farmer, 'Enter the farmer code shown in this campaign.');
  const amount = value(form, 'amount');
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount)) finish(campaign, 'Enter the eligible invoice amount in rupees.', false);
  const [rupees, paise = ''] = amount.split('.');
  const amountPaise = Number(rupees) * 100 + Number(paise.padEnd(2, '0'));
  if (amountPaise > 2_147_483_647) finish(campaign, 'The eligible invoice amount is too large.', false);
  return run(campaign, 'rewards_offer', {
    p_campaign: campaign,
    p_farmer: farmer,
    p_invoice: value(form, 'invoice'),
    p_eligible_paise: amountPaise,
    p_eligible: value(form, 'eligible') === 'on',
  }, 'Redemption recorded. Check its latest status below.');
}

export async function resolveRedemption(form: FormData) {
  const campaign = value(form, 'campaign');
  const request = value(form, 'request');
  const kind = value(form, 'kind');
  requireCode(campaign, campaign, 'Choose a campaign.');
  requireCode(campaign, request, 'Choose a redemption.');
  if (kind === 'confirmed' && value(form, 'agree') !== 'on') {
    finish(campaign, 'Confirm the displayed price and points before approving.', false);
  }
  return run(campaign, 'rewards_resolve', {
    p_request: request,
    p_kind: kind,
    p_reference: value(form, 'reference') || null,
    p_reason: value(form, 'reason') || null,
  }, 'Redemption updated.');
}
