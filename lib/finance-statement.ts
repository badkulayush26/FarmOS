type StatementTotals = {
  sold: number;
  collected: number;
  due: number;
  other_receipts: number;
  expenses: number;
  margin: number;
};

export type FieldSeasonStatement = {
  season: {
    id: string;
    name: string;
    start_date: string;
    end_date: string | null;
    as_of: string;
  };
  fields: (StatementTotals & {
    id: string;
    field_id: string;
    field_name: string;
    field_code: string | null;
    crop: string;
  })[];
  totals: StatementTotals;
  unallocated: {
    farm_expenses: number;
    uncropped_expenses: number;
    farm_receipts: number;
    uncropped_receipts: number;
  };
};

export const statementColumns = [
  { key: 'sold', label: 'Harvest sales' },
  { key: 'collected', label: 'Harvest collected' },
  { key: 'due', label: 'Due from buyers' },
  { key: 'other_receipts', label: 'Other receipts' },
  { key: 'expenses', label: 'Direct expenses' },
  { key: 'margin', label: 'Realized margin' },
] as const;

export function isStatementSeasonId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export function isStatementDate(value: unknown, today: string): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value >= '0001-01-01' && value <= today
    && formatCalendarDate(value) === value;
}

function formatCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

export function statementUnallocatedRows({ unallocated }: FieldSeasonStatement) {
  return [
    { label: 'Whole farm', expenses: unallocated.farm_expenses, receipts: unallocated.farm_receipts },
    { label: 'Fields without a crop record this season', expenses: unallocated.uncropped_expenses, receipts: unallocated.uncropped_receipts },
  ];
}

function csvCell(value: string | number | null) {
  if (typeof value === 'number') return value.toFixed(2);
  if (value === null) return '';
  const safe = /^(?:[\t\r\n]|\s*[=+@-])/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function fieldSeasonStatementCsv(organization: string, statement: FieldSeasonStatement) {
  const { season, fields, totals } = statement;
  const context = [organization, season.name, season.id, season.start_date, season.end_date, season.as_of];
  const rows = [
    ['Farm', 'Season', 'Season ID', 'Season start', 'Season end', 'As of (IST)', 'Scope', 'Field', 'Field code',
      'Field ID', 'Crop', ...statementColumns.map(({ label }) => `${label} (INR)`), 'Unallocated receipts (INR)',
      'Unallocated expenses (INR)'],
    ...fields.map((field) => [
      ...context, 'Field-season', field.field_name, field.field_code, field.field_id, field.crop,
      ...statementColumns.map(({ key }) => field[key]), null, null,
    ]),
    [...context, 'Field-season total', null, null, null, null,
      ...statementColumns.map(({ key }) => totals[key]), null, null],
    ...statementUnallocatedRows(statement).map(({ label, expenses, receipts }) => [
      ...context, label, null, null, null, null, null, null, null, null, null, null, receipts, expenses,
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
