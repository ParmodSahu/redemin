'use client';
import { Eye, Heart } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import type { Card } from '@/lib/types';
import { offPercent } from '@/lib/format';
import { useApp } from './providers';
import { Buy } from './product-buy';
import { Badge, Dialog, Price, Stars } from './ui';

export function WishButton({ product, className = '' }: { product: { id: string; name: string }; className?: string }) {
  const { wishlist, toggleWish } = useApp();
  const on = wishlist.has(product.id);
  return (
    <button
      className={`icon-btn bg-white/95 text-denim shadow-sm hover:bg-white ${className}`}
      aria-pressed={on}
      aria-label={`Save ${product.name} to wishlist`}
      onClick={() => toggleWish(product.id, product.name)}
    >
      <Heart size={20} className={on ? 'fill-danger text-danger' : ''} />
    </button>
  );
}

export function ProductCard({ product: p, list, priority }: { product: Card; list?: boolean; priority?: boolean }) {
  const { add } = useApp();
  const [quick, setQuick] = useState(false);
  const [busy, setBusy] = useState(false);
  const single = p.variants.length === 1 ? p.variants[0] : null;
  const low = p.inStock && p.variants.every((v) => v.stock === 0 || v.lowStock);
  const onAdd = async () => {
    if (!single) return setQuick(true);
    setBusy(true);
    await add(single.id);
    setBusy(false);
  };
  return (
    <article className={`card group relative flex overflow-hidden ${list ? 'flex-row' : 'flex-col'}`}>
      <div className={`relative shrink-0 overflow-hidden bg-linen ${list ? 'w-32 sm:w-56' : 'aspect-square'}`}>
        <Link href={`/product/${p.slug}`} tabIndex={-1} aria-hidden="true">
          {p.images[0] && (
            <Image
              src={p.images[0].url}
              alt=""
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 300px"
              priority={priority}
              className={`object-cover ${p.inStock ? '' : 'opacity-60'}`}
            />
          )}
        </Link>
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {!p.inStock ? (
            <Badge tone="red">Out of stock</Badge>
          ) : (
            offPercent(p.mrp, p.price) > 0 && <Badge tone="green">Sale</Badge>
          )}
          {p.isDemo && <Badge tone="amber">Sample</Badge>}
        </div>
        {!list && <WishButton product={p} className="absolute top-2 right-2" />}
        {!list && (
          <button
            className="absolute inset-x-3 bottom-3 hidden min-h-11 items-center justify-center gap-2 rounded-lg bg-white/95 text-sm font-semibold text-denim opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100 md:flex"
            onClick={() => setQuick(true)}
          >
            <Eye size={18} aria-hidden />
            Quick view<span className="sr-only"> of {p.name}</span>
          </button>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
        <h3 className="font-sans text-base leading-snug font-semibold tracking-normal text-navy">
          <Link
            href={`/product/${p.slug}`}
            className="hover:underline hover:decoration-thread hover:decoration-2 hover:underline-offset-4"
          >
            {p.name}
          </Link>
        </h3>
        <Stars value={p.ratingAvg} count={p.ratingCount} size={14} />
        <Price price={p.price} mrp={p.mrp} />
        <p
          className={`text-sm ${p.inStock ? (low ? 'font-medium text-brown-ink' : 'text-green-ink') : 'text-ink-soft'}`}
        >
          {!p.inStock ? 'Out of stock' : low ? 'Only a few left' : 'In stock'}
        </p>
        <div className={`mt-auto flex gap-2 pt-2 ${list ? 'max-w-xs' : ''}`}>
          <button className="btn btn-primary btn-sm flex-1" disabled={!p.inStock || busy} onClick={onAdd}>
            {p.inStock ? 'Add to Cart' : 'Sold out'}
            <span className="sr-only">: {p.name}</span>
          </button>
          {list && <WishButton product={p} className="border border-line" />}
        </div>
      </div>
      <Dialog open={quick} onClose={() => setQuick(false)} title={p.name} wide>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="relative aspect-square overflow-hidden rounded-xl bg-linen">
            {p.images[0] && (
              <Image src={p.images[0].url} alt={p.images[0].alt} fill sizes="420px" className="object-cover" />
            )}
          </div>
          <div>
            <Buy product={p} onAdded={() => setQuick(false)} />
            <Link href={`/product/${p.slug}`} className="link mt-5 inline-block">
              See full details
            </Link>
          </div>
        </div>
      </Dialog>
    </article>
  );
}
export const ProductGrid = ({ items, list, priority = 0 }: { items: Card[]; list?: boolean; priority?: number }) => (
  <ul className={list ? 'space-y-4' : 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4'}>
    {items.map((p, i) => (
      <li key={p.id} className="grid">
        <ProductCard product={p} list={list} priority={i < priority} />
      </li>
    ))}
  </ul>
);
