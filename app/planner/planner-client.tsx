'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';
import { HindiDictation } from '@/app/ask/hindi-dictation';

import { useMemo, useState } from 'react';
import {
  completeActivityAction, deleteActivityAction, saveActivityAction,
  setActivityStatusAction,
} from '@/lib/actions';
import { activityTypeLabels, expenseCategories } from '@/lib/constants';
import { farmDate } from '@/lib/farm-date';
import type {
  ActivityStatus, ActivityType, ActivityWithRefs, FieldWithCrop,
  InventoryItemWithBalance, PriorityLevel, Resource, Worker,
} from '@/lib/types';
import { Button, Field, Input, Modal, Select, Textarea, Toast, useAction, useToast } from '@/components/kit';

type ViewMode = 'calendar' | 'timeline' | 'kanban' | 'list';

/*
  The board treats a planned job with no date as backlog and one with a date
  as scheduled. The database only stores 'planned' for both, so the split
  lives here rather than as a fifth enum value nobody would maintain.
*/
type BoardStatus = 'backlog' | 'scheduled' | 'in_progress' | 'completed';

const typeBadge: Record<ActivityType, { bg: string; border: string; icon: string }> = {
  cultivation:   { bg: 'bg-farm-primary-container text-white',                        border: 'border-farm-primary',  icon: 'agriculture' },
  sowing:        { bg: 'bg-farm-primary-container text-white',                        border: 'border-farm-primary',  icon: 'grain' },
  spraying:      { bg: 'bg-amber-500/20 text-amber-900',                              border: 'border-amber-500',     icon: 'sprinkler' },
  irrigation:    { bg: 'bg-farm-tertiary-container/20 text-farm-on-tertiary-container', border: 'border-farm-tertiary', icon: 'water_drop' },
  harvesting:    { bg: 'bg-farm-primary-container text-white',                        border: 'border-farm-primary',  icon: 'compost' },
  fertilizing:   { bg: 'bg-amber-500/20 text-amber-900',                              border: 'border-amber-500',     icon: 'science' },
  weeding:       { bg: 'bg-emerald-500/20 text-emerald-900',                          border: 'border-emerald-500',   icon: 'yard' },
  repair:        { bg: 'bg-farm-error-container/20 text-farm-on-error-container',     border: 'border-farm-error',    icon: 'build' },
  diesel_refill: { bg: 'bg-farm-error-container/20 text-farm-on-error-container',     border: 'border-farm-error',    icon: 'local_gas_station' },
  transport:     { bg: 'bg-slate-500/15 text-slate-800',                              border: 'border-slate-400',     icon: 'local_shipping' },
  other:         { bg: 'bg-slate-500/15 text-slate-800',                              border: 'border-slate-400',     icon: 'task' },
};

/** View-facing shape. Keeps the original components readable. */
type Op = {
  id: string;
  title: string;
  type: ActivityType;
  status: ActivityStatus;
  board: BoardStatus;
  date: string | null;
  day: number | null;
  month: number | null;
  year: number | null;
  startTime: string;
  endTime: string;
  startHour: number;
  durationHours: number;
  fieldName: string;
  resourceIds: string[];
  resourceNames: string;
  operatorName: string;
  isCritical: boolean;
  raw: ActivityWithRefs;
};

function hourOf(t: string | null, fallback: number) {
  if (!t) return fallback;
  const h = parseInt(t.slice(0, 2), 10);
  return Number.isFinite(h) ? h : fallback;
}

function toOp(a: ActivityWithRefs): Op {
  const startHour = hourOf(a.start_time, 8);
  const endHour = hourOf(a.end_time, startHour + 1);
  const d = a.planned_for ? new Date(a.planned_for + 'T00:00:00') : null;

  const board: BoardStatus =
    a.status === 'completed' ? 'completed'
    : a.status === 'in_progress' ? 'in_progress'
    : a.planned_for ? 'scheduled'
    : 'backlog';

  return {
    id: a.id,
    title: a.title,
    type: a.activity_type,
    status: a.status,
    board,
    date: a.planned_for,
    day: d ? d.getDate() : null,
    month: d ? d.getMonth() : null,
    year: d ? d.getFullYear() : null,
    startTime: a.start_time?.slice(0, 5) ?? '--:--',
    endTime: a.end_time?.slice(0, 5) ?? '--:--',
    startHour,
    durationHours: Math.max(1, endHour - startHour),
    fieldName: a.field?.name ?? 'No field',
    resourceIds: a.resources.map((r) => r.id),
    resourceNames: a.resources.map((r) => r.name).join(', ') || 'No machine',
    operatorName: a.supervisor?.name ?? 'Unassigned',
    isCritical: a.priority === 'critical',
    raw: a,
  };
}

type Draft = {
  id?: string;
  requestId?: string;
  title: string;
  activityType: ActivityType;
  fieldId: string;
  supervisorWorkerId: string;
  resourceIds: string[];
  plannedFor: string;
  startTime: string;
  endTime: string;
  priority: PriorityLevel;
  notes: string;
};

function emptyDraft(date?: string): Draft {
  return {
    requestId: crypto.randomUUID(),
    title: '',
    activityType: 'cultivation',
    fieldId: '',
    supervisorWorkerId: '',
    resourceIds: [],
    plannedFor: date ?? farmDate(),
    startTime: '08:00',
    endTime: '17:00',
    priority: 'normal',
    notes: '',
  };
}

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function PlannerClient({
  activities, fields, workers, items, resources, dictation, canEdit, canDelete,
}: {
  activities: ActivityWithRefs[];
  fields: FieldWithCrop[];
  workers: Worker[];
  items: InventoryItemWithBalance[];
  resources: Resource[];
  dictation: boolean;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [view, setView] = useState<ViewMode>('calendar');
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState(() => {
    const n = new Date();
    return new Date(n.getFullYear(), n.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => iso(new Date()));

  const [draft, setDraft] = useState<Draft | null>(null);
  const [finishing, setFinishing] = useState<Op | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Op | null>(null);

  const [usedItemId, setUsedItemId] = useState('');
  const [usedQty, setUsedQty] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Labour');

  const ops = useMemo(() => activities.map(toOp), [activities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return ops;
    return ops.filter((o) =>
      [o.title, o.fieldName, o.resourceNames, o.operatorName, activityTypeLabels[o.type]]
        .some((s) => s.toLowerCase().includes(q))
    );
  }, [ops, search]);

  function openCreate(date?: string) {
    if (!canEdit) return;
    setDraft(emptyDraft(date));
  }

  function openEdit(op: Op) {
    if (!canEdit) return;
    setDraft({
      id: op.id,
      title: op.title,
      activityType: op.type,
      fieldId: op.raw.field_id ?? '',
      supervisorWorkerId: op.raw.supervisor_worker_id ?? '',
      resourceIds: op.resourceIds,
      plannedFor: op.date ?? '',
      startTime: op.raw.start_time?.slice(0, 5) ?? '',
      endTime: op.raw.end_time?.slice(0, 5) ?? '',
      priority: op.raw.priority,
      notes: op.raw.notes ?? '',
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft || isPending) return;
    run(
      () => saveActivityAction({
        expectedOrganization,
        id: draft.id,
        requestId: draft.requestId,
        title: draft.title,
        activityType: draft.activityType,
        fieldId: draft.fieldId || null,
        supervisorWorkerId: draft.supervisorWorkerId || null,
        resourceIds: draft.resourceIds,
        plannedFor: draft.plannedFor || null,
        startTime: draft.startTime || null,
        endTime: draft.endTime || null,
        priority: draft.priority,
        notes: draft.notes,
      }),
      {
        onSuccess: () => { success(draft.id ? 'Work updated.' : 'Work added.'); setDraft(null); },
        onError: error,
      }
    );
  }

  function handleBoardMove(op: Op, next: BoardStatus) {
    if (!canEdit || isPending || op.status === 'completed' || next === op.board) return;
    if (next === 'completed') {
      setUsedItemId('');
      setUsedQty('');
      setExpenseAmount('');
      setExpenseCategory('Labour');
      setFinishing(op);
      return;
    }

    const status = next === 'in_progress' ? 'in_progress' : 'planned';
    run(() => setActivityStatusAction(op.id, status), {
      onSuccess: () => success('Status updated.'),
      onError: error,
    });
  }

  function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    if (!finishing || isPending) return;
    const consumed = usedItemId && Number(usedQty) > 0
      ? [{ item_id: usedItemId, quantity: Number(usedQty) }] : [];

    run(
      () => completeActivityAction({
        activityId: finishing.id,
        consumed,
        expenseAmount: expenseAmount ? Number(expenseAmount) : null,
        expenseCategory: expenseAmount ? expenseCategory : null,
      }),
      {
        onSuccess: () => {
          success('Work marked as done.');
          setFinishing(null);
        },
        onError: error,
      }
    );
  }

  return (
    <div className="p-4 sm:p-8 min-w-0 flex-1 min-h-[calc(100dvh-64px)] flex flex-col gap-6 relative">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      {/* Header & view switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <nav className="flex items-center gap-1.5 text-farm-outline text-xs uppercase tracking-widest mb-1">
            <span>Operations</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
            <span className="text-farm-primary font-bold">Daily Planner</span>
          </nav>
          <h2 className="font-bold text-farm-on-surface tracking-tight" style={{ fontSize: '32px', lineHeight: '40px' }}>
            Daily Planner
          </h2>
          <p className="text-farm-on-surface-variant text-sm mt-1">
            Plan and track every job on the farm.
          </p>
        </div>

        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative min-w-0">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-farm-outline">search</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search jobs, fields, machines…"
              className="w-full sm:w-56 bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 pl-9 pr-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm"
            />
          </div>
          <div className="grid grid-cols-4 sm:inline-grid items-center bg-farm-surface-container-low p-1 rounded-xl border border-farm-outline-variant/40 shadow-sm">
            {(['calendar', 'timeline', 'kanban', 'list'] as ViewMode[]).map((m) => (
              <button
                key={m}
                onClick={() => setView(m)}
                aria-pressed={view === m}
                className={`min-h-11 px-1 sm:px-4 text-xs font-bold rounded-lg capitalize transition-all ${
                  view === m
                    ? 'bg-white shadow-sm text-farm-primary'
                    : 'text-farm-on-surface-variant hover:text-farm-on-surface hover:bg-farm-surface-container-high/50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === 'calendar' && (
        <CalendarView
          ops={filtered}
          cursor={cursor}
          setCursor={setCursor}
          selectedDate={selectedDate}
          setSelectedDate={setSelectedDate}
          onDayClick={(d) => openCreate(d)}
          canEdit={canEdit}
        />
      )}

      {view === 'timeline' && (
        <TimelineView
          ops={filtered}
          resources={resources}
          date={selectedDate}
          setDate={setSelectedDate}
        />
      )}

      {view === 'kanban' && (
        <KanbanView ops={filtered} onMove={handleBoardMove} onEdit={openEdit} canEdit={canEdit} />
      )}

      {view === 'list' && (
        <ListView
          ops={filtered}
          onMove={handleBoardMove}
          onEdit={openEdit}
          onDelete={setConfirmDelete}
          onCreate={() => openCreate()}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}

      {/* Create / edit */}
      <Modal
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit work' : 'Add work'}
      >
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="What is the work" required>
              <Input
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Spray soybean in Tala"
              />
            </Field>
            {dictation && <HindiDictation disabled={isPending} onDraft={title => {
              setDraft(current => current ? { ...current, title: title.slice(0, 160) } : current);
            }} />}

            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Select
                  value={draft.activityType}
                  onChange={(e) => setDraft({ ...draft, activityType: e.target.value as ActivityType })}
                >
                  {(Object.keys(activityTypeLabels) as ActivityType[]).map((t) => (
                    <option key={t} value={t}>{activityTypeLabels[t]}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Field">
                <Select
                  value={draft.fieldId}
                  onChange={(e) => setDraft({ ...draft, fieldId: e.target.value })}
                >
                  <option value="">No field</option>
                  {fields.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </Select>
              </Field>
            </div>

            <Field label="Machines used" hint="Pick as many as needed.">
              <div className="flex flex-wrap gap-2">
                {resources.length === 0 && (
                  <p className="text-xs text-farm-outline">No machines added yet.</p>
                )}
                {resources.map((r) => {
                  const on = draft.resourceIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setDraft({
                        ...draft,
                        resourceIds: on
                          ? draft.resourceIds.filter((x) => x !== r.id)
                          : [...draft.resourceIds, r.id],
                      })}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        on
                          ? 'bg-farm-primary text-white border-farm-primary'
                          : 'bg-white text-farm-on-surface-variant border-farm-outline-variant/40 hover:border-farm-primary'
                      }`}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Who is in charge">
                <Select
                  value={draft.supervisorWorkerId}
                  onChange={(e) => setDraft({ ...draft, supervisorWorkerId: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </Select>
              </Field>
              <Field label="Priority">
                <Select
                  value={draft.priority}
                  onChange={(e) => setDraft({ ...draft, priority: e.target.value as PriorityLevel })}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Date">
                <Input
                  type="date"
                  value={draft.plannedFor}
                  onChange={(e) => setDraft({ ...draft, plannedFor: e.target.value })}
                />
              </Field>
              <Field label="Start">
                <Input
                  type="time"
                  value={draft.startTime}
                  onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                />
              </Field>
              <Field label="End">
                <Input
                  type="time"
                  value={draft.endTime}
                  onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                />
              </Field>
            </div>

            <Field label="Notes">
              <Textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              />
            </Field>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Save</Button>
              <Button type="button" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Finish work */}
      <Modal open={!!finishing} onClose={() => setFinishing(null)} title="Finish this work">
        {finishing && (
          <form onSubmit={handleFinish} className="space-y-4">
            <p className="text-sm text-farm-on-surface-variant">
              <span className="font-bold text-farm-on-surface">{finishing.title}</span>
              {' — '}{finishing.fieldName}
            </p>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Stock used" hint="Leave empty if none.">
                <Select value={usedItemId} onChange={(e) => setUsedItemId(e.target.value)}>
                  <option value="">Nothing used</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} ({i.quantity} {i.unit} left)
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="How much">
                <Input
                  type="number" min="0.01" step="0.01" value={usedQty}
                  onChange={(e) => setUsedQty(e.target.value)}
                  disabled={!usedItemId}
                  required={!!usedItemId}
                  placeholder="0"
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Money spent" hint="Leave empty if none.">
                <Input
                  type="number" min="0" step="0.01" value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="0"
                />
              </Field>
              <Field label="Spent on">
                <Select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                  disabled={!expenseAmount}
                >
                  {expenseCategories.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </Field>
            </div>

            <p className="text-xs text-farm-outline bg-farm-surface-container-low rounded-lg p-3">
              Marking this done will reduce your stock and add the expense against
              this field and season, all in one step.
            </p>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending}>Mark as done</Button>
              <Button type="button" variant="ghost" onClick={() => setFinishing(null)}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete */}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete this work?">
        {confirmDelete && (
          <div className="space-y-4">
            <p className="text-sm text-farm-on-surface-variant">
              <span className="font-bold text-farm-on-surface">{confirmDelete.title}</span> will be
              removed. Stock and expenses already recorded against it stay.
            </p>
            <div className="flex gap-2">
              <Button
                variant="danger"
                loading={isPending}
                onClick={() =>
                  run(() => deleteActivityAction(confirmDelete.id), {
                    onSuccess: () => { success('Deleted.'); setConfirmDelete(null); },
                    onError: error,
                  })
                }
              >
                Delete
              </Button>
              <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ==========================================================================
   Calendar
   ========================================================================== */
function CalendarView({
  ops, cursor, setCursor, selectedDate, setSelectedDate, onDayClick, canEdit,
}: {
  ops: Op[];
  cursor: Date;
  setCursor: (d: Date) => void;
  selectedDate: string;
  setSelectedDate: (d: string) => void;
  onDayClick: (date: string) => void;
  canEdit: boolean;
}) {
  const daysHeader = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  const todayIso = iso(new Date());

  const monthName = cursor.toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  const legend = [
    { label: 'Sowing / Harvest', cls: 'bg-farm-primary-container' },
    { label: 'Irrigation', cls: 'bg-farm-tertiary-container' },
    { label: 'Spray / Fertiliser', cls: 'bg-amber-500' },
    { label: 'Repair / Diesel', cls: 'bg-farm-error' },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <h3 className="text-2xl font-bold text-farm-on-surface tracking-tight">{monthName}</h3>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              aria-label="Previous month"
              className="p-1.5 hover:bg-white rounded-lg border border-farm-outline-variant/40 transition-colors shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">chevron_left</span>
            </button>
            <button
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              aria-label="Next month"
              className="p-1.5 hover:bg-white rounded-lg border border-farm-outline-variant/40 transition-colors shadow-sm"
            >
              <span className="material-symbols-outlined text-[20px]">chevron_right</span>
            </button>
          </div>
          <button
            onClick={() => {
              const n = new Date();
              setCursor(new Date(n.getFullYear(), n.getMonth(), 1));
              setSelectedDate(iso(n));
            }}
            className="px-3 py-1.5 border border-farm-outline-variant/40 rounded-lg text-xs font-semibold hover:bg-white transition-colors bg-farm-surface"
          >
            Today
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-3 py-1.5 bg-white border border-farm-outline-variant/30 rounded-xl shadow-sm">
          {legend.map((l) => (
            <div key={l.label} className="flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-full ${l.cls}`} />
              <span className="text-xs font-medium text-farm-on-surface-variant">{l.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex flex-col min-h-[350px] sm:min-h-[680px]">
        <div className="grid grid-cols-7 border-b border-farm-outline-variant/20 bg-farm-surface-container-low/50">
          {daysHeader.map((d) => (
            <div key={d} className="py-2.5 text-center text-xs font-bold text-farm-on-surface-variant uppercase tracking-wider border-r last:border-r-0 border-farm-outline-variant/20">
              {d}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 flex-1 auto-rows-fr">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`pad-${i}`} className="p-1 sm:p-3 border-r border-b border-farm-outline-variant/10 bg-farm-surface-bright/50 text-farm-outline-variant/40 select-none">
              <span className="text-xs font-mono">{daysInPrev - firstWeekday + i + 1}</span>
            </div>
          ))}

          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
            const dayOps = ops.filter((o) => o.date === dateStr);
            const isToday = dateStr === todayIso;
            const isSelected = dateStr === selectedDate;

            return (
              <div
                key={dayNum}
                onClick={() => { setSelectedDate(dateStr); if (canEdit) onDayClick(dateStr); }}
                className={`min-w-0 overflow-hidden p-1 sm:p-2.5 border-r border-b border-farm-outline-variant/20 relative transition-all group hover:bg-farm-surface-container-low/40 ${
                  canEdit ? 'cursor-pointer' : ''
                } ${isSelected ? 'bg-farm-primary/5 ring-1 ring-inset ring-farm-primary/30' : isToday ? 'bg-farm-surface-container-high/20' : ''}`}
              >
                <div className="flex justify-between items-center mb-1">
                  <span className={`text-xs font-mono font-bold ${
                    isToday
                      ? 'text-farm-primary ring-2 ring-farm-primary-container px-1.5 py-0.5 rounded bg-white shadow-sm'
                      : 'text-farm-on-surface'
                  }`}>
                    {dayNum}
                  </span>
                  {dayOps.some((o) => o.isCritical) && (
                    <span className="w-2 h-2 rounded-full bg-farm-error animate-pulse" title="Critical" />
                  )}
                </div>

                {dayOps.length > 0 && (
                  <span className="mt-1 block text-[10px] font-bold text-farm-primary sm:hidden" aria-label={`${dayOps.length} jobs`}>
                    {dayOps.length}
                  </span>
                )}
                <div className="hidden space-y-1 mt-1 sm:block">
                  {dayOps.slice(0, 4).map((op) => {
                    const badge = typeBadge[op.type];
                    return (
                      <div
                        key={op.id}
                        className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1.5 truncate ${badge.bg} ${badge.border} ${
                          op.status === 'completed' ? 'opacity-50 line-through' : ''
                        }`}
                        title={`${op.title} (${op.startTime} - ${op.endTime})`}
                      >
                        <span className="material-symbols-outlined text-[12px] shrink-0">{badge.icon}</span>
                        <span className="truncate">{op.title}</span>
                      </div>
                    );
                  })}
                  {dayOps.length > 4 && (
                    <p className="text-[10px] font-bold text-farm-outline pl-1">
                      +{dayOps.length - 4} more
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Timeline (per machine, for one day)
   ========================================================================== */
function TimelineView({
  ops, resources, date, setDate,
}: {
  ops: Op[];
  resources: Resource[];
  date: string;
  setDate: (d: string) => void;
}) {
  const timeSlots = Array.from({ length: 17 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);
  const dayOps = ops.filter((o) => o.date === date);

  const busyIds = new Set(dayOps.flatMap((o) => o.resourceIds));
  const critical = dayOps.filter((o) => o.isCritical && o.status !== 'completed').length;
  const lastHour = dayOps.reduce((m, o) => Math.max(m, o.startHour + o.durationHours), 0);
  const unassigned = dayOps.filter((o) => o.resourceIds.length === 0);

  const stats = [
    { label: 'Jobs today', value: String(dayOps.length), note: `${dayOps.filter((o) => o.status === 'completed').length} done`, tone: 'text-farm-on-surface' },
    { label: 'Machines busy', value: `${busyIds.size}/${resources.length}`, note: `${resources.length - busyIds.size} free`, tone: 'text-farm-on-surface' },
    { label: 'Critical jobs', value: String(critical).padStart(2, '0'), note: critical ? 'Needs attention' : 'All clear', tone: critical ? 'text-farm-error' : 'text-farm-on-surface' },
    { label: 'Last job ends', value: lastHour ? `${String(lastHour).padStart(2, '0')}:00` : '—', note: dayOps.length ? 'Planned' : 'Nothing planned', tone: 'text-farm-tertiary' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <label className="text-xs font-bold text-farm-outline uppercase tracking-wider">Showing</label>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="bg-white border border-farm-outline-variant/40 rounded-lg text-sm py-1.5 px-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm font-mono"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-white border border-farm-outline-variant/30 p-4 rounded-xl shadow-sm">
            <p className="text-xs text-farm-outline uppercase tracking-wider font-semibold">{s.label}</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className={`text-2xl font-bold ${s.tone}`}>{s.value}</span>
              <span className="text-xs text-farm-outline font-medium">{s.note}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-farm-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex">
        <div className="w-24 sm:w-48 xl:w-64 border-r border-farm-outline-variant/30 shrink-0 bg-white">
          <div className="h-12 border-b border-farm-outline-variant/30 flex items-center px-4 bg-farm-surface-container-low font-bold text-xs text-farm-outline uppercase tracking-wider">
            Machines
          </div>
          <div className="divide-y divide-farm-outline-variant/10">
            {resources.map((r) => (
              <div key={r.id} className="h-20 flex items-center px-2 sm:px-4 hover:bg-farm-surface-container-low/30 transition-colors">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="hidden sm:flex w-9 h-9 rounded-lg bg-farm-primary/10 text-farm-primary items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]">
                      {r.category === 'tractor' ? 'agriculture'
                        : r.category === 'irrigation' ? 'water_drop'
                        : r.category === 'sprayer' ? 'sprinkler'
                        : r.category === 'vehicle' ? 'local_shipping' : 'handyman'}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-farm-on-surface truncate">{r.name}</p>
                    <p className="text-xs text-farm-outline capitalize">{r.category}</p>
                  </div>
                </div>
              </div>
            ))}
            {resources.length === 0 && (
              <div className="h-20 flex items-center px-4 text-xs text-farm-outline">
                No machines added yet.
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto relative bg-farm-surface/40">
          <div className="h-12 border-b border-farm-outline-variant/30 flex items-center bg-farm-surface-container-low" style={{ minWidth: '1700px' }}>
            {timeSlots.map((slot) => (
              <div key={slot} className="w-[100px] text-center border-r border-farm-outline-variant/20 text-xs font-bold text-farm-outline font-mono">
                {slot}
              </div>
            ))}
          </div>

          <div style={{ minWidth: '1700px' }} className="divide-y divide-farm-outline-variant/10">
            {resources.map((r) => {
              const bars = dayOps.filter((o) => o.resourceIds.includes(r.id));
              return (
                <div key={r.id} className="h-20 relative flex items-center">
                  <div className="absolute inset-0 flex pointer-events-none">
                    {timeSlots.map((slot) => (
                      <div key={slot} className="w-[100px] border-r border-farm-outline-variant/10 h-full" />
                    ))}
                  </div>

                  {bars.map((op) => {
                    const badge = typeBadge[op.type];
                    return (
                      <div
                        key={op.id}
                        style={{
                          left: `${Math.max(0, (op.startHour - 6) * 100)}px`,
                          width: `${op.durationHours * 100}px`,
                        }}
                        className={`absolute h-12 rounded-xl p-3 shadow-md flex items-center justify-between border ${badge.bg} ${badge.border} transition-all hover:scale-[1.01] hover:z-20`}
                        title={`${op.title} · ${op.fieldName}`}
                      >
                        <div className="flex items-center gap-2 truncate">
                          <span className="material-symbols-outlined text-[16px]">{badge.icon}</span>
                          <span className="text-xs font-bold truncate">{op.title}</span>
                        </div>
                        <span className="text-[10px] font-mono font-semibold shrink-0 opacity-80">
                          {op.startTime} - {op.endTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {unassigned.length > 0 && (
        <div className="bg-white border border-farm-outline-variant/30 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-3">
            Jobs with no machine assigned ({unassigned.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {unassigned.map((o) => (
              <span key={o.id} className="px-3 py-1.5 rounded-lg bg-farm-surface-container-low text-xs font-semibold text-farm-on-surface-variant border border-farm-outline-variant/30">
                {o.title} · {o.fieldName}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ==========================================================================
   Kanban
   ========================================================================== */
const boardColumns: { status: BoardStatus; label: string; bg: string }[] = [
  { status: 'backlog',     label: 'No date yet',  bg: 'bg-amber-500/10 text-amber-700' },
  { status: 'scheduled',   label: 'Scheduled',    bg: 'bg-farm-tertiary-container/20 text-farm-tertiary' },
  { status: 'in_progress', label: 'Going on',     bg: 'bg-farm-primary-container/20 text-farm-primary' },
  { status: 'completed',   label: 'Done',         bg: 'bg-emerald-500/20 text-emerald-800' },
];

function KanbanView({
  ops, onMove, onEdit, canEdit,
}: {
  ops: Op[];
  onMove: (op: Op, next: BoardStatus) => void;
  onEdit: (op: Op) => void;
  canEdit: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {boardColumns.map((col) => {
        const colOps = ops.filter((o) => o.board === col.status);
        return (
          <div key={col.status} className="bg-white border border-farm-outline-variant/30 rounded-2xl p-4 shadow-sm flex flex-col space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-farm-outline-variant/20">
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${col.bg}`}>{col.label}</span>
              <span className="text-xs font-mono font-bold text-farm-outline">{colOps.length}</span>
            </div>

            <div className="space-y-3 flex-1">
              {colOps.map((op) => {
                const badge = typeBadge[op.type];
                return (
                  <div key={op.id} className="p-4 rounded-xl border border-farm-outline-variant/20 bg-white shadow-sm hover:shadow-md transition-all space-y-3">
                    <div className="flex justify-between items-start gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${badge.bg}`}>
                        {activityTypeLabels[op.type]}
                      </span>
                      <span className="text-[11px] font-mono text-farm-outline shrink-0">{op.startTime}</span>
                    </div>

                    <button
                      onClick={() => onEdit(op)}
                      disabled={!canEdit}
                      className="text-sm font-bold text-farm-on-surface text-left hover:text-farm-primary disabled:hover:text-farm-on-surface"
                    >
                      {op.title}
                    </button>

                    <div className="text-xs text-farm-on-surface-variant space-y-1">
                      <p className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[14px]">map</span>
                        {op.fieldName}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-[14px]">agriculture</span>
                        {op.resourceNames}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-farm-outline-variant/10 flex justify-between items-center gap-2 text-[11px]">
                      <span className="text-farm-outline font-medium truncate">{op.operatorName}</span>
                      <select
                        value={op.board}
                        disabled={!canEdit || op.status === 'completed'}
                        onChange={(e) => onMove(op, e.target.value as BoardStatus)}
                        className="bg-farm-surface text-[10px] font-bold rounded border border-farm-outline-variant/30 py-0.5 px-1 focus:ring-1 focus:ring-farm-primary outline-none disabled:opacity-50"
                      >
                        {boardColumns.map((c) => (
                          <option key={c.status} value={c.status}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}

              {colOps.length === 0 && (
                <div className="py-8 text-center border-2 border-dashed border-farm-outline-variant/20 rounded-xl">
                  <p className="text-xs text-farm-outline font-medium">Nothing here</p>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ==========================================================================
   List
   ========================================================================== */
function ListView({
  ops, onMove, onEdit, onDelete, onCreate, canEdit, canDelete,
}: {
  ops: Op[];
  onMove: (op: Op, next: BoardStatus) => void;
  onEdit: (op: Op) => void;
  onDelete: (op: Op) => void;
  onCreate: () => void;
  canEdit: boolean;
  canDelete: boolean;
}) {
  return (
    <div className="bg-white rounded-2xl border border-farm-outline-variant/30 overflow-hidden shadow-sm">
      <div className="p-4 bg-farm-surface-container-low flex justify-between items-center border-b border-farm-outline-variant/20">
        <h3 className="text-sm font-bold text-farm-on-surface uppercase tracking-wider">
          All work ({ops.length})
        </h3>
        {canEdit && (
          <button
            onClick={onCreate}
            className="px-3 py-1.5 bg-farm-primary text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm hover:brightness-110"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            Add work
          </button>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-farm-surface/60 border-b border-farm-outline-variant/20 text-xs font-bold text-farm-outline uppercase tracking-wider">
              <th className="p-4">Work</th>
              <th className="p-4">Type</th>
              <th className="p-4">Status</th>
              <th className="p-4">Field</th>
              <th className="p-4">Machine</th>
              <th className="p-4">In charge</th>
              <th className="p-4">When</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-farm-outline-variant/10">
            {ops.map((op) => {
              const badge = typeBadge[op.type];
              return (
                <tr key={op.id} className="hover:bg-farm-surface-container-low/40 transition-colors">
                  <td className="p-4 text-sm font-bold text-farm-on-surface">{op.title}</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge.bg}`}>
                      {activityTypeLabels[op.type]}
                    </span>
                  </td>
                  <td className="p-4">
                    <select
                      value={op.board}
                      disabled={!canEdit || op.status === 'completed'}
                      onChange={(e) => onMove(op, e.target.value as BoardStatus)}
                      className="bg-farm-surface text-xs font-semibold rounded-lg border border-farm-outline-variant/30 py-1 px-2 focus:ring-1 focus:ring-farm-primary outline-none disabled:opacity-50"
                    >
                      {boardColumns.map((c) => (
                        <option key={c.status} value={c.status}>{c.label}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.fieldName}</td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.resourceNames}</td>
                  <td className="p-4 text-xs font-medium text-farm-on-surface">{op.operatorName}</td>
                  <td className="p-4 text-xs font-mono font-medium text-farm-outline">
                    {op.date ?? 'No date'}
                    {op.raw.start_time ? ` (${op.startTime} - ${op.endTime})` : ''}
                  </td>
                  <td className="p-4 text-right whitespace-nowrap">
                    {canEdit && (
                      <button
                        onClick={() => onEdit(op)}
                        className="p-1 hover:bg-farm-surface-container-high rounded text-farm-outline hover:text-farm-primary"
                        aria-label="Edit"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => onDelete(op)}
                        className="p-1 hover:bg-farm-surface-container-high rounded text-farm-outline hover:text-farm-error"
                        aria-label="Delete"
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}

            {ops.length === 0 && (
              <tr>
                <td colSpan={8} className="p-12 text-center">
                  <p className="text-sm text-farm-outline">No work yet.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
