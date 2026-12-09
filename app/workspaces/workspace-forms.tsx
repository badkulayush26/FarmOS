'use client';

import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button, Field, Input, Select, Textarea, Toast, useAction, useToast } from '@/components/kit';
import { activityTypeLabels, roleLabels, seasonTypeLabels } from '@/lib/constants';
import type { ActivityType, AttendanceStatus, MemberRole, Organization, SeasonType } from '@/lib/types';
import {
  approveCompletedActivityAction, createWorkspaceAction, planFieldWorkBatchAction,
  recordAttendanceBatchAction, switchWorkspaceAction,
} from '@/lib/workspace-actions';
import { attendanceOptions, workspaceBatchLimit, workspaceChangeKey, type WorkspaceReview } from '@/lib/workspaces';

const card = 'rounded-xl border border-farm-outline-variant/40 bg-white p-4 sm:p-5';
const list = 'max-h-60 divide-y divide-farm-outline-variant/30 overflow-y-auto rounded-lg border border-farm-outline-variant/40';

type NamedRow = { id: string; name: string };

function useWorkspaceForm() {
  const [run, pending] = useAction();
  const toast = useToast();
  return {
    run,
    pending,
    error: toast.error,
    success: toast.success,
    feedback: <Toast message={toast.toast?.message ?? null} tone={toast.toast?.tone} onDone={toast.clear} />,
  };
}

function goToWorkspace(organizationId?: string) {
  if (!organizationId) return;
  try {
    localStorage.setItem(workspaceChangeKey, JSON.stringify({ organizationId, changedAt: Date.now() }));
  } catch {
    // The server still holds the selection if browser storage is unavailable.
  }
  window.location.assign('/');
}

export function FarmSwitcher({ farms, currentId, seasonType }: {
  farms: { organization: Organization; role: MemberRole }[];
  currentId: string;
  seasonType: SeasonType;
}) {
  const { run, pending, error, feedback } = useWorkspaceForm();
  const [selection, setSelection] = useState(currentId);
  const [creating, setCreating] = useState(false);

  function createFarm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => createWorkspaceAction(String(form.get('name')), form.get('season') as SeasonType), {
      onSuccess: goToWorkspace,
      onError: error,
    });
  }

  return (
    <section aria-labelledby="farm-switcher" className={card}>
      {feedback}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="farm-switcher" className="text-xl font-bold">Your farms</h2>
        <Button type="button" variant="secondary" icon="add" disabled={pending} onClick={() => setCreating(!creating)} aria-expanded={creating}>
          {creating ? 'Cancel' : 'Add a farm'}
        </Button>
      </div>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(event) => {
        event.preventDefault();
        run(() => switchWorkspaceAction(selection), { onSuccess: goToWorkspace, onError: error });
      }}>
        <div className="min-w-48 max-w-md flex-1">
          <Field label="Farm">
            <Select value={selection} onChange={(event) => setSelection(event.target.value)} disabled={pending}>
              {farms.map(({ organization, role }) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name} · {roleLabels[role]}{organization.id === currentId ? ' · Active farm' : ''}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Button type="submit" loading={pending} disabled={selection === currentId}>Switch farm</Button>
      </form>
      {creating && (
        <form className="mt-5 grid gap-3 border-t border-farm-outline-variant/40 pt-5 sm:grid-cols-2" onSubmit={createFarm}>
          <Field label="New farm name" required><Input name="name" required maxLength={120} disabled={pending} /></Field>
          <Field label="Starting season" required>
            <Select name="season" defaultValue={seasonType} disabled={pending}>
              {Object.entries(seasonTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Field>
          <Button type="submit" loading={pending} className="justify-self-start">Create farm</Button>
        </form>
      )}
    </section>
  );
}

function BatchCard({ title, description, children, onSubmit, feedback }: {
  title: string;
  description: string;
  children: ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  feedback: ReactNode;
}) {
  return (
    <section className={card}>
      {feedback}
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-1 text-sm text-farm-on-surface-variant">{description}</p>
      <form className="mt-4 space-y-4" onSubmit={onSubmit}>{children}</form>
    </section>
  );
}

export function BulkWorkForm({ organizationId, season, fields, today }: {
  organizationId: string;
  season: NamedRow | null;
  fields: NamedRow[];
  today: string;
}) {
  const { run, pending, error, success, feedback } = useWorkspaceForm();
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const lastRequest = useRef<{ key: string; entries: { field_id: string; activity_id: string }[] } | null>(null);
  const shown = fields.filter((field) => field.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const input = {
      organizationId,
      seasonId: season?.id ?? null,
      title: String(values.get('title')).trim(),
      type: values.get('type') as ActivityType,
      workDate: String(values.get('date')),
      notes: String(values.get('notes')).trim(),
    };
    const fieldIds = selected.toSorted();
    const key = JSON.stringify([input, fieldIds]);
    if (lastRequest.current?.key !== key) {
      lastRequest.current = { key, entries: fieldIds.map((field_id) => ({ field_id, activity_id: crypto.randomUUID() })) };
    }
    const { entries } = lastRequest.current;
    run(() => planFieldWorkBatchAction({ ...input, entries }), {
      onSuccess: () => {
        lastRequest.current = null;
        form.reset();
        setSelected([]);
        setQuery('');
        success(`Planned work for ${entries.length} ${entries.length === 1 ? 'field' : 'fields'}.`);
      },
      onError: error,
    });
  }

  return (
    <BatchCard title="Plan work across fields" description={season ? `Create one planner entry per selected field for ${season.name}.` : 'Create one planner entry per selected field.'} onSubmit={submit} feedback={feedback}>
      <fieldset disabled={pending || !fields.length} className="space-y-4 disabled:opacity-70">
        <Field label="Work title" required><Input name="title" required maxLength={120} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Work type" required>
            <Select name="type" defaultValue="other">
              {Object.entries(activityTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          </Field>
          <Field label="Planned date" required><Input name="date" type="date" defaultValue={today} required /></Field>
        </div>
        <Field label="Work notes"><Textarea name="notes" rows={2} maxLength={2000} /></Field>
        <Field label="Find a field"><Input value={query} onChange={(event) => setQuery(event.target.value)} type="search" /></Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">{selected.length} of {workspaceBatchLimit} fields selected</p>
          <button type="button" disabled={!shown.length || pending || selected.length >= workspaceBatchLimit} className="text-sm font-bold text-farm-primary hover:underline disabled:opacity-50" onClick={() => setSelected([...new Set([...selected, ...shown.map(({ id }) => id)])].slice(0, workspaceBatchLimit))}>
            Select shown fields
          </button>
        </div>
        <div className={list}>
          {shown.length ? shown.map(({ id, name }) => (
            <label key={id} className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
              <input type="checkbox" checked={selected.includes(id)} disabled={!selected.includes(id) && selected.length >= workspaceBatchLimit}
                onChange={(event) => setSelected(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />
              {name}
            </label>
          )) : <p className="p-3 text-sm">{fields.length ? 'No fields match your search.' : 'Add fields before planning work.'}</p>}
        </div>
      </fieldset>
      <Button type="submit" loading={pending} disabled={!selected.length}>Plan selected work</Button>
    </BatchCard>
  );
}

export function BulkAttendanceForm({ organizationId, workers, today }: {
  organizationId: string;
  workers: (NamedRow & { role: string })[];
  today: string;
}) {
  const { run, pending, error, success, feedback } = useWorkspaceForm();
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [query, setQuery] = useState('');
  const shown = workers.filter(({ name, role }) => `${name} ${role}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const count = Object.keys(marks).length;

  function saveAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const workDate = String(new FormData(event.currentTarget).get('date'));
    const entries = Object.entries(marks).map(([worker_id, status]) => ({ worker_id, status }));
    run(() => recordAttendanceBatchAction({ organizationId, workDate, entries }), {
      onSuccess: () => {
        setMarks({});
        success(`Saved attendance for ${entries.length} ${entries.length === 1 ? 'worker' : 'workers'}.`);
      },
      onError: error,
    });
  }

  return (
    <BatchCard title="Record crew attendance" description="Saving replaces any existing mark for the selected workers on this date and updates wages earned." onSubmit={saveAttendance} feedback={feedback}>
      <fieldset disabled={pending || !workers.length} className="space-y-4 disabled:opacity-70">
        <Field label="Work date" required><Input name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Find a worker"><Input value={query} onChange={(event) => setQuery(event.target.value)} type="search" /></Field>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">{count} of {workspaceBatchLimit} workers marked</p>
          <button type="button" disabled={count >= workspaceBatchLimit || !shown.some(({ id }) => !marks[id])} className="text-sm font-bold text-farm-primary hover:underline disabled:opacity-50" onClick={() => {
            const unmarked = shown.filter(({ id }) => !marks[id]).slice(0, workspaceBatchLimit - count);
            setMarks({ ...marks, ...Object.fromEntries(unmarked.map(({ id }) => [id, 'present' as const])) });
          }}>Mark shown workers present</button>
        </div>
        <div className={list}>
          {shown.length ? shown.map(({ id, name, role }) => (
            <label key={id} className="grid grid-cols-[1fr_minmax(7rem,9rem)] items-center gap-2 px-3 py-1 text-sm">
              <span className="min-w-0 break-words">{name}<span className="block text-xs text-farm-on-surface-variant">{role}</span></span>
              <Select value={marks[id] ?? ''} disabled={!marks[id] && count >= workspaceBatchLimit} onChange={(event) => {
                const next = { ...marks };
                const value = event.target.value as AttendanceStatus | '';
                if (value) next[id] = value;
                else delete next[id];
                setMarks(next);
              }}>
                <option value="">Skip</option>
                {Object.entries(attendanceOptions).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
              </Select>
            </label>
          )) : <p className="p-3 text-sm">{workers.length ? 'No workers match your search.' : 'Add active workers before recording attendance.'}</p>}
        </div>
      </fieldset>
      <Button type="submit" loading={pending} disabled={!count}>Save attendance</Button>
    </BatchCard>
  );
}

export function ApproveWorkForm({ organizationId, review }: { organizationId: string; review: WorkspaceReview }) {
  const { run, pending, error, feedback } = useWorkspaceForm();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const notes = String(new FormData(event.currentTarget).get('notes'));
    run(() => approveCompletedActivityAction({
      activityId: review.id,
      organizationId,
      updatedAt: review.updated_at,
      notes,
    }), { onError: error });
  }

  return (
    <form onSubmit={submit} className="space-y-2" aria-label={`Review ${review.title}`}>
      {feedback}
      <Field label="Approval note"><Textarea name="notes" rows={2} maxLength={2000} disabled={pending} /></Field>
      <Button type="submit" loading={pending} variant="secondary">Approve work</Button>
    </form>
  );
}
