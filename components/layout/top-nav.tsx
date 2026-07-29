'use client';

import { useRouter } from 'next/navigation';
import { useState, useCallback } from 'react';
import { farmProfile } from '@/lib/farmos-data';
import { useAuth } from '@/components/auth-provider';

export function TopNav({
  searchPlaceholder = 'Search...',
  onSearchChange,
}: {
  searchPlaceholder?: string;
  onSearchChange?: (val: string) => void;
}) {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [query, setQuery] = useState('');
  const [showUserMenu, setShowUserMenu] = useState(false);

  const openCommandPalette = useCallback(() => {
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  }, []);

  const handleSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (query.trim()) {
        router.push(`/fields?q=${encodeURIComponent(query)}`);
      }
    },
    [query, router]
  );

  const displayName = user?.email?.split('@')[0] ?? 'Owner';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 w-full z-40 bg-farm-surface/80 backdrop-blur-md border-b border-farm-outline-variant/20 flex justify-between items-center h-16 px-gutter">
      <div className="flex items-center flex-1 max-w-xl">
        <div className="relative w-full group">
          <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-farm-outline text-xl">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              onSearchChange?.(e.target.value);
            }}
            className="w-full bg-farm-surface-container-low border-none rounded-full pl-10 pr-4 py-2 text-sm focus:ring-2 focus:ring-farm-primary/20 transition-all outline-none"
            placeholder={searchPlaceholder}
          />
        </div>
      </div>
      <div className="flex items-center gap-md">
        <div className="flex items-center gap-sm text-farm-on-surface-variant">
          <button className="p-2 rounded-full hover:bg-farm-surface-container-highest transition-colors relative">
            <span className="material-symbols-outlined cursor-pointer hover:text-farm-primary transition-colors">
              notifications
            </span>
            <span className="absolute top-2 right-2 w-2 h-2 bg-farm-error rounded-full" />
          </button>
          <button
            onClick={openCommandPalette}
            className="p-2 rounded-full hover:bg-farm-surface-container-highest transition-colors"
          >
            <span className="material-symbols-outlined cursor-pointer hover:text-farm-primary transition-colors">
              communities
            </span>
          </button>
          <button className="p-2 rounded-full hover:bg-farm-surface-container-highest transition-colors">
            <span className="material-symbols-outlined cursor-pointer hover:text-farm-primary transition-colors">
              apps
            </span>
          </button>
        </div>
        <div className="h-8 w-px bg-farm-outline-variant/30 mx-2" />
        <div className="relative flex items-center gap-sm">
          <div className="text-right hidden lg:block">
            <p className="text-xs font-bold text-farm-on-surface capitalize">{displayName}</p>
            <p className="text-[10px] text-farm-outline uppercase tracking-widest">
              {farmProfile.farmName}
            </p>
          </div>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="w-10 h-10 rounded-full border-2 border-farm-primary/20 overflow-hidden bg-farm-primary/10 flex items-center justify-center text-farm-primary font-bold text-sm cursor-pointer hover:border-farm-primary/40 transition-colors"
          >
            {initials}
          </button>

          {/* User Dropdown */}
          {showUserMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
              <div className="absolute right-0 top-12 w-56 bg-white rounded-xl shadow-2xl border border-farm-outline-variant/20 z-50 overflow-hidden">
                <div className="p-4 border-b border-farm-outline-variant/20">
                  <p className="text-sm font-bold text-farm-on-surface capitalize">{displayName}</p>
                  <p className="text-xs text-farm-outline truncate">{user?.email}</p>
                </div>
                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    router.push('/settings');
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-farm-on-surface hover:bg-farm-surface-container transition-colors"
                >
                  <span className="material-symbols-outlined text-[18px]">settings</span>
                  Settings
                </button>
                <button
                  onClick={() => {
                    setShowUserMenu(false);
                    signOut();
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition-colors border-t border-farm-outline-variant/20"
                >
                  <span className="material-symbols-outlined text-[18px]">logout</span>
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

