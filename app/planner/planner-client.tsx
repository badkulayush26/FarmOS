'use client';

import { useMemo, useState } from 'react';
import {
  completeActivityAction, deleteActivityAction, saveActivityAction,
  setActivityStatusAction,
} from '@/lib/actions';
import {
  activityStatusLabels, activityTypeLabels, expenseCategories,
  formatDate, formatINR, formatNumber, priorityLabels,
} from '@/lib/constants';
import type {
  ActivityStatus, ActivityType, ActivityWithRefs, FieldWithCrop,
  InventoryItemWithBalance, PriorityLevel, Worker,
} from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Tabs, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

type Tab = 'today' | 'upcoming' | 'done';

const statusTone: Record<ActivityStatus, 'neutral' | 'info' | 'success' | 'danger'> = {
  planned: 'neutral',
  in_progress: 'info',
  completed: 'success',
  cancelled: 'danger',
};

const typeIcon: Record<ActivityType, string> = {
  cultivation: 'agriculture',
  sowing: 'grass',
  spraying: 'sanitizer',
  irrigation: 'water_drop',
  harvesting: 'compost',
  fertilizing: 'science',
  weeding: 'yard',
  repair: 'build',
  diesel_refill: 'local_gas_station',
  transport: 'local_shipping',
  other: 'task',
};

type Draft = {
  id?: string;
  title: string;
  activityType: ActivityType;
  fieldId: string;
  supervisorWorkerId: string;
  plannedFor: string;
  startTime: string;
  endTime: string;
  priority: PriorityLevel;
  notes: string;
};

function emptyDraft(): Draft {
  return {
    title: '',
    activityType: 'cultivation',
    fieldId: '',
    supervisorWorkerId: '',
    plannedFor: new Date().toISOString().slice(0, 10),
    startTime: '',
    endTime: '',
    priority: 'normal',
    notes: '',
  };
}

export function PlannerClient({
  activities,
  fields,
  workers,
  items,
  canEdit,
  canDelete,
}: {
  activities: ActivityWithRefs[];
  fields: FieldWithCrop[];
  workers: Worker[];
  items: InventoryItemWithBalance[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('today');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [finishing, setFinishing] = useState<ActivityWithRefs | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ActivityWithRefs | null>(null);

  // Finish form
  const [usedItemId, setUsedItemId] = useState('');
  const [usedQty, setUsedQty] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('Labour');

  const today = new Date().toISOString().slice(0, 10);

  const grouped = useMemo(() => {
    const open = activities.filter(
      (a) => a.status === 'planned' || a.status === 'in_progress'
    );
    return {
      today: open.filter((a) => !a.planned_for || a.planned_for <= today),
      upcoming: open.filter((a) => a.planned_for && a.planned_for > today),
      done: activities.filter(
        (a) => a.status === 'completed' || a.status === 'cancelled'
      ),
    };
  }, [activities, today]);

  const overdue = grouped.today.filter(
    (a) => a.planned_for && a.planned_for < today
  ).length;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;

    run(
      () =>
        saveActivityAction({
          id: draft.id,
          title: draft.title,
          activityType: draft.activityType,
          fieldId: draft.fieldId || null,
          supervisorWorkerId: draft.supervisorWorkerId || null,
          plannedFor: draft.plannedFor || null,
          startTime: draft.startTime || null,
          endTime: draft.endTime || null,
          priority: draft.priority,
          notes: draft.notes,
        }),
      {
        onSuccess: () => {
          success(draft.id ? 'Work updated.' : 'Work added.');
          setDraft(null);
        },
        onError: error,
      }
    );
  }

  function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    if (!finishing) return;

    const consumed =
      usedItemId && Number(usedQty) > 0
        ? [{ item_id: usedItemId, quantity: Number(usedQty) }]
        : [];

    run(
      () =>
        completeActivityAction({
          activityId: finishing.id,
          consumed,
          expenseAmount: expenseAmount ? Number(expenseAmount) : null,
          expenseCategory: expenseAmount ? expenseCategory : null,
        }),
      {
        onSuccess: () => {
          success('Done. Stock and expenses updated together.');
          setFinishing(null);
          setUsedItemId('');
          setUsedQty('');
          setExpenseAmount('');
        },
        onError: error,
      }
    );
  }

  const list = grouped[tab];

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Daily work"
        title="Operations"
        subtitle="What has to be done, who is doing it, and what it used"
        actions={
          canEdit ? (
            <Button icon="add" onClick={() => setDraft(emptyDraft())}>
              Add work
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-xl">
        <StatCard label="To do today" value={grouped.today.length} icon="today" />
        <StatCard
          label="Overdue"
          value={overdue}
          icon="schedule"
          tone={overdue > 0 ? 'danger' : 'default'}
        />
        <StatCard label="Coming up" value={grouped.upcoming.length} icon="event" />
        <StatCard
          label="Finished"
          value={grouped.done.length}
          icon="check_circle"
          tone="success"
        />
      </div>

      <div className="mb-lg">
        <Tabs<Tab>
          tabs={[
            { id: 'today', label: `Today (${grouped.today.length})` },
            { id: 'upcoming', label: `Coming up (${grouped.upcoming.length})` },
            { id: 'done', label: 'Finished' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {activities.length === 0 ? (
        <EmptyState
          icon="assignment"
          title="No work recorded yet"
          description="Add what needs doing — ploughing, sowing, spraying, irrigation. When you mark it finished, the seed or fertiliser used comes out of stock and the cost goes into Money automatically."
          action={
            canEdit ? (
              <Button icon="add" onClick={() => setDraft(emptyDraft())}>
                Add your first job
              </Button>
            ) : undefined
          }
        />
      ) : list.length === 0 ? (
        <EmptyState
          icon="check_circle"
          title={tab === 'today' ? 'Nothing pending today' : 'Nothing here'}
          description={
            tab === 'today'
              ? 'All caught up. Add work as it comes.'
              : 'Try another tab.'
          }
        />
      ) : (
        <div className="space-y-2">
          {list.map((activity) => {
            const isOverdue =
              activity.planned_for &&
              activity.planned_for < today &&
              activity.status !== 'completed';

            return (
              <div
                key={activity.id}
                className={`bg-white rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center gap-3 ${
                  isOverdue
                    ? 'border-red-200 bg-red-50/30'
                    : 'border-farm-outline-variant/30'
                }`}
              >
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className="material-symbols-outlined text-farm-primary shrink-0 mt-0.5">
                    {typeIcon[activity.activity_type]}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-bold text-sm">{activity.title}</p>
                      <Badge tone={statusTone[activity.status]}>
                        {activityStatusLabels[activity.status]}
                      </Badge>
                      {activity.priority !== 'normal' && (
                        <Badge
                          tone={
                            activity.priority === 'critical' || activity.priority === 'high'
                              ? 'danger'
                              : 'neutral'
                          }
                        >
                          {priorityLabels[activity.priority]}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-farm-outline mt-0.5">
                      {activityTypeLabels[activity.activity_type]}
                      {activity.field && ` • ${activity.field.name}`}
                      {activity.supervisor && ` • ${activity.supervisor.name}`}
                      {activity.planned_for && ` • ${formatDate(activity.planned_for)}`}
                      {isOverdue && (
                        <span className="text-red-600 font-bold"> • overdue</span>
                      )}
                    </p>
                    {activity.notes && (
                      <p className="text-xs text-farm-outline mt-1 line-clamp-1">
                        {activity.notes}
                      </p>
                    )}
                  </div>
                </div>

                {canEdit && activity.status !== 'completed' && (
                  <div className="flex gap-2 shrink-0 flex-wrap">
                    {activity.status === 'planned' && (
                      <Button
                        variant="secondary"
                        className="h-9 text-xs"
                        icon="play_arrow"
                        disabled={isPending}
                        onClick={() =>
                          run(() => setActivityStatusAction(activity.id, 'in_progress'), {
                            onSuccess: () => success('Started.'),
                            onError: error,
                          })
                        }
                      >
                        Start
                      </Button>
                    )}
                    <Button
                      className="h-9 text-xs"
                      icon="check"
                      onClick={() => setFinishing(activity)}
                    >
                      Finish
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-9 w-9 px-0"
                      aria-label="Edit"
                      onClick={() =>
                        setDraft({
                          id: activity.id,
                          title: activity.title,
                          activityType: activity.activity_type,
                          fieldId: activity.field_id ?? '',
                          supervisorWorkerId: activity.supervisor_worker_id ?? '',
                          plannedFor: activity.planned_for ?? '',
                          startTime: activity.start_time ?? '',
                          endTime: activity.end_time ?? '',
                          priority: activity.priority,
                          notes: activity.notes ?? '',
                        })
                      }
                    >
                      <span className="material-symbols-outlined text-[18px]">edit</span>
                    </Button>
                    {canDelete && (
                      <Button
                        variant="ghost"
                        className="h-9 w-9 px-0 text-red-600"
                        aria-label="Delete"
                        onClick={() => setConfirmDelete(activity)}
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </Button>
                    )}
                  </div>
                )}

                {activity.status === 'completed' && activity.completed_at && (
                  <p className="text-xs text-farm-outline shrink-0">
                    Done {formatDate(activity.completed_at)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / edit work */}
      <Modal
        open={!!draft}
        title={draft?.id ? 'Edit work' : 'Add work'}
        onClose={() => setDraft(null)}
        wide
      >
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="What has to be done" required>
              <Input
                required
                autoFocus
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Plough the Tala field"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Type of work">
                <Select
                  value={draft.activityType}
                  onChange={(e) =>
                    setDraft({ ...draft, activityType: e.target.value as ActivityType })
                  }
                >
                  {(Object.keys(activityTypeLabels) as ActivityType[]).map((t) => (
                    <option key={t} value={t}>
                      {activityTypeLabels[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Which field">
                <Select
                  value={draft.fieldId}
                  onChange={(e) => setDraft({ ...draft, fieldId: e.target.value })}
                >
                  <option value="">Not field specific</option>
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.crop ? ` — ${f.crop}` : ''}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Who is in charge">
                <Select
                  value={draft.supervisorWorkerId}
                  onChange={(e) =>
                    setDraft({ ...draft, supervisorWorkerId: e.target.value })
                  }
                >
                  <option value="">Not assigned</option>
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Which day">
                <Input
                  type="date"
                  value={draft.plannedFor}
                  onChange={(e) => setDraft({ ...draft, plannedFor: e.target.value })}
                />
              </Field>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <Field label="From">
                <Input
                  type="time"
                  value={draft.startTime}
                  onChange={(e) => setDraft({ ...draft, startTime: e.target.value })}
                />
              </Field>
              <Field label="To">
                <Input
                  type="time"
                  value={draft.endTime}
                  onChange={(e) => setDraft({ ...draft, endTime: e.target.value })}
                />
              </Field>
              <Field label="How urgent">
                <Select
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft({ ...draft, priority: e.target.value as PriorityLevel })
                  }
                >
                  {(Object.keys(priorityLabels) as PriorityLevel[]).map((p) => (
                    <option key={p} value={p}>
                      {priorityLabels[p]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Notes">
              <Textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Use the 60 HP tractor with the rotavator"
              />
            </Field>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                {draft.id ? 'Save changes' : 'Add work'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Finish work — the one place stock and money move together */}
      <Modal
        open={!!finishing}
        title="Mark as finished"
        description="Add what was used and what it cost. Both are optional."
        onClose={() => setFinishing(null)}
      >
        {finishing && (
          <form onSubmit={handleFinish} className="space-y-4">
            <p className="text-sm bg-farm-surface-container-low rounded-lg p-3">
              <strong>{finishing.title}</strong>
              {finishing.field && (
                <span className="text-farm-outline"> • {finishing.field.name}</span>
              )}
            </p>

            {items.length > 0 && (
              <div className="grid grid-cols-2 gap-4">
                <Field label="Stock used">
                  <Select
                    value={usedItemId}
                    onChange={(e) => setUsedItemId(e.target.value)}
                  >
                    <option value="">Nothing used</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({formatNumber(i.quantity)} {i.unit} left)
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="How much">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    disabled={!usedItemId}
                    value={usedQty}
                    onChange={(e) => setUsedQty(e.target.value)}
                    placeholder="25"
                  />
                </Field>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <Field label="Money spent" hint="Labour, diesel, rent.">
                <Input
                  type="number"
                  min="0"
                  inputMode="numeric"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="1500"
                />
              </Field>
              <Field label="Spent on">
                <Select
                  disabled={!expenseAmount}
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value)}
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            {expenseAmount && (
              <p className="text-xs text-farm-outline">
                {formatINR(Number(expenseAmount))} will show against{' '}
                {finishing.field?.name ?? 'the farm'} in Money and Reports.
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1" icon="check">
                Mark finished
              </Button>
              <Button type="button" variant="secondary" onClick={() => setFinishing(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!confirmDelete}
        title="Delete this work?"
        onClose={() => setConfirmDelete(null)}
      >
        <p className="text-sm text-farm-on-surface-variant">
          <strong>{confirmDelete?.title}</strong> will be removed.
        </p>
        <div className="flex gap-2 mt-6">
          <Button
            variant="danger"
            loading={isPending}
            className="flex-1"
            onClick={() =>
              confirmDelete &&
              run(() => deleteActivityAction(confirmDelete.id), {
                onSuccess: () => {
                  success('Removed.');
                  setConfirmDelete(null);
                },
                onError: error,
              })
            }
          >
            Yes, delete
          </Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
            Keep it
          </Button>
        </div>
      </Modal>
    </div>
  );
}
