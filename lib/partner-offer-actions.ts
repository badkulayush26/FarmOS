'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseActionClient } from '@/lib/supabase-server';

type Destination = '/offers' | '/offers/privacy' | '/offers/partner';
type Status = 'invalid' | 'failed' | 'granted' | 'withdrawn' | 'requested' | 'canceled' | 'completed';
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
}

function finish(path: Destination, status: Status): never {
  redirect(`${path}?status=${status}`);
}

function id(form: FormData, name: string, path: Destination) {
  const value = field(form, name);
  if (!uuidPattern.test(value)) finish(path, 'invalid');
  return value;
}

async function write(path: Destination, rpc: string, params: Record<string, string | boolean>, status: Status) {
  const supabase = await createSupabaseActionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/auth?next=${encodeURIComponent(path)}`);
  const { error } = await supabase.rpc(rpc, params);
  if (error) finish(path, 'failed');
  revalidatePath('/offers', 'layout');
  finish(path, status);
}

export async function optInToOfferReporting(form: FormData) {
  await requireReleaseFeature('sponsored_offers');
  const path = '/offers';
  if (field(form, 'agree') !== 'on') finish(path, 'invalid');
  return write(path, 'sponsored_grant_reporting', {
    p_campaign: id(form, 'campaign', path),
    p_org: id(form, 'organization', path),
    p_accept: true,
  }, 'granted');
}

export async function withdrawOfferReporting(form: FormData) {
  const path = '/offers/privacy';
  return write(path, 'sponsored_withdraw_reporting', { p_choice: id(form, 'choice', path) }, 'withdrawn');
}

export async function requestOfferCallback(form: FormData) {
  await requireReleaseFeature('sponsored_offers');
  await requireReleaseFeature('partner_portal');
  const path = '/offers';
  const phone = field(form, 'phone').replace(/[ ()-]/g, '');
  if (field(form, 'agree') !== 'on' || !/^\+?[0-9]{10,15}$/.test(phone)) finish(path, 'invalid');
  return write(path, 'sponsored_request_callback', {
    p_campaign: id(form, 'campaign', path),
    p_org: id(form, 'organization', path),
    p_request: id(form, 'request', path),
    p_phone: phone,
    p_accept: true,
  }, 'requested');
}

export async function cancelOfferCallback(form: FormData) {
  const path = '/offers/privacy';
  return write(path, 'sponsored_cancel_callback', { p_request: id(form, 'request', path) }, 'canceled');
}

export async function completeOfferCallback(form: FormData) {
  await requireReleaseFeature('sponsored_offers');
  await requireReleaseFeature('partner_portal');
  const path = '/offers/partner';
  return write(path, 'sponsored_complete_callback', { p_request: id(form, 'request', path) }, 'completed');
}
