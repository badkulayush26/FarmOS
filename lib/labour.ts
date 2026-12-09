export type WorkerPayable = {
  worker_id: string;
  earned: number;
  paid: number;
  advanced: number;
  outstanding: number;
  credit: number;
};

export type WorkerPaymentKind = 'payment' | 'advance';

export type WorkerPayment = {
  id: string;
  worker_id: string;
  kind: WorkerPaymentKind;
  paid_on: string;
  amount: number;
  notes: string | null;
};

export const paymentPageSize = 25;

const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const workDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function shiftFarmDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function formatWages(amount: number) {
  return rupees.format(amount);
}

export function formatWorkDate(date: string) {
  return workDate.format(new Date(`${date}T00:00:00Z`));
}

export function sumWages(amounts: number[]) {
  return amounts.reduce((paise, amount) => paise + Math.round(amount * 100), 0) / 100;
}
