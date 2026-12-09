import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getPartnerAccess, getPartnerCallback, getPartnerCallbacks, getPartnerReports } from '@/lib/partner-offers';
import { completeOfferCallback } from '@/lib/partner-offer-actions';
import { releaseFeatureEnabled, requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { buttonClass, cardClass, linkClass, offerDate, OfferNotice, PageFrame, ReadError, StandaloneOfferShell } from '../shared';

export const dynamic = 'force-dynamic';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export default async function PartnerPage({ searchParams }: { searchParams: Promise<{ status?: string; request?: string }> }) {
  await requireReleaseFeature('partner_portal');
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/auth?next=%2Foffers%2Fpartner');
  const [{ rows, error }, { data: operator }] = await Promise.all([
    getPartnerAccess(),
    supabase.rpc('sponsored_operator_access'),
  ]);
  if (error) return <StandaloneOfferShell><PageFrame><ReadError>Partner access could not be loaded.</ReadError></PageFrame></StandaloneOfferShell>;
  const analyst = rows.some(row => row.analyst);
  const supplier = rows.some(row => row.supplier);
  if (!analyst && !supplier && !operator) notFound();
  const { status, request } = await searchParams;
  const callbacksEnabled = supplier && await releaseFeatureEnabled('sponsored_offers');
  const [reports, queue, detail] = await Promise.all([
    analyst ? getPartnerReports() : null,
    callbacksEnabled ? getPartnerCallbacks() : null,
    callbacksEnabled && typeof request === 'string' && uuid.test(request) ? getPartnerCallback(request) : null,
  ]);
  const callback = detail?.rows[0];
  return <StandaloneOfferShell><PageFrame>
    <h1 className="text-3xl font-bold">Partner workspace</h1>
    {operator && <Link className={linkClass} href="/offers/partner/manage">Campaign operations</Link>}
    <OfferNotice status={status} />
    {reports && <section className={cardClass}>
      <h2 className="mb-3 text-xl font-bold">Campaign reports</h2>
      {reports.error ? <ReadError>Campaign reports could not be loaded.</ReadError>
        : reports.rows.length === 0 ? <p>No campaigns yet.</p>
        : <ul className="divide-y">{reports.rows.map(report => <li key={report.campaign_id} className="py-3">
          <p className="font-semibold">{report.title} · {report.company_name}</p>
          <p className="text-sm">{offerDate(report.starts_at)} to {offerDate(report.ends_at)}</p>
          <p className="text-sm">{report.opted_in_farms === null ? 'Totals unavailable until published and the privacy threshold is met.' : 'Opted-in farms: ' + report.opted_in_farms}</p>
          {report.callback_farms !== null && <p className="text-sm">Farms requesting callbacks: {report.callback_farms}</p>}
        </li>)}</ul>}
    </section>}
    {queue && <section className={cardClass}>
      <h2 className="mb-3 text-xl font-bold">Farmer-requested callbacks</h2>
      {queue.error ? <ReadError>Callback requests could not be loaded.</ReadError>
        : queue.rows.length === 0 ? <p>No active requests.</p>
        : <ul className="divide-y">{queue.rows.map(item => <li key={item.id} className="py-3">
          <Link className={linkClass} href={'?request=' + item.id}>{item.title}</Link>
          <p className="text-sm">Expires {offerDate(item.expires_at)}</p>
        </li>)}</ul>}
      {detail && (!callback || detail.error) && <p role="status">This callback is no longer available.</p>}
      {callback && <div className="mt-4 space-y-3 rounded border p-3">
        <p>Phone for this request <a className={linkClass} href={'tel:' + callback.phone}>{callback.phone}</a></p>
        <form action={completeOfferCallback}>
          <input type="hidden" name="request" value={callback.id} />
          <button className={buttonClass}>Mark callback complete</button>
        </form>
      </div>}
    </section>}
  </PageFrame></StandaloneOfferShell>;
}
