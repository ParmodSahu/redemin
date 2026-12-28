import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { get } from '@/lib/server';
import type { CollectionCard } from '@/lib/types';
export const metadata: Metadata = {
  title: 'Collections',
  description: 'Denim bags grouped by how you use them.',
  alternates: { canonical: '/collections' },
};
export default async function Collections() {
  const items = (await get<CollectionCard[]>('/collections'))!;
  return (
    <div className="wrap py-10">
      <h1 className="text-4xl sm:text-5xl">Collections</h1>
      <p className="mt-3 max-w-xl text-lg text-ink-soft">Bags grouped by how you will use them.</p>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2">
        {items.map((c) => (
          <li key={c.slug}>
            <Link href={`/collections/${c.slug}`} className="group card flex h-full overflow-hidden">
              <div className="relative w-2/5 shrink-0 bg-linen">
                {c.imageUrl && <Image src={c.imageUrl} alt="" fill sizes="260px" className="object-cover" />}
              </div>
              <div className="flex min-h-44 flex-col justify-center p-6">
                <h2 className="text-2xl group-hover:underline group-hover:decoration-thread">{c.name}</h2>
                <p className="mt-2 text-ink-soft">{c.description}</p>
                <p className="mt-3 text-sm font-semibold">
                  {c.count} {c.count === 1 ? 'bag' : 'bags'}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
