import Link from 'next/link';
import { Button } from '@/components/kit';
import { formatWages, formatWorkDate, paymentPageSize, sumWages, type WorkerPayable, type WorkerPayment } from '@/lib/labour';
import type { Attendance, Worker } from '@/lib/types';

const balanceColumns = [
  { key: 'earned', label: 'Earned' },
  { key: 'paid', label: 'Wages paid' },
  { key: 'advanced', label: 'Advances' },
  { key: 'outstanding', label: 'Outstanding' },
  { key: 'credit', label: 'Credit' },
] as const;

function paymentHistoryLink(page: number, workerId?: string) {
  return `/team?tab=wages&paymentPage=${page}${workerId ? `&paymentWorker=${workerId}` : ''}#payment-history`;
}

export function WagesPanel({
  workers, visiblePeople, attendance, payables, payments, paymentCount, paymentPage, paymentWorker,
  onOpenWorker, onRecordPayment,
}: {
  workers: Worker[];
  visiblePeople: Worker[];
  attendance: Attendance[];
  payables: Map<string, WorkerPayable>;
  payments: WorkerPayment[];
  paymentCount: number;
  paymentPage: number;
  paymentWorker?: string;
  onOpenWorker: (workerId: string) => void;
  onRecordPayment?: (workerId: string) => void;
}) {
  const workerNames = new Map(workers.map((worker) => [worker.id, worker.name]));
  const paymentPages = Math.max(1, Math.ceil(paymentCount / paymentPageSize));
  const attendanceCounts = new Map<string, { full: number; half: number; absent: number }>();
  for (const record of attendance) {
    const counts = attendanceCounts.get(record.worker_id) ?? { full: 0, half: 0, absent: 0 };
    if (record.status === 'present') counts.full++;
    if (record.status === 'half_day') counts.half++;
    if (record.status === 'absent') counts.absent++;
    attendanceCounts.set(record.worker_id, counts);
  }

  return (
    <div className="space-y-lg">
      <section className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
        <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30">
          <h3 className="text-lg font-bold text-farm-on-surface">Worker balances</h3>
          <p className="text-xs text-farm-on-surface-variant mt-1">
            All recorded dates. Payments and advances reduce outstanding wages. Credit applies to future earnings.
          </p>
        </div>
        {visiblePeople.length === 0 ? (
          <p className="p-8 text-center text-sm text-farm-outline">No workers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline">
                  <th scope="col" className="p-4">Worker</th>
                  <th scope="col" className="p-4 whitespace-nowrap">Attendance · 30 days</th>
                  {balanceColumns.map(({ key, label }) => (
                    <th scope="col" key={key} className="p-4 text-right">{label}</th>
                  ))}
                  {onRecordPayment && <th scope="col" className="p-4"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/10">
                {visiblePeople.map((worker) => {
                  const payable = payables.get(worker.id);
                  const counts = attendanceCounts.get(worker.id);
                  return (
                    <tr key={worker.id}>
                      <th scope="row" className="p-4 font-normal">
                        <button type="button" onClick={() => onOpenWorker(worker.id)}
                          className="text-sm font-bold text-farm-on-surface hover:text-farm-primary">
                          {worker.name}
                        </button>
                        <p className="text-xs text-farm-outline whitespace-nowrap">
                          {worker.role}
                          {worker.daily_wage != null && ` · ${formatWages(Number(worker.daily_wage))}/day`}
                        </p>
                      </th>
                      <td className="p-4 text-xs whitespace-nowrap text-farm-on-surface-variant tabular-nums">
                        {counts?.full ?? 0} full · {counts?.half ?? 0} half · {counts?.absent ?? 0} absent
                      </td>
                      {balanceColumns.map(({ key }) => (
                        <td key={key} className={`p-4 text-sm tabular-nums text-right whitespace-nowrap ${key === 'outstanding' ? 'font-bold' : ''}`}>
                          {formatWages(Number(payable?.[key] ?? 0))}
                        </td>
                      ))}
                      {onRecordPayment && (
                        <td className="p-4 text-right whitespace-nowrap">
                          <Button type="button" variant="secondary" onClick={() => onRecordPayment(worker.id)}>
                            Record payment
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-farm-surface-container-low border-t border-farm-outline-variant/20 font-bold">
                  <th scope="row" colSpan={2} className="p-4 text-sm">
                    {visiblePeople.length === workers.length ? 'Total' : 'Filtered total'}
                  </th>
                  {balanceColumns.map(({ key }) => (
                    <td key={key} className="p-4 text-sm tabular-nums text-right whitespace-nowrap">
                      {formatWages(sumWages(visiblePeople.map((worker) => Number(payables.get(worker.id)?.[key] ?? 0))))}
                    </td>
                  ))}
                  {onRecordPayment && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section id="payment-history" className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden scroll-mt-4">
        <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-farm-on-surface">
              {paymentWorker && workerNames.get(paymentWorker) ? `${workerNames.get(paymentWorker)}’s payment history` : 'Payment history'}
            </h3>
            <p className="text-xs text-farm-on-surface-variant mt-1">
              Record each payout once here. Finance includes these entries automatically.
            </p>
          </div>
          {paymentWorker && (
            <Link href={paymentHistoryLink(1)} className="text-sm font-semibold text-farm-primary hover:underline">
              All payments
            </Link>
          )}
        </div>
        {payments.length === 0 ? (
          <p className="p-8 text-center text-sm text-farm-outline">
            {paymentPage === 1 ? 'No payments recorded yet.' : 'No payments on this page.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs font-bold text-farm-outline">
                <tr className="border-b border-farm-outline-variant/20">
                  <th scope="col" className="p-4">Date</th>
                  <th scope="col" className="p-4">Worker</th>
                  <th scope="col" className="p-4">Type</th>
                  <th scope="col" className="p-4">Notes</th>
                  <th scope="col" className="p-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-farm-outline-variant/10 text-sm">
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="p-4 whitespace-nowrap">{formatWorkDate(payment.paid_on)}</td>
                    <td className="p-4">{workerNames.get(payment.worker_id) ?? 'Worker'}</td>
                    <td className="p-4 whitespace-nowrap">{payment.kind === 'advance' ? 'Advance' : 'Wage payment'}</td>
                    <td className="p-4 whitespace-pre-wrap break-words">{payment.notes ?? '—'}</td>
                    <td className="p-4 text-right whitespace-nowrap font-bold tabular-nums">{formatWages(Number(payment.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {(paymentPages > 1 || paymentPage > 1) && (
          <nav aria-label="Payment history pages" className="px-lg py-md flex flex-wrap items-center justify-end gap-4 border-t border-farm-outline-variant/20 text-sm">
            {paymentPage > 1 && (
              <Link href={paymentHistoryLink(Math.min(paymentPage - 1, paymentPages), paymentWorker)}
                className="font-semibold text-farm-primary hover:underline">Previous</Link>
            )}
            <span className="text-farm-outline">Page {paymentPage} of {paymentPages}</span>
            {paymentPage < paymentPages && (
              <Link href={paymentHistoryLink(paymentPage + 1, paymentWorker)}
                className="font-semibold text-farm-primary hover:underline">Next</Link>
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
