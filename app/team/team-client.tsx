'use client';

import { useMemo, useState } from 'react';
import { markAttendanceAction, saveWorkerAction } from '@/lib/actions';
import {
  activityTypeLabels, formatDate, formatINR, formatNumber, workerTypeLabels,
} from '@/lib/constants';
import type {
  ActivityWithRefs, Attendance, AttendanceStatus, Worker, WorkerType,
} from '@/lib/types';
import {
  Button, Field, Input, Modal, Select, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'today' | 'people' | 'wages';

const attendanceOptions: {
  id: AttendanceStatus; label: string; short: string; dot: string; chip: string;
}[] = [
  { id: 'present',  label: 'Present',  short: 'P', dot: 'bg-emerald-600', chip: 'bg-emerald-600 text-white' },
  { id: 'half_day', label: 'Half day', short: 'H', dot: 'bg-amber-500',   chip: 'bg-amber-500 text-white' },
  { id: 'absent',   label: 'Absent',   short: 'A', dot: 'bg-red-500',     chip: 'bg-red-500 text-white' },
  { id: 'leave',    label: 'Leave',    short: 'L', dot: 'bg-blue-500',    chip: 'bg-blue-500 text-white' },
];

const statusMeta = (s: AttendanceStatus) =>
  attendanceOptions.find((o) => o.id === s) ?? attendanceOptions[2];

type Draft = {
  id?: string;
  name: string;
  role: string;
  workerType: WorkerType;
  phone: string;
  dailyWage: string;
  isActive: boolean;
};

const emptyDraft: Draft = {
  name: '', role: 'Field Worker', workerType: 'permanent',
  phone: '', dailyWage: '', isActive: true,
};

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function TeamClient({
  workers, attendance, history, activities, canEdit,
}: {
  workers: Worker[];
  attendance: Attendance[];
  history: Attendance[];
  activities: ActivityWithRefs[];
  canEdit: boolean;
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('today');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(workers[0]?.id ?? null);

  const today = iso(new Date());
  const byWorker = useMemo(
    () => new Map(attendance.map((a) => [a.worker_id, a])),
    [attendance]
  );

  const activeWorkers = workers.filter((w) => w.is_active);
  const presentCount = attendance.filter(
    (a) => a.status === 'present' || a.status === 'half_day'
  ).length;
  const wagesToday = attendance.reduce((s, a) => s + Number(a.wage_paid ?? 0), 0);
  const wagesMonth = history.reduce((s, a) => s + Number(a.wage_paid ?? 0), 0);

  const selected = workers.find((w) => w.id === selectedId) ?? workers[0] ?? null;

  const visiblePeople = workers.filter(
    (w) => !query
      || w.name.toLowerCase().includes(query.toLowerCase())
      || w.role.toLowerCase().includes(query.toLowerCase())
  );

  /** Last 7 days, oldest first, for the attendance trend bars. */
  const week = useMemo(() => {
    const days: { date: string; label: string; present: number; total: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const date = iso(d);
      const rows = history.filter((a) => a.work_date === date);
      days.push({
        date,
        label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
        present: rows.filter((a) => a.status === 'present' || a.status === 'half_day').length,
        total: rows.length,
      });
    }
    return days;
  }, [history]);

  const weekMax = Math.max(1, activeWorkers.length, ...week.map((d) => d.present));

  /** Everything known about the worker in the inspector. */
  const profile = useMemo(() => {
    if (!selected) return null;
    const rows = history.filter((a) => a.worker_id === selected.id);
    const jobs = activities.filter((a) => a.supervisor_worker_id === selected.id);
    const daysPresent = rows.filter((a) => a.status === 'present').length;
    const halfDays = rows.filter((a) => a.status === 'half_day').length;
    const absent = rows.filter((a) => a.status === 'absent').length;
    const earned = rows.reduce((s, a) => s + Number(a.wage_paid ?? 0), 0);
    const marked = rows.length;
    return {
      rows: rows.slice(0, 10),
      jobs: jobs.slice(0, 6),
      openJobs: jobs.filter((j) => j.status === 'planned' || j.status === 'in_progress').length,
      doneJobs: jobs.filter((j) => j.status === 'completed').length,
      daysPresent, halfDays, absent, earned,
      rate: marked ? Math.round(((daysPresent + halfDays * 0.5) / marked) * 100) : null,
    };
  }, [selected, history, activities]);

  function mark(worker: Worker, status: AttendanceStatus) {
    // Full day pays the full wage, half day pays half, absent and leave nothing.
    const wage = worker.daily_wage ?? 0;
    const wagePaid = status === 'present' ? wage : status === 'half_day' ? wage / 2 : 0;

    run(
      () => markAttendanceAction({
        workerId: worker.id, date: today, status,
        wagePaid: wage > 0 ? wagePaid : null,
      }),
      {
        onSuccess: () => success(`${worker.name} marked ${status.replace('_', ' ')}.`),
        onError: error,
      }
    );
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    run(
      () => saveWorkerAction({
        id: draft.id,
        name: draft.name,
        role: draft.role,
        workerType: draft.workerType,
        phone: draft.phone,
        dailyWage: draft.dailyWage ? Number(draft.dailyWage) : null,
        isActive: draft.isActive,
      }),
      {
        onSuccess: () => { success(draft.id ? 'Worker updated.' : 'Worker added.'); setDraft(null); },
        onError: error,
      }
    );
  }

  const kpis = [
    { label: 'Here today', value: String(presentCount), note: `of ${activeWorkers.length} on the roll`,
      tone: presentCount === 0 && activeWorkers.length ? 'text-farm-error' : 'text-farm-on-surface' },
    { label: 'Not marked yet', value: String(Math.max(0, activeWorkers.length - attendance.length)),
      note: attendance.length ? `${attendance.length} marked` : 'nobody marked', tone: 'text-farm-on-surface' },
    { label: "Today's wages", value: formatINR(wagesToday, true), note: 'at their daily rate', tone: 'text-farm-on-surface' },
    { label: 'Last 30 days', value: formatINR(wagesMonth, true), note: 'wages paid', tone: 'text-farm-on-surface' },
  ];

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-lg">
        <div>
          <nav className="flex items-center gap-1.5 text-farm-outline text-xs uppercase tracking-widest mb-1">
            <span>Workers</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-farm-primary font-bold">
              {tab === 'people' ? 'Worker profile' : tab === 'wages' ? 'Wages' : 'Attendance'}
            </span>
          </nav>
          <h2 className="font-bold text-farm-on-surface tracking-tight" style={{ fontSize: '32px', lineHeight: '40px' }}>
            Workers
          </h2>
          <p className="text-farm-on-surface-variant text-sm mt-1">
            Who came today, what they worked on, and what they are owed.
          </p>
        </div>
        {canEdit && (
          <Button icon="person_add" onClick={() => setDraft({ ...emptyDraft })}>
            Add worker
          </Button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between mb-lg">
        <TabBar
          tabs={[
            { id: 'today' as Tab, label: 'Attendance' },
            { id: 'people' as Tab, label: 'Worker profile' },
            { id: 'wages' as Tab, label: 'Wages' },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="relative w-full sm:w-auto">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-farm-outline">search</span>
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search workers…"
            className="w-full sm:w-56 bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 pl-9 pr-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm" />
        </div>
      </div>

      {/* ── Attendance ── */}
      {tab === 'today' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
            {kpis.map((k) => (
              <div key={k.label} className="bg-white p-lg rounded-xl border border-farm-outline-variant/30">
                <span className="text-xs text-farm-outline uppercase tracking-wider font-medium">{k.label}</span>
                <p className={`text-[28px] font-bold mt-1 ${k.tone}`}>{k.value}</p>
                <p className="text-[12px] text-farm-outline mt-1">{k.note}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-12 gap-lg">
            <div className="col-span-12 lg:col-span-8 bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
              <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-farm-on-surface">Today&apos;s attendance</h3>
                  <p className="text-[11px] text-farm-outline">
                    {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </p>
                </div>
                <span className="text-xs font-mono font-bold text-farm-outline">
                  {attendance.length}/{activeWorkers.length} marked
                </span>
              </div>

              {activeWorkers.length === 0 ? (
                <div className="p-12 text-center">
                  <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">groups</span>
                  <p className="text-sm text-farm-outline mt-2">No workers added yet.</p>
                </div>
              ) : (
                <div className="divide-y divide-farm-outline-variant/10">
                  {activeWorkers
                    .filter((w) => !query || w.name.toLowerCase().includes(query.toLowerCase()))
                    .map((w) => {
                      const row = byWorker.get(w.id);
                      return (
                        <div key={w.id} className="p-lg flex flex-col sm:flex-row sm:items-center gap-3 justify-between hover:bg-farm-surface-container-low/40 transition-colors">
                          <button onClick={() => { setSelectedId(w.id); setTab('people'); }}
                            className="flex items-center gap-3 min-w-0 text-left group">
                            <div className="w-10 h-10 rounded-full bg-farm-secondary-fixed text-farm-on-secondary-fixed-variant flex items-center justify-center text-xs font-bold shrink-0">
                              {w.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-farm-on-surface truncate group-hover:text-farm-primary">
                                {w.name}
                              </p>
                              <p className="text-xs text-farm-outline truncate">
                                {w.role} • {workerTypeLabels[w.worker_type]}
                                {w.daily_wage ? ` • ${formatINR(Number(w.daily_wage))}/day` : ''}
                              </p>
                            </div>
                          </button>

                          <div className="flex gap-1 shrink-0 flex-wrap">
                            {attendanceOptions.map((o) => {
                              const on = row?.status === o.id;
                              return (
                                <button key={o.id} onClick={() => mark(w, o.id)} disabled={!canEdit || isPending}
                                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all disabled:opacity-50 ${
                                    on ? o.chip + ' shadow-sm'
                                       : 'bg-white border border-farm-outline-variant/40 text-farm-on-surface-variant hover:border-farm-primary'
                                  }`}>
                                  {o.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Weekly trend */}
            <div className="col-span-12 lg:col-span-4 flex flex-col gap-lg">
              <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                <h3 className="text-lg font-bold text-farm-on-surface">Last 7 days</h3>
                <p className="text-[11px] text-farm-outline mb-lg">How many turned up each day</p>
                <div className="flex items-end justify-between gap-2 h-40">
                  {week.map((d) => {
                    const h = (d.present / weekMax) * 100;
                    const isToday = d.date === today;
                    return (
                      <div key={d.date} className="flex-1 flex flex-col items-center gap-2 group">
                        <span className="text-[10px] font-bold text-farm-outline">{d.present || ''}</span>
                        <div className="w-full flex-1 flex items-end">
                          <div className={`w-full rounded-t transition-all duration-500 ${
                              isToday ? 'bg-farm-primary' : 'bg-farm-primary/40'
                            }`}
                            style={{ height: `${Math.max(2, h)}%` }}
                            title={`${d.present} of ${d.total || activeWorkers.length} on ${d.date}`} />
                        </div>
                        <span className={`text-[10px] font-bold uppercase ${isToday ? 'text-farm-primary' : 'text-farm-outline'}`}>
                          {d.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                <h3 className="text-xs text-farm-outline uppercase tracking-wider mb-lg font-medium">
                  Not marked yet
                </h3>
                {activeWorkers.filter((w) => !byWorker.has(w.id)).length === 0 ? (
                  <div className="p-md rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-md">
                    <span className="material-symbols-outlined text-emerald-600 mt-0.5">check_circle</span>
                    <div>
                      <h4 className="text-xs font-bold text-emerald-900">Everyone is marked</h4>
                      <p className="text-[12px] text-emerald-800/70">Today&apos;s register is complete.</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {activeWorkers.filter((w) => !byWorker.has(w.id)).map((w) => (
                      <span key={w.id} className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900">
                        {w.name}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── Worker profile ── */}
      {tab === 'people' && (
        <div className="grid grid-cols-12 gap-lg">
          <div className="col-span-12 lg:col-span-4 bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
            <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex items-center justify-between">
              <h3 className="text-base font-bold text-farm-on-surface">Everyone ({workers.length})</h3>
            </div>
            {visiblePeople.length === 0 ? (
              <p className="p-8 text-center text-sm text-farm-outline">No workers found.</p>
            ) : (
              <div className="divide-y divide-farm-outline-variant/10 max-h-[560px] overflow-y-auto">
                {visiblePeople.map((w) => {
                  const active = w.id === selected?.id;
                  return (
                    <button key={w.id} onClick={() => setSelectedId(w.id)}
                      className={`w-full text-left p-4 flex items-center gap-3 transition-colors ${
                        active ? 'bg-farm-primary/5 border-l-4 border-farm-primary' : 'hover:bg-farm-surface-container-low/50 border-l-4 border-transparent'
                      }`}>
                      <div className="w-9 h-9 rounded-full bg-farm-secondary-fixed text-farm-on-secondary-fixed-variant flex items-center justify-center text-xs font-bold shrink-0">
                        {w.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-farm-on-surface truncate">{w.name}</p>
                        <p className="text-xs text-farm-outline truncate">{w.role}</p>
                      </div>
                      {!w.is_active && (
                        <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded bg-farm-surface-container text-farm-outline">
                          Left
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="col-span-12 lg:col-span-8">
            {selected && profile ? (
              <div className="space-y-lg">
                <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full bg-farm-primary text-white flex items-center justify-center text-xl font-bold shrink-0">
                        {selected.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-farm-on-surface">{selected.name}</h3>
                        <p className="text-sm text-farm-outline">
                          {selected.role} • {workerTypeLabels[selected.worker_type]}
                        </p>
                        {selected.phone && (
                          <a href={`tel:${selected.phone}`}
                            className="text-xs text-farm-primary font-bold hover:underline flex items-center gap-1 mt-1">
                            <span className="material-symbols-outlined text-[14px]">call</span>
                            {selected.phone}
                          </a>
                        )}
                      </div>
                    </div>
                    {canEdit && (
                      <Button variant="secondary" icon="edit"
                        onClick={() => setDraft({
                          id: selected.id, name: selected.name, role: selected.role,
                          workerType: selected.worker_type, phone: selected.phone ?? '',
                          dailyWage: selected.daily_wage != null ? String(selected.daily_wage) : '',
                          isActive: selected.is_active,
                        })}>
                        Edit
                      </Button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-lg">
                    {[
                      { label: 'Days present', value: String(profile.daysPresent), note: `${profile.halfDays} half` },
                      { label: 'Days absent', value: String(profile.absent), note: 'last 30 days' },
                      { label: 'Turn-up rate', value: profile.rate != null ? `${profile.rate}%` : '—', note: 'when marked' },
                      { label: 'Earned', value: formatINR(profile.earned, true), note: 'last 30 days' },
                    ].map((s) => (
                      <div key={s.label} className="p-3 bg-farm-surface-container rounded-lg">
                        <p className="text-[10px] text-farm-outline uppercase font-bold">{s.label}</p>
                        <p className="text-lg font-bold text-farm-on-surface">{s.value}</p>
                        <p className="text-[10px] text-farm-outline">{s.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg">
                  <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                    <h4 className="text-sm font-bold text-farm-on-surface uppercase tracking-wider mb-lg">
                      Work in charge of
                    </h4>
                    {profile.jobs.length === 0 ? (
                      <p className="text-sm text-farm-outline py-4">No work assigned yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {profile.jobs.map((j) => (
                          <div key={j.id} className="flex items-start gap-3">
                            <span className={`material-symbols-outlined text-[20px] mt-0.5 ${
                              j.status === 'completed' ? 'text-emerald-600' : 'text-farm-primary'
                            }`}>
                              {j.status === 'completed' ? 'check_circle' : 'radio_button_unchecked'}
                            </span>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{j.title}</p>
                              <p className="text-xs text-farm-outline">
                                {activityTypeLabels[j.activity_type]}
                                {j.field && ` • ${j.field.name}`}
                                {j.planned_for && ` • ${formatDate(j.planned_for)}`}
                              </p>
                            </div>
                          </div>
                        ))}
                        <p className="text-[11px] text-farm-outline pt-2 border-t border-farm-outline-variant/20">
                          {profile.openJobs} open · {profile.doneJobs} finished
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-lg">
                    <h4 className="text-sm font-bold text-farm-on-surface uppercase tracking-wider mb-lg">
                      Attendance &amp; pay
                    </h4>
                    {profile.rows.length === 0 ? (
                      <p className="text-sm text-farm-outline py-4">Nothing recorded yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {profile.rows.map((r) => {
                          const m = statusMeta(r.status);
                          return (
                            <div key={r.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-farm-outline-variant/10 last:border-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2 h-2 rounded-full shrink-0 ${m.dot}`} />
                                <span className="text-xs font-mono text-farm-outline">{formatDate(r.work_date)}</span>
                                <span className="text-xs font-semibold text-farm-on-surface">{m.label}</span>
                              </div>
                              <span className="text-xs font-mono font-bold text-farm-on-surface shrink-0">
                                {r.wage_paid ? formatINR(Number(r.wage_paid)) : '—'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-farm-outline-variant/30 p-12 text-center">
                <span className="material-symbols-outlined text-[40px] text-farm-outline-variant">person</span>
                <p className="text-sm text-farm-outline mt-2">Pick a worker to see their record.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Wages ── */}
      {tab === 'wages' && (
        <div className="bg-white rounded-xl border border-farm-outline-variant/30 overflow-hidden">
          <div className="px-lg py-md border-b border-farm-outline-variant/20 bg-farm-surface-container-low/30 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-farm-on-surface">Wages, last 30 days</h3>
              <p className="text-[11px] text-farm-outline">Worked out from attendance and each worker&apos;s daily rate</p>
            </div>
            <span className="text-sm font-mono font-bold text-farm-on-surface">{formatINR(wagesMonth)}</span>
          </div>

          {workers.length === 0 ? (
            <p className="p-12 text-center text-sm text-farm-outline">No workers yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
                    <th className="p-4">Worker</th>
                    <th className="p-4">Type</th>
                    <th className="p-4 text-right">Daily rate</th>
                    <th className="p-4 text-right">Full days</th>
                    <th className="p-4 text-right">Half days</th>
                    <th className="p-4 text-right">Absent</th>
                    <th className="p-4 text-right">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-farm-outline-variant/10">
                  {visiblePeople.map((w) => {
                    const rows = history.filter((a) => a.worker_id === w.id);
                    const full = rows.filter((a) => a.status === 'present').length;
                    const half = rows.filter((a) => a.status === 'half_day').length;
                    const absent = rows.filter((a) => a.status === 'absent').length;
                    const paid = rows.reduce((s, a) => s + Number(a.wage_paid ?? 0), 0);
                    return (
                      <tr key={w.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                        <td className="p-4">
                          <button onClick={() => { setSelectedId(w.id); setTab('people'); }}
                            className="text-sm font-bold text-farm-on-surface hover:text-farm-primary">
                            {w.name}
                          </button>
                          <p className="text-xs text-farm-outline">{w.role}</p>
                        </td>
                        <td className="p-4 text-xs font-medium">{workerTypeLabels[w.worker_type]}</td>
                        <td className="p-4 text-xs font-mono text-right">
                          {w.daily_wage ? formatINR(Number(w.daily_wage)) : '—'}
                        </td>
                        <td className="p-4 text-xs font-mono text-right">{full}</td>
                        <td className="p-4 text-xs font-mono text-right">{half}</td>
                        <td className="p-4 text-xs font-mono text-right">{absent}</td>
                        <td className="p-4 text-sm font-mono font-bold text-right">{formatINR(paid)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-farm-surface-container-low border-t border-farm-outline-variant/20">
                    <td className="p-4 text-sm font-bold" colSpan={6}>Total</td>
                    <td className="p-4 text-sm font-mono font-bold text-right">{formatINR(wagesMonth)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Add / edit worker */}
      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit worker' : 'Add worker'}>
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Name" required>
              <Input required value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Bheekam" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="What they do">
                <Input value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })} placeholder="Supervisor" />
              </Field>
              <Field label="Type">
                <Select value={draft.workerType}
                  onChange={(e) => setDraft({ ...draft, workerType: e.target.value as WorkerType })}>
                  {(Object.keys(workerTypeLabels) as WorkerType[]).map((t) => (
                    <option key={t} value={t}>{workerTypeLabels[t]}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone">
                <Input type="tel" value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="98765 43210" />
              </Field>
              <Field label="Daily wage" hint="Used to work out pay.">
                <Input type="number" min="0" step="1" value={draft.dailyWage}
                  onChange={(e) => setDraft({ ...draft, dailyWage: e.target.value })} placeholder="400" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="w-4 h-4 accent-farm-primary" />
              Still working here
            </label>
            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function TabBar<T extends string>({
  tabs, active, onChange,
}: {
  tabs: { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="inline-flex items-center bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm">
      {tabs.map((t) => (
        <button key={t.id} onClick={() => onChange(t.id)}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
            active === t.id
              ? 'bg-white shadow-sm text-farm-primary'
              : 'text-farm-on-surface-variant hover:text-farm-on-surface hover:bg-farm-surface-container-high/50'
          }`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
