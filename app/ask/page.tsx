import { AppShell } from '@/components/layout/app-shell';
import { requireMembership } from '@/lib/queries';
import { AskForm } from './ask-form';

export const dynamic = 'force-dynamic';

export default async function AskPage() {
  const membership = await requireMembership();
  return (
    <AppShell membership={membership}>
      <section className="mx-auto w-full max-w-2xl p-gutter">
        <h2 className="mb-2 text-3xl font-bold tracking-tight">Ask FarmOS</h2>
        <p className="mb-6 text-sm text-farm-on-surface-variant">
          Ask about your recorded seasonal expenses, wages due or diesel fills.
        </p>
        <AskForm />
      </section>
    </AppShell>
  );
}
