import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-farm-background flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-farm-outline-variant/30 shadow-sm p-8 text-center">
        <span className="material-symbols-outlined text-[48px] text-farm-outline-variant">
          explore_off
        </span>
        <h1 className="text-xl font-bold text-farm-on-surface mt-3">Page not found</h1>
        <p className="text-sm text-farm-outline mt-2">
          This page does not exist. It may have been moved.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-farm-primary text-white text-sm font-bold hover:brightness-110 active:scale-95 transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">home</span>
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}
