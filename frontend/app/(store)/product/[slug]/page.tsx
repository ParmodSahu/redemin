import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ProductGrid, WishButton } from '@/components/product-card';
import { Buy } from '@/components/product-buy';
import { Gallery, PincodeCheck } from '@/components/product-extras';
import { Badge, Notice, Stars } from '@/components/ui';
import { date } from '@/lib/format';
import { get, getSettings, SITE_URL } from '@/lib/server';
import type { Product, Review } from '@/lib/types';

type Props = { params: Promise<{ slug: string }> };
const load = async (p: Props['params']) => get<Product>(`/products/${encodeURIComponent((await p).slug)}`);
const absolute = (u: string) => (u.startsWith('http') ? u : SITE_URL + u);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load(params);
  if (!p) return {};
  const title = p.metaTitle ?? p.name;
  const description = p.metaDescription ?? p.description.split('\n')[0]!.slice(0, 160);
  return {
    title,
    description,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: { title, description, url: `/product/${p.slug}`, images: p.images.map((i) => i.url) },
    robots: p.isDemo ? { index: false } : undefined,
  };
}
const Detail = ({ title, text, open }: { title: string; text: string; open?: boolean }) =>
  text ? (
    <details open={open} className="group border-b border-line py-1">
      <summary className="flex min-h-12 list-none items-center justify-between font-display text-lg font-semibold text-denim [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-2xl leading-none font-normal group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="pb-4 whitespace-pre-line">{text}</div>
    </details>
  ) : null;

export default async function ProductPage({ params }: Props) {
  const p = await load(params);
  if (!p) notFound();
  const [reviews, { brand, shipping }] = await Promise.all([get<Review[]>(`/products/${p.id}/reviews`), getSettings()]);
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      description: p.description,
      image: p.images.map((i) => absolute(i.url)),
      sku: p.variants[0]?.sku,
      material: 'Reused denim',
      category: p.category.name,
      brand: { '@type': 'Brand', name: brand.name },
      ...(p.ratingCount > 0 && {
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: p.ratingAvg.toFixed(1),
          reviewCount: p.ratingCount,
        },
      }),
      offers: p.variants.map((v) => ({
        '@type': 'Offer',
        sku: v.sku,
        priceCurrency: 'INR',
        price: (v.price / 100).toFixed(2),
        availability: `https://schema.org/${v.stock ? 'InStock' : 'OutOfStock'}`,
        url: `${SITE_URL}/product/${p.slug}`,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        ['Shop', '/shop'],
        [p.category.name, `/shop?category=${p.category.slug}`],
        [p.name, `/product/${p.slug}`],
      ].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_URL + item })),
    },
  ];
  return (
    <div className="wrap py-8">
      {/* "<" is escaped so product text can never close the script tag. Sample products are not described to search engines. */}
      {!p.isDemo && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replaceAll('<', '\\u003c') }}
        />
      )}
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-soft">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link href="/shop" className="underline">
              Shop
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/shop?category=${p.category.slug}`} className="underline">
              {p.category.name}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page">{p.name}</li>
        </ol>
      </nav>
      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
        <Gallery images={p.images} />
        <div>
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-3xl sm:text-4xl">{p.name}</h1>
            <WishButton product={p} className="border border-line" />
          </div>
          <div className="mt-3 mb-5 flex flex-wrap items-center gap-3">
            <a href="#reviews">
              <Stars value={p.ratingAvg} count={p.ratingCount} />
            </a>
            {p.isDemo && <Badge tone="amber">Sample product, not real stock</Badge>}
          </div>
          <Buy product={p} />
          {p.isCustomizable && (
            <p className="mt-4">
              Want initials, patches or your own jeans used?{' '}
              <Link href="/custom-bag" className="link">
                Send a custom bag enquiry
              </Link>
            </p>
          )}
          <div className="mt-6">
            <Notice tone="warn">
              <strong>One of a kind.</strong> Every bag is cut from different jeans, so the colour, texture and
              stitching pattern of yours will differ from the pictures.
            </Notice>
          </div>
          <PincodeCheck />
          <div className="mt-6 border-t border-line">
            <Detail title="Description" text={p.description} open />
            <Detail title="Materials" text={p.materials} />
            <Detail title="Dimensions" text={p.dimensions} />
            <Detail title="Care instructions" text={p.care} />
            <Detail
              title="Shipping and returns"
              text={`Delivery is usually estimated at ${shipping.minDays} to ${shipping.maxDays} days. ${shipping.freeAbovePaise ? `Shipping is free on orders above ₹${(shipping.freeAbovePaise / 100).toLocaleString('en-IN')}.` : ''}\n${shipping.returnWindowDays ? `You can request a return within ${shipping.returnWindowDays} days of delivery.${p.isCustomizable ? ' Bags made to your own design can only be returned if they arrive damaged or faulty.' : ''}` : 'This item cannot be returned.'}`}
            />
          </div>
        </div>
      </div>
      <section id="reviews" className="mt-16 scroll-mt-28 border-t border-line pt-10">
        <h2 className="text-3xl">Customer reviews</h2>
        {reviews?.length ? (
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {reviews.map((r) => (
              <li key={r.id} className="card p-5">
                <Stars value={r.rating} />
                {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                <p className="mt-1 whitespace-pre-line">{r.body}</p>
                <p className="mt-3 text-sm text-ink-soft">
                  {r.author}, verified buyer, {date(r.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-ink-soft">
            No reviews yet. Customers can review this bag from their account once it has been delivered.
          </p>
        )}
      </section>
      {p.related.length > 0 && (
        <section className="mt-16">
          <h2 className="mb-6 text-3xl">You may also like</h2>
          <ProductGrid items={p.related} />
        </section>
      )}
    </div>
  );
}
