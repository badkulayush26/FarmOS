import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { cancelOfferCallback, withdrawOfferReporting } from '@/lib/partner-offer-actions';
import { getSponsoredChoices, type SponsoredChoice } from '@/lib/partner-offers';
import { getMembership } from '@/lib/queries';
import { releaseFeatureEnabled } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { cardClass, linkClass, offerDate, OfferNotice, PageFrame, ReadError, secondaryButton, StandaloneOfferShell, type OfferSearch } from '../shared';

export const dynamic = 'force-dynamic';

const statusLabels: Record<SponsoredChoice['status'], string> = {
  granted: 'Opted in', withdrawn: 'Withdrawn', pending: 'Requested', completed: 'Completed', canceled: 'Canceled', expired: 'Expired',
};

function ChoiceCard({ choice }: { choice: SponsoredChoice }) {
  return <li className={cardClass}>
    <p className="text-sm font-semibold text-primary">{choice.company_name}</p>
    <h2 className="mt-1 text-lg font-semibold text-slate-950">{choice.title}</h2>
    <p className="mt-1 text-sm text-slate-700">{choice.kind === 'reporting' ? 'Campaign reporting' : 'Supplier callback'} · {statusLabels[choice.status]}</p>
    <p className="mt-1 text-sm text-slate-600">Recorded {offerDate(choice.recorded_at)}</p>
    {choice.resolved_at && <p className="mt-1 text-sm text-slate-600">Updated {offerDate(choice.resolved_at)}</p>}
    {choice.status === 'granted' && <form action={withdrawOfferReporting} className="mt-3">
      <input type="hidden" name="choice" value={choice.id} />
      <button className={secondaryButton}>Withdraw reporting consent</button>
    </form>}
    {choice.status === 'pending' && <form action={cancelOfferCallback} className="mt-3 space-y-2">
      <input type="hidden" name="request" value={choice.id} />
      {choice.expires_at && <p className="text-sm text-slate-600">Expires {offerDate(choice.expires_at)}</p>}
      <button className={secondaryButton}>Cancel callback request</button>
    </form>}
  </li>;
}

export default async function SponsoredPrivacyPage({ searchParams }: { searchParams: OfferSearch }) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth?next=/offers/privacy');
  const [membership, { rows, error }, offersEnabled, { status }] = await Promise.all([
    getMembership(), getSponsoredChoices(), releaseFeatureEnabled('sponsored_offers'), searchParams,
  ]);
  const content = <PageFrame>
    <header>
      {offersEnabled && <Link href="/offers" className={`text-sm ${linkClass}`}>Sponsored offers</Link>}
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Sponsored offer privacy</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-700">
        See your reporting choices and callback requests. Withdrawing before the report is published removes your participation from it. Published reports keep their grouped totals. Canceling a callback removes the number from the supplier portal.
      </p>
    </header>
    <OfferNotice status={status} />
    {error && <ReadError>Your sponsored offer choices could not be loaded. Try reopening this page.</ReadError>}
    {!error && !rows.length && <p className={cardClass}>You have no sponsored offer choices or callback requests.</p>}
    {rows.length > 0 && <ul className="space-y-3">
      {rows.map((choice) => <ChoiceCard key={`${choice.kind}:${choice.id}`} choice={choice} />)}
    </ul>}
  </PageFrame>;
  return membership ? <AppShell membership={membership}>{content}</AppShell> : <StandaloneOfferShell>{content}</StandaloneOfferShell>;
}
