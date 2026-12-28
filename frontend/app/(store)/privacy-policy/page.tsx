import type { Metadata } from 'next';
import { Policy } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Privacy policy', alternates: { canonical: '/privacy-policy' } };
export default async function Page() {
  return <Policy title="Privacy policy" text={(await getSettings()).policies.privacy} />;
}
