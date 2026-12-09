'use client';

import { useState } from 'react';
import { Button, Field, Input, Modal, Select, Textarea, Toast, useAction, useToast } from '@/components/kit';
import { formatDate } from '@/lib/constants';
import { logDieselAction, setMachineServiceAction } from '@/lib/machinery-actions';
import type { MachineFieldJob } from '@/lib/machinery';

export function MachineActions({
  resourceId,
  unitCount,
  serviceHour,
  fieldJobs,
}: {
  resourceId: string;
  unitCount: number;
  serviceHour: number | null;
  fieldJobs: MachineFieldJob[];
}) {
  const { toast, clear, success, error } = useToast();
  const [run, isPending] = useAction();
  const [form, setForm] = useState<'fuel' | 'service' | null>(null);
  const [fill, setFill] = useState({ id: '', date: '' });

  function openFuelForm() {
    const date = new Date();
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    setFill({ id: crypto.randomUUID(), date: date.toISOString().slice(0, 10) });
    setForm('fuel');
  }

  function closeForm() {
    if (!isPending) setForm(null);
  }

  return (
    <>
      <Toast message={toast?.message ?? null} tone={toast?.tone} onDone={clear} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon="build" onClick={() => setForm('service')}>Set service reminder</Button>
        <Button icon="local_gas_station" onClick={openFuelForm}>Log diesel</Button>
      </div>

      <Modal open={form === 'fuel'} title="Log diesel fill" onClose={closeForm}>
        {form === 'fuel' && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              run(() => logDieselAction(resourceId, fill.id, values), {
                onSuccess: () => {
                  success('Diesel fill saved.');
                  setForm(null);
                },
                onError: error,
              });
            }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Fill date" required>
                <Input name="filledOn" type="date" defaultValue={fill.date} required />
              </Field>
              <Field label="Diesel (litres)" required>
                <Input name="litres" type="number" inputMode="decimal" min="0.01" max="999999.99" step="0.01" required />
              </Field>
              <Field label="Rate (₹ per litre)">
                <Input name="rate" type="number" inputMode="decimal" min="0" max="999999.99" step="0.01" />
              </Field>
              <Field
                label="Hour meter (h)"
                hint={unitCount > 1 ? 'Use one machinery record per unit to track individual hour meters.' : undefined}
              >
                <Input name="hourMeter" type="number" inputMode="decimal" min="0" max="999999999.9" step="0.1" />
              </Field>
            </div>

            {fieldJobs.length > 0 && (
              <Field label="Recent field job">
                <Select name="activityId" defaultValue="">
                  <option value="">No job linked</option>
                  {fieldJobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {[job.title, job.field?.name, job.planned_for && formatDate(job.planned_for)].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            <Field label="Notes">
              <Textarea name="notes" rows={2} maxLength={1000} />
            </Field>

            <div className="flex gap-2">
              <Button type="submit" loading={isPending} className="flex-1">Save fill</Button>
              <Button type="button" variant="secondary" disabled={isPending} onClick={closeForm}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={form === 'service'} title="Set service reminder" onClose={closeForm}>
        {form === 'service' && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              run(() => setMachineServiceAction(resourceId, values), {
                onSuccess: () => {
                  success('Service reminder updated.');
                  setForm(null);
                },
                onError: error,
              });
            }}
          >
            <Field label="Service due at meter reading (h)" hint="Clear the reading to remove the reminder.">
              <Input
                name="serviceHour"
                type="number"
                inputMode="decimal"
                min="0"
                max="999999999.9"
                step="0.1"
                defaultValue={serviceHour ?? ''}
              />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" loading={isPending} className="flex-1">Save reminder</Button>
              <Button type="button" variant="secondary" disabled={isPending} onClick={closeForm}>Cancel</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
