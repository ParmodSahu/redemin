import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Newsletter } from '@/components/footer';
import { HeroStitch } from '@/components/hero-stitch';
import { ProductGrid } from '@/components/product-card';
import { Stars } from '@/components/ui';
import { get, getSettings } from '@/lib/server';
import type { Card, CollectionCard, Filters, Paged, Review } from '@/lib/types';

const Head = ({ title, href, link }: { title: string; href?: string; link?: string }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
    <h2 className="text-3xl sm:text-4xl">{title}</h2>
    {href && (
      <Link href={href} className="link">
        {link}
      </Link>
    )}
  </div>
);
const Section = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`py-14 sm:py-20 ${className}`}>
    <div className="wrap">{children}</div>
  </section>
);

export default async function Home() {
  const [{ home, sustainability }, filters, popular, featured, newest, collections, reviews] = await Promise.all([
    getSettings(),
    get<Filters>('/products/filters'),
    get<Paged<Card>>('/products?sort=popular&limit=4&availability=in'),
    get<Paged<Card>>('/products?featured=true&limit=4'),
    get<Paged<Card>>('/products?sort=newest&limit=4'),
    get<CollectionCard[]>('/collections'),
    get<Review[]>('/reviews/latest'),
  ]);
  const selling = popular!.items.filter((p) => p.hasSales);
  return (
    <>
      <section className="cloth overflow-hidden text-white">
        <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
          <div className="flex flex-col justify-center px-4 pt-12 pb-10 sm:px-8 lg:py-24 lg:pl-[max(2rem,calc((100vw-1240px)/2+2rem))]">
            <h1 className="max-w-[11ch] text-[clamp(2.9rem,7.2vw,5.6rem)] leading-[.98]! text-cream!">
              {home.heroHeadline}
            </h1>
            <HeroStitch />
            <p className="max-w-[46ch] text-lg text-cream/95 sm:text-xl">{home.heroDescription}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/shop" className="btn btn-thread">
                {home.primaryButton}
              </Link>
              <Link href="/our-story" className="btn btn-light">
                {home.secondaryButton}
              </Link>
            </div>
          </div>
          <div className="relative aspect-4/3 lg:aspect-auto lg:min-h-[620px]">
            {home.heroImage && (
              <Image
                src={home.heroImage}
                alt="A denim backpack, tote and small shoulder bag beside a stack of folded jeans"
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 55vw"
                className="object-cover object-[45%_70%]"
              />
            )}
          </div>
        </div>
        <div className="seam" />
      </section>

      <Section>
        <Head title="Find your kind of bag" href="/shop" link="Shop all bags" />
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {filters!.categories.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/shop?category=${c.slug}`}
                className="group flex h-full flex-col overflow-hidden rounded-[14px] bg-denim"
              >
                <div className="relative aspect-[5/4] w-full shrink-0 bg-linen">
                  {c.imageUrl && (
                    <Image
                      src={c.imageUrl}
                      alt=""
                      fill
                      sizes="(max-width: 1024px) 50vw, 300px"
                      className="object-cover"
                    />
                  )}
                </div>
                <div className="cloth flex-1 px-4 py-3 text-white">
                  <h3 className="text-lg text-white! group-hover:underline group-hover:decoration-thread group-hover:decoration-dashed group-hover:underline-offset-4 sm:text-xl">
                    {c.name}
                  </h3>
                  <p className="mt-1 text-sm text-cream/90 max-sm:hidden">{c.description}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section className="bg-linen">
        <Head
          title={selling.length >= 2 ? 'Best sellers' : 'Featured bags'}
          href="/shop?sort=popular"
          link="See popular bags"
        />
        <ProductGrid items={selling.length >= 2 ? selling : featured!.items} />
      </Section>
      <Section>
        <Head title="New arrivals" href="/shop?sort=newest" link="See what is new" />
        <ProductGrid items={newest!.items} />
      </Section>

      {collections!.length > 0 && (
        <Section className="pt-0!">
          <Head title="Collections" href="/collections" link="All collections" />
          <div className="grid gap-4 md:grid-cols-3">
            {collections!.slice(0, 3).map((c, i) => (
              <Link
                key={c.slug}
                href={`/collections/${c.slug}`}
                className={`group relative flex min-h-72 items-end overflow-hidden rounded-[14px] bg-navy ${i === 0 ? 'md:col-span-3 md:min-h-96' : i === 1 ? 'md:col-span-2' : ''}`}
              >
                {c.imageUrl && (
                  <Image
                    src={i === 0 ? c.imageUrl.replace(/(\/demo\/.*)\.webp$/, '$1-detail.webp') : c.imageUrl}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100vw, 1240px"
                    className="object-cover"
                  />
                )}
                <div className="relative m-3 max-w-sm rounded-[10px] bg-cream p-5">
                  <h3 className="text-2xl group-hover:underline group-hover:decoration-thread">{c.name}</h3>
                  <p className="mt-1 text-ink-soft">{c.description}</p>
                </div>
              </Link>
            ))}
          </div>
        </Section>
      )}

      <section className="cloth-dark text-cream">
        <div className="seam" />
        <div className="wrap grid gap-10 py-16 sm:py-20 lg:grid-cols-[1fr_1.7fr]">
          <h2 className="text-4xl text-cream! sm:text-5xl">{home.whyTitle}</h2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {home.why.map((w) => (
              <div key={w.title} className="border-t-2 border-dashed border-thread/70 pt-4">
                <dt className="font-display text-xl font-semibold">{w.title}</dt>
                <dd className="mt-1.5 text-cream/90">{w.text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="seam" />
      </section>

      <Section>
        <Head title={home.processTitle} href="/sustainability" link="Read the full process" />
        <ol className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
          {home.process.map((s, i) => (
            <li key={s.title} className="relative">
              <div className="mb-4 flex items-center gap-3" aria-hidden>
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-denim font-display text-lg font-bold text-white ring-2 ring-thread ring-offset-3 ring-offset-cream">
                  {i + 1}
                </span>
                <span className="h-0 flex-1 border-t-2 border-dashed border-thread" />
              </div>
              <h3 className="text-xl">{s.title}</h3>
              <p className="mt-1.5 text-ink-soft">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      <section className="bg-green text-white">
        <div className="wrap grid items-center gap-8 py-14 md:grid-cols-[1fr_1.3fr]">
          <h2 className="text-3xl text-white! sm:text-4xl">Our environmental impact</h2>
          {sustainability.stats.length ? (
            <dl className="grid gap-6 sm:grid-cols-2">
              {sustainability.stats.map((s) => (
                <div key={s.label}>
                  <dd className="font-display text-4xl font-bold">{s.value}</dd>
                  <dt className="mt-1 font-medium">{s.label}</dt>
                  <p className="mt-1 text-sm">Source: {s.source}</p>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-lg">
              We only publish figures we can back with our own records. Until those are ready, you can read how each bag
              is made and which parts are reused or new.{' '}
              <Link href="/sustainability" className="font-semibold underline underline-offset-4">
                See how we work
              </Link>
            </p>
          )}
        </div>
      </section>

      <Section>
        <Head title="What customers say" />
        {reviews!.length ? (
          <ul className="grid gap-5 md:grid-cols-3">
            {reviews!.map((r) => (
              <li key={r.id} className="card p-5">
                <Stars value={r.rating} />
                <p className="mt-2 font-semibold">{r.title}</p>
                <p className="mt-1">{r.body}</p>
                <p className="mt-3 text-sm text-ink-soft">
                  {r.author}, verified buyer of{' '}
                  <Link href={`/product/${r.product!.slug}`} className="underline">
                    {r.product!.name}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="max-w-xl text-lg text-ink-soft">
            No reviews yet. Only customers whose order has been delivered can write one, so everything you read here
            will be from a real owner.
          </p>
        )}
      </Section>

      {home.offerVisible && (
        <section className="wrap pb-16">
          <div className="grid overflow-hidden rounded-[14px] bg-linen md:grid-cols-2">
            {home.offerImage && (
              <div className="relative aspect-4/3 md:aspect-auto md:min-h-96">
                <Image
                  src={home.offerImage}
                  alt=""
                  fill
                  sizes="(max-width: 768px) 100vw, 600px"
                  className="object-cover"
                />
              </div>
            )}
            <div className="flex flex-col items-start justify-center gap-4 p-7 sm:p-12">
              <h2 className="text-3xl sm:text-4xl">{home.offerTitle}</h2>
              <p className="text-lg text-ink-soft">{home.offerText}</p>
              {home.offerLink && (
                <Link href={home.offerLink} className="btn btn-primary">
                  Tell us your idea
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {home.gallery.length > 0 && (
        <Section className="pt-0!">
          <Head title="On Instagram" />
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {home.gallery.map((g, i) => (
              <li key={i}>
                <a href={g.link || '#'} className="relative block aspect-square overflow-hidden rounded-[10px]">
                  <Image
                    src={g.image}
                    alt={g.alt}
                    fill
                    sizes="(max-width: 768px) 50vw, 300px"
                    className="object-cover"
                  />
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <section className="cloth text-white">
        <div className="seam" />
        <div className="wrap grid items-center gap-6 py-14 md:grid-cols-2">
          <div>
            <h2 className="text-3xl text-white!">Hear about new bags first</h2>
            <p className="mt-2 text-cream/95">
              Occasional emails about new batches, repairs and how the bags are made.
            </p>
          </div>
          <Newsletter />
        </div>
      </section>
    </>
  );
}
