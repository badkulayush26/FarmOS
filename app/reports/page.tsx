import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { getFinanceFields, getFinanceSummary, getReportCompletedWork } from '@/lib/finance-queries';
import { financePeriodLabel, formatRecordedINR } from '@/lib/finance-period';
import { requireMembership } from '@/lib/queries';
import { activityTypeLabels, formatNumber } from '@/lib/constants';
import { EmptyState, StatCard } from '@/components/kit';

export const dynamic = 'force-dynamic';

export default async function ReportsPage({ searchParams: routeSearchParams }: {
  searchParams: Promise<{ period?: string | string[] }>;
}) {
  const searchParams = await routeSearchParams;
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const activeSeason = membership.activeSeason;
  const season = searchParams.period === 'all' ? null : activeSeason;
  const viewingAll = Boolean(activeSeason && !season);

  const [workByType, finance, fields] = await Promise.all([
    getReportCompletedWork(orgId, season),
    getFinanceSummary(orgId, season, true),
    getFinanceFields(orgId, season?.id),
  ]);

  const jobsFinished = workByType.reduce((sum, row) => sum + row.count, 0);
  const totalAcres = fields.reduce((sum, field) => sum + Number(field.area_acres), 0);
  const croppedAcres = fields.reduce((sum, field) => sum + (field.crop ? Number(field.area_acres) : 0), 0);
  const balance = finance.revenue - finance.expense;
  const fieldsById = new Map(fields.map((field) => [field.id, field]));
  const perFieldCost = finance.fields.filter(({ expense }) => expense > 0);

  const cropSummary = new Map<string, { acres: number; fields: number }>();
  for (const field of fields) {
    if (!field.crop) continue;
    const entry = cropSummary.get(field.crop) ?? { acres: 0, fields: 0 };
    entry.acres += Number(field.area_acres);
    entry.fields += 1;
    cropSummary.set(field.crop, entry);
  }

  const hasData = jobsFinished > 0 || finance.entry_count > 0 || fields.length > 0;

  return (
    <AppShell membership={membership}>
      <div className="p-4 sm:p-gutter max-w-[1600px] mx-auto w-full">
        <div className="mb-xl">
          <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
            {financePeriodLabel(season)}
          </p>
          <h2 className="text-3xl font-bold tracking-tight">Reports</h2>
          <p className="text-sm text-farm-on-surface-variant mt-1">
            Money follows the payment date. Finished work follows the completion date. Figures reflect recorded payments and receipts.
          </p>
          <Link href="/reports/field-margin"
            className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-farm-outline-variant px-4 text-sm font-semibold text-farm-primary hover:bg-farm-surface-container">
            Field-season margin statement
          </Link>
          {activeSeason && (
            <nav aria-label="Report period" className="mt-md flex gap-4 text-sm font-semibold">
              <Link href="/reports" aria-current={season ? 'page' : undefined}
                className={season ? 'text-farm-primary underline' : 'text-farm-outline hover:underline'}>Active season</Link>
              <Link href="/reports?period=all" aria-current={viewingAll ? 'page' : undefined}
                className={viewingAll ? 'text-farm-primary underline' : 'text-farm-outline hover:underline'}>All time</Link>
            </nav>
          )}
        </div>

        {!hasData ? (
          <EmptyState
            icon="leaderboard"
            title="Nothing to report yet"
            description="Add fields, finish jobs, or record money entries to see figures for this period."
          />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-md mb-xl">
              <StatCard
                label="Jobs finished"
                value={jobsFinished}
                icon="task_alt"
                tone="success"
              />
              <StatCard
                label={season ? 'Land under crop' : 'Mapped land'}
                value={formatNumber(season ? croppedAcres : totalAcres)}
                unit="acres"
                icon="map"
              />
              <StatCard
                label="Cost per mapped acre"
                value={totalAcres > 0 ? formatRecordedINR(finance.expense / totalAcres) : '—'}
                icon="calculate"
              />
              <StatCard
                label="Recorded expenses"
                value={formatRecordedINR(finance.expense)}
                icon="payments"
              />
              <StatCard
                label="Recorded income"
                value={formatRecordedINR(finance.revenue)}
                icon="payments"
              />
              <StatCard
                label="Recorded balance"
                value={formatRecordedINR(balance)}
                icon="account_balance"
                tone={balance >= 0 ? 'success' : 'danger'}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              {season && (
                <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
                  <h3 className="font-bold mb-4">Crops recorded this season</h3>
                  {cropSummary.size === 0 ? (
                    <p className="text-sm text-farm-outline">
                      No crops recorded.{' '}
                      <Link href="/fields" className="text-farm-primary font-bold hover:underline">
                        Add crops to your fields
                      </Link>
                      .
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] uppercase tracking-wider text-farm-outline border-b border-farm-outline-variant/30">
                          <th className="pb-2 font-bold">Crop</th>
                          <th className="pb-2 font-bold text-right">Fields</th>
                          <th className="pb-2 font-bold text-right">Acres</th>
                          <th className="pb-2 font-bold text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-farm-outline-variant/20">
                        {[...cropSummary.entries()]
                          .sort((a, b) => b[1].acres - a[1].acres)
                          .map(([crop, data]) => (
                            <tr key={crop}>
                              <td className="py-2 font-semibold">{crop}</td>
                              <td className="py-2 text-right text-farm-outline">
                                {data.fields}
                              </td>
                              <td className="py-2 text-right">{formatNumber(data.acres)}</td>
                              <td className="py-2 text-right text-farm-outline">
                                {croppedAcres > 0
                                  ? `${((data.acres / croppedAcres) * 100).toFixed(0)}%`
                                  : '—'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  )}
                </section>
              )}

              <section className={`bg-white rounded-2xl border border-farm-outline-variant/30 p-lg ${season ? '' : 'lg:col-span-2'}`}>
                <h3 className="font-bold mb-4">Work done, by type</h3>
                {workByType.length === 0 ? (
                  <p className="text-sm text-farm-outline">No finished work yet.</p>
                ) : (
                  <div className="space-y-3">
                    {workByType.map(({ activity_type: type, count }) => {
                      const pct = (count / jobsFinished) * 100;
                      return (
                        <div key={type}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="font-semibold">
                              {activityTypeLabels[type]}
                            </span>
                            <span className="text-farm-outline">{count} times</span>
                          </div>
                          <div className="h-2 bg-farm-surface-container rounded-full overflow-hidden">
                            <div
                              className="h-full bg-farm-primary rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg lg:col-span-2">
                <h3 className="font-bold mb-4">Recorded expenses per field</h3>
                {perFieldCost.length === 0 ? (
                  <p className="text-sm text-farm-outline">
                    No field-linked expenses yet. Pick a field when you add a money
                    entry and this fills in.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] uppercase tracking-wider text-farm-outline border-b border-farm-outline-variant/30">
                          <th className="pb-2 font-bold">Field</th>
                          <th className="pb-2 font-bold">Crop</th>
                          <th className="pb-2 font-bold text-right">Acres</th>
                          <th className="pb-2 font-bold text-right">Spent</th>
                          <th className="pb-2 font-bold text-right">Per acre</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-farm-outline-variant/20">
                        {perFieldCost.map(({ field_id: fieldId, expense: cost }) => {
                          const field = fieldsById.get(fieldId);
                          const acres = field ? Number(field.area_acres) : 0;
                          return (
                            <tr key={fieldId}>
                              <td className="py-2 font-semibold">
                                <Link
                                  href={`/finance?tab=entries&kind=expense&field=${fieldId}${viewingAll ? '&period=all' : ''}`}
                                  className="text-farm-primary hover:underline"
                                >
                                  {field?.name ?? 'Unknown field'}{field?.code ? ` · ${field.code}` : ''}
                                </Link>
                              </td>
                              <td className="py-2 text-farm-outline">
                                {field?.crop ?? '—'}
                              </td>
                              <td className="py-2 text-right">
                                {acres > 0 ? formatNumber(acres) : '—'}
                              </td>
                              <td className="py-2 text-right">{formatRecordedINR(cost)}</td>
                              <td className="py-2 text-right font-bold">
                                {acres > 0 ? formatRecordedINR(cost / acres) : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {finance.unassigned_expense > 0 && (
                  <p className="text-sm text-farm-outline mt-4">
                    {formatRecordedINR(finance.unassigned_expense)} in whole-farm expenses is included in the recorded expense total.
                  </p>
                )}
              </section>
            </div>

            <p className="text-xs text-farm-outline mt-lg">
              Based on {jobsFinished} completed jobs and {finance.entry_count} money entries.
            </p>
          </>
        )}
      </div>
    </AppShell>
  );
}
