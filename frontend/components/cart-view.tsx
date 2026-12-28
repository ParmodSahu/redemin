'use client';
import { Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { inr } from '@/lib/format';
import type { Card, Paged } from '@/lib/types';
import { Quantity } from './product-buy';
import { ProductGrid } from './product-card';
import { useApp, useData, useForm } from './providers';
import { Totals } from './totals';
import { Empty, Loading, Notice } from './ui';

export function CartView() {
  const { cart, setQuantity, applyCoupon, couponCode, user } = useApp();
  const form = useForm();
  const [busy, setBusy] = useState<string | null>(null);
  if (!cart || user === undefined)
    return (
      <div className="wrap py-10">
        <h1 className="mb-6 text-4xl">Shopping cart</h1>
        <Loading />
      </div>
    );
  if (!cart.lines.length)
    return (
      <div className="wrap py-10">
        <h1 className="mb-6 text-4xl">Shopping cart</h1>
        <Empty
          title="Your cart is empty"
          text="Bags you add will wait for you here."
          action={
            <Link href="/shop" className="btn btn-primary">
              Shop bags
            </Link>
          }
        />
      </div>
    );
  const change = async (id: string, n: number) => {
    setBusy(id);
    await setQuantity(id, n);
    setBusy(null);
  };
  return (
    <div className="wrap py-10">
      <h1 className="text-4xl">Shopping cart</h1>
      <div className="mt-7 grid items-start gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <ul className="divide-y divide-line border-y border-line">
            {cart.lines.map((l) => (
              <li key={l.variantId} className={`flex gap-4 py-5 ${busy === l.variantId ? 'opacity-60' : ''}`}>
                <Link
                  href={`/product/${l.slug}`}
                  className="relative size-24 shrink-0 overflow-hidden rounded-[10px] bg-linen sm:size-32"
                >
                  {l.image && <Image src={l.image} alt="" fill sizes="128px" className="object-cover" />}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex justify-between gap-3">
                    <h2 className="font-sans text-lg leading-snug font-semibold tracking-normal text-navy">
                      <Link href={`/product/${l.slug}`}>{l.name}</Link>
                    </h2>
                    <span className="font-semibold tabular-nums">{inr(l.lineTotal)}</span>
                  </div>
                  <p className="text-ink-soft">
                    {l.colour}, {l.size}
                  </p>
                  <p className="text-sm text-ink-soft">{inr(l.unitPrice)} each</p>
                  {l.problem && (
                    <p role="alert" className="font-medium text-danger">
                      {l.problem}
                    </p>
                  )}
                  <div className="mt-auto flex items-center gap-3 pt-2">
                    <Quantity
                      small
                      value={l.quantity}
                      max={Math.max(1, l.available)}
                      name={l.name}
                      onChange={(n) => change(l.variantId, n)}
                    />
                    <button
                      className="icon-btn text-danger hover:bg-linen"
                      aria-label={`Remove ${l.name}`}
                      onClick={() => change(l.variantId, 0)}
                    >
                      <Trash2 size={19} />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link href="/shop" className="link mt-5 inline-block">
            Continue shopping
          </Link>
        </div>
        <aside className="card space-y-5 p-5 sm:p-6" aria-label="Order summary">
          <h2 className="text-2xl">Summary</h2>
          {cart.coupon ? (
            <div className="flex items-center justify-between rounded-lg bg-[#e8f0e7] px-3 py-2">
              <span>
                <strong>{cart.coupon.code}</strong> applied
              </span>
              <button className="link min-h-9 text-sm" onClick={() => form.run(() => applyCoupon(null))}>
                Remove
              </button>
            </div>
          ) : (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                const code = String(new FormData(e.currentTarget).get('code')).trim();
                if (code) void form.run(() => applyCoupon(code.toUpperCase()));
              }}
            >
              <label htmlFor="code" className="mb-1.5 block font-semibold">
                Coupon code
              </label>
              <div className="flex gap-2">
                <input
                  id="code"
                  name="code"
                  defaultValue={couponCode ?? ''}
                  className="field uppercase"
                  autoComplete="off"
                  aria-invalid={Boolean(cart.couponError)}
                />
                <button className="btn btn-outline" disabled={form.busy}>
                  Apply
                </button>
              </div>
              {(cart.couponError || form.error) && (
                <p role="alert" className="mt-1.5 text-sm font-medium text-danger">
                  {cart.couponError ?? form.error}
                </p>
              )}
            </form>
          )}
          <Totals q={cart} delivery={false} />
          {cart.amountToFreeShipping ? (
            <p className="text-sm">Add {inr(cart.amountToFreeShipping)} more for free shipping.</p>
          ) : null}
          {!cart.ready && <Notice tone="error">Fix the items marked in red before checking out.</Notice>}
          <Link
            href="/checkout"
            aria-disabled={!cart.ready}
            className={`btn btn-primary w-full ${cart.ready ? '' : 'pointer-events-none opacity-55'}`}
          >
            Proceed to checkout
          </Link>
        </aside>
      </div>
    </div>
  );
}

export function WishlistView() {
  const { wishlist, user } = useApp();
  const ids = [...wishlist].join(',');
  const { data } = useData<Paged<Card>>(ids ? `/products?limit=48&ids=${ids}` : null);
  const items = data?.items.filter((p) => wishlist.has(p.id)) ?? [];
  return (
    <div className="wrap py-10">
      <h1 className="mb-7 text-4xl">Wishlist</h1>
      {!ids ? (
        <Empty
          title="Nothing saved yet"
          text="Tap the heart on a bag to keep it here."
          action={
            <Link href="/shop" className="btn btn-primary">
              Shop bags
            </Link>
          }
        />
      ) : data ? (
        <ProductGrid items={items} />
      ) : (
        <Loading />
      )}
      {user === null && ids && (
        <p className="mt-6 text-ink-soft">
          <Link href="/login?next=/wishlist" className="link">
            Log in
          </Link>{' '}
          to keep your wishlist on every device.
        </p>
      )}
    </div>
  );
}
