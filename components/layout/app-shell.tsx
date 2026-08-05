import { Sidebar } from '@/components/layout/sidebar';
import { TopNav } from '@/components/layout/top-nav';
import type { Membership } from '@/lib/types';

/*
  Server component. Pages fetch their own data and hand the membership down,
  so the shell renders with the farm name already in the HTML — no flash of
  "loading…" in the sidebar on every navigation.
*/
export function AppShell({
  membership,
  children,
}: {
  membership: Membership;
  children: React.ReactNode;
}) {
  return (
    <>
      <Sidebar membership={membership} />
      <div className="md:ml-64 min-h-screen flex flex-col">
        <TopNav membership={membership} />
        <main className="flex-1">{children}</main>
      </div>
    </>
  );
}
