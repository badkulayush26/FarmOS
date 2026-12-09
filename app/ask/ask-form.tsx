'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { answerFarmQuestion } from '@/lib/farm-question-actions';
import { farmQuestionExamples } from '@/lib/farm-questions';
import { HindiDictation } from './hindi-dictation';

export function AskForm() {
  const [question, setQuestion] = useState('');
  const [result, submit, pending] = useActionState(answerFarmQuestion, null);

  return (
    <div className="space-y-5 rounded-2xl border border-farm-outline-variant/30 bg-white p-4 sm:p-6">
      <form action={submit} className="space-y-3">
        <label className="block text-sm font-semibold" htmlFor="farm-question">Your question</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="farm-question" name="question" value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={160} required
            className="min-w-0 flex-1 rounded-lg border border-farm-outline-variant bg-white px-3 py-2 focus-visible:outline-farm-primary"
          />
          <button type="submit" disabled={pending}
            className="rounded-lg bg-farm-primary px-4 py-2 font-semibold text-white disabled:opacity-60">
            {pending ? 'Checking…' : 'Ask'}
          </button>
        </div>
        <HindiDictation onDraft={(draft) => setQuestion(draft.slice(0, 160))} disabled={pending} />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Example questions">
          {farmQuestionExamples.map((example) => (
            <button key={example} type="button" lang="hi" onClick={() => setQuestion(example)}
              className="rounded-lg bg-farm-surface-container px-3 py-2 text-sm hover:bg-farm-secondary-fixed">
              {example}
            </button>
          ))}
        </div>
      </form>
      {result && (
        <div role="status" className="rounded-lg bg-farm-surface-container-low px-4 py-3 text-sm">
          {'error' in result ? result.error : (
            <>
              <p className="font-semibold">{result.label}</p>
              <p className="mt-1 text-2xl font-bold text-farm-primary">{result.value}</p>
              <p className="mt-1 text-farm-on-surface-variant">{result.scope}</p>
              <Link href={result.href} className="mt-3 inline-block font-semibold text-farm-primary underline">
                Open records
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
