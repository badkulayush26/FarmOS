import { Suspense } from 'react';
import { releaseFeatureEnabled } from '@/lib/release-features';
import { AuthContent } from './auth-content';

export const dynamic = 'force-dynamic';

export default async function AuthPage() {
  const phoneEnabled = await releaseFeatureEnabled('phone_otp');

  return (
    <Suspense fallback={<div className="min-h-screen bg-farm-background" />}>
      <AuthContent phoneEnabled={phoneEnabled} />
    </Suspense>
  );
}
