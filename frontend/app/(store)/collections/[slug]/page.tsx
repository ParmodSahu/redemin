import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductGrid } from '@/components/product-card';
import { get } from '@/lib/server';
import type { Card, CollectionCard, Paged } from '@/lib/types';
type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await get<CollectionCard[]>('/collections'))!.find((c) => c.slug === slug);
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await find((await params).slug);
  return c
    ? { title: c.name, description: c.description ?? undefined, alternates: { canonical: `/collections/${c.slug}` } }
    : {};
}
export default async function CollectionPage({ params }: Props) {
  const c = await find((await params).slug);
  if (!c) notFound();
  const data = (await get<Paged<Card>>(`/products?collection=${c.slug}&limit=48`))!;
  return (
    <div className="wrap py-10">
      <Link href="/collections" className="link text-sm">
        All collections
      </Link>
      <h1 className="mt-3 text-4xl sm:text-5xl">{c.name}</h1>
      <p className="mt-3 mb-8 max-w-xl text-lg text-ink-soft">{c.description}</p>
      {data.items.length ? <ProductGrid items={data.items} priority={4} /> : <p>No bags in this collection yet.</p>}
    </div>
  );
}
