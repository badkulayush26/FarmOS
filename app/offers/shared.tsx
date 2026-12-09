import Link from 'next/link';
import type { ReactNode } from 'react';
import { signOutAction } from '@/lib/auth-actions';

export const cardClass = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6';
export const buttonClass = 'rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
export const secondaryButton = 'rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
export const linkClass = 'font-semibold text-primary underline underline-offset-4';
const date = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});
const messages = {
  invalid: 'Check the entered details and confirm your choice.',
  failed: 'The change could not be saved. Check whether it is still available and try again.',
  granted: 'You opted in to aggregate reporting for this offer.',
  withdrawn: 'Reporting choice withdrawn.',
  requested: 'Your callback request was submitted.',
  canceled: 'Your callback request was canceled.',
  completed: 'You marked the callback complete.',
};

export type OfferSearch = Promise<{ status?: string | string[] }>;

export function offerDate(value: string) {
  return `${date.format(new Date(value))} IST`;
}

export function PageFrame({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-8 md:py-10">{children}</div>;
}

export function StandaloneOfferShell({ children }: { children: ReactNode }) {
  return <>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Link href="/" className="font-semibold text-primary">FarmOS</Link>
        <form action={signOutAction}><button className={secondaryButton}>Sign out</button></form>
      </div>
    </header>
    <main>{children}</main>
  </>;
}

export function OfferNotice({ status }: { status?: string | string[] }) {
  if (typeof status !== 'string' || !Object.hasOwn(messages, status)) return null;
  const failure = status === 'failed' || status === 'invalid';
  return <p role={failure ? 'alert' : 'status'} className={failure ? 'rounded-xl bg-red-50 p-3 text-sm text-red-900' : 'rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900'}>
    {messages[status as keyof typeof messages]}
  </p>;
}

export function ReadError({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{children}</p>;
}
