import { formatNumber } from '@/lib/constants';
import { formatFuelCost, type MachineCostSummary, type MachineSummary } from '@/lib/machinery';

export function MachineFuelMetrics({ summary, costs }: { summary?: MachineSummary; costs?: MachineCostSummary }) {
  if (!summary) return null;
  const serviceHour = summary.next_service_hour;
  const serviceDue = serviceHour !== null && summary.latest_meter !== null && summary.latest_meter >= serviceHour;

  return (
    <div className="rounded-xl bg-farm-surface-container/60 p-3 space-y-2">
      <p className="text-xs font-semibold text-farm-outline">All-time fuel and engine hours</p>
      <dl className="grid grid-cols-3 gap-2">
        <div>
          <dt className="text-xs text-farm-outline">Diesel</dt>
          <dd className="font-semibold">{formatNumber(summary.litres, 2)} L</dd>
        </div>
        <div>
          <dt className="text-xs text-farm-outline">Recorded hours</dt>
          <dd className="font-semibold">{summary.hours_logged === null ? '—' : `${formatNumber(summary.hours_logged)} h`}</dd>
        </div>
        <div>
          <dt className="text-xs text-farm-outline">Recorded fuel cost</dt>
          <dd className="font-semibold break-words">{formatFuelCost(summary.logged_cost)}</dd>
        </div>
      </dl>
      {summary.unpriced_fills > 0 && (
        <p className="text-xs text-farm-outline">
          {summary.unpriced_fills} {summary.unpriced_fills === 1 ? 'fill has' : 'fills have'} no rate.
        </p>
      )}
      <p className={`text-xs ${serviceDue ? 'font-bold text-amber-800' : 'text-farm-on-surface-variant'}`}>
        {summary.latest_meter === null ? 'No hour meter reading' : `Latest meter ${formatNumber(summary.latest_meter)} h`}
        {' · '}
        {serviceHour === null ? 'Service reminder unset' : `Service due at ${formatNumber(serviceHour)} h`}
        {serviceDue && ' (due now)'}
      </p>
      {costs && (
        <dl className="grid grid-cols-3 gap-2 border-t border-farm-outline-variant/30 pt-2">
          <div>
            <dt className="text-xs text-farm-outline">Job cost / hour</dt>
            <dd className="font-semibold break-words">{formatFuelCost(costs.cost_per_hour)}</dd>
          </div>
          <div>
            <dt className="text-xs text-farm-outline">Job cost / acre</dt>
            <dd className="font-semibold break-words">{formatFuelCost(costs.cost_per_acre)}</dd>
          </div>
          <div>
            <dt className="text-xs text-farm-outline">Recorded rental</dt>
            <dd className="font-semibold break-words">{formatFuelCost(costs.rental_charges)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
