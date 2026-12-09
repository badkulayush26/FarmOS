'use server';

import { financePeriodLabel, formatRecordedINR } from '@/lib/finance-period';
import { getFinanceSummary } from '@/lib/finance-queries';
import { identifyFarmQuestion } from '@/lib/farm-questions';
import { getWorkerPayables } from '@/lib/labour-queries';
import { sumWages } from '@/lib/labour';
import { getMachinerySummaries } from '@/lib/machinery-queries';
import { getMembership } from '@/lib/queries';
import { routeFarmQuestion } from '@/lib/farm-ai-router';
import { requireReleaseFeature } from '@/lib/release-features';

export type FarmQuestionResult =
  | { error: string }
  | { label: string; value: string; scope: string; href: string }
  | null;

export async function answerFarmQuestion(
  _previous: FarmQuestionResult,
  form: FormData,
): Promise<FarmQuestionResult> {
  await requireReleaseFeature('ask_farmos');
  const question = form.get('question');
  if (typeof question !== 'string' || !question.trim() || question.length > 160) {
    return { error: 'Enter a question of up to 160 characters.' };
  }
  try {
    const membership = await getMembership();
    if (!membership) return { error: 'Sign in to your farm to view its records.' };
    const intent = identifyFarmQuestion(question) ?? await routeFarmQuestion(question);
    if (!intent) return { error: 'Choose one of the sample questions to get an answer from your records.' };
    const { organization, role, activeSeason } = membership;
    if (intent !== 'diesel_logged' && role !== 'owner' && role !== 'manager') {
      return { error: 'Ask a farm owner or manager for money and wage totals.' };
    }

    const allDates = organization.name + ' · Across all recorded dates';
    if (intent === 'season_expense') {
      if (!activeSeason) return { error: 'Choose an active season in Settings to ask about this season.' };
      const summary = await getFinanceSummary(organization.id, activeSeason);
      return {
        label: 'Recorded expenses',
        value: formatRecordedINR(summary.expense),
        scope: organization.name + ' · ' + financePeriodLabel(activeSeason),
        href: '/finance',
      };
    }
    if (intent === 'wages_due') {
      const payables = await getWorkerPayables(organization.id);
      return {
        label: 'Outstanding wages',
        value: formatRecordedINR(sumWages(payables.map(({ outstanding }) => outstanding))),
        scope: allDates,
        href: '/team?tab=wages',
      };
    }
    const machines = await getMachinerySummaries(organization.id);
    const litres = machines.reduce((total, machine) => total + Number(machine.litres), 0);
    return {
      label: 'Recorded diesel fills',
      value: new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(litres) + ' L',
      scope: allDates,
      href: '/resources',
    };
  } catch {
    return { error: 'Your farm records could not be loaded. Please try again.' };
  }
}
