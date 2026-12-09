import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { financePeriodLabel, financeToday, formatFinanceDate, formatRecordedINR } from '@/lib/finance-period';
import { getFieldSeasonStatement } from '@/lib/finance-queries';
import { isStatementDate, isStatementSeasonId, statementColumns, statementUnallocatedRows } from '@/lib/finance-statement';
import { getSeasons, requireMembership } from '@/lib/queries';
import { PrintButton } from './print-button';

export const dynamic = 'force-dynamic';

const actionClass = 'inline-flex min-h-10 items-center rounded-lg border border-farm-outline-variant px-4 text-sm font-semibold text-farm-primary hover:bg-farm-surface-container print:hidden';
const cellClass = 'px-3 py-3 text-right tabular-nums print:px-1.5 print:py-2';

export default async function FieldMarginPage({ searchParams }: {
  searchParams: Promise<{ season?: string | string[]; asOf?: string | string[]; print?: string | string[] }>;
}) {
  const [membership, params] = await Promise.all([requireMembership(), searchParams]);
  const organization = membership.organization;
  const today = financeToday();
  const asOf = params.asOf ?? today;
  if (!isStatementDate(asOf, today)) notFound();

  const seasons = await getSeasons(organization.id);
  const seasonId = params.season ?? membership.activeSeason?.id ?? seasons[0]?.id;
  if (seasonId !== undefined && !isStatementSeasonId(seasonId)) notFound();

  const statement = seasonId ? await getFieldSeasonStatement(organization.id, seasonId, asOf) : null;
  if (seasonId && !statement) notFound();

  const print = params.print === '1';
  const downloads = statement ? new URLSearchParams({ season: statement.season.id, asOf: statement.season.as_of }) : null;
  const content = (
    <div className="mx-auto w-full max-w-[1600px] p-gutter print:max-w-none print:p-0">
      <header className="mb-lg">
        <Link href="/reports" className="text-sm font-semibold text-farm-primary hover:underline print:hidden">Back to reports</Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight print:mt-0 print:text-2xl">Field-season margin</h1>
        <p className="mt-1 text-sm">{organization.name}</p>
        {statement && (
          <p className="mt-1 text-sm text-farm-on-surface-variant">
            {financePeriodLabel(statement.season)} · As of {formatFinanceDate(statement.season.as_of)} (India time)
          </p>
        )}
      </header>

      {print ? (
        <div className="mb-lg flex flex-wrap gap-3 print:hidden">
          {downloads && <Link href={`/reports/field-margin?${downloads}`} className={actionClass}>Change report dates</Link>}
          <PrintButton />
        </div>
      ) : seasons.length > 0 && (
        <div className="mb-lg flex flex-wrap items-end justify-between gap-4">
          <form action="/reports/field-margin" className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-sm font-semibold">
              Season
              <select name="season" defaultValue={statement?.season.id} className="min-h-10 max-w-full rounded-lg border border-farm-outline-variant bg-white px-3 font-normal">
                {seasons.map((season) => <option key={season.id} value={season.id}>{season.name}</option>)}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-semibold">
              As of
              <input type="date" name="asOf" defaultValue={asOf} min="0001-01-01" max={today} required
                className="min-h-10 rounded-lg border border-farm-outline-variant bg-white px-3 font-normal" />
            </label>
            <button type="submit" className="min-h-10 rounded-lg bg-farm-primary px-4 text-sm font-semibold text-white hover:brightness-110">
              Update
            </button>
          </form>
          {downloads && (
            <div className="flex flex-wrap gap-3">
              <a className={actionClass} href={`/reports/field-margin/csv?${downloads}`}>Download CSV</a>
              <Link className={actionClass} href={`/reports/field-margin?${downloads}&print=1`}>Print view</Link>
            </div>
          )}
        </div>
      )}

      {statement ? (
        <div className="space-y-lg print:space-y-4">
          <p className="max-w-4xl text-sm text-farm-on-surface-variant">
            Realized margin equals harvest cash collected plus other field receipts, less direct expenses. Harvest sales and collections
            follow the crop’s season through the selected date, including sales and payments after the season ends.
            Other receipts and direct expenses follow the ledger date within the season, up to the selected date.
            Buyer balances cover harvest sales booked by that date.
          </p>

          {statement.fields.length === 0 ? (
            <p className="rounded-xl border border-farm-outline-variant/40 bg-white p-lg text-sm">
              No fields have a crop recorded for this season.{' '}
              <Link href="/fields" className="font-semibold text-farm-primary hover:underline print:hidden">View fields</Link>
            </p>
          ) : (
            <section aria-label="Field figures in Indian rupees" tabIndex={0}
              className="overflow-x-auto rounded-xl border border-farm-outline-variant/40 bg-white focus:outline-farm-primary print:overflow-visible print:border-0">
              <table className="w-full min-w-[750px] text-sm print:min-w-0 print:text-[10pt]">
                <caption className="sr-only">Field-season statement in Indian rupees</caption>
                <thead className="border-b border-farm-outline-variant/40 bg-farm-surface-container-low text-farm-on-surface-variant">
                  <tr>
                    <th scope="col" className="px-3 py-3 text-left print:px-1.5">Field and crop</th>
                    {statementColumns.map(({ key, label }) => (
                      <th key={key} scope="col" className={cellClass}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-farm-outline-variant/30">
                  {statement.fields.map((field) => (
                    <tr key={field.id} className="print:break-inside-avoid">
                      <th scope="row" className="px-3 py-3 text-left font-semibold print:px-1.5">
                        {field.field_name}{field.field_code && ` · ${field.field_code}`}
                        <span className="block font-normal text-farm-on-surface-variant">{field.crop}</span>
                      </th>
                      {statementColumns.map(({ key }) => (
                        <td key={key} className={key === 'margin' ? `${cellClass} font-semibold` : cellClass}>
                          {formatRecordedINR(field[key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="bg-farm-surface-container-low font-bold print:break-inside-avoid">
                    <th scope="row" className="px-3 py-3 text-left print:px-1.5">Field total</th>
                    {statementColumns.map(({ key }) => (
                      <td key={key} className={cellClass}>{formatRecordedINR(statement.totals[key])}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          <section className="rounded-xl border border-farm-outline-variant/40 bg-white p-lg print:break-inside-avoid print:p-2">
            <h2 className="font-bold">Unallocated money</h2>
            <p className="mt-1 text-sm text-farm-on-surface-variant">
              These ledger entries sit outside field margin. Farm-wide wages, worker advances and other expenses without a field stay here.
              Attendance and unsold stock have no cash value in this statement.
            </p>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2 print:grid-cols-2">
              {statementUnallocatedRows(statement).map(({ label, expenses, receipts }) => (
                <div key={label}>
                  <dt className="text-sm font-semibold">{label}</dt>
                  <dd className="text-sm tabular-nums">{formatRecordedINR(expenses)} spent · {formatRecordedINR(receipts)} received</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : (
        <p className="rounded-xl border border-farm-outline-variant/40 bg-white p-lg text-sm">
          Create a season in <Link href="/settings" className="font-semibold text-farm-primary hover:underline">Settings</Link> to view its field margin.
        </p>
      )}
    </div>
  );

  return print ? <main>{content}</main> : <AppShell membership={membership}>{content}</AppShell>;
}
