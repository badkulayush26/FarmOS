import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/kit';
import { formatDate, formatNumber } from '@/lib/constants';
import { formatFuelCost, machineOwnershipLabels } from '@/lib/machinery';
import {
  getMachine, getMachineFieldJobs, getMachineFills, getMachineJobCosts, getMachineryCostSummaries, getMachinerySummaries,
} from '@/lib/machinery-queries';
import { requireMembership } from '@/lib/queries';
import { MachineFuelMetrics } from '../machine-fuel-metrics';
import { MachineActions } from './machine-actions';
import { MachineJobCosts } from './machine-job-costs';

export const dynamic = 'force-dynamic';

function parsePage(value: string | string[] | undefined) {
  const page = Number(value);
  return typeof value === 'string' && Number.isInteger(page) && page > 0 && page < 1_000_000 ? page : 1;
}

export default async function MachinePage({
  params: routeParams,
  searchParams: routeSearchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string | string[]; jobs?: string | string[] }>;
}) {
  const [params, searchParams] = await Promise.all([routeParams, routeSearchParams]);
  const membership = await requireMembership();
  const orgId = membership.organization.id;
  const machine = await getMachine(orgId, params.id);
  if (!machine) notFound();

  const page = parsePage(searchParams.page);
  const jobsPage = parsePage(searchParams.jobs);
  const canEdit = ['owner', 'manager', 'supervisor'].includes(membership.role);
  const [[summary], [costs], { fills, hasMore }, fieldJobs, { jobs, hasMore: hasMoreJobs }] = await Promise.all([
    getMachinerySummaries(orgId, machine.id),
    getMachineryCostSummaries(orgId, machine.id),
    getMachineFills(machine, page),
    canEdit ? getMachineFieldJobs(machine) : [],
    getMachineJobCosts(machine, jobsPage),
  ]);
  const detailPath = `/resources/${machine.id}`;

  return (
    <AppShell membership={membership}>
      <div className="p-gutter max-w-5xl mx-auto w-full">
        <Link href="/resources" className="inline-flex items-center gap-1 text-sm font-bold text-farm-primary hover:underline">
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">arrow_back</span>
          Machinery
        </Link>

        <div className="my-lg flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{machine.name}</h2>
            {machine.ownership && (
              <p className="mt-1 text-sm text-farm-on-surface-variant">{machineOwnershipLabels[machine.ownership]}</p>
            )}
          </div>
          {canEdit && (
            <MachineActions
              resourceId={machine.id}
              unitCount={machine.unit_count}
              serviceHour={summary?.next_service_hour ?? null}
              fieldJobs={fieldJobs}
            />
          )}
        </div>

        <MachineFuelMetrics summary={summary} costs={costs} />

        <MachineJobCosts
          resourceId={machine.id}
          defaultOwnership={machine.ownership ?? null}
          jobs={jobs}
          fieldJobs={fieldJobs}
          canEdit={canEdit}
          previousPage={jobsPage > 1 ? `${detailPath}?page=${page}&jobs=${jobsPage - 1}#machine-job-costs` : undefined}
          nextPage={hasMoreJobs ? `${detailPath}?page=${page}&jobs=${jobsPage + 1}#machine-job-costs` : undefined}
        />

        <section className="mt-xl space-y-3" aria-labelledby="fuel-history">
          <h3 id="fuel-history" className="text-lg font-bold">Diesel fill history</h3>
          {fills.length === 0 ? (
            <EmptyState
              icon="local_gas_station"
              title={page === 1 ? 'No diesel fills yet' : 'No fills on this page'}
              description={page === 1 ? 'Diesel fills for this machine will appear here.' : 'Choose Newer fills to go back.'}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-farm-outline-variant/30 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-farm-surface-container text-farm-on-surface-variant">
                  <tr>
                    <th scope="col" className="p-3 whitespace-nowrap">Fill date</th>
                    <th scope="col" className="p-3">Diesel</th>
                    <th scope="col" className="p-3">Cost</th>
                    <th scope="col" className="p-3 whitespace-nowrap">Hour meter</th>
                    <th scope="col" className="p-3">Field job</th>
                    <th scope="col" className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-farm-outline-variant/30">
                  {fills.map((fill) => (
                    <tr key={fill.id}>
                      <td className="p-3 whitespace-nowrap">{formatDate(fill.filled_on)}</td>
                      <td className="p-3 whitespace-nowrap">{formatNumber(fill.litres, 2)} L</td>
                      <td className="p-3 whitespace-nowrap">
                        {formatFuelCost(fill.rate_per_litre === null ? null : fill.litres * fill.rate_per_litre)}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {fill.hour_meter === null ? '—' : `${formatNumber(fill.hour_meter)} h`}
                      </td>
                      <td className="p-3">{fill.job?.title ?? '—'}</td>
                      <td className="p-3 break-words">{fill.notes ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {(page > 1 || hasMore) && (
            <nav aria-label="Diesel fill pages" className="flex justify-end gap-4 text-sm font-bold text-farm-primary">
              {page > 1 && <Link href={`${detailPath}?page=${page - 1}&jobs=${jobsPage}#fuel-history`}>Newer fills</Link>}
              {hasMore && <Link href={`${detailPath}?page=${page + 1}&jobs=${jobsPage}#fuel-history`}>Older fills</Link>}
            </nav>
          )}
        </section>
      </div>
    </AppShell>
  );
}
