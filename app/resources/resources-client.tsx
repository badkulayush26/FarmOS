'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';

import Link from 'next/link';
import { useState } from 'react';
import { deleteResourceAction, saveResourceAction } from '@/lib/actions';
import { resourceCategoryLabels, resourceStatusLabels } from '@/lib/constants';
import { machineOwnershipLabels, type MachineCostSummary, type MachineOwnership, type MachineSummary } from '@/lib/machinery';
import type { Resource, ResourceCategory, ResourceStatus } from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Textarea, Toast, useAction, useToast,
} from '@/components/kit';
import { MachineFuelMetrics } from './machine-fuel-metrics';

const statusTone: Record<ResourceStatus, 'success' | 'info' | 'warning' | 'danger'> = {
  available: 'success',
  working: 'info',
  maintenance: 'warning',
  broken: 'danger',
};

const categoryIcon: Record<ResourceCategory, string> = {
  tractor: 'agriculture',
  implement: 'construction',
  irrigation: 'water_drop',
  sprayer: 'sanitizer',
  vehicle: 'local_shipping',
  other: 'handyman',
};

type Draft = {
  id?: string;
  name: string;
  category: ResourceCategory;
  status: ResourceStatus;
  ownership: MachineOwnership | '';
  location: string;
  unitCount: string;
  notes: string;
};

const emptyDraft: Draft = {
  name: '',
  category: 'tractor',
  status: 'available',
  ownership: '',
  location: '',
  unitCount: '1',
  notes: '',
};

export function ResourcesClient({
  resources,
  summaries,
  costSummaries,
  canEdit,
  canDelete,
}: {
  resources: Resource[];
  summaries: Record<string, MachineSummary>;
  costSummaries: Record<string, MachineCostSummary>;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Resource | null>(null);

  const needsAttention = resources.filter(
    (r) => r.status === 'maintenance' || r.status === 'broken'
  );

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;

    run(
      () =>
        saveResourceAction({
          expectedOrganization,
          id: draft.id,
          name: draft.name,
          category: draft.category,
          status: draft.status,
          ownership: draft.ownership || null,
          location: draft.location,
          unitCount: Number(draft.unitCount) || 1,
          notes: draft.notes,
        }),
      {
        onSuccess: () => {
          success(draft.id ? 'Machine updated.' : 'Machine added.');
          setDraft(null);
        },
        onError: error,
      }
    );
  }

  /** One tap from a card, so status stays current without opening a form. */
  function quickStatus(resource: Resource, status: ResourceStatus) {
    run(
      () =>
        saveResourceAction({
          expectedOrganization,
          id: resource.id,
          name: resource.name,
          category: resource.category,
          status,
          location: resource.location ?? '',
          unitCount: resource.unit_count,
          notes: resource.notes ?? '',
        }),
      {
        onSuccess: () => success(`${resource.name} is now ${resourceStatusLabels[status].toLowerCase()}.`),
        onError: error,
      }
    );
  }

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Machines and tools"
        title="Machinery"
        subtitle="Tractors, implements, pumps and sprayers"
        actions={
          canEdit ? (
            <Button icon="add" onClick={() => setDraft({ ...emptyDraft })}>
              Add machine
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-xl">
        <StatCard label="Total" value={resources.length} icon="agriculture" />
        <StatCard
          label="Available"
          value={resources.filter((r) => r.status === 'available').length}
          icon="check_circle"
          tone="success"
        />
        <StatCard
          label="In use"
          value={resources.filter((r) => r.status === 'working').length}
          icon="settings"
        />
        <StatCard
          label="Needs repair"
          value={needsAttention.length}
          icon="build"
          tone={needsAttention.length > 0 ? 'danger' : 'default'}
        />
      </div>

      {needsAttention.length > 0 && (
        <div className="mb-lg bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <span className="material-symbols-outlined text-amber-600">warning</span>
          <div className="text-sm">
            <p className="font-bold text-amber-900">
              {needsAttention.length} machine{needsAttention.length > 1 ? 's need' : ' needs'}{' '}
              attention
            </p>
            <p className="text-amber-800 text-xs mt-0.5">
              {needsAttention.map((r) => r.name).join(', ')}
            </p>
          </div>
        </div>
      )}

      {resources.length === 0 ? (
        <EmptyState
          icon="agriculture"
          title="No machines added"
          description="Add your tractor, rotavator, seed drill, pump — anything you use for work. You can then track what is free and what needs repair."
          action={
            canEdit ? (
              <Button icon="add" onClick={() => setDraft({ ...emptyDraft })}>
                Add your first machine
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
          {resources.map((resource) => (
            <div
              key={resource.id}
              className="bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-lg space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="material-symbols-outlined text-farm-primary shrink-0">
                    {categoryIcon[resource.category]}
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-bold truncate">{resource.name}</h3>
                    <p className="text-xs text-farm-outline">
                      {resourceCategoryLabels[resource.category]}
                      {resource.ownership && ` • ${machineOwnershipLabels[resource.ownership]}`}
                      {resource.unit_count > 1 && ` • ${resource.unit_count} units`}
                    </p>
                  </div>
                </div>
                <Badge tone={statusTone[resource.status]}>
                  {resourceStatusLabels[resource.status]}
                </Badge>
              </div>

              {resource.location && (
                <p className="text-xs text-farm-outline flex items-center gap-1">
                  <span className="material-symbols-outlined text-[14px]">place</span>
                  {resource.location}
                </p>
              )}

              <MachineFuelMetrics summary={summaries[resource.id]} costs={costSummaries[resource.id]} />

              <Link
                href={`/resources/${resource.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-farm-primary hover:underline"
                aria-label={`Fuel, costs and service for ${resource.name}`}
              >
                Fuel, costs &amp; service
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">arrow_forward</span>
              </Link>

              {canEdit && (
                <>
                  <div className="flex gap-1.5 flex-wrap">
                    {(Object.keys(resourceStatusLabels) as ResourceStatus[]).map((s) => (
                      <button
                        key={s}
                        disabled={isPending || resource.status === s}
                        onClick={() => quickStatus(resource, s)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all active:scale-95 disabled:opacity-100 ${
                          resource.status === s
                            ? 'bg-farm-primary text-white'
                            : 'bg-farm-surface-container text-farm-on-surface-variant hover:bg-farm-surface-container-highest'
                        }`}
                      >
                        {resourceStatusLabels[s]}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="secondary"
                      icon="edit"
                      className="flex-1 h-9 text-xs"
                      onClick={() =>
                        setDraft({
                          id: resource.id,
                          name: resource.name,
                          category: resource.category,
                          status: resource.status,
                          ownership: resource.ownership ?? '',
                          location: resource.location ?? '',
                          unitCount: String(resource.unit_count),
                          notes: resource.notes ?? '',
                        })
                      }
                    >
                      Edit
                    </Button>
                    {canDelete && (
                      <Button
                        variant="ghost"
                        className="h-9 w-9 px-0 text-red-600"
                        aria-label={`Delete ${resource.name}`}
                        onClick={() => setConfirmDelete(resource)}
                      >
                        <span className="material-symbols-outlined text-[18px]">delete</span>
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!draft}
        title={draft?.id ? 'Edit machine' : 'Add machine'}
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
                placeholder="Powertrac 60 HP"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Type">
                <Select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value as ResourceCategory })
                  }
                >
                  {(Object.keys(resourceCategoryLabels) as ResourceCategory[]).map((c) => (
                    <option key={c} value={c}>
                      {resourceCategoryLabels[c]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Status">
                <Select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as ResourceStatus })
                  }
                >
                  {(Object.keys(resourceStatusLabels) as ResourceStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {resourceStatusLabels[s]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Where it is kept">
                <Input
                  value={draft.location}
                  onChange={(e) => setDraft({ ...draft, location: e.target.value })}
                  placeholder="Main yard"
                />
              </Field>
              <Field label="How many" hint="For items like 3 seed drills.">
                <Input
                  type="number"
                  min="1"
                  inputMode="numeric"
                  value={draft.unitCount}
                  onChange={(e) => setDraft({ ...draft, unitCount: e.target.value })}
                />
              </Field>
            </div>

            <Field label="Ownership">
              <Select
                value={draft.ownership}
                onChange={(e) => setDraft({ ...draft, ownership: e.target.value as Draft['ownership'] })}
              >
                <option value="">Unspecified</option>
                <option value="owned">Owned</option>
                <option value="hired">Hired</option>
              </Select>
            </Field>

            <Field label="Notes">
              <Textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Serviced in June, clutch needs checking"
              />
            </Field>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                {draft.id ? 'Save changes' : 'Add machine'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={!!confirmDelete}
        title="Remove this machine?"
        onClose={() => setConfirmDelete(null)}
      >
        <p className="text-sm text-farm-on-surface-variant">
          <strong>{confirmDelete?.name}</strong> will be removed from your list.
          Its diesel fill history and job usage will also be removed.
        </p>
        <div className="flex gap-2 mt-6">
          <Button
            variant="danger"
            loading={isPending}
            className="flex-1"
            onClick={() =>
              confirmDelete &&
              run(() => deleteResourceAction(confirmDelete.id), {
                onSuccess: () => {
                  success('Machine removed.');
                  setConfirmDelete(null);
                },
                onError: error,
              })
            }
          >
            Yes, remove
          </Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(null)}>
            Keep it
          </Button>
        </div>
      </Modal>
    </div>
  );
}
