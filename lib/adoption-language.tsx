'use client';

import { useSyncExternalStore } from 'react';

const storageKey = 'farmos-language';
const changeEvent = 'farmos-language-change';
const choices = [{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी' }] as const;
let sessionLanguage: 'en' | 'hi';
let storageUnavailable = false;

function readLanguage() {
  if (storageUnavailable) return sessionLanguage;
  try {
    return window.localStorage.getItem(storageKey) === 'hi' ? 'hi' : 'en';
  } catch {
    return sessionLanguage ?? 'en';
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener('storage', callback);
  };
}

export function useAdoptionLanguage(): 'en' | 'hi' {
  return useSyncExternalStore<'en' | 'hi'>(subscribe, readLanguage, () => 'en');
}

export function LanguageChoice({ language }: { language: 'en' | 'hi' }) {
  return (
    <div
      role="group"
      aria-label={language === 'hi' ? 'भाषा' : 'Language'}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-farm-outline-variant/50 bg-farm-surface-container-low p-0.5"
    >
      {choices.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          lang={value}
          aria-pressed={language === value}
          onClick={() => {
            sessionLanguage = value;
            try {
              window.localStorage.setItem(storageKey, value);
            } catch {
              storageUnavailable = true;
            }
            window.dispatchEvent(new Event(changeEvent));
          }}
          className="min-h-[44px] min-w-[44px] rounded-lg px-1.5 text-xs font-semibold text-farm-on-surface-variant transition-colors hover:bg-farm-surface-container aria-pressed:bg-farm-primary aria-pressed:text-white aria-pressed:hover:bg-farm-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-farm-primary sm:px-2.5"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
