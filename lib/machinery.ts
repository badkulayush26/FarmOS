export type MachineSummary = {
  resource_id: string;
  litres: number;
  logged_cost: number | null;
  unpriced_fills: number;
  hours_logged: number | null;
  latest_meter: number | null;
  next_service_hour: number | null;
};

export type MachineOwnership = 'owned' | 'hired';

export const machineOwnershipLabels: Record<MachineOwnership, string> = {
  owned: 'Owned',
  hired: 'Hired',
};

export type MachineCostSummary = {
  resource_id: string;
  rental_charges: number | null;
  cost_per_hour: number | null;
  cost_per_acre: number | null;
};

export type MachineJobCost = {
  activity_id: string;
  job_title: string;
  planned_for: string | null;
  field_name: string | null;
  ownership: MachineOwnership;
  hours_worked: number | null;
  acres_worked: number | null;
  rental_charge: number | null;
  recorded_fuel_cost: number | null;
  unpriced_fills: number;
  recorded_cost: number | null;
  cost_per_hour: number | null;
  cost_per_acre: number | null;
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
