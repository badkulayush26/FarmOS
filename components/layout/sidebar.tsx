'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { farmProfile, navigationItems } from '@/lib/farmos-data';
import { useAuth } from '@/components/auth-provider';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  return (
    <aside className="fixed h-screen w-64 left-0 top-0 bg-farm-on-background border-r border-farm-outline-variant/20 flex flex-col py-lg z-50">
      <div className="px-lg mb-xl">
        <h1 className="text-2xl font-bold text-white tracking-tight">FarmOS</h1>
        <p className="text-farm-primary-fixed-dim text-xs font-medium tracking-wider mt-1 opacity-80">
          {farmProfile.farmName}
        </p>
      </div>
      <nav className="flex-1 space-y-1">
        {navigationItems.map((item) => {
          const active = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-2 text-sm transition-colors ${
                active
                  ? 'text-white bg-farm-primary/20 border-l-4 border-farm-primary'
                  : 'text-farm-on-secondary-fixed-variant hover:text-white hover:bg-farm-surface-variant/10'
              }`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="px-md mt-auto pt-lg space-y-1">
        <button
          onClick={() => router.push('/operations')}
          className="w-full mb-lg py-2 bg-farm-primary text-white rounded-lg text-xs font-bold tracking-wider transition-all hover:brightness-110 active:scale-95"
        >
          New Activity
        </button>
        <Link
          href="#"
          className="flex items-center gap-3 px-4 py-2 text-farm-on-secondary-fixed-variant hover:text-white transition-colors text-sm"
        >
          <span className="material-symbols-outlined">help</span>
          <span>Help Center</span>
        </Link>
        <button
          onClick={signOut}
          className="w-full flex items-center gap-3 px-4 py-2 text-farm-on-secondary-fixed-variant hover:text-red-400 transition-colors text-sm"
        >
          <span className="material-symbols-outlined">logout</span>
          <span>Sign Out</span>
        </button>
        {user && (
          <div className="px-4 py-2 border-t border-farm-outline-variant/20 mt-2 pt-3">
            <p className="text-xs font-bold text-white truncate">{user.email}</p>
            <p className="text-[10px] text-farm-outline uppercase tracking-widest">Authenticated</p>
          </div>
        )}
      </div>
    </aside>
  );
}

