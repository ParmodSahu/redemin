import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginView } from '@/components/auth-views';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Log in', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <LoginView />
    </Suspense>
  );
}
