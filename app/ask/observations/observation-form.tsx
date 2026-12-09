'use client';

import { useState, useActionState } from 'react';
import { HindiDictation } from '../hindi-dictation';

type State = { error?: string; message?: string } | null;

export function ObservationForm({ action, children, label, dictate }: {
  action: (state: State, data: FormData) => Promise<State>;
  children: React.ReactNode;
  label: string;
  dictate?: boolean;
}) {
  const [state, submit, busy] = useActionState(action, null);
  const [notes, setNotes] = useState('');
  return <form action={submit} className="space-y-3">
    {children}
    {dictate && <>
      <label className="block">Observation
        <textarea name="notes" required maxLength={1000} value={notes}
          onChange={event => setNotes(event.target.value)} className="mt-1 block w-full rounded border p-2" />
      </label>
      <HindiDictation onDraft={setNotes} disabled={busy} />
    </>}
    <button disabled={busy} className="rounded bg-farm-primary px-4 py-2 font-semibold text-white disabled:opacity-60">{label}</button>
    {state && <p role={state.error ? 'alert' : 'status'} className="text-sm">{state.error ?? state.message}</p>}
  </form>;
}
