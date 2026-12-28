import type { Metadata } from 'next';
import { ShopView } from '@/components/shop-view';
import { get } from '@/lib/server';
import type { Card, Filters, Paged } from '@/lib/types';

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(',') : v) ?? '';

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const s = await searchParams;
  const filters = await get<Filters>('/products/filters', 60);
  const cat = filters?.categories.find((c) => c.slug === s.category);
  // Filter combinations are endless, so only the shop and its categories are offered to search engines.
  const plain = Object.keys(s).every((k) => k === 'category' || k === 'page');
  return {
    title: s.q ? `Search: ${one(s.q)}` : (cat?.name ?? 'Shop denim bags'),
    description: cat?.description ?? 'Totes, slings, backpacks, laptop bags and pouches made from reused jeans.',
    alternates: { canonical: cat ? `/shop?category=${cat.slug}` : '/shop' },
    robots: plain ? undefined : { index: false },
  };
}
export default async function Shop({ searchParams }: { searchParams: Search }) {
  const s = await searchParams;
  const q = new URLSearchParams();
  for (const k of ['q', 'category', 'colour', 'size', 'minPrice', 'maxPrice', 'availability', 'sort', 'page'])
    if (one(s[k])) q.set(k, one(s[k]));
  const [data, filters] = await Promise.all([
    get<Paged<Card>>(`/products?${q}`),
    get<Filters>('/products/filters', 60),
  ]);
  return <ShopView data={data!} filters={filters!} />;
}
