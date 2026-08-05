'use client';

import { useEffect } from 'react';

/*
  Anything that throws during rendering lands here. The most likely cause in
  practice is Supabase being unreachable or unconfigured, so the copy points
  at that first instead of showing a stack trace.
*/
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const isConfigError = error.message.includes('Supabase is not configured');

  return (
    <div className="min-h-screen bg-farm-background flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-8 text-center">
        <span className="material-symbols-outlined text-[48px] text-amber-500">
          {isConfigError ? 'settings' : 'cloud_off'}
        </span>

        <h1 className="text-xl font-bold text-farm-on-surface mt-3">
          {isConfigError ? 'App is not set up yet' : 'Something went wrong'}
        </h1>

        <p className="text-sm text-farm-outline mt-2">
          {isConfigError
            ? 'The database connection is missing. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to your .env file and restart.'
            : 'This is usually a network problem. Check your internet and try again.'}
        </p>

        <button
          onClick={reset}
          className="mt-6 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-farm-primary text-white text-sm font-bold hover:brightness-110 active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">refresh</span>
          Try again
        </button>

        {process.env.NODE_ENV === 'development' && (
          <pre className="mt-6 text-left text-[11px] text-farm-outline bg-farm-surface-container rounded-lg p-3 overflow-x-auto">
            {error.message}
          </pre>
        )}
      </div>
    </div>
  );
}
