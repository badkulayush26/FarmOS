'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';

import { useMemo, useState } from 'react';
import { deleteFieldAction, saveFieldAction } from '@/lib/actions';
import { commonCrops, fieldStatusLabels, formatNumber } from '@/lib/constants';
import type { FieldStatus, FieldWithCrop } from '@/lib/types';
import {
  Badge, Button, EmptyState, Field, Input, Modal, PageHeader, Select,
  StatCard, Textarea, Toast, useAction, useToast,
} from '@/components/kit';

const statusTone: Record<FieldStatus, 'success' | 'neutral' | 'info' | 'warning'> = {
  cultivated: 'success',
  fallow: 'neutral',
  preparing: 'info',
  harvested: 'warning',
};

type Draft = {
  id?: string;
  name: string;
  areaAcres: string;
  status: FieldStatus;
  soilType: string;
  crop: string;
  notes: string;
};

const emptyDraft: Draft = {
  name: '',
  areaAcres: '',
  status: 'cultivated',
  soilType: '',
  crop: '',
  notes: '',
};

export function FieldsClient({
  fields,
  seasonName,
  canEdit,
  canDelete,
}: {
  fields: FieldWithCrop[];
  seasonName: string | null;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FieldStatus>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FieldWithCrop | null>(null);

  const visible = useMemo(
    () =>
      fields.filter((f) => {
        const matchesQuery =
          !query ||
          f.name.toLowerCase().includes(query.toLowerCase()) ||
          (f.crop ?? '').toLowerCase().includes(query.toLowerCase());
        const matchesStatus = statusFilter === 'all' || f.status === statusFilter;
        return matchesQuery && matchesStatus;
      }),
    [fields, query, statusFilter]
  );

  const totalAcres = fields.reduce((sum, f) => sum + Number(f.area_acres), 0);
  const cultivated = fields.filter((f) => f.status === 'cultivated').length;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;

    run(
      () =>
        saveFieldAction({
          expectedOrganization,
          id: draft.id,
          name: draft.name,
          areaAcres: Number(draft.areaAcres) || 0,
          status: draft.status,
          soilType: draft.soilType,
          crop: draft.crop,
          notes: draft.notes,
        }),
      {
        onSuccess: () => {
          success(draft.id ? 'Field updated.' : 'Field added.');
          setDraft(null);
        },
        onError: error,
      }
    );
  }

  function handleDelete() {
    if (!confirmDelete) return;
    run(() => deleteFieldAction(confirmDelete.id), {
      onSuccess: () => {
        success('Field removed.');
        setConfirmDelete(null);
      },
      onError: error,
    });
  }

  return (
    <div className="p-gutter max-w-[1600px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Your land"
        title="Fields"
        subtitle={
          seasonName
            ? `Crops shown are for ${seasonName}`
            : 'Create a season in Settings to track crops'
        }
        actions={
          canEdit ? (
            <Button icon="add" onClick={() => setDraft({ ...emptyDraft })}>
              Add field
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-md mb-xl">
        <StatCard label="Fields" value={fields.length} icon="grid_view" />
        <StatCard
          label="Total area"
          value={formatNumber(totalAcres)}
          unit="acres"
          icon="map"
        />
        <StatCard label="Cultivated" value={cultivated} icon="eco" tone="success" />
        <StatCard
          label="Fallow"
          value={fields.filter((f) => f.status === 'fallow').length}
          icon="grass"
        />
      </div>

      {fields.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-sm mb-lg">
          <Input
            placeholder="Search field or crop…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="sm:max-w-xs"
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | FieldStatus)}
            className="sm:max-w-[200px]"
          >
            <option value="all">All statuses</option>
            {(Object.keys(fieldStatusLabels) as FieldStatus[]).map((s) => (
              <option key={s} value={s}>
                {fieldStatusLabels[s]}
              </option>
            ))}
          </Select>
        </div>
      )}

      {fields.length === 0 ? (
        <EmptyState
          icon="map"
          title="No fields yet"
          description="Add each piece of land you farm. You can record the area, the crop and what work happens on it."
          action={
            canEdit ? (
              <Button icon="add" onClick={() => setDraft({ ...emptyDraft })}>
                Add your first field
              </Button>
            ) : undefined
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState
          icon="search_off"
          title="Nothing matched"
          description="Try a different name or clear the filter."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
          {visible.map((field) => (
            <div
              key={field.id}
              id={`field-${field.id}`}
              className="scroll-mt-20 bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-lg flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-bold text-farm-on-surface truncate">{field.name}</h3>
                  <p className="text-xs text-farm-outline">
                    {formatNumber(Number(field.area_acres))} acres
                    {field.soil_type && ` • ${field.soil_type}`}
                  </p>
                </div>
                <Badge tone={statusTone[field.status]}>
                  {fieldStatusLabels[field.status]}
                </Badge>
              </div>

              <div className="flex items-center gap-2 text-sm">
                <span className="material-symbols-outlined text-[18px] text-farm-primary">
                  potted_plant
                </span>
                <span className={field.crop ? 'font-semibold' : 'text-farm-outline'}>
                  {field.crop ?? 'No crop recorded'}
                </span>
              </div>

              {field.notes && (
                <p className="text-xs text-farm-outline line-clamp-2">{field.notes}</p>
              )}

              {canEdit && (
                <div className="flex gap-2 mt-auto pt-2">
                  <Button
                    variant="secondary"
                    icon="edit"
                    className="flex-1 h-9 text-xs"
                    onClick={() =>
                      setDraft({
                        id: field.id,
                        name: field.name,
                        areaAcres: String(field.area_acres),
                        status: field.status,
                        soilType: field.soil_type ?? '',
                        crop: field.crop ?? '',
                        notes: field.notes ?? '',
                      })
                    }
                  >
                    Edit
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      className="h-9 w-9 px-0 text-red-600"
                      aria-label={`Delete ${field.name}`}
                      onClick={() => setConfirmDelete(field)}
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!draft}
        title={draft?.id ? 'Edit field' : 'Add field'}
        description="Only the name is required."
        onClose={() => setDraft(null)}
      >
        {draft && (
          <form onSubmit={handleSave} className="space-y-4">
            <Field label="Field name" required>
              <Input
                required
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Tala"
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Area (acres)">
                <Input
                  type="number"
                  min="0"
                  step="0.1"
                  inputMode="decimal"
                  value={draft.areaAcres}
                  onChange={(e) => setDraft({ ...draft, areaAcres: e.target.value })}
                  placeholder="5.5"
                />
              </Field>
              <Field label="Status">
                <Select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value as FieldStatus })
                  }
                >
                  {(Object.keys(fieldStatusLabels) as FieldStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {fieldStatusLabels[s]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field
              label="Crop this season"
              hint={
                seasonName
                  ? `Saved against ${seasonName}, so last season's crop stays in history.`
                  : 'Create a season in Settings to save crops.'
              }
            >
              <Input
                list="crop-options"
                value={draft.crop}
                onChange={(e) => setDraft({ ...draft, crop: e.target.value })}
                placeholder="Soybean"
                disabled={!seasonName}
              />
              <datalist id="crop-options">
                {commonCrops.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>

            <Field label="Soil type">
              <Input
                value={draft.soilType}
                onChange={(e) => setDraft({ ...draft, soilType: e.target.value })}
                placeholder="Black cotton"
              />
            </Field>

            <Field label="Notes">
              <Textarea
                rows={2}
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Near the well, slopes to the east"
              />
            </Field>

            <div className="flex gap-2 pt-2">
              <Button type="submit" loading={isPending} className="flex-1">
                {draft.id ? 'Save changes' : 'Add field'}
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
        title="Remove this field?"
        onClose={() => setConfirmDelete(null)}
      >
        <p className="text-sm text-farm-on-surface-variant">
          <strong>{confirmDelete?.name}</strong> will be removed. Work and expenses
          already recorded against it stay, but lose the field link.
        </p>
        <div className="flex gap-2 mt-6">
          <Button variant="danger" loading={isPending} onClick={handleDelete} className="flex-1">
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
