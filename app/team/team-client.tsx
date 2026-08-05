'use client';

import { useMemo, useState } from 'react';
import { markAttendanceAction, saveWorkerAction } from '@/lib/actions';
import { formatINR, workerTypeLabels } from '@/lib/constants';
import type { Attendance, AttendanceStatus, Worker, WorkerType } from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Tabs, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'attendance' | 'people';

const attendanceOptions: { id: AttendanceStatus; label: string; tone: string }[] = [
  { id: 'present', label: 'Present', tone: 'bg-emerald-600' },
  { id: 'half_day', label: 'Half day', tone: 'bg-amber-500' },
  { id: 'absent', label: 'Absent', tone: 'bg-red-500' },
  { id: 'leave', label: 'Leave', tone: 'bg-blue-500' },
];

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
  name: '',
  role: 'Field Worker',
  workerType: 'permanent',
  phone: '',
  dailyWage: '',
  isActive: true,
};

export function TeamClient({
  workers,
  attendance,
  canEdit,
}: {
  workers: Worker[];
  attendance: Attendance[];
  canEdit: boolean;
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('attendance');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [query, setQuery] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const byWorker = useMemo(
    () => new Map(attendance.map((a) => [a.worker_id, a])),
    [attendance]
  );

  const activeWorkers = workers.filter((w) => w.is_active);
  const presentCount = attendance.filter(
    (a) => a.status === 'present' || a.status === 'half_day'
  ).length;

  const wagesToday = attendance.reduce((sum, a) => sum + Number(a.wage_paid ?? 0), 0);

  const visiblePeople = workers.filter(
    (w) =>
      !query ||
      w.name.toLowerCase().includes(query.toLowerCase()) ||
      w.role.toLowerCase().includes(query.toLowerCase())
  );

  function mark(worker: Worker, status: AttendanceStatus) {
    // Full day pays the full wage, half day pays half, absent/leave pay nothing.
    const wage = worker.daily_wage ?? 0;
    const wagePaid =
      status === 'present' ? wage : status === 'half_day' ? wage / 2 : 0;

    run(
      () =>
        markAttendanceAction({
          workerId: worker.id,
          date: today,
          status,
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
      () =>
        saveWorkerAction({
          id: draft.id,
          name: draft.name,
          role: draft.role,
          workerType: draft.workerType,
          phone: draft.phone,
          dailyWage: draft.dailyWage ? Number(draft.dailyWage) : null,
          isActive: draft.isActive,
        }),
      {
        onSuccess: () => {
          success(draft.id ? 'Worker updated.' : 'Worker added.');
          setDraft(null);
        },
        onError: error,
      }
    );
  }

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Your people"
        title="Workers"
        subtitle="Mark who came today. Wages add up automatically."
        actions={
          canEdit ? (
            <Button icon="person_add" onClick={() => setDraft({ ...emptyDraft })}>
              Add worker
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-xl">
        <StatCard label="On the books" value={activeWorkers.length} icon="groups" />
        <StatCard
          label="Here today"
          value={presentCount}
          icon="how_to_reg"
          tone={presentCount > 0 ? 'success' : 'default'}
        />
        <StatCard
          label="Not marked"
          value={activeWorkers.length - attendance.length}
          icon="pending"
          tone={activeWorkers.length - attendance.length > 0 ? 'warning' : 'default'}
        />
        <StatCard
          label="Wages today"
          value={formatINR(wagesToday, true)}
          icon="payments"
        />
      </div>

      <div className="mb-lg">
        <Tabs<Tab>
          tabs={[
            { id: 'attendance', label: "Today's attendance" },
            { id: 'people', label: 'All workers' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {workers.length === 0 ? (
        <EmptyState
          icon="groups"
          title="No workers added yet"
          description="Add the people who work on your farm — permanent staff and daily labour both. Then you can mark attendance each day."
          action={
            canEdit ? (
              <Button icon="person_add" onClick={() => setDraft({ ...emptyDraft })}>
                Add your first worker
              </Button>
            ) : undefined
          }
        />
      ) : tab === 'attendance' ? (
        <div className="space-y-2">
          {activeWorkers.length === 0 && (
            <EmptyState
              icon="person_off"
              title="Everyone is marked inactive"
              description="Switch a worker back to active from the All workers tab."
            />
          )}
          {activeWorkers.map((worker) => {
            const record = byWorker.get(worker.id);
            return (
              <div
                key={worker.id}
                className="bg-white rounded-xl border border-farm-outline-variant/30 p-4 flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-farm-primary/10 text-farm-primary flex items-center justify-center font-bold text-sm shrink-0">
                    {worker.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{worker.name}</p>
                    <p className="text-xs text-farm-outline truncate">
                      {worker.role}
                      {worker.daily_wage
                        ? ` • ${formatINR(Number(worker.daily_wage))}/day`
                        : ''}
                    </p>
                  </div>
                </div>

                {canEdit ? (
                  <div className="flex gap-1.5 flex-wrap">
                    {attendanceOptions.map((option) => {
                      const selected = record?.status === option.id;
                      return (
                        <button
                          key={option.id}
                          disabled={isPending}
                          onClick={() => mark(worker, option.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                            selected
                              ? `${option.tone} text-white shadow-sm`
                              : 'bg-farm-surface-container text-farm-on-surface-variant hover:bg-farm-surface-container-highest'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <Badge tone={record ? 'success' : 'neutral'}>
                    {record ? record.status.replace('_', ' ') : 'not marked'}
                  </Badge>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          <Input
            placeholder="Search by name or role…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="max-w-xs"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
            {visiblePeople.map((worker) => (
              <div
                key={worker.id}
                className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-lg space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold truncate">{worker.name}</h3>
                    <p className="text-xs text-farm-outline">{worker.role}</p>
                  </div>
                  <Badge tone={worker.is_active ? 'success' : 'neutral'}>
                    {worker.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <dl className="text-xs space-y-1">
                  <div className="flex justify-between">
                    <dt className="text-farm-outline">Type</dt>
                    <dd className="font-semibold">
                      {workerTypeLabels[worker.worker_type]}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-farm-outline">Daily wage</dt>
                    <dd className="font-semibold">
                      {worker.daily_wage ? formatINR(Number(worker.daily_wage)) : '—'}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-farm-outline">Phone</dt>
                    <dd className="font-semibold">{worker.phone || '—'}</dd>
                  </div>
                </dl>

                {canEdit && (
                  <Button
                    variant="secondary"
                    icon="edit"
                    className="w-full h-9 text-xs"
                    onClick={() =>
                      setDraft({
                        id: worker.id,
                        name: worker.name,
                        role: worker.role,
                        workerType: worker.worker_type,
                        phone: worker.phone ?? '',
                        dailyWage: worker.daily_wage ? String(worker.daily_wage) : '',
                        isActive: worker.is_active,
                      })
                    }
                  >
                    Edit
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={!!draft}
        title={draft?.id ? 'Edit worker' : 'Add worker'}
        onClose={() => setDraft(null)}
      >
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Name" required>
              <Input
                required
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Bheekam"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Work they do">
                <Input
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  placeholder="Tractor driver"
                />
              </Field>
              <Field label="Type">
                <Select
                  value={draft.workerType}
                  onChange={(e) =>
                    setDraft({ ...draft, workerType: e.target.value as WorkerType })
                  }
                >
                  {(Object.keys(workerTypeLabels) as WorkerType[]).map((t) => (
                    <option key={t} value={t}>
                      {workerTypeLabels[t]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Phone">
                <Input
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  placeholder="98765 43210"
                />
              </Field>
              <Field label="Daily wage" hint="Used to total wages.">
                <Input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={draft.dailyWage}
                  onChange={(e) => setDraft({ ...draft, dailyWage: e.target.value })}
                  placeholder="350"
                />
              </Field>
            </div>

            <label className="flex items-center gap-3 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="h-4 w-4 accent-farm-primary"
              />
              <span>
                <span className="font-semibold">Still working here</span>
                <span className="block text-xs text-farm-outline">
                  Uncheck to hide from the daily attendance list.
                </span>
              </span>
            </label>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                {draft.id ? 'Save changes' : 'Add worker'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
