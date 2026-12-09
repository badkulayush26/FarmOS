'use client';

import { useSyncExternalStore } from 'react';

const storageKey = 'farmos-language';
const changeEvent = 'farmos-language-change';

function readLanguage() {
  try {
    return window.localStorage.getItem(storageKey) === 'hi' ? 'hi' : 'en';
  } catch {
    return 'en';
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
    <label className="flex items-center gap-2 text-sm font-semibold">
      <span className="sr-only">{language === 'hi' ? 'भाषा' : 'Language'}</span>
      <select
        value={language}
        onChange={(event) => {
          window.localStorage.setItem(storageKey, event.currentTarget.value);
          window.dispatchEvent(new Event(changeEvent));
        }}
        className="min-h-11 rounded-lg border border-farm-outline-variant bg-white px-2 text-farm-on-surface focus:ring-2 focus:ring-farm-primary"
      >
        <option lang="en" value="en">English</option>
        <option lang="hi" value="hi">हिन्दी</option>
      </select>
    </label>
  );
}
