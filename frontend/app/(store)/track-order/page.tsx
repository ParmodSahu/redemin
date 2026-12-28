import type { Metadata } from 'next';
import { Suspense } from 'react';
import { TrackView } from '@/components/order-view';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Track your order', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <TrackView />
    </Suspense>
  );
}
