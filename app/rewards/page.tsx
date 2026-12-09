import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';
import { signOutAction } from '@/lib/auth-actions';
import { getMembership } from '@/lib/queries';
import { requireReleaseFeature } from '@/lib/release-features';
import { awardPoints, createCampaign, enrollParticipant, prepareRedemption, resolveRedemption } from '@/lib/rewards-actions';
import { getRewardsCampaigns, getRewardsCampaign, type Redemption } from '@/lib/rewards';
import { createSupabaseServerClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';

const fieldClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:outline-none focus:ring-2 focus:ring-primary';
const buttonClass = 'rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
const secondaryButton = 'rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const dates = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const money = (paise: number) => rupees.format(paise / 100);
const statusLabels: Record<Redemption['status'], string> = {
  pending: 'Awaiting farmer confirmation', confirmed: 'Dealer payment due', settled: 'Dealer paid',
  canceled: 'Canceled', expired: 'Expired', reversed: 'Reversed',
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
    <h2 className="mb-4 text-lg font-semibold text-slate-900">{title}</h2>{children}
  </section>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-medium text-slate-800">{label}{children}</label>;
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-xl border border-slate-200 bg-white p-4">
    <dt className="text-sm text-slate-600">{label}</dt>
    <dd className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</dd>
  </div>;
}

function RequestFields({ campaign, request, kind }: { campaign: string; request: string; kind: string }) {
  return <>
    <input type="hidden" name="campaign" value={campaign} />
    <input type="hidden" name="request" value={request} />
    <input type="hidden" name="kind" value={kind} />
  </>;
}

function RedemptionCard({ campaign, redemption, farmer, admin }: {
  campaign: string; redemption: Redemption; farmer: boolean; admin: boolean;
}) {
  const { id, status } = redemption;
  return <li className="rounded-xl border border-slate-200 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 className="break-all font-semibold text-slate-900">{redemption.invoice_reference}</h3>
        <p className="text-sm text-slate-600">{redemption.dealer_name}</p>
      </div>
      <p className={`rounded-full px-3 py-1 text-xs font-semibold ${status === 'pending' ? 'bg-amber-100 text-amber-950' : 'bg-slate-100 text-slate-700'}`}>
        {statusLabels[status]}
      </p>
    </div>
    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
      <div><dt className="text-slate-600">Eligible purchase</dt><dd className="font-medium">{money(redemption.eligible_paise)}</dd></div>
      <div><dt className="text-slate-600">Brand-funded discount</dt><dd className="font-medium">{money(redemption.discount_paise)} · 200 points</dd></div>
      <div><dt className="text-slate-600">Farmer pays</dt><dd className="font-semibold text-primary">{money(redemption.payable_paise)}</dd></div>
    </dl>
    {status === 'pending' && <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
      <p className="text-xs text-slate-600">Offer expires {dates.format(new Date(redemption.expires_at))} IST.</p>
      {farmer && <form action={resolveRedemption} className="flex flex-wrap items-center gap-3">
        <RequestFields campaign={campaign} request={id} kind="confirmed" />
        <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" name="agree" required className="h-4 w-4 accent-primary" /> I approve this price and redemption of 200 points.</label>
        <button className={buttonClass}>Confirm redemption</button>
      </form>}
      <form action={resolveRedemption}>
        <RequestFields campaign={campaign} request={id} kind="canceled" />
        <button className={secondaryButton}>Cancel offer</button>
      </form>
    </div>}
    {redemption.settlement_reference && <p className="mt-3 break-all text-sm text-slate-700">Dealer payment reference {redemption.settlement_reference}</p>}
    {redemption.reversal_reason && <p className="mt-2 break-words text-sm text-slate-700">Return or reversal reason · {redemption.reversal_reason}</p>}
    {redemption.recovery_reference && <p className="mt-2 break-all text-sm text-slate-700">Payment recovery reference {redemption.recovery_reference}</p>}
    {admin && (status === 'confirmed' || status === 'settled') && <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
      {status === 'confirmed' && <form action={resolveRedemption} className="flex flex-wrap items-end gap-3">
        <RequestFields campaign={campaign} request={id} kind="settled" />
        <Field label="Manual dealer payment reference"><input name="reference" className={fieldClass} required maxLength={100} /></Field>
        <button className={buttonClass}>Record payment of {money(redemption.discount_paise)}</button>
      </form>}
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-slate-700">Reverse redemption</summary>
        <form action={resolveRedemption} className="mt-2 flex flex-wrap items-end gap-3">
          <RequestFields campaign={campaign} request={id} kind="reversed" />
          <Field label="Return or reversal reason"><input name="reason" className={fieldClass} required maxLength={300} /></Field>
          {status === 'settled' && <Field label="Recovered dealer payment reference"><input name="reference" className={fieldClass} required maxLength={100} /></Field>}
          <button className={secondaryButton}>Reverse and restore points</button>
        </form>
      </details>
    </div>}
  </li>;
}

function pagination(campaign: string, page: number, pageKey: 'requests' | 'points', otherPage: number, hasNext: boolean) {
  const pageHref = (value: number) => {
    const params = new URLSearchParams({ campaign, [pageKey]: String(value), [pageKey === 'points' ? 'requests' : 'points']: String(otherPage) });
    return `/rewards?${params}#${pageKey}`;
  };
  if (!page && !hasNext) return null;
  return <nav className="mt-4 flex gap-4 text-sm font-semibold text-primary" aria-label={`${pageKey} pages`}>
    {page > 0 && <Link href={pageHref(page - 1)}>Newer</Link>}
    {hasNext && <Link href={pageHref(page + 1)}>Older</Link>}
  </nav>;
}

function scalar(value?: string | string[]) {
  return typeof value === 'string' ? value : undefined;
}

function pageNumber(value?: string | string[]) {
  const page = Number(scalar(value) ?? 0);
  return Number.isSafeInteger(page) && page >= 0 && page <= 100000 ? page : 0;
}

export default async function RewardsPage({ searchParams: routeSearchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireReleaseFeature('rewards');
  const searchParams = await routeSearchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth?next=/rewards');
  const [membership, { campaigns, organizations, error }] = await Promise.all([getMembership(), getRewardsCampaigns(user.id)]);
  const campaign = campaigns.find((entry) => entry.id === scalar(searchParams.campaign)) ?? campaigns[0];
  const requestPage = pageNumber(searchParams.requests);
  const pointPage = pageNumber(searchParams.points);
  const workspace = campaign ? await getRewardsCampaign(campaign.id, requestPage, pointPage) : null;
  const ownParticipant = workspace?.participants.find((participant) => participant.user_id === user.id);
  const owner = !!campaign && organizations.some((organization) => organization.id === campaign.organization_id);
  const admin = owner || ownParticipant?.role === 'admin';
  const dealer = ownParticipant?.role === 'dealer';
  const farmer = ownParticipant?.role === 'farmer';
  const summary = workspace?.summary;

  const notice = scalar(searchParams.notice)?.slice(0, 220);
  const failure = scalar(searchParams.error)?.slice(0, 220);

  const content = <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 md:px-8 md:py-10">
    <header className="overflow-hidden rounded-2xl bg-primary p-6 text-white md:p-8">
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Rewards</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-white/90">Use 200 points for a ₹200 discount on eligible purchases of ₹1,200 or more. The sponsoring brand covers the discount through a dealer payment.</p>
    </header>
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
    {failure && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{failure}</p>}
    {(error || workspace?.error) && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">Rewards could not be loaded. Try reopening this page.</p>}
    {campaigns.length > 1 && <nav aria-label="Rewards campaigns" className="flex flex-wrap gap-2">
      {campaigns.map((entry) => <Link key={entry.id} href={`/rewards?campaign=${entry.id}`} aria-current={entry.id === campaign.id ? 'page' : undefined}
        className={entry.id === campaign.id ? buttonClass : secondaryButton}>{entry.name}</Link>)}
    </nav>}
    {campaign && workspace && !workspace.error && <>
      <Panel title={campaign.name}>
        <p className="text-sm text-slate-700">Sponsored by <strong>{campaign.sponsor}</strong></p>
        <p className="mt-1 text-sm text-slate-700">Eligible products · {campaign.eligible_products}</p>
        {farmer && <div className="mt-4 rounded-lg bg-slate-100 p-4">
          <p className="text-sm font-semibold">Your farmer code</p>
          <code className="mt-1 block select-all break-all text-sm">{ownParticipant.id}</code>
          <p className="mt-1 text-sm text-slate-600">Share this code with your enrolled dealer to earn points or prepare a redemption.</p>
        </div>}
      </Panel>
      {summary && <dl className="grid gap-3 sm:grid-cols-3">
        {farmer && <>
          <Metric label="Available points" value={summary.points_balance - summary.points_on_hold} />
          <Metric label="Points held for pending offers" value={summary.points_on_hold} />
        </>}
        {admin && <Metric label="Uncommitted campaign funding" value={money(summary.funding_available ?? 0)} />}
        {(admin || dealer) && <>
          <Metric label="Dealer payments due" value={money(summary.dealer_due)} />
          <Metric label="Dealer payments recorded" value={money(summary.dealer_paid)} />
        </>}
      </dl>}
      {dealer && <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Award 200 points">
          <form action={awardPoints} className="space-y-3">
            <input type="hidden" name="campaign" value={campaign.id} />
            <Field label="Farmer code"><input name="farmer" className={fieldClass} required maxLength={36} /></Field>
            <Field label="Earning receipt or activity reference"><input name="reference" className={fieldClass} required maxLength={100} /></Field>
            <button className={buttonClass}>Award points</button>
          </form>
        </Panel>
        <Panel title="Prepare a redemption">
          <form action={prepareRedemption} className="space-y-3">
            <input type="hidden" name="campaign" value={campaign.id} />
            <Field label="Farmer code"><input name="farmer" className={fieldClass} required maxLength={36} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Invoice reference"><input name="invoice" className={fieldClass} required maxLength={100} /></Field>
              <Field label="Eligible invoice subtotal (₹)"><input name="amount" type="number" inputMode="decimal" min="1200" max="21474836.47" step="0.01" className={fieldClass} required /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-800"><input type="checkbox" name="eligible" required className="h-4 w-4 accent-primary" /> I verified that this subtotal comes from eligible products.</label>
            <button className={buttonClass}>Send offer for confirmation</button>
          </form>
        </Panel>
      </div>}
      <div id="requests"><Panel title="Redemptions">
        {workspace.redemptions.length ? <ul className="space-y-3">
          {workspace.redemptions.slice(0, 50).map((redemption) => <RedemptionCard key={redemption.id} campaign={campaign.id} redemption={redemption} farmer={farmer} admin={admin} />)}
        </ul> : <p className="text-sm text-slate-600">No redemptions on this page.</p>}
        {pagination(campaign.id, requestPage, 'requests', pointPage, workspace.redemptions.length > 50)}
      </Panel></div>
      <div id="points"><Panel title="Points history">
        {workspace.points.length ? <ul className="divide-y divide-slate-100">
          {workspace.points.slice(0, 50).map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div><p className="font-semibold capitalize">{entry.kind}</p><p className="break-all text-slate-600">{entry.reference} · {dates.format(new Date(entry.created_at))} IST</p></div>
            <p className="font-semibold tabular-nums">{entry.points > 0 ? '+' : ''}{entry.points} points</p>
          </li>)}
        </ul> : <p className="text-sm text-slate-600">No point entries on this page.</p>}
        {pagination(campaign.id, pointPage, 'points', requestPage, workspace.points.length > 50)}
      </Panel></div>
      {admin && <Panel title="Campaign participants">
        <p className="mb-4 text-sm text-slate-700">Enroll an existing FarmOS account by its verified email or phone number, including the country code. Participants can open Rewards after signing in.</p>
        <form action={enrollParticipant} className="grid items-end gap-3 md:grid-cols-4">
          <input type="hidden" name="campaign" value={campaign.id} />
          <Field label="Verified email or phone"><input name="email" maxLength={254} className={fieldClass} required autoCapitalize="none" /></Field>
          <Field label="Display name"><input name="name" maxLength={100} className={fieldClass} required /></Field>
          <Field label="Campaign role"><select name="role" className={fieldClass}><option value="farmer">Farmer</option><option value="dealer">Dealer</option>{owner && <option value="admin">Administrator</option>}</select></Field>
          <button className={buttonClass}>Enroll participant</button>
        </form>
        {workspace.participants.length > 0 && <ul className="mt-4 divide-y divide-slate-100">
          {workspace.participants.map((participant) => <li key={participant.id} className="flex justify-between gap-2 py-2 text-sm">
            <span className="break-all text-slate-800">{participant.display_name}</span><span className="capitalize text-slate-600">{participant.role}</span>
          </li>)}
        </ul>}
      </Panel>}
    </>}
    {!campaign && !organizations.length && !error && <Panel title="No rewards campaigns yet">
      <p className="text-sm text-slate-600">Ask a campaign administrator to enroll the verified email or phone you use for FarmOS.</p>
    </Panel>}
    {organizations.length > 0 && <Panel title="Start a funded campaign">
      <p className="mb-4 text-sm text-slate-700">Use the redemption limit the brand has agreed to fund. Each redemption reserves ₹200.</p>
      <form action={createCampaign} className="grid items-end gap-3 md:grid-cols-2">
        <Field label="Organization"><select name="organization" className={fieldClass} required>{organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></Field>
        <Field label="Campaign name"><input name="name" maxLength={100} className={fieldClass} required /></Field>
        <Field label="Sponsoring brand"><input name="sponsor" maxLength={100} className={fieldClass} required /></Field>
        <Field label="Funded redemptions"><input name="redemptions" type="number" min="1" max="100000" className={fieldClass} required /></Field>
        <div className="md:col-span-2"><Field label="Eligible products"><textarea name="products" rows={2} maxLength={300} className={fieldClass} required /></Field></div>
        <div><button className={buttonClass}>Create campaign</button></div>
      </form>
    </Panel>}
  </div>;

  if (membership) return <AppShell membership={membership}>{content}</AppShell>;
  return <><header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
    <span className="font-semibold text-primary">FarmOS</span><form action={signOutAction}><button className={secondaryButton}>Sign out</button></form>
  </div></header><main>{content}</main></>;
}
