import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { buttonClass, cardClass, linkClass, offerDate, PageFrame, StandaloneOfferShell } from '../../shared';
import { changePartnerSetup } from './actions';

export const dynamic = 'force-dynamic';
type Company = { id: string; name: string };
type Campaign = { id: string; title: string; status: string; starts_at: string; ends_at: string };
const input = 'block w-full rounded border px-2 py-2';

function Options({ rows }: { rows: { id: string; name: string }[] }) {
  return <><option value="">Choose an option</option>{rows.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</>;
}

export default async function PartnerManagementPage({ searchParams }: { searchParams: Promise<{ change?: string }> }) {
  await requireReleaseFeature('partner_portal');
  const supabase = await createSupabaseServerClient();
  const { data: allowed } = await supabase.rpc('sponsored_operator_access');
  if (!allowed) notFound();
  const { data, error } = await supabase.rpc('sponsored_operator_catalog');
  const { change } = await searchParams;
  const companies = (data?.companies ?? []) as Company[];
  const campaigns = (data?.campaigns ?? []) as Campaign[];
  const campaignOptions = campaigns.map(row => ({ id: row.id, name: row.title + ' · ' + row.status }));
  return <StandaloneOfferShell><PageFrame>
    <Link href="/offers/partner" className={linkClass}>Partner workspace</Link>
    <h1 className="text-3xl font-bold">Campaign operations</h1>
    {change === 'saved' && <p role="status">Change saved.</p>}
    {(change === 'failed' || error) && <p role="alert">The change or catalog could not be loaded. Check access and the entered values.</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <form action={changePartnerSetup} className={cardClass + ' space-y-3'}>
        <h2 className="text-lg font-bold">Add company</h2>
        <input name="operation" type="hidden" value="company" />
        <input name="id" type="hidden" value={crypto.randomUUID()} />
        <label className="block">Company name<input className={input} required name="name" maxLength={100} /></label>
        <button className={buttonClass}>Add company</button>
      </form>
      <form action={changePartnerSetup} className={cardClass + ' space-y-3'}>
        <h2 className="text-lg font-bold">Partner staff</h2>
        <input name="operation" type="hidden" value="staff" />
        <label className="block">Company<select required className={input} name="company"><Options rows={companies} /></select></label>
        <label className="block">Verified account ID<input required className={input} name="user" maxLength={36} /></label>
        <label className="block">Role<select name="role" className={input}><option value="analyst">Analyst</option><option value="supplier">Supplier</option></select></label>
        <label className="block">Access<select name="enabled" className={input}><option value="true">Grant</option><option value="false">Remove</option></select></label>
        <button className={buttonClass}>Save access</button>
      </form>
      <form action={changePartnerSetup} className={cardClass + ' space-y-3'}>
        <h2 className="text-lg font-bold">New campaign draft</h2>
        <input name="operation" type="hidden" value="campaign" />
        <input name="id" type="hidden" value={crypto.randomUUID()} />
        <label className="block">Company<select required className={input} name="company"><Options rows={companies} /></select></label>
        <label className="block">Title<input required className={input} name="title" maxLength={120} /></label>
        <label className="block">Offer terms<textarea required className={input} name="terms" maxLength={1200} /></label>
        <label className="block">Starts (IST)<input required type="datetime-local" className={input} name="starts" /></label>
        <label className="block">Ends (IST)<input required type="datetime-local" className={input} name="ends" /></label>
        <button className={buttonClass}>Create draft</button>
      </form>
      <div className="space-y-4">
        <form action={changePartnerSetup} className={cardClass + ' space-y-3'}>
          <h2 className="text-lg font-bold">Add eligible farm</h2>
          <input name="operation" type="hidden" value="audience" />
          <label className="block">Draft<select required className={input} name="campaign"><Options rows={campaignOptions.filter(row => row.name.endsWith(' · draft'))} /></select></label>
          <label className="block">Farm workspace ID<input required className={input} name="workspace" maxLength={36} /></label>
          <button className={buttonClass}>Add farm</button>
        </form>
        <form action={changePartnerSetup} className={cardClass + ' space-y-3'}>
          <h2 className="text-lg font-bold">Campaign status</h2>
          <input name="operation" type="hidden" value="status" />
          <label className="block">Campaign<select required className={input} name="campaign"><Options rows={campaignOptions} /></select></label>
          <label className="block">Action<select name="status" className={input}><option value="publish">Publish offer</option><option value="report">Close and publish aggregate report</option><option value="cancel">Cancel campaign</option></select></label>
          <label className="block"><input type="checkbox" name="agree" required /> Confirm status change</label>
          <button className={buttonClass}>Apply change</button>
        </form>
      </div>
    </div>
    <ul className={cardClass + ' divide-y'}>{campaigns.map(row => <li key={row.id} className="py-2">
      <p className="font-semibold">{row.title} · {row.status}</p>
      <p className="text-sm">{offerDate(row.starts_at)} to {offerDate(row.ends_at)}</p>
    </li>)}</ul>
  </PageFrame></StandaloneOfferShell>;
}
