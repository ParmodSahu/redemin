import type { Metadata } from 'next';
import { Policy } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Return and refund policy', alternates: { canonical: '/return-policy' } };
export default async function Page() {
  return <Policy title="Return and refund policy" text={(await getSettings()).policies.returns} />;
}
