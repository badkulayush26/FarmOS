import { createSupabaseServerClient } from '@/lib/supabase-server';

export type Campaign = {
  id: string;
  organization_id: string;
  name: string;
  sponsor: string;
  eligible_products: string;
  cap_paise: number;
};

export type Participant = {
  id: string;
  user_id: string;
  role: 'admin' | 'farmer' | 'dealer';
  display_name: string;
};

export type Redemption = {
  id: string;
  invoice_reference: string;
  farmer_id: string;
  dealer_name: string;
  eligible_paise: number;
  discount_paise: number;
  payable_paise: number;
  status: 'pending' | 'confirmed' | 'settled' | 'reversed' | 'canceled' | 'expired';
  expires_at: string;
  settlement_reference: string | null;
  recovery_reference: string | null;
  reversal_reason: string | null;
};

export type PointEntry = {
  id: string;
  kind: 'earned' | 'redeemed' | 'reversed';
  points: number;
  reference: string;
  created_at: string;
};

export type RewardsSummary = {
  points_balance: number;
  points_on_hold: number;
  funding_available: number | null;
  dealer_due: number;
  dealer_paid: number;
};

export async function getRewardsCampaigns(userId: string) {
  const supabase = await createSupabaseServerClient();
  const [campaigns, organizations] = await Promise.all([
    supabase.from('rewards_campaigns').select('id, organization_id, name, sponsor, eligible_products, cap_paise').order('created_at'),
    supabase.from('organizations').select('id, name, organization_members!inner(user_id, role)')
      .eq('created_by', userId).eq('organization_members.user_id', userId).eq('organization_members.role', 'owner').order('name'),
  ]);
  return {
    campaigns: (campaigns.data ?? []) as Campaign[],
    organizations: organizations.data ?? [],
    error: campaigns.error || organizations.error,
  };
}

export async function getRewardsCampaign(campaign: string, requestPage: number, pointPage: number) {
  const supabase = await createSupabaseServerClient();
  const [participants, redemptions, points, summary] = await Promise.all([
    supabase.from('rewards_participants').select('id, user_id, role, display_name').eq('campaign_id', campaign).order('display_name'),
    supabase.from('rewards_redemptions').select('id, invoice_reference, farmer_id, dealer_name, eligible_paise, discount_paise, payable_paise, status, expires_at, settlement_reference, recovery_reference, reversal_reason')
      .eq('campaign_id', campaign).order('created_at', { ascending: false }).order('id').range(requestPage * 50, requestPage * 50 + 50),
    supabase.from('rewards_points').select('id, kind, points, reference, created_at').eq('campaign_id', campaign).order('created_at', { ascending: false }).order('id').range(pointPage * 50, pointPage * 50 + 50),
    supabase.rpc('rewards_summary', { p_campaign: campaign }).maybeSingle(),
  ]);
  return {
    participants: (participants.data ?? []) as Participant[],
    redemptions: (redemptions.data ?? []) as Redemption[],
    points: (points.data ?? []) as PointEntry[],
    summary: summary.data as RewardsSummary | null,
    error: participants.error || redemptions.error || points.error || summary.error,
  };
}
