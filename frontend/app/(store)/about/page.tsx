import type { Metadata } from 'next';
import Link from 'next/link';
import { TextPage } from '@/components/text-page';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'About us', alternates: { canonical: '/about' } };
export default async function About() {
  const { about } = await getSettings();
  return (
    <TextPage {...about}>
      <div className="wrap flex flex-wrap gap-3 pb-16">
        <Link href="/our-story" className="btn btn-primary">
          Read our story
        </Link>
        <Link href="/shop" className="btn btn-outline">
          Shop bags
        </Link>
      </div>
    </TextPage>
  );
}
