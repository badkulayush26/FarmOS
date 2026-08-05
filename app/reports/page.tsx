import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import {
  getActivities, getFields, getTransactions, getWorkers, requireMembership,
} from '@/lib/queries';
import {
  activityTypeLabels, formatINR, formatNumber,
} from '@/lib/constants';
import { EmptyState, StatCard } from '@/components/kit';
import type { ActivityType } from '@/lib/types';

export const dynamic = 'force-dynamic';

/*
  Every number here is derived from activities and transactions. Nothing is
  stored twice, so a report can never drift from the underlying records.
*/
export default async function ReportsPage() {
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const seasonId = membership.activeSeason?.id;

  const [activities, transactions, fields, workers] = await Promise.all([
    getActivities(orgId, 1000),
    getTransactions(orgId, seasonId),
    getFields(orgId, seasonId),
    getWorkers(orgId),
  ]);

  const completed = activities.filter((a) => a.status === 'completed');

  const workByType = new Map<ActivityType, number>();
  completed.forEach((a) =>
    workByType.set(a.activity_type, (workByType.get(a.activity_type) ?? 0) + 1)
  );
  const sortedWork = [...workByType.entries()].sort((a, b) => b[1] - a[1]);

  const expense = transactions
    .filter((t) => t.kind === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0);
  const revenue = transactions
    .filter((t) => t.kind === 'revenue')
    .reduce((s, t) => s + Number(t.amount), 0);

  const totalAcres = fields.reduce((s, f) => s + Number(f.area_acres), 0);

  const cropSummary = new Map<string, { acres: number; fields: number }>();
  fields.forEach((f) => {
    if (!f.crop) return;
    const entry = cropSummary.get(f.crop) ?? { acres: 0, fields: 0 };
    entry.acres += Number(f.area_acres);
    entry.fields += 1;
    cropSummary.set(f.crop, entry);
  });

  const perFieldCost = new Map<string, number>();
  transactions
    .filter((t) => t.kind === 'expense' && t.field_name)
    .forEach((t) =>
      perFieldCost.set(
        t.field_name as string,
        (perFieldCost.get(t.field_name as string) ?? 0) + Number(t.amount)
      )
    );

  const hasData = activities.length > 0 || transactions.length > 0;

  return (
    <AppShell membership={membership}>
      <div className="p-gutter max-w-[1600px] mx-auto w-full">
        <div className="mb-xl">
          <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
            {membership.activeSeason?.name ?? 'All time'}
          </p>
          <h2 className="text-3xl font-bold tracking-tight">Reports</h2>
          <p className="text-sm text-farm-on-surface-variant mt-1">
            Built from your work records and money entries
          </p>
        </div>

        {!hasData ? (
          <EmptyState
            icon="leaderboard"
            title="Nothing to report yet"
            description="Once you record some work and expenses, this page fills in on its own — crop area, cost per acre, and where your money goes."
          />
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
              <StatCard
                label="Jobs finished"
                value={completed.length}
                icon="task_alt"
                tone="success"
              />
              <StatCard
                label="Land under crop"
                value={formatNumber(totalAcres)}
                unit="acres"
                icon="map"
              />
              <StatCard
                label="Cost per acre"
                value={totalAcres > 0 ? formatINR(expense / totalAcres, true) : '—'}
                icon="calculate"
              />
              <StatCard
                label={revenue - expense >= 0 ? 'Net profit' : 'Net loss'}
                value={formatINR(Math.abs(revenue - expense), true)}
                icon="account_balance"
                tone={revenue - expense >= 0 ? 'success' : 'danger'}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
                <h3 className="font-bold mb-4">What has been grown</h3>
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
                              {totalAcres > 0
                                ? `${((data.acres / totalAcres) * 100).toFixed(0)}%`
                                : '—'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
                <h3 className="font-bold mb-4">Work done, by type</h3>
                {sortedWork.length === 0 ? (
                  <p className="text-sm text-farm-outline">No finished work yet.</p>
                ) : (
                  <div className="space-y-3">
                    {sortedWork.map(([type, count]) => {
                      const pct = (count / completed.length) * 100;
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
                <h3 className="font-bold mb-4">Cost per field</h3>
                {perFieldCost.size === 0 ? (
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
                        {[...perFieldCost.entries()]
                          .sort((a, b) => b[1] - a[1])
                          .map(([name, cost]) => {
                            const field = fields.find((f) => f.name === name);
                            const acres = field ? Number(field.area_acres) : 0;
                            return (
                              <tr key={name}>
                                <td className="py-2 font-semibold">{name}</td>
                                <td className="py-2 text-farm-outline">
                                  {field?.crop ?? '—'}
                                </td>
                                <td className="py-2 text-right">
                                  {acres > 0 ? formatNumber(acres) : '—'}
                                </td>
                                <td className="py-2 text-right">{formatINR(cost)}</td>
                                <td className="py-2 text-right font-bold">
                                  {acres > 0 ? formatINR(cost / acres) : '—'}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            <p className="text-xs text-farm-outline mt-lg">
              Based on {activities.length} work records, {transactions.length} money
              entries and {workers.length} workers.
            </p>
          </>
        )}
      </div>
    </AppShell>
  );
}
