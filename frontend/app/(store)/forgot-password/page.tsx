import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ForgotView } from '@/components/auth-views';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Forgot password', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <ForgotView />
    </Suspense>
  );
}
