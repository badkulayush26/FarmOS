import { financeToday } from '@/lib/finance-period';
import { getFieldSeasonStatement } from '@/lib/finance-queries';
import { fieldSeasonStatementCsv, isStatementDate, isStatementSeasonId } from '@/lib/finance-statement';
import { getMembership } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const membership = await getMembership();
  if (!membership) return new Response('Sign in to download a statement.', { status: 401 });

  const { searchParams } = new URL(request.url);
  const seasonId = searchParams.get('season');
  const today = financeToday();
  const asOf = searchParams.get('asOf') ?? today;
  if (!isStatementSeasonId(seasonId) || !isStatementDate(asOf, today)) {
    return new Response('Choose a valid season and statement date.', { status: 400 });
  }

  const statement = await getFieldSeasonStatement(membership.organization.id, seasonId, asOf);
  if (!statement) return new Response('Statement not found.', { status: 404 });

  return new Response(fieldSeasonStatementCsv(membership.organization.name, statement), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="field-season-margin-${statement.season.as_of}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
