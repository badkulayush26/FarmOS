import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { optInToOfferReporting, requestOfferCallback } from '@/lib/partner-offer-actions';
import { getPartnerAccess, getSponsoredOffers, type SponsoredOffer } from '@/lib/partner-offers';
import { getMembership } from '@/lib/queries';
import { releaseFeatureEnabled, requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { buttonClass, cardClass, linkClass, offerDate, OfferNotice, PageFrame, ReadError, StandaloneOfferShell, type OfferSearch } from './shared';

export const dynamic = 'force-dynamic';

function OfferScope({ offer }: { offer: SponsoredOffer }) {
  return <>
    <input type="hidden" name="campaign" value={offer.campaign_id} />
    <input type="hidden" name="organization" value={offer.organization_id} />
  </>;
}

function OfferCard({ offer, callbacksEnabled }: { offer: SponsoredOffer; callbacksEnabled: boolean }) {
  return <article className={cardClass}>
    <p className="text-sm font-semibold text-primary">Sponsored by {offer.company_name}</p>
    <h2 className="mt-1 text-xl font-semibold text-slate-950">{offer.title}</h2>
    <p className="mt-2 text-sm text-slate-600">{offer.farm_name} · Ends {offerDate(offer.ends_at)}</p>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">{offer.terms}</p>
    <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 sm:grid-cols-2">
      <section className="space-y-2">
        <h3 className="font-semibold text-slate-900">Campaign reporting</h3>
        <p className="text-sm leading-6 text-slate-700">
          With your permission, FarmOS can count your farm’s participation and any callback you request in this campaign’s grouped report for {offer.company_name}. The report contains grouped numbers only.
        </p>
        {offer.reporting_opt_in
          ? <p className="text-sm">Opted in. <Link className={linkClass} href="/offers/privacy">Withdraw reporting consent</Link></p>
          : <form action={optInToOfferReporting} className="space-y-3">
            <OfferScope offer={offer} />
            <label className="flex gap-2 text-sm leading-5 text-slate-800">
              <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" name="agree" required />
              Include my participation in this campaign’s report.
            </label>
            <button className={buttonClass}>Opt in to reporting</button>
          </form>}
      </section>
      {(callbacksEnabled || offer.callback_pending) && <section className="space-y-2">
        <h3 className="font-semibold text-slate-900">Supplier callback</h3>
        {offer.callback_pending
          ? <p className="text-sm">Callback requested. <Link className={linkClass} href="/offers/privacy">Manage the request</Link></p>
          : <form action={requestOfferCallback} className="space-y-3">
            <OfferScope offer={offer} />
            <input type="hidden" name="request" value={randomUUID()} />
            <p className="text-sm leading-6 text-slate-700">
              FarmOS shares the phone number you enter with the campaign’s authorized supplier staff for this callback. They can access it until the request is completed, canceled or expires, in up to seven days.
            </p>
            <label className="block text-sm font-medium text-slate-800">
              Phone number
              <input className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-950 focus:outline-none focus:ring-2 focus:ring-primary"
                type="tel" autoComplete="tel" name="phone" required maxLength={24} />
            </label>
            <label className="flex gap-2 text-sm leading-5 text-slate-800">
              <input className="mt-1 size-4 shrink-0 accent-primary" type="checkbox" name="agree" required />
              Share this number so {offer.company_name}’s supplier staff can call me about this offer.
            </label>
            <button className={buttonClass}>Request a callback</button>
          </form>}
      </section>}
    </div>
  </article>;
}

export default async function SponsoredOffersPage({ searchParams }: { searchParams: OfferSearch }) {
  await requireReleaseFeature('sponsored_offers');
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth?next=/offers');
  const [membership, { rows, error }, callbacksEnabled, { status }] = await Promise.all([
    getMembership(), getSponsoredOffers(), releaseFeatureEnabled('partner_portal'), searchParams,
  ]);
  const [partnerAccess, operator] = callbacksEnabled ? await Promise.all([
    getPartnerAccess(),
    supabase.rpc('sponsored_operator_access'),
  ]) : [null, null];

  const content = <PageFrame>
    <header className="rounded-2xl bg-primary p-6 text-white md:p-8">
      <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Sponsored offers</h1>
      <p className="mt-2 max-w-xl text-sm leading-6 text-white/95">Browse company offers available to your farm. Reporting and callbacks are separate, optional choices.</p>
    </header>
    <nav aria-label="Sponsored offers" className="flex flex-wrap gap-4 text-sm">
      <Link href="/offers/privacy" className={linkClass}>Manage sponsored offer privacy</Link>
      {(operator?.data || partnerAccess?.rows.some(row => row.analyst || row.supplier)) && (
        <Link href="/offers/partner" className={linkClass}>Partner workspace</Link>
      )}
    </nav>
    <OfferNotice status={status} />
    {error && <ReadError>Sponsored offers could not be loaded. Try reopening this page.</ReadError>}
    {!error && !rows.length && <p className={cardClass}>There are no active sponsored offers for your eligible farms.</p>}
    {rows.map((offer) => <OfferCard key={`${offer.campaign_id}:${offer.organization_id}`} offer={offer} callbacksEnabled={callbacksEnabled} />)}
  </PageFrame>;

  return membership ? <AppShell membership={membership}>{content}</AppShell> : <StandaloneOfferShell>{content}</StandaloneOfferShell>;
}
