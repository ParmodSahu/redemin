import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CartView } from '@/components/cart-view';
import { Loading } from '@/components/ui';
export const metadata: Metadata = { title: 'Shopping cart', robots: { index: false } };
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="wrap py-10">
          <Loading />
        </div>
      }
    >
      <CartView />
    </Suspense>
  );
}
