export type MachineSummary = {
  resource_id: string;
  litres: number;
  logged_cost: number | null;
  unpriced_fills: number;
  hours_logged: number | null;
  latest_meter: number | null;
  next_service_hour: number | null;
};

export type MachineFill = {
  id: string;
  filled_on: string;
  litres: number;
  rate_per_litre: number | null;
  hour_meter: number | null;
  notes: string | null;
  job: { title: string } | null;
};

export type MachineFieldJob = {
  id: string;
  title: string;
  planned_for: string | null;
  field: { name: string } | null;
};

const fuelMoney = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function formatFuelCost(cost: number | null) {
  return cost === null ? '—' : fuelMoney.format(cost);
}
