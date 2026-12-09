import type { Season } from '@/lib/types';

const recordedMoney = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function formatRecordedINR(amount: number) {
  return recordedMoney.format(amount);
}

const financeDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function formatFinanceDate(date: string) {
  return financeDate.format(new Date(`${date}T00:00:00Z`));
}

export function financePeriodLabel(season: Pick<Season, 'name' | 'start_date' | 'end_date'> | null) {
  if (!season) return 'All time';
  const start = formatFinanceDate(season.start_date);
  return season.end_date
    ? `${season.name} · ${start} to ${formatFinanceDate(season.end_date)}`
    : `${season.name} · from ${start}`;
}

export function financeToday() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata',
  }).formatToParts();
  const get = (name: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === name)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
