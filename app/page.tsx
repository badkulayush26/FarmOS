import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/app-shell';
import {
  getActivities, getFields, getInventory, getMembership, getResources,
  getTodayAttendance, getWorkers,
} from '@/lib/queries';
import { createSupabaseServerClient } from '@/lib/supabase-server';
import { UiText } from '@/lib/ui-language';
import { farmDate } from '@/lib/farm-date';
import { getFinanceSummary } from '@/lib/finance-queries';
import {
  activityStatusLabels, activityTypeLabels, formatDate, formatINR, formatNumber,
} from '@/lib/constants';

export const dynamic = 'force-dynamic';

const statusBadge: Record<string, string> = {
  planned: 'bg-farm-secondary-fixed text-farm-on-secondary-fixed-variant',
  in_progress: 'bg-farm-primary/15 text-farm-primary',
  completed: 'bg-emerald-500/15 text-emerald-800',
  cancelled: 'bg-farm-error-container/40 text-farm-on-error-container',
};

const typeIcon: Record<string, string> = {
  cultivation: 'agriculture', sowing: 'grain', spraying: 'sprinkler',
  irrigation: 'water_drop', harvesting: 'compost', fertilizing: 'science',
  weeding: 'yard', repair: 'build', diesel_refill: 'local_gas_station',
  transport: 'local_shipping', other: 'task',
};

const dailyLinks = [
  { href: '/team', title: 'Attendance', icon: 'groups' },
  { href: '/finance', title: 'Money', icon: 'account_balance_wallet' },
  { href: '/planner', title: 'Field work', icon: 'assignment' },
  { href: '/harvest', title: 'Harvest entry', icon: 'agriculture' },
];

export default async function DashboardPage() {
  const membership = await getMembership();

  if (!membership) {
    const supabase = await createSupabaseServerClient();
    const { data: { user } } = await supabase.auth.getUser();
    redirect(user ? '/onboarding' : '/auth');
  }

  const orgId = membership.organization.id;
  const [activities, fields, workers, attendance, items, finance, resources] =
    await Promise.all([
      getActivities(orgId, 50),
      getFields(orgId, membership.activeSeason?.id),
      getWorkers(orgId),
      getTodayAttendance(orgId),
      getInventory(orgId),
      getFinanceSummary(orgId, membership.activeSeason).catch((error: unknown) => {
        if (error instanceof Error && typeof error.cause === 'object' && error.cause !== null
          && 'code' in error.cause && error.cause.code === 'PGRST202') {
          return null;
        }
        throw error;
      }),
      getResources(orgId),
    ]);

  const today = farmDate();

  const openWork = activities.filter(
    (a) => a.status === 'planned' || a.status === 'in_progress'
  );
  const todayWork = openWork.filter((a) => !a.planned_for || a.planned_for <= today);
  const overdue = openWork.filter((a) => a.planned_for && a.planned_for < today);
  const doneWork = activities.filter((a) => a.status === 'completed');
  const recentlyDone = doneWork.slice(0, 6);

  const lowStock = items.filter(
    (i) => i.reorder_level != null && i.quantity <= Number(i.reorder_level)
  );
  const brokenMachines = resources.filter(
    (r) => r.status === 'broken' || r.status === 'maintenance'
  );

  const totalAcres = fields.reduce((s, f) => s + Number(f.area_acres), 0);
  const sownAcres = fields
    .filter((f) => f.crop)
    .reduce((s, f) => s + Number(f.area_acres), 0);
  const activeWorkers = workers.filter((w) => w.is_active);
  const present = attendance.filter(
    (a) => a.status === 'present' || a.status === 'half_day'
  ).length;

  // Diesel is tracked as a normal stock item; surface it on its own because
  // it is the line farmers watch most closely.
  const fuel = items.filter((i) => i.category === 'fuel');
  const fuelQty = fuel.reduce((s, i) => s + Number(i.quantity), 0);
  const fuelCap = fuel.reduce((s, i) => s + Number(i.reorder_level ?? 0), 0);
  const fuelPct = fuelCap > 0 ? Math.min(100, Math.round((fuelQty / (fuelCap * 3)) * 100)) : null;

  const busyMachines = resources.filter((r) => r.status === 'working').length;

  const kpis = [
    { label: 'Total land', value: formatNumber(totalAcres), unit: 'acres', icon: 'map',
      footer: membership.farm?.village ? `${membership.farm.village}, ${membership.farm.district ?? ''}` : null,
      color: 'var(--farm-primary, #00694a)' },
    { label: 'Sown this season', value: formatNumber(sownAcres), unit: 'acres',
      progress: totalAcres > 0 ? Math.round((sownAcres / totalAcres) * 100) : 0 },
    { label: 'Fields', value: String(fields.length), unit: 'mapped', icon: 'grid_view',
      footer: `${fields.filter((f) => f.status === 'fallow').length} fallow` },
    { label: 'Workers present', value: String(present), unit: `of ${activeWorkers.length}`, avatars: true },
    { label: 'Machines', value: String(resources.length), unit: 'total', icon: 'agriculture',
      footer: `${busyMachines} working now` },
  ];

  // Yield only makes sense once the farmer has recorded some.
  const yieldRows = fields.filter((f) => f.expectedYield || f.actualYield);
  const yieldMax = Math.max(
    1,
    ...yieldRows.map((f) => Math.max(f.expectedYield ?? 0, f.actualYield ?? 0))
  );

  const alerts = [
    ...overdue.slice(0, 3).map((a) => ({
      kind: 'alert' as const, icon: 'schedule', iconColor: 'text-farm-error',
      title: a.title,
      body: `Was due ${formatDate(a.planned_for)}${a.field ? ` • ${a.field.name}` : ''}`,
      action: 'Open planner', href: '/planner',
    })),
    ...lowStock.slice(0, 3).map((i) => ({
      kind: 'alert' as const, icon: 'inventory_2', iconColor: 'text-farm-error',
      title: `${i.name} running low`,
      body: `${formatNumber(i.quantity)} ${i.unit} left, reorder at ${formatNumber(Number(i.reorder_level))}`,
      action: 'Add stock', href: '/inventory',
    })),
    ...brokenMachines.slice(0, 2).map((r) => ({
      kind: 'info' as const, icon: 'build', iconColor: 'text-amber-600',
      title: `${r.name} needs attention`,
      body: r.status === 'broken' ? 'Marked as broken' : 'In maintenance',
      action: 'View machines', href: '/resources',
    })),
  ];

  const isEmpty = fields.length === 0 && workers.length === 0 && activities.length === 0;

  if (isEmpty) {
    return (
      <AppShell membership={membership}>
        <div className="p-4 sm:p-gutter max-w-[1600px] mx-auto w-full">
          <div className="bg-white rounded-2xl border border-farm-outline-variant/30 p-8 mt-8">
            <h3 className="text-xl font-bold mb-2"><UiText>Let’s get your farm set up</UiText></h3>
            <p className="text-sm text-farm-outline mb-6">
              <UiText>Three short steps. You can do them in any order, and change anything later.</UiText>
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { href: '/fields', icon: 'map', title: 'Add your fields', body: 'Each piece of land, with its area and crop.' },
                { href: '/team', icon: 'groups', title: 'Add your workers', body: 'Permanent staff and daily labour.' },
                { href: '/planner', icon: 'assignment', title: 'Record your work', body: 'Ploughing, sowing, spraying, irrigation.' },
              ].map((step, i) => (
                <Link key={step.href} href={step.href}
                  className="block p-4 rounded-xl border border-farm-outline-variant/40 hover:border-farm-primary hover:shadow-sm transition-all">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-6 h-6 rounded-full bg-farm-primary text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
                    <span className="material-symbols-outlined text-farm-primary">{step.icon}</span>
                  </div>
                  <p className="font-bold text-sm"><UiText>{step.title}</UiText></p>
                  <p className="text-xs text-farm-outline mt-1"><UiText>{step.body}</UiText></p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell membership={membership}>
      <div className="p-4 sm:p-gutter max-w-[1600px] mx-auto min-h-screen w-full">
        {/* Header */}
        <div className="flex flex-col items-start justify-between md:flex-row md:items-end mb-xl animate-slide-up">
          <div>
            <p className="text-xs font-bold text-farm-primary uppercase tracking-widest mb-xs">
              <UiText>Today at</UiText> {membership.farm?.name ?? membership.organization.name}
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold text-farm-on-surface tracking-tight">
              <UiText>Farm Operations Hub</UiText>
            </h2>
            <p className="text-sm text-farm-on-surface-variant mt-2">
              {[
                membership.farm?.village,
                membership.farm?.district,
                membership.activeSeason?.name,
              ].filter(Boolean).join(' • ') || <UiText>Set up your farm in Settings</UiText>}
            </p>
          </div>
          <div className="flex gap-sm mt-md md:mt-0">
            <Link href="/planner"
              className="flex items-center gap-2 bg-white border border-farm-outline-variant hover:bg-farm-surface-container-low px-lg py-md rounded-lg text-xs font-bold transition-all">
              <span className="material-symbols-outlined text-[20px]">calendar_today</span>
              <UiText>Schedule view</UiText>
            </Link>
            <Link href="/planner"
              className="flex items-center gap-2 bg-farm-primary text-white hover:bg-farm-primary-container px-lg py-md rounded-lg text-xs font-bold shadow-sm transition-all">
              <span className="material-symbols-outlined text-[20px]">add</span>
              New work
            </Link>
          </div>
        </div>

        <nav aria-label="Daily farm records" className="mb-xl grid grid-cols-2 gap-3 lg:grid-cols-4">
          {dailyLinks.map(({ href, title, icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-w-0 items-center gap-3 rounded-xl border border-farm-outline-variant/30 bg-white p-3 hover:border-farm-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-farm-primary sm:p-4"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-farm-primary">{icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-farm-on-surface"><UiText>{title}</UiText></span>
              </span>
            </Link>
          ))}
        </nav>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-md mb-xl">
          {kpis.map((kpi, i) => (
            <div key={kpi.label}
              className="min-w-0 bg-white p-3 sm:p-lg rounded-xl border border-farm-outline-variant/30 flex flex-col transition-all hover:shadow-md animate-slide-up"
              style={{ animationDelay: `${i * 60}ms` }}>
              <span className="text-xs text-farm-outline uppercase tracking-wider mb-sm font-medium">
                <UiText>{kpi.label}</UiText>
              </span>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[28px] font-bold text-farm-on-surface">{kpi.value}</span>
                {kpi.unit && <span className="text-farm-outline text-sm"><UiText>{kpi.unit}</UiText></span>}
              </div>
              {kpi.progress !== undefined && (
                <div className="mt-md w-full bg-farm-surface-container rounded-full h-1.5 overflow-hidden">
                  <div className="bg-farm-primary h-full transition-all duration-700" style={{ width: `${kpi.progress}%` }} />
                </div>
              )}
              {kpi.footer && (
                <div className="mt-md text-[12px] flex items-center gap-1 font-bold text-farm-primary">
                  {kpi.icon && <span className="material-symbols-outlined text-[16px]">{kpi.icon}</span>}
                  {kpi.footer}
                </div>
              )}
              {kpi.avatars && activeWorkers.length > 0 && (
                <div className="mt-md flex -space-x-2">
                  {activeWorkers.slice(0, 3).map((w) => (
                    <div key={w.id}
                      className="w-6 h-6 rounded-full border-2 border-white bg-farm-secondary-fixed text-[9px] font-bold text-farm-on-secondary-fixed-variant flex items-center justify-center"
                      title={w.name}>
                      {w.name.slice(0, 2).toUpperCase()}
                    </div>
                  ))}
                  {activeWorkers.length > 3 && (
                    <div className="w-6 h-6 rounded-full border-2 border-white bg-farm-primary text-[10px] text-white flex items-center justify-center font-bold">
                      +{activeWorkers.length - 3}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Bento grid */}
        <div className="grid grid-cols-12 gap-lg">
          {/* Planner + activity feed */}
          <div className="min-w-0 col-span-12 xl:col-span-7 flex flex-col gap-lg">
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
              <div className="px-lg py-md border-b border-farm-outline-variant/20 flex justify-between items-center bg-farm-surface-container-low/30">
                <h3 className="text-xl font-semibold text-farm-on-surface"><UiText>Planner</UiText></h3>
                <div className="flex gap-md">
                  <div className="text-right">
                    <span className="text-xs text-farm-outline uppercase"><UiText>Pending</UiText></span>
                    <p className="font-bold text-farm-on-surface">{openWork.length} <UiText>jobs</UiText></p>
                  </div>
                  <div className="w-px h-8 bg-farm-outline-variant/30" />
                  <div className="text-right">
                    <span className="text-xs text-farm-outline uppercase"><UiText>Done</UiText></span>
                    <p className="font-bold text-farm-primary">{doneWork.length} <UiText>jobs</UiText></p>
                  </div>
                </div>
              </div>
              <div className="p-lg">
                {todayWork.length === 0 ? (
                  <p className="text-sm text-farm-outline py-8 text-center"><UiText>Nothing pending today.</UiText></p>
                ) : (
                  <div className="space-y-md">
                    {todayWork.slice(0, 6).map((a) => {
                      const late = a.planned_for && a.planned_for < today;
                      return (
                        <Link key={a.id} href="/planner"
                          className="group flex items-center gap-md p-md rounded-lg hover:bg-farm-surface-container-low transition-all">
                          <div className="w-10 h-10 rounded-lg bg-farm-primary/10 text-farm-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined">
                              {typeIcon[a.activity_type] ?? 'task'}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-bold text-farm-on-surface truncate">{a.title}</h4>
                            <p className="text-[12px] text-farm-outline truncate">
                              {activityTypeLabels[a.activity_type]}
                              {a.field && ` • ${a.field.name}`}
                              {a.supervisor && ` • ${a.supervisor.name}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-sm shrink-0">
                            {late && (
                              <span className="px-sm py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-farm-error-container/50 text-farm-on-error-container">
                                <UiText>Overdue</UiText>
                              </span>
                            )}
                            <span className={`px-sm py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${statusBadge[a.status]}`}>
                              {activityStatusLabels[a.status]}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
                <Link href="/planner"
                  className="block w-full mt-lg py-md text-center text-farm-primary text-xs font-bold border-t border-farm-outline-variant/10 hover:text-farm-primary-container transition-colors">
                  <UiText>View all operations</UiText>
                </Link>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                <UiText>Recent operational updates</UiText>
              </h3>
              {recentlyDone.length === 0 ? (
                <p className="text-sm text-farm-outline py-4"><UiText>Nothing finished yet.</UiText></p>
              ) : (
                <div className="space-y-lg relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-px before:bg-farm-outline-variant/30">
                  {recentlyDone.map((a) => (
                    <div key={a.id} className="relative pl-10 break-words">
                      <div className="absolute left-0 top-1 w-6 h-6 rounded-full bg-white border-2 border-farm-primary flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-farm-primary" />
                      </div>
                      <p className="text-sm text-farm-on-surface">
                        {activityTypeLabels[a.activity_type]} finished
                        {a.field && ' at '}
                        {a.field && <strong>{a.field.name}</strong>}
                        {' — '}
                        <strong>{a.title}</strong>
                      </p>
                      <span className="text-[11px] text-farm-outline">
                        {formatDate(a.completed_at)}
                        {a.supervisor && ` • ${a.supervisor.name}`}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Season card + alerts + quick actions */}
          <div className="min-w-0 col-span-12 xl:col-span-5 flex flex-col gap-lg">
            <div className="bg-gradient-to-br from-farm-primary to-farm-primary-container p-lg rounded-xl text-white shadow-lg overflow-hidden relative">
              <div className="absolute -right-4 -top-4 w-32 h-32 bg-white/10 rounded-full blur-3xl" />
              <div className="flex justify-between items-start relative z-10">
                <div>
                  <p className="text-xs font-bold opacity-80 uppercase tracking-widest">
                    <UiText>Current season</UiText>
                  </p>
                  <h4 className="text-[32px] font-bold leading-tight mt-xs">
                    {membership.activeSeason?.name ?? <UiText>No season set</UiText>}
                  </h4>
                  <p className="text-sm opacity-90">
                    {formatNumber(sownAcres)} of {formatNumber(totalAcres)} acres sown
                  </p>
                </div>
                <span className="material-symbols-outlined text-[64px] opacity-20" style={{ fontVariationSettings: "'FILL' 1" }}>
                  potted_plant
                </span>
              </div>
              <div className="mt-lg p-md bg-white/10 rounded-lg backdrop-blur-sm border border-white/10 flex items-center gap-md">
                <span className="material-symbols-outlined text-white">payments</span>
                {finance ? (
                  <div>
                    <p className="text-xs font-bold">
                      {formatINR(finance.expense, true)} <UiText>paid</UiText> · {formatINR(finance.revenue, true)} <UiText>received</UiText>
                    </p>
                    <p className="text-[12px] opacity-80">
                      <UiText>Recorded cash balance</UiText> {formatINR(finance.revenue - finance.expense, true)}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs font-bold"><UiText>Finance totals unavailable</UiText></p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
              <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                Critical status alerts
              </h3>
              <div className="space-y-md">
                {alerts.length === 0 && (
                  <div className="p-md rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-md">
                    <span className="material-symbols-outlined text-emerald-600 mt-0.5">check_circle</span>
                    <div>
                      <h4 className="text-xs font-bold text-emerald-900"><UiText>All clear</UiText></h4>
                      <p className="text-[12px] text-emerald-800/70">
                        Nothing overdue, no stock running low.
                      </p>
                    </div>
                  </div>
                )}

                {alerts.map((alert, i) => (
                  <Link key={i} href={alert.href}
                    className={`p-md rounded-lg flex items-start gap-md transition-colors ${
                      alert.kind === 'alert'
                        ? 'bg-farm-error-container/40 border border-farm-error/10 hover:bg-farm-error-container/60'
                        : 'bg-farm-surface-container-low border border-farm-outline-variant/20 hover:bg-farm-surface-container'
                    }`}>
                    <span className={`material-symbols-outlined ${alert.iconColor} mt-0.5`}>{alert.icon}</span>
                    <div className="flex-1 min-w-0">
                      <h4 className={`text-xs font-bold ${alert.kind === 'alert' ? 'text-farm-on-error-container' : 'text-farm-on-surface'}`}>
                        {alert.title}
                      </h4>
                      <p className={`text-[12px] ${alert.kind === 'alert' ? 'text-farm-on-error-container/70' : 'text-farm-outline'}`}>
                        {alert.body}
                      </p>
                      <span className="mt-sm inline-block text-[11px] font-bold uppercase text-farm-primary">
                        {alert.action}
                      </span>
                    </div>
                  </Link>
                ))}

                <div className="grid grid-cols-2 gap-md pt-sm">
                  <div className="p-md bg-farm-surface-container rounded-lg">
                    <p className="text-[10px] text-farm-outline uppercase font-bold mb-xs">Diesel in stock</p>
                    <div className="flex items-end gap-1">
                      <span className="text-xl font-bold">
                        {fuel.length ? formatNumber(fuelQty) : '—'}
                      </span>
                      <span className="text-[10px] text-farm-outline mb-1">
                        {fuel.length ? fuel[0].unit : 'not tracked'}
                      </span>
                    </div>
                    {fuelPct !== null && (
                      <div className="mt-sm h-1 bg-white/50 rounded-full overflow-hidden">
                        <div className="bg-farm-secondary h-full" style={{ width: `${fuelPct}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="p-md bg-farm-surface-container rounded-lg">
                    <p className="text-[10px] text-farm-outline uppercase font-bold mb-xs">Machines free</p>
                    <div className="flex items-end gap-1">
                      <span className="text-xl font-bold">
                        {resources.filter((r) => r.status === 'available').length} / {resources.length}
                      </span>
                    </div>
                    <p className="text-[10px] text-farm-primary font-bold mt-sm">
                      {busyMachines} in operation
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-sm">
              {[
                { icon: 'assignment_add', label: 'New work', href: '/planner' },
                { icon: 'inventory_2', label: 'Add stock', href: '/inventory' },
                { icon: 'person_add', label: 'Attendance', href: '/team' },
              ].map((action) => (
                <Link key={action.label} href={action.href}
                  className="flex flex-col items-center justify-center gap-sm min-h-20 sm:aspect-square bg-white border border-farm-outline-variant/30 rounded-xl hover:border-farm-primary hover:text-farm-primary transition-all active:scale-95">
                  <span className="material-symbols-outlined text-[24px]">{action.icon}</span>
                  <span className="text-[11px] font-bold"><UiText>{action.label}</UiText></span>
                </Link>
              ))}
            </div>
          </div>

          {/* Yield: expected vs actual, per field */}
          <div className="min-w-0 col-span-12 xl:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
            <div className="flex flex-wrap justify-between items-start gap-3 mb-lg">
              <div>
                <h3 className="text-xl font-semibold text-farm-on-surface"><UiText>Yield performance</UiText></h3>
                <p className="text-sm text-farm-outline">
                  Expected against actual, in quintals, per field
                </p>
              </div>
              <div className="flex gap-md items-center">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-farm-primary" />
                  <span className="text-[12px] font-bold">Actual</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-farm-tertiary/40" />
                  <span className="text-[12px] font-bold">Expected</span>
                </div>
              </div>
            </div>

            {yieldRows.length === 0 ? (
              <div className="min-h-32 py-4 flex flex-col items-center justify-center text-center">
                <span className="material-symbols-outlined text-[40px] text-farm-outline-variant mb-2">bar_chart</span>
                <p className="text-sm text-farm-outline max-w-xs">
                  Record expected and actual yield against a field for this season
                  and it will show up here.
                </p>
                <Link href="/fields" className="mt-3 text-xs font-bold text-farm-primary hover:underline">
                  Go to fields
                </Link>
              </div>
            ) : (
              <div className="h-48 sm:h-64 flex items-stretch justify-between gap-1 sm:gap-4">
                {yieldRows.slice(0, 8).map((f) => {
                  const actualH = ((f.actualYield ?? 0) / yieldMax) * 100;
                  const expectedH = ((f.expectedYield ?? 0) / yieldMax) * 100;
                  return (
                    <div key={f.id} className="flex-1 min-w-0 flex flex-col items-center gap-2 group">
                      <div className="relative w-full min-h-0 flex-1 flex items-end justify-center gap-0.5 sm:gap-1">
                        <div className="w-4 bg-farm-tertiary/20 rounded-t transition-all"
                          style={{ height: `${expectedH}%` }}
                          title={`Expected ${formatNumber(f.expectedYield ?? 0)} qtl`} />
                        <div className="w-4 bg-farm-primary rounded-t transition-all duration-500 group-hover:brightness-110"
                          style={{ height: `${actualH}%` }}
                          title={`Actual ${formatNumber(f.actualYield ?? 0)} qtl`} />
                      </div>
                      <span className="text-[11px] text-farm-outline font-bold truncate max-w-full">
                        {f.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Fields at a glance */}
          <div className="min-w-0 col-span-12 xl:col-span-4 flex flex-col gap-md">
            <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg h-full flex flex-col">
              <div className="flex items-center justify-between mb-lg">
                <h3 className="text-xs text-farm-outline uppercase tracking-wider font-medium">
                  Fields at a glance
                </h3>
                <Link href="/fields" className="text-[11px] font-bold text-farm-primary hover:underline">
                  See all
                </Link>
              </div>
              <div className="space-y-2 flex-1">
                {fields.slice(0, 6).map((f) => (
                  <Link key={f.id} href={`/fields#field-${f.id}`}
                    className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-farm-surface-container-low transition-colors">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      f.status === 'fallow'
                        ? 'bg-farm-surface-container text-farm-outline'
                        : 'bg-farm-primary/10 text-farm-primary'
                    }`}>
                      <span className="material-symbols-outlined text-[20px]">
                        {f.status === 'fallow' ? 'crop_square' : 'potted_plant'}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-farm-on-surface truncate">{f.name}</p>
                      <p className="text-[11px] text-farm-outline truncate">
                        {formatNumber(Number(f.area_acres))} acres
                        {f.crop ? ` • ${f.crop}` : ' • nothing sown'}
                      </p>
                    </div>
                  </Link>
                ))}
                {fields.length === 0 && (
                  <p className="text-sm text-farm-outline py-4 text-center">No fields yet.</p>
                )}
              </div>
              {fields.length > 6 && (
                <p className="mt-md text-[12px] text-farm-outline font-bold text-center">
                  +{fields.length - 6} more fields
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
