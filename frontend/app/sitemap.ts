import type { MetadataRoute } from 'next';
import { get, SITE_URL } from '@/lib/server';
import type { CollectionCard, Filters } from '@/lib/types';
export const dynamic = 'force-dynamic';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, collections, filters] = await Promise.all([
    get<{ slug: string; updatedAt: string }[]>('/sitemap'),
    get<CollectionCard[]>('/collections'),
    get<Filters>('/products/filters'),
  ]);
  return [
    ...[
      '',
      '/shop',
      '/collections',
      '/about',
      '/our-story',
      '/sustainability',
      '/contact',
      '/faq',
      '/donate-denim',
      '/custom-bag',
      '/privacy-policy',
      '/terms',
      '/shipping-policy',
      '/return-policy',
    ].map((p) => ({ url: SITE_URL + p })),
    ...filters!.categories.map((c) => ({ url: `${SITE_URL}/shop?category=${c.slug}` })),
    ...collections!.map((c) => ({ url: `${SITE_URL}/collections/${c.slug}` })),
    ...products!.map((p) => ({ url: `${SITE_URL}/product/${p.slug}`, lastModified: p.updatedAt })),
  ];
}
