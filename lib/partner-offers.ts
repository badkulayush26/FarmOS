import { createSupabaseServerClient } from '@/lib/supabase-server';

export interface SponsoredOffer {
  campaign_id: string;
  organization_id: string;
  farm_name: string;
  company_name: string;
  title: string;
  terms: string;
  ends_at: string;
  reporting_opt_in: boolean;
  callback_pending: boolean;
}

export interface SponsoredChoice {
  id: string;
  company_name: string;
  title: string;
  kind: 'reporting' | 'callback';
  status: 'granted' | 'withdrawn' | 'pending' | 'completed' | 'canceled' | 'expired';
  recorded_at: string;
  resolved_at: string | null;
  expires_at: string | null;
}

export interface PartnerAccess {
  analyst: boolean;
  supplier: boolean;
}

export interface PartnerReport {
  campaign_id: string;
  company_name: string;
  title: string;
  status: 'published' | 'ended' | 'closed' | 'canceled';
  starts_at: string;
  ends_at: string;
  published_at: string | null;
  opted_in_farms: number | null;
  callback_farms: number | null;
}

export interface PartnerCallback {
  id: string;
  company_name: string;
  title: string;
  requested_at: string;
  expires_at: string;
}

type CallbackDetail = Omit<PartnerCallback, 'requested_at'> & { phone: string };

async function readRows<T>(name: string, params?: Record<string, string>) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc(name, params);
  return { rows: (data ?? []) as T[], error };
}

export const getSponsoredOffers = () => readRows<SponsoredOffer>('sponsored_farmer_offers');
export const getSponsoredChoices = () => readRows<SponsoredChoice>('sponsored_my_choices');
export const getPartnerAccess = () => readRows<PartnerAccess>('sponsored_partner_access');
export const getPartnerReports = () => readRows<PartnerReport>('sponsored_partner_reports');
export const getPartnerCallbacks = () => readRows<PartnerCallback>('sponsored_partner_callback_queue');
export const getPartnerCallback = (id: string) => readRows<CallbackDetail>('sponsored_partner_callback', { p_request: id });
