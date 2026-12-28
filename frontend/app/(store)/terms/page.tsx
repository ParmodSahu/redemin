import type { Metadata } from 'next';
import { Policy } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Terms and conditions', alternates: { canonical: '/terms' } };
export default async function Page() {
  return <Policy title="Terms and conditions" text={(await getSettings()).policies.terms} />;
}
