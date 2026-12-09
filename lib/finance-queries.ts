import type { FieldSeasonStatement } from './finance-statement';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import type { ActivityType, FieldWithCrop, Season, Transaction, TransactionKind } from '@/lib/types';

export type FinancePeriod = Pick<Season, 'start_date' | 'end_date'> | null | undefined;

type ExpenseCategory = { category: string; expense: number };

type FinanceTotals = {
  entry_count: number;
  expense: number;
  revenue: number;
  unassigned_expense: number;
};

export type FinanceSummary = FinanceTotals & {
  categories: ExpenseCategory[];
  months: { month: string; expense: number; revenue: number }[];
  fields: { field_id: string; expense: number; revenue: number; categories: ExpenseCategory[] }[];
};

export type FinanceEntry = Pick<Transaction, 'id' | 'occurred_on' | 'kind' | 'category' | 'amount' | 'party' | 'notes'> & {
  field_name: string | null;
  field_code: string | null;
};

export type FinanceLedger = { entries: FinanceEntry[]; entry_count: number; page: number; page_count: number };

function periodArgs(orgId: string, period: FinancePeriod) {
  return { p_organization_id: orgId, p_from: period?.start_date ?? null, p_through: period?.end_date ?? null };
}

export function getFinanceSummary(orgId: string, period: FinancePeriod, breakdown: true): Promise<FinanceSummary>;
export function getFinanceSummary(orgId: string, period?: FinancePeriod): Promise<FinanceTotals>;
export async function getFinanceSummary(orgId: string, period?: FinancePeriod, breakdown = false) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_summary', {
    ...periodArgs(orgId, period),
    p_breakdown: breakdown,
  });
  if (error) throw new Error(`Unable to load recorded money totals: ${error.message}`, { cause: error });
  return data as FinanceSummary | FinanceTotals;
}

export async function getFinanceLedger(
  orgId: string,
  period: FinancePeriod,
  filters: { kind?: TransactionKind; fieldId?: string; query: string; page: number },
) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_ledger', {
    ...periodArgs(orgId, period),
    p_kind: filters.kind ?? null,
    p_field_id: filters.fieldId ?? null,
    p_search: filters.query,
    p_page: filters.page,
  });
  if (error) throw new Error(`Unable to load money entries: ${error.message}`);
  return data as FinanceLedger;
}

export async function getReportCompletedWork(orgId: string, period: FinancePeriod) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('report_completed_work', periodArgs(orgId, period));
  if (error) throw new Error(`Unable to load completed work: ${error.message}`);
  return data as { activity_type: ActivityType; count: number }[];
}

export type FinanceField = Pick<FieldWithCrop, 'id' | 'name' | 'code' | 'area_acres' | 'crop'>;

export async function getFinanceFields(orgId: string, seasonId?: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_fields', {
    p_organization_id: orgId,
    p_season_id: seasonId ?? null,
  });
  if (error) throw new Error(`Unable to load reporting fields: ${error.message}`);
  return data as FinanceField[];
}

export async function getFieldSeasonStatement(orgId: string, seasonId: string, asOf: string) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_field_season_statement', {
    p_organization_id: orgId,
    p_season_id: seasonId,
    p_as_of: asOf,
  });
  if (error) throw new Error(`Unable to load the field-season statement: ${error.message}`);
  return data as FieldSeasonStatement | null;
}
