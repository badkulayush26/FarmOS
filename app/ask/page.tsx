import { AppShell } from '@/components/layout/app-shell';
import Link from 'next/link';
import { requireMembership } from '@/lib/queries';
import { releaseFeatureEnabled, requireReleaseFeature } from '@/lib/release-features';
import { AskForm } from './ask-form';

export const dynamic = 'force-dynamic';

export default async function AskPage() {
  await requireReleaseFeature('ask_farmos');
  const membership = await requireMembership();
  const reviewedGuidance = await releaseFeatureEnabled('reviewed_guidance');
  return (
    <AppShell membership={membership}>
      <section className="mx-auto w-full max-w-2xl p-gutter">
        <h2 className="mb-2 text-3xl font-bold tracking-tight">Ask FarmOS</h2>
        <p className="mb-6 text-sm text-farm-on-surface-variant">
          Ask about your recorded seasonal expenses, wages due or diesel fills.
        </p>
        <AskForm />
        {reviewedGuidance && (
          <Link href="/ask/observations" className="mt-6 inline-block font-semibold text-farm-primary underline">
            Crop observations and expert review
          </Link>
        )}
      </section>
    </AppShell>
  );
}
