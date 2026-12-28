import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountView } from '@/components/account-view';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'My account', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <AccountView />
    </Suspense>
  );
}
