import { Sidebar } from '@/components/layout/sidebar';
import { TopNav } from '@/components/layout/top-nav';
import { WorkspaceProvider } from '@/components/layout/workspace-scope';
import { getReleaseFeatures } from '@/lib/release-features';
import type { Membership } from '@/lib/types';

/*
  Server component. Pages fetch their own data and hand the membership down,
  so the shell renders with the farm name already in the HTML — no flash of
  "loading…" in the sidebar on every navigation.
*/
export async function AppShell({
  membership,
  children,
}: {
  membership: Membership;
  children: React.ReactNode;
}) {
  const features = await getReleaseFeatures();
  return (
    <>
      <Sidebar membership={membership} features={features} />
      <div className="md:ml-64 min-h-screen flex flex-col">
        <TopNav membership={membership} />
        <WorkspaceProvider organizationId={membership.organization.id}>
          <main className="flex-1">{children}</main>
        </WorkspaceProvider>
      </div>
    </>
  );
}
