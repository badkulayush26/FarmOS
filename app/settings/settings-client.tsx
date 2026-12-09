'use client';

import { useWorkspaceScope } from '@/components/layout/workspace-scope';

import { useState } from 'react';
import {
  activateSeasonAction, addMemberAction, createSeasonAction,
  removeMemberAction, updateFarmProfileAction, updateMemberRoleAction,
} from '@/lib/actions';
import {
  formatDate, roleDescriptions, roleLabels, seasonTypeLabels,
} from '@/lib/constants';
import type { Membership, MemberRole, Season, SeasonType } from '@/lib/types';
import {
  Badge, Button, Field, Input, Modal, PageHeader, Select, Tabs, Toast,
  useAction, useToast,
} from '@/components/kit';

type Tab = 'farm' | 'seasons' | 'people';

type MemberRow = {
  id: string;
  role: MemberRole;
  user_id: string;
  full_name: string;
  phone: string | null;
};

/*
  Mirrors the role checks the server actions and RLS policies actually
  enforce, so what a farmer reads here is what will happen. If a policy
  changes, this list has to change with it.
*/
const permissionMatrix: { label: string; roles: MemberRole[] }[] = [
  { label: 'See the farm, fields and work', roles: ['owner', 'manager', 'supervisor', 'worker', 'viewer'] },
  { label: 'Add and update work', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Mark attendance', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Record wage payments and advances', roles: ['owner', 'manager'] },
  { label: 'Add stock and record what was used', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Update bin readings', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Add and edit fields', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Record money in and out', roles: ['owner', 'manager', 'supervisor'] },
  { label: 'Set budgets', roles: ['owner', 'manager'] },
  { label: 'Add stores and warehouses', roles: ['owner', 'manager'] },
  { label: 'Delete fields, machines and work', roles: ['owner', 'manager'] },
  { label: 'Change farm details', roles: ['owner', 'manager'] },
  { label: 'Add people and change their role', roles: ['owner'] },
  { label: 'Remove people from the farm', roles: ['owner'] },
];

export function SettingsClient({
  membership,
  members,
  seasons,
}: {
  membership: Membership;
  members: MemberRow[];
  seasons: Season[];
}) {
  const expectedOrganization = useWorkspaceScope();
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  const [tab, setTab] = useState<Tab>('farm');
  const isOwner = membership.role === 'owner';
  const canManage = isOwner || membership.role === 'manager';

  const [farmName, setFarmName] = useState(membership.farm?.name ?? '');
  const [village, setVillage] = useState(membership.farm?.village ?? '');
  const [district, setDistrict] = useState(membership.farm?.district ?? '');
  const [state, setState] = useState(membership.farm?.state ?? '');
  const [totalAcres, setTotalAcres] = useState(
    membership.farm ? String(membership.farm.total_acres) : ''
  );

  const [showSeasonForm, setShowSeasonForm] = useState(false);
  const [seasonName, setSeasonName] = useState('');
  const [seasonType, setSeasonType] = useState<SeasonType>('kharif');
  const [seasonStart, setSeasonStart] = useState(new Date().toISOString().slice(0, 10));

  const [showMemberForm, setShowMemberForm] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<MemberRole>('supervisor');
  const [confirmRemove, setConfirmRemove] = useState<MemberRow | null>(null);

  const [previewRole, setPreviewRole] = useState<MemberRole>(membership.role);
  const [memberSearch, setMemberSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<MemberRole | 'all'>('all');

  const visibleMembers = members.filter((m) => {
    if (roleFilter !== 'all' && m.role !== roleFilter) return false;
    const q = memberSearch.trim().toLowerCase();
    return !q || m.full_name.toLowerCase().includes(q);
  });

  function saveFarm(e: React.FormEvent) {
    e.preventDefault();
    run(
      () =>
        updateFarmProfileAction({
          expectedOrganization,
          orgName: farmName,
          farmName,
          village,
          district,
          state,
          totalAcres: Number(totalAcres) || 0,
        }),
      { onSuccess: () => success('Farm details saved.'), onError: error }
    );
  }

  return (
    <div className="p-gutter max-w-[1200px] mx-auto w-full">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />

      <PageHeader
        eyebrow="Your account"
        title="Settings"
        subtitle={`You are the ${roleLabels[membership.role].toLowerCase()} of this farm`}
      />

      <div className="mb-lg">
        <Tabs<Tab>
          tabs={[
            { id: 'farm', label: 'Farm details' },
            { id: 'seasons', label: 'Seasons' },
            { id: 'people', label: 'Who has access' },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'farm' && (
        <form
          onSubmit={saveFarm}
          className="bg-white rounded-2xl border border-farm-outline-variant/30 p-lg space-y-4 max-w-xl"
        >
          <Field label="Farm name" required>
            <Input
              required
              disabled={!canManage}
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
            />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Village">
              <Input
                disabled={!canManage}
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </Field>
            <Field label="District">
              <Input
                disabled={!canManage}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field label="State">
              <Input
                disabled={!canManage}
                value={state}
                onChange={(e) => setState(e.target.value)}
              />
            </Field>
            <Field label="Total land (acres)">
              <Input
                type="number"
                min="0"
                step="0.1"
                inputMode="decimal"
                disabled={!canManage}
                value={totalAcres}
                onChange={(e) => setTotalAcres(e.target.value)}
              />
            </Field>
          </div>

          {canManage && (
            <Button type="submit" loading={isPending}>
              Save changes
            </Button>
          )}
        </form>
      )}

      {tab === 'seasons' && (
        <div className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm">
            <p className="font-bold text-blue-900">Why seasons matter</p>
            <p className="text-blue-800 text-xs mt-1">
              Crops, costs and reports are all recorded against a season. Start a
              new one each Kharif and Rabi, and last year&apos;s numbers stay
              intact for comparison.
            </p>
          </div>

          {canManage && (
            <Button icon="add" onClick={() => setShowSeasonForm(true)}>
              Add season
            </Button>
          )}

          <div className="bg-white rounded-2xl border border-farm-outline-variant/30 divide-y divide-farm-outline-variant/20">
            {seasons.length === 0 ? (
              <p className="p-lg text-sm text-farm-outline">No seasons yet.</p>
            ) : (
              seasons.map((season) => (
                <div
                  key={season.id}
                  className="p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-sm">{season.name}</p>
                      {season.is_active && <Badge tone="success">Active</Badge>}
                    </div>
                    <p className="text-xs text-farm-outline">
                      {seasonTypeLabels[season.season_type]} • started{' '}
                      {formatDate(season.start_date)}
                    </p>
                  </div>
                  {canManage && !season.is_active && (
                    <Button
                      variant="secondary"
                      className="h-9 text-xs shrink-0"
                      disabled={isPending}
                      onClick={() =>
                        run(() => activateSeasonAction(season.id), {
                          onSuccess: () => success(`${season.name} is now active.`),
                          onError: error,
                        })
                      }
                    >
                      Make active
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'people' && (
        <div className="space-y-4">
          {/* Pick a role to see exactly what it unlocks, before handing it out. */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-farm-outline-variant/30 p-4">
              <h3 className="text-xs font-bold text-farm-outline uppercase tracking-wider mb-3">
                Roles
              </h3>
              <div className="space-y-1">
                {(Object.keys(roleLabels) as MemberRole[]).map((r) => {
                  const count = members.filter((m) => m.role === r).length;
                  const active = r === previewRole;
                  return (
                    <button
                      key={r}
                      onClick={() => setPreviewRole(r)}
                      className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-farm-primary/10 border border-farm-primary/40'
                          : 'hover:bg-farm-surface-container-low border border-transparent'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className={`text-sm font-bold ${active ? 'text-farm-primary' : 'text-farm-on-surface'}`}>
                          {roleLabels[r]}
                        </p>
                        <p className="text-[11px] text-farm-outline truncate">
                          {roleDescriptions[r]}
                        </p>
                      </div>
                      <span className="text-[11px] font-mono font-bold text-farm-outline shrink-0">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-3 bg-farm-on-background rounded-2xl p-4 text-white">
              <h3 className="text-xs font-bold uppercase tracking-wider text-farm-primary-fixed-dim mb-3">
                What a {roleLabels[previewRole].toLowerCase()} can do
              </h3>
              <div className="space-y-1.5">
                {permissionMatrix.map((p) => {
                  const allowed = p.roles.includes(previewRole);
                  return (
                    <div key={p.label} className="flex items-center gap-2.5 text-sm">
                      <span
                        className={`material-symbols-outlined text-[18px] shrink-0 ${
                          allowed ? 'text-farm-primary-fixed-dim' : 'text-white/25'
                        }`}
                      >
                        {allowed ? 'check_circle' : 'cancel'}
                      </span>
                      <span className={allowed ? 'text-white' : 'text-white/40 line-through'}>
                        {p.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {canManage && (
            <div>
              <Button icon="person_add" onClick={() => setShowMemberForm(true)}>
                Give someone access
              </Button>
              <p className="text-xs text-farm-outline mt-2">
                They need a FarmOS account first. Ask them to sign up, then add
                their email here.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-farm-outline">
                search
              </span>
              <input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search people…"
                className="w-full bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 pl-9 pr-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as MemberRole | 'all')}
              className="bg-white border border-farm-outline-variant/40 rounded-xl text-sm py-2 px-3 focus:ring-1 focus:ring-farm-primary outline-none shadow-sm"
            >
              <option value="all">All roles</option>
              {(Object.keys(roleLabels) as MemberRole[]).map((r) => (
                <option key={r} value={r}>{roleLabels[r]}</option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-farm-outline-variant/30 divide-y divide-farm-outline-variant/20">
            {visibleMembers.length === 0 && (
              <p className="p-lg text-sm text-farm-outline text-center">
                Nobody matches that.
              </p>
            )}
            {visibleMembers.map((member) => (
              <div key={member.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-farm-primary/10 text-farm-primary flex items-center justify-center font-bold text-sm shrink-0">
                    {member.full_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">
                      {member.full_name}
                      {member.user_id === membership.userId && ' (you)'}
                    </p>
                    <p className="text-xs text-farm-outline">{member.phone ?? '—'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isOwner && member.role !== 'owner' ? (
                    <Select
                      className="h-9 text-xs w-32"
                      value={member.role}
                      disabled={isPending}
                      onChange={(e) =>
                        run(
                          () =>
                            updateMemberRoleAction(
                              member.id,
                              e.target.value as MemberRole
                            ),
                          {
                            onSuccess: () => success('Role updated.'),
                            onError: error,
                          }
                        )
                      }
                    >
                      {(Object.keys(roleLabels) as MemberRole[])
                        .filter((r) => r !== 'owner')
                        .map((r) => (
                          <option key={r} value={r}>
                            {roleLabels[r]}
                          </option>
                        ))}
                    </Select>
                  ) : (
                    <Badge tone={member.role === 'owner' ? 'info' : 'neutral'}>
                      {roleLabels[member.role]}
                    </Badge>
                  )}

                  {isOwner && member.role !== 'owner' && (
                    <Button
                      variant="ghost"
                      className="h-9 w-9 px-0 text-red-600"
                      aria-label={`Remove ${member.full_name}`}
                      onClick={() => setConfirmRemove(member)}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        person_remove
                      </span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add season */}
      <Modal
        open={showSeasonForm}
        title="Add a season"
        onClose={() => setShowSeasonForm(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () =>
                createSeasonAction({
                  expectedOrganization,
                  name: seasonName,
                  seasonType,
                  startDate: seasonStart,
                  makeActive: true,
                }),
              {
                onSuccess: () => {
                  success('Season added and made active.');
                  setShowSeasonForm(false);
                  setSeasonName('');
                },
                onError: error,
              }
            );
          }}
          className="space-y-4"
        >
          <Field label="Name" required hint="For example: Kharif 2026">
            <Input
              required
              autoFocus
              value={seasonName}
              onChange={(e) => setSeasonName(e.target.value)}
              placeholder="Kharif 2026"
            />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Type">
              <Select
                value={seasonType}
                onChange={(e) => setSeasonType(e.target.value as SeasonType)}
              >
                {(Object.keys(seasonTypeLabels) as SeasonType[]).map((s) => (
                  <option key={s} value={s}>
                    {seasonTypeLabels[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Starts on">
              <Input
                type="date"
                value={seasonStart}
                onChange={(e) => setSeasonStart(e.target.value)}
              />
            </Field>
          </div>
          <p className="text-xs text-farm-outline">
            This becomes your active season. New crops and costs will be recorded
            against it.
          </p>
          <div className="flex gap-2 pt-2">
            <Button type="submit" loading={isPending} className="flex-1">
              Add season
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowSeasonForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add member */}
      <Modal
        open={showMemberForm}
        title="Give someone access"
        description="They must have signed up for FarmOS already."
        onClose={() => setShowMemberForm(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => addMemberAction({ expectedOrganization, email: memberEmail, role: memberRole }), {
              onSuccess: () => {
                success('Access granted.');
                setShowMemberForm(false);
                setMemberEmail('');
              },
              onError: error,
            });
          }}
          className="space-y-4"
        >
          <Field label="Their email" required>
            <Input
              type="email"
              required
              autoFocus
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="bheekam@example.com"
            />
          </Field>
          <Field label="What they can do">
            <Select
              value={memberRole}
              onChange={(e) => setMemberRole(e.target.value as MemberRole)}
            >
              {(Object.keys(roleLabels) as MemberRole[])
                .filter((r) => r !== 'owner')
                .map((r) => (
                  <option key={r} value={r}>
                    {roleLabels[r]} — {roleDescriptions[r]}
                  </option>
                ))}
            </Select>
          </Field>
          <div className="flex gap-2 pt-2">
            <Button type="submit" loading={isPending} className="flex-1">
              Give access
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowMemberForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!confirmRemove}
        title="Remove their access?"
        onClose={() => setConfirmRemove(null)}
      >
        <p className="text-sm text-farm-on-surface-variant">
          <strong>{confirmRemove?.full_name}</strong> will no longer be able to open
          this farm. Their account stays, and the records they created stay too.
        </p>
        <div className="flex gap-2 mt-6">
          <Button
            variant="danger"
            loading={isPending}
            className="flex-1"
            onClick={() =>
              confirmRemove &&
              run(() => removeMemberAction(confirmRemove.id), {
                onSuccess: () => {
                  success('Access removed.');
                  setConfirmRemove(null);
                },
                onError: error,
              })
            }
          >
            Yes, remove
          </Button>
          <Button variant="secondary" onClick={() => setConfirmRemove(null)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </div>
  );
}
