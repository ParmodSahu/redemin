import type { Metadata } from 'next';
import { Policy } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Shipping policy', alternates: { canonical: '/shipping-policy' } };
export default async function Page() {
  return <Policy title="Shipping policy" text={(await getSettings()).policies.shipping} />;
}
