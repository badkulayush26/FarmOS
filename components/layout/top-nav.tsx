'use client';

import Link from 'next/link';
import { useState } from 'react';
import { signOutAction } from '@/lib/auth-actions';
import { roleLabels } from '@/lib/constants';
import { LanguageChoice, useAdoptionLanguage } from '@/lib/adoption-language';
import { useUiText } from '@/lib/ui-language';
import type { Membership } from '@/lib/types';

export function TopNav({ membership }: { membership: Membership }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const language = useAdoptionLanguage();
  const t = useUiText();

  const label = membership.farm?.name ?? membership.organization.name;
  const place = [membership.farm?.village, membership.farm?.district]
    .filter(Boolean)
    .join(', ');
  const initials = label.slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 w-full z-40 bg-farm-surface/90 backdrop-blur-md border-b border-farm-outline-variant/20 flex justify-between items-center gap-2 h-16 pr-2 sm:pr-gutter pl-16 md:pl-gutter">
      <div className="min-w-0">
        <p className="text-sm font-bold text-farm-on-surface truncate">{label}</p>
        <p className="text-[11px] text-farm-outline truncate">
          {place || t('Add your village in Settings')}
          {membership.activeSeason && ` • ${membership.activeSeason.name}`}
        </p>
      </div>

      <div className="flex items-center gap-2 sm:gap-sm shrink-0">
        <Link
          href="/planner"
          className="hidden sm:inline-flex items-center gap-2 bg-farm-primary text-white px-4 py-2 rounded-lg text-xs font-bold hover:brightness-110 transition-all"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          {t('New work')}
        </Link>
        <LanguageChoice language={language} />

        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={t('Account menu')}
            className="w-10 h-10 rounded-full border-2 border-farm-primary/20 bg-farm-primary/10 flex items-center justify-center text-farm-primary font-bold text-sm hover:border-farm-primary/40 transition-colors"
          >
            {initials}
          </button>

          {menuOpen && (
            <>
              <button
                aria-label={t('Close menu')}
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-12 w-56 bg-white rounded-xl shadow-2xl border border-farm-outline-variant/20 z-50 overflow-hidden">
                <div className="p-4 border-b border-farm-outline-variant/20">
                  <p className="text-sm font-bold text-farm-on-surface truncate">{label}</p>
                  <p className="text-xs text-farm-outline">{t(roleLabels[membership.role])}</p>
                </div>
                <Link
                  href="/settings"
                  onClick={() => setMenuOpen(false)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-farm-on-surface hover:bg-farm-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">settings</span>
                  {t('Settings')}
                </Link>
                <form action={signOutAction}>
                  <button
                    type="submit"
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition-colors border-t border-farm-outline-variant/20"
                  >
                    <span className="material-symbols-outlined text-[18px]">logout</span>
                    {t('Sign out')}
                  </button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
