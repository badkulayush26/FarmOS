'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { navigationItems, roleLabels } from '@/lib/constants';
import { signOutAction } from '@/lib/auth-actions';
import type { Membership } from '@/lib/types';

export function Sidebar({ membership }: { membership: Membership }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex-1 space-y-1 overflow-y-auto">
      {navigationItems.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== '/' && pathname.startsWith(item.href));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${
              active
                ? 'text-white bg-farm-primary/20 border-l-4 border-farm-primary font-semibold'
                : 'text-farm-on-secondary-fixed-variant hover:text-white hover:bg-farm-surface-variant/10 border-l-4 border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const panel = (
    <>
      <div className="px-lg mb-xl">
        <h1 className="text-2xl font-bold text-white tracking-tight">FarmOS</h1>
        <p className="text-farm-primary-fixed-dim text-xs font-medium tracking-wide mt-1 opacity-80 truncate">
          {membership.farm?.name ?? membership.organization.name}
        </p>
        {membership.activeSeason && (
          <p className="text-[10px] text-farm-outline uppercase tracking-widest mt-0.5">
            {membership.activeSeason.name}
          </p>
        )}
      </div>

      {nav}

      <div className="px-md mt-auto pt-lg">
        <div className="px-4 py-3 border-t border-farm-outline-variant/20">
          <p className="text-[10px] text-farm-outline uppercase tracking-widest">
            {roleLabels[membership.role]}
          </p>
          <form action={signOutAction}>
            <button
              type="submit"
              className="w-full flex items-center gap-3 mt-2 text-farm-on-secondary-fixed-variant hover:text-red-400 transition-colors text-sm"
            >
              <span className="material-symbols-outlined text-[20px]">logout</span>
              <span>Sign out</span>
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile: most farmers open this on a phone, so the nav collapses. */}
      <button
        onClick={() => setOpen(true)}
        aria-label="Open menu"
        className="md:hidden fixed top-3 left-3 z-50 w-10 h-10 rounded-lg bg-farm-on-background text-white flex items-center justify-center shadow-lg"
      >
        <span className="material-symbols-outlined">menu</span>
      </button>

      {open && (
        <button
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="md:hidden fixed inset-0 bg-black/50 z-[55]"
        />
      )}

      <aside
        className={`fixed h-screen w-64 left-0 top-0 bg-farm-on-background border-r border-farm-outline-variant/20 flex flex-col py-lg z-[60] transition-transform md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {panel}
      </aside>
    </>
  );
}
