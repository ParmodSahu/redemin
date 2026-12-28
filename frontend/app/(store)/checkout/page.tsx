import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckoutView } from '@/components/checkout-view';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Checkout', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <CheckoutView />
    </Suspense>
  );
}
