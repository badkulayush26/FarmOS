'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button, EmptyState, Field, Input, Modal, Select, Toast, useAction, useToast } from '@/components/kit';
import { formatDate, formatNumber } from '@/lib/constants';
import { formatFuelCost, machineOwnershipLabels, type MachineFieldJob, type MachineJobCost, type MachineOwnership } from '@/lib/machinery';
import { saveMachineJobUsageAction } from '@/lib/machinery-actions';

export function MachineJobCosts({
  resourceId,
  defaultOwnership,
  jobs,
  fieldJobs,
  canEdit,
  previousPage,
  nextPage,
}: {
  resourceId: string;
  defaultOwnership: MachineOwnership | null;
  jobs: MachineJobCost[];
  fieldJobs: MachineFieldJob[];
  canEdit: boolean;
  previousPage?: string;
  nextPage?: string;
}) {
  const [editor, setEditor] = useState<{ job?: MachineJobCost; ownership: MachineOwnership | '' } | null>(null);
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();

  function closeEditor() {
    if (!isPending) setEditor(null);
  }

  return (
    <section className="mt-xl space-y-3" aria-labelledby="machine-job-costs">
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="machine-job-costs" className="text-lg font-bold">Field job costs</h3>
          <p className="mt-1 max-w-2xl text-sm text-farm-on-surface-variant">
            Job costs use linked diesel and any rental charge. The machine’s rates use the total cost and measured work
            from jobs with both figures.
          </p>
        </div>
        {canEdit && fieldJobs.length > 0 && (
          <Button icon="add" onClick={() => setEditor({ ownership: defaultOwnership ?? '' })}>Log job usage</Button>
        )}
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          icon="agriculture"
          title={previousPage ? 'No usage on this page' : 'No field job usage yet'}
          description={previousPage ? 'Choose Previous jobs to go back.' : 'Record hours worked, acres covered or a rental charge for a field job.'}
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-farm-outline-variant/30 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-farm-surface-container text-farm-on-surface-variant">
              <tr>
                <th scope="col" className="p-3">Job</th>
                <th scope="col" className="p-3">Hours</th>
                <th scope="col" className="p-3">Acres</th>
                <th scope="col" className="p-3">Fuel</th>
                <th scope="col" className="p-3">Rental</th>
                <th scope="col" className="p-3">Cost</th>
                <th scope="col" className="p-3 whitespace-nowrap">Cost / hour</th>
                <th scope="col" className="p-3 whitespace-nowrap">Cost / acre</th>
                {canEdit && <th scope="col" className="sr-only">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-farm-outline-variant/30">
              {jobs.map((job) => (
                <tr key={job.activity_id}>
                  <td className="p-3">
                    <p className="font-semibold">{job.job_title}</p>
                    <p className="text-xs text-farm-outline">
                      {[job.field_name, job.planned_for && formatDate(job.planned_for), machineOwnershipLabels[job.ownership]]
                        .filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className="p-3">{job.hours_worked === null ? '—' : formatNumber(job.hours_worked, 2)}</td>
                  <td className="p-3">{job.acres_worked === null ? '—' : formatNumber(job.acres_worked, 2)}</td>
                  <td className="p-3 whitespace-nowrap">
                    {formatFuelCost(job.recorded_fuel_cost)}
                    {job.unpriced_fills > 0 && <p className="text-xs text-farm-outline">Missing fill rates</p>}
                  </td>
                  <td className="p-3 whitespace-nowrap">{formatFuelCost(job.rental_charge)}</td>
                  <td className="p-3 whitespace-nowrap">{formatFuelCost(job.recorded_cost)}</td>
                  <td className="p-3 whitespace-nowrap">{formatFuelCost(job.cost_per_hour)}</td>
                  <td className="p-3 whitespace-nowrap">{formatFuelCost(job.cost_per_acre)}</td>
                  {canEdit && (
                    <td className="p-3">
                      <Button
                        variant="secondary"
                        aria-label={`Edit usage for ${job.job_title}`}
                        onClick={() => setEditor({ job, ownership: job.ownership })}
                      >
                        Edit
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(previousPage || nextPage) && (
        <nav aria-label="Field job pages" className="flex justify-end gap-4 text-sm font-bold text-farm-primary">
          {previousPage && <Link href={previousPage}>Previous jobs</Link>}
          {nextPage && <Link href={nextPage}>More jobs</Link>}
        </nav>
      )}

      <Modal open={!!editor} title={editor?.job ? 'Edit job usage' : 'Log job usage'} onClose={closeEditor}>
        {editor && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              run(() => saveMachineJobUsageAction(resourceId, editor.job?.activity_id ?? null, values), {
                onSuccess: () => {
                  success('Job usage saved.');
                  setEditor(null);
                },
                onError: error,
              });
            }}
          >
            {editor.job ? (
              <p className="text-sm font-semibold">{editor.job.job_title}</p>
            ) : (
              <Field label="Recent field job" required>
                <Select name="activityId" defaultValue="" required>
                  <option value="">Choose a job</option>
                  {fieldJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {[job.title, job.field?.name, job.planned_for && formatDate(job.planned_for)].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Ownership for this job" required>
              <Select
                name="ownership"
                value={editor.ownership}
                onChange={(event) => setEditor({ ...editor, ownership: event.target.value as MachineOwnership | '' })}
                required
              >
                <option value="">Choose ownership</option>
                <option value="owned">Owned</option>
                <option value="hired">Hired</option>
              </Select>
            </Field>
            <Field label="Hours worked" hint="Enter the time this machine worked on this job.">
              <Input name="hoursWorked" type="number" min="0.01" max="999999.99" step="0.01" defaultValue={editor.job?.hours_worked ?? ''} />
            </Field>
            <Field label="Acres worked" hint="Enter the area this machine covered, including partial fields.">
              <Input name="acresWorked" type="number" min="0.01" max="999999.99" step="0.01" defaultValue={editor.job?.acres_worked ?? ''} />
            </Field>
            {editor.ownership === 'hired' && (
              <Field label="Rental charge (₹)" hint="Enter this job’s share of the actual rent. Enter 0 if there was no charge.">
                <Input name="rentalCharge" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={editor.job?.rental_charge ?? ''} />
              </Field>
            )}
            <div className="flex gap-2">
              <Button type="submit" loading={isPending} className="flex-1">Save job usage</Button>
              <Button type="button" variant="secondary" disabled={isPending} onClick={closeEditor}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
