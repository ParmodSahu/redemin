import type { Metadata } from 'next';
import Link from 'next/link';
import { TextPage } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Our story', alternates: { canonical: '/our-story' } };
export default async function Story() {
  const { story } = await getSettings();
  return (
    <TextPage {...story}>
      <div className="wrap flex flex-wrap gap-3 pb-16">
        <Link href="/sustainability" className="btn btn-primary">
          See how a bag is made
        </Link>
        <Link href="/donate-denim" className="btn btn-outline">
          Donate old jeans
        </Link>
      </div>
    </TextPage>
  );
}
