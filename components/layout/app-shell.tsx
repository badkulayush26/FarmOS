'use client';

import { Sidebar } from '@/components/layout/sidebar';
import { TopNav } from '@/components/layout/top-nav';
import { CommandPalette } from '@/components/layout/command-palette';
import { FAB } from '@/components/layout/fab';

export function AppShell({
  children,
  searchPlaceholder,
  onSearchChange,
}: {
  children: React.ReactNode;
  searchPlaceholder?: string;
  onSearchChange?: (val: string) => void;
}) {
  return (
    <>
      <Sidebar />
      <main className="ml-64 min-h-screen flex flex-col">
        <TopNav searchPlaceholder={searchPlaceholder} onSearchChange={onSearchChange} />
        {children}
      </main>
      <CommandPalette />
      <FAB />
    </>
  );
}
