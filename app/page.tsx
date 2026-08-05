import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import {
  getActivities, getFields, getInventory, getMembership,
  getTodayAttendance, getTransactions, getWorkers,
} from '@/lib/queries';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import {
  activityStatusLabels, activityTypeLabels, formatDate, formatINR, formatNumber,
} from '@/lib/constants';
import { StatCard } from '@/components/kit';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const membership = await getMembership();

  if (!membership) {
    const supabase = createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    redirect(user ? '/onboarding' : '/auth');
  }

  const orgId = membership.organization.id;
  const [activities, fields, workers, attendance, items, transactions] =
    await Promise.all([
      getActivities(orgId, 50),
      getFields(orgId, membership.activeSeason?.id),
      getWorkers(orgId),
      getTodayAttendance(orgId),
      getInventory(orgId),
      getTransactions(orgId, membership.activeSeason?.id),
    ]);

  const today = new Date().toISOString().slice(0, 10);

  const openWork = activities.filter(
    (a) => a.status === 'planned' || a.status === 'in_progress'
  );
  const todayWork = openWork.filter((a) => !a.planned_for || a.planned_for <= today);
  const overdue = openWork.filter((a) => a.planned_for && a.planned_for < today);
  const recentlyDone = activities
    .filter((a) => a.status === 'completed')
    .slice(0, 5);

  const lowStock = items.filter(
    (i) => i.reorder_level != null && i.quantity <= Number(i.reorder_level)
  );

  const totalAcres = fields.reduce((s, f) => s + Number(f.area_acres), 0);
  const present = attendance.filter(
    (a) => a.status === 'present' || a.status === 'half_day'
  ).length;

  const spent = transactions
    .filter((t) => t.kind === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0);

  // Things that need a decision today, most urgent first.
  const alerts = [
    ...overdue.map((a) => ({
      icon: 'schedule',
      tone: 'danger' as const,
      text: `${a.title} was due ${formatDate(a.planned_for)}`,
      href: '/planner',
    })),
    ...lowStock.map((i) => ({
      icon: 'inventory_2',
      tone: 'warning' as const,
      text: `${i.name} is down to ${formatNumber(i.quantity)} ${i.unit}`,
      href: '/inventory',
    })),
  ].slice(0, 6);

  const isEmpty =
    fields.length === 0 && workers.length === 0 && activities.length === 0;

  return (
    <AppShell membership={membership}>
      <div className="p-gutter max-w-[1600px] mx-auto w-full">
        <div className="mb-xl">
          <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
            {new Date().toLocaleDateString('en-IN', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
          </p>
          <h2 className="text-3xl font-bold text-farm-on-surface tracking-tight">
            {membership.farm?.name ?? membership.organization.name}
          </h2>
          <p className="text-sm text-farm-on-surface-variant mt-1">
            {membership.activeSeason
              ? `${membership.activeSeason.name} • ${formatNumber(totalAcres)} acres mapped`
              : 'No season set — add one in Settings'}
          </p>
        </div>

        {isEmpty ? (
          <div className="bg-white rounded-2xl border border-farm-outline-variant/30 p-8">
            <h3 className="text-xl font-bold mb-2">Let&apos;s get your farm set up</h3>
            <p className="text-sm text-farm-outline mb-6">
              Three short steps. You can do them in any order, and change
              anything later.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  href: '/fields',
                  icon: 'map',
                  title: 'Add your fields',
                  body: 'Each piece of land, with its area and crop.',
                },
                {
                  href: '/team',
                  icon: 'groups',
                  title: 'Add your workers',
                  body: 'Permanent staff and daily labour.',
                },
                {
                  href: '/planner',
                  icon: 'assignment',
                  title: 'Record your work',
                  body: 'Ploughing, sowing, spraying, irrigation.',
                },
              ].map((step, i) => (
                <Link
                  key={step.href}
                  href={step.href}
                  className="block p-4 rounded-xl border border-farm-outline-variant/40 hover:border-farm-primary hover:shadow-sm transition-all"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-6 h-6 rounded-full bg-farm-primary text-white text-xs font-bold flex items-center justify-center">
                      {i + 1}
                    </span>
                    <span className="material-symbols-outlined text-farm-primary">
                      {step.icon}
                    </span>
                  </div>
                  <p className="font-bold text-sm">{step.title}</p>
                  <p className="text-xs text-farm-outline mt-1">{step.body}</p>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
              <StatCard
                label="Work today"
                value={todayWork.length}
                icon="assignment"
                tone={overdue.length > 0 ? 'warning' : 'default'}
                footer={overdue.length > 0 ? `${overdue.length} overdue` : 'On track'}
              />
              <StatCard
                label="Workers here"
                value={present}
                unit={`/ ${workers.filter((w) => w.is_active).length}`}
                icon="groups"
              />
              <StatCard
                label="Fields"
                value={fields.length}
                icon="map"
                footer={`${formatNumber(totalAcres)} acres`}
              />
              <StatCard
                label={membership.activeSeason ? 'Spent this season' : 'Spent'}
                value={formatINR(spent, true)}
                icon="payments"
              />
            </div>

            {alerts.length > 0 && (
              <div className="mb-xl">
                <h3 className="text-sm font-bold text-farm-on-surface mb-3">
                  Needs your attention
                </h3>
                <div className="space-y-2">
                  {alerts.map((alert, i) => (
                    <Link
                      key={i}
                      href={alert.href}
                      className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                        alert.tone === 'danger'
                          ? 'bg-red-50 border-red-200 hover:bg-red-100'
                          : 'bg-amber-50 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined ${
                          alert.tone === 'danger' ? 'text-red-600' : 'text-amber-600'
                        }`}
                      >
                        {alert.icon}
                      </span>
                      <span className="text-sm font-medium flex-1">{alert.text}</span>
                      <span className="material-symbols-outlined text-farm-outline text-[18px]">
                        chevron_right
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold">Today&apos;s work</h3>
                  <Link
                    href="/planner"
                    className="text-xs font-bold text-farm-primary hover:underline"
                  >
                    See all
                  </Link>
                </div>
                {todayWork.length === 0 ? (
                  <p className="text-sm text-farm-outline py-6 text-center">
                    Nothing pending today.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {todayWork.slice(0, 6).map((a) => (
                      <li key={a.id} className="flex items-start gap-3">
                        <span className="material-symbols-outlined text-farm-primary text-[20px] mt-0.5">
                          {a.status === 'in_progress' ? 'pending' : 'radio_button_unchecked'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{a.title}</p>
                          <p className="text-xs text-farm-outline">
                            {activityTypeLabels[a.activity_type]}
                            {a.field && ` • ${a.field.name}`}
                            {a.supervisor && ` • ${a.supervisor.name}`}
                            {' • '}
                            {activityStatusLabels[a.status]}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold">Recently finished</h3>
                  <Link
                    href="/reports"
                    className="text-xs font-bold text-farm-primary hover:underline"
                  >
                    Reports
                  </Link>
                </div>
                {recentlyDone.length === 0 ? (
                  <p className="text-sm text-farm-outline py-6 text-center">
                    Nothing finished yet.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {recentlyDone.map((a) => (
                      <li key={a.id} className="flex items-start gap-3">
                        <span className="material-symbols-outlined text-emerald-600 text-[20px] mt-0.5">
                          check_circle
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{a.title}</p>
                          <p className="text-xs text-farm-outline">
                            {a.field ? `${a.field.name} • ` : ''}
                            {formatDate(a.completed_at)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
