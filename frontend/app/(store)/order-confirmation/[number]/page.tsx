import type { Metadata } from 'next';
import { OrderView } from '@/components/order-view';
export const metadata: Metadata = { title: 'Your order', robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ number: string }> }) {
  return (
    <div className="wrap max-w-5xl! py-10">
      <OrderView number={(await params).number} confirmation />
    </div>
  );
}
