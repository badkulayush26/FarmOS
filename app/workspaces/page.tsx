import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/kit';
import { activityTypeLabels, formatDate } from '@/lib/constants';
import { farmDate } from '@/lib/farm-date';
import { getFields, getWorkers, requireMembership } from '@/lib/queries';
import { requireReleaseFeature } from '@/lib/release-features';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { listWorkspaceMemberships } from '@/lib/workspace-memberships';
import { workspaceOperatorRoles, workspaceReviewPageSize, type WorkspaceReview } from '@/lib/workspaces';
import { ApproveWorkForm, BulkAttendanceForm, BulkWorkForm, FarmSwitcher } from './workspace-forms';

export const dynamic = 'force-dynamic';

async function getReviewQueue(organizationId: string, approved: boolean, page: number) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('workspace_review_queue', {
    p_org: organizationId,
    p_approved: approved,
    p_offset: (page - 1) * workspaceReviewPageSize,
  });
  if (error) throw new Error(error.message);
  const rows = data as WorkspaceReview[];
  return { rows: rows.slice(0, workspaceReviewPageSize), hasMore: rows.length > workspaceReviewPageSize };
}

function reviewsHref(approved: boolean, page = 1) {
  return `/workspaces?review=${approved ? 'approved' : 'pending'}&page=${page}#work-review`;
}

export default async function WorkspacesPage({ searchParams }: {
  searchParams: Promise<{ review?: string; page?: string }>;
}) {
  await requireReleaseFeature('workspaces');
  const [membership, filters] = await Promise.all([requireMembership(), searchParams]);
  const { organization, role, activeSeason } = membership;
  const canOperate = workspaceOperatorRoles.includes(role);
  const approved = filters.review === 'approved';
  const pageNumber = Number(filters.page);
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 && pageNumber <= 1000000 ? pageNumber : 1;
  const [farms, operations] = await Promise.all([
    listWorkspaceMemberships(membership.userId),
    canOperate ? Promise.all([
      getFields(organization.id),
      getWorkers(organization.id),
      getReviewQueue(organization.id, approved, page),
    ]) : null,
  ]);
  const today = farmDate();
  const month = Number(today.slice(5, 7));
  const seasonType = month >= 6 && month <= 10 ? 'kharif' : month >= 3 && month <= 5 ? 'zaid' : 'rabi';

  return (
    <AppShell membership={membership}>
      <div className="mx-auto w-full max-w-6xl space-y-8 p-gutter">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Farm workspaces</h1>
          <p className="mt-1 text-sm text-farm-on-surface-variant">Switch between farms you belong to or create a new farm with its own team and records.</p>
        </header>

        <FarmSwitcher key={organization.id} farms={farms} currentId={organization.id} seasonType={seasonType} />

        {operations && (
          <>
            <div className="grid gap-5 lg:grid-cols-2">
              <BulkWorkForm
                key={`work:${organization.id}`}
                organizationId={organization.id}
                season={activeSeason ? { id: activeSeason.id, name: activeSeason.name } : null}
                fields={operations[0].map(({ id, name }) => ({ id, name }))}
                today={today}
              />
              <BulkAttendanceForm
                key={`attendance:${organization.id}`}
                organizationId={organization.id}
                workers={operations[1].filter((worker) => worker.is_active).map(({ id, name, role }) => ({ id, name, role }))}
                today={today}
              />
            </div>

            <section id="work-review" aria-labelledby="work-review-heading" className="scroll-mt-20 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 id="work-review-heading" className="text-xl font-bold">Review completed work</h2>
                  <p className="mt-1 text-sm text-farm-on-surface-variant">Approval records your sign-off. If the work details change, review the updated entry again.</p>
                </div>
                <nav aria-label="Work review status" className="flex flex-wrap gap-3 text-sm font-bold text-farm-primary">
                  <Link aria-current={!approved ? 'page' : undefined} className={!approved ? 'underline underline-offset-4' : 'hover:underline'} href={reviewsHref(false)}>Needs review</Link>
                  <Link aria-current={approved ? 'page' : undefined} className={approved ? 'underline underline-offset-4' : 'hover:underline'} href={reviewsHref(true)}>Approved</Link>
                </nav>
              </div>
              {operations[2].rows.length ? (
                <ul className="space-y-3">
                  {operations[2].rows.map((review) => (
                    <li key={review.id} className="grid gap-3 rounded-xl border border-farm-outline-variant/40 bg-white p-4 md:grid-cols-2">
                      <div className="min-w-0">
                        <h3 className="break-words font-bold">{review.title}</h3>
                        <p className="mt-1 text-sm text-farm-on-surface-variant">
                          {[activityTypeLabels[review.activity_type], review.field_name, review.completed_at && `Completed ${formatDate(review.completed_at)}`].filter(Boolean).join(' · ')}
                        </p>
                        {review.notes && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{review.notes}</p>}
                      </div>
                      {review.approved_at ? (
                        <div className="min-w-0 rounded-lg bg-farm-surface-container-low p-3 text-sm">
                          <p className="font-semibold">Approved {formatDate(review.approved_at)}{review.approver_name ? ` by ${review.approver_name}` : ''}</p>
                          {review.approval_notes && <p className="mt-1 whitespace-pre-wrap break-words">{review.approval_notes}</p>}
                        </div>
                      ) : (
                        <ApproveWorkForm key={review.updated_at} organizationId={organization.id} review={review} />
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon="fact_check"
                  title={page > 1 ? 'No work on this page' : approved ? 'No approved work yet' : 'No completed work waiting for review'}
                  description={page > 1 ? 'Go back to the previous page.' : approved ? 'Approved work will appear here.' : 'Work appears here after it is completed in the planner.'}
                />
              )}
              {(page > 1 || operations[2].hasMore) && (
                <nav aria-label="Work review pages" className="flex justify-end gap-4 text-sm font-bold text-farm-primary">
                  {page > 1 && <Link className="hover:underline" href={reviewsHref(approved, page - 1)}>Previous page</Link>}
                  {operations[2].hasMore && <Link className="hover:underline" href={reviewsHref(approved, page + 1)}>Next page</Link>}
                </nav>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
