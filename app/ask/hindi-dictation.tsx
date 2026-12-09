'use client';

import { useEffect, useRef, useState } from 'react';

type SpeechResult = Event & {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type LocalSpeechRecognition = {
  lang: string;
  processLocally: boolean;
  onresult: ((event: SpeechResult) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

type RecognitionOptions = { langs: string[]; processLocally: true };
type RecognitionConstructor = {
  new (): LocalSpeechRecognition;
  available?: (options: RecognitionOptions) => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  install?: (options: RecognitionOptions) => Promise<boolean>;
};

const options: RecognitionOptions = { langs: ['hi-IN'], processLocally: true };
const fallback = 'On-device Hindi dictation is unavailable here. You can type in Hindi instead.';

export function HindiDictation({ onDraft, disabled }: { onDraft: (draft: string) => void; disabled?: boolean }) {
  const active = useRef<LocalSpeechRecognition | null>(null);
  const attempt = useRef(0);
  const [phase, setPhase] = useState<'idle' | 'preparing' | 'listening'>('idle');
  const [status, setStatus] = useState('');

  useEffect(() => () => {
    attempt.current += 1;
    active.current?.abort();
  }, []);

  async function dictate() {
    if (phase !== 'idle') {
      attempt.current += 1;
      active.current?.abort();
      active.current = null;
      setPhase('idle');
      setStatus('Dictation cancelled.');
      return;
    }

    const browser = window as Window & {
      SpeechRecognition?: RecognitionConstructor;
      webkitSpeechRecognition?: RecognitionConstructor;
    };
    const recognitionAPI = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!recognitionAPI?.available) {
      setStatus(fallback);
      return;
    }

    const id = ++attempt.current;
    setPhase('preparing');
    setStatus('Preparing on-device Hindi dictation…');
    try {
      const recognition = new recognitionAPI();
      if (!('processLocally' in recognition)) throw new Error('Local recognition unavailable');

      const availability = await recognitionAPI.available(options);
      if (id !== attempt.current) return;
      if (availability !== 'available') {
        if (availability === 'unavailable' || !recognitionAPI.install || !(await recognitionAPI.install(options))) {
          throw new Error('Hindi language pack unavailable');
        }
      }
      if (id !== attempt.current) return;

      let receivedDraft = false;
      let recognitionFailed = false;
      recognition.lang = options.langs[0];
      recognition.processLocally = true;
      recognition.onresult = (event) => {
        if (id !== attempt.current) return;
        const draft = event.results[0]?.[0]?.transcript.trim();
        if (!draft) return;
        receivedDraft = true;
        onDraft(draft);
        setStatus('Review or edit the dictated text before submitting.');
      };
      recognition.onerror = () => {
        if (id !== attempt.current) return;
        recognitionFailed = true;
        setStatus('Dictation failed. Check microphone access or type your text.');
      };
      recognition.onend = () => {
        if (id !== attempt.current) return;
        active.current = null;
        setPhase('idle');
        if (!receivedDraft && !recognitionFailed) setStatus('No speech was detected. Try again or type your text.');
      };
      active.current = recognition;
      recognition.start();
      setPhase('listening');
      setStatus('Listening in Hindi…');
    } catch {
      if (id !== attempt.current) return;
      active.current = null;
      setPhase('idle');
      setStatus(fallback);
    }
  }

  return (
    <div className="space-y-1">
      <button type="button" onClick={dictate} disabled={disabled && phase === 'idle'}
        className="rounded-lg border border-farm-outline-variant px-3 py-2 text-sm font-semibold disabled:opacity-60">
        {phase === 'idle' ? 'Dictate in Hindi' : 'Cancel dictation'}
      </button>
      <p role="status" className="text-sm text-farm-on-surface-variant">{status}</p>
    </div>
  );
}
