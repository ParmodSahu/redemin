'use client';
import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useOptimistic, useState, useTransition } from 'react';
import type { Card, Filters, Paged } from '@/lib/types';
import { inr } from '@/lib/format';
import { ProductCard, ProductGrid } from './product-card';
import { Dialog, Empty, Pager } from './ui';

export function ShopView({ data, filters }: { data: Paged<Card>; filters: Filters }) {
  // Filters live in the URL. The optimistic copy ticks a box at once, while results load.
  const [params, setParams] = useOptimistic<URLSearchParams>(useSearchParams());
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const list = params.get('view') === 'list';
  const go = (change: Record<string, string | null>, keepPage = false) => {
    const next = new URLSearchParams(params);
    if (!keepPage) next.delete('page');
    for (const [k, v] of Object.entries(change))
      if (v) next.set(k, v);
      else next.delete(k);
    start(() => {
      setParams(next);
      router.push(`${path}${next.size ? `?${next}` : ''}`, { scroll: keepPage });
    });
  };
  const values = (k: string) => (params.get(k) ?? '').split(',').filter(Boolean);
  const toggle = (k: string, v: string) => {
    const now = values(k);
    go({ [k]: (now.includes(v) ? now.filter((x) => x !== v) : [...now, v]).join(',') || null });
  };
  const checks = (
    k: string,
    title: string,
    options: { value: string; text: string; hex?: string; count?: number }[],
  ) => (
    <fieldset className="border-t border-line py-5">
      <legend className="float-left mb-2 w-full font-display text-lg font-semibold text-denim">{title}</legend>
      <div className="clear-both">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-9 items-center gap-2.5">
            <input
              type="checkbox"
              className="size-[1.125rem] accent-denim"
              checked={values(k).includes(o.value)}
              onChange={() => toggle(k, o.value)}
            />
            {o.hex && <span className="size-4 rounded-full border border-black/20" style={{ background: o.hex }} />}
            <span className="flex-1">{o.text}</span>
            {o.count !== undefined && <span className="text-sm text-ink-soft">{o.count}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
  const panel = (
    <div>
      {checks(
        'category',
        'Category',
        filters.categories.map((c) => ({ value: c.slug, text: c.name, count: c.count })),
      )}
      <form
        key={`${params.get('minPrice')}-${params.get('maxPrice')}`}
        className="border-t border-line py-5"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const p = (n: string) => (f.get(n) ? String(Math.round(Number(f.get(n)) * 100)) : null);
          go({ minPrice: p('min'), maxPrice: p('max') });
        }}
      >
        <p className="mb-2 font-display text-lg font-semibold text-denim">Price</p>
        <div className="flex items-center gap-2">
          <input
            name="min"
            type="number"
            min={0}
            inputMode="numeric"
            aria-label="Lowest price in rupees"
            placeholder={inr(filters.price.min)}
            defaultValue={params.get('minPrice') ? Number(params.get('minPrice')) / 100 : ''}
            className="field field-sm"
          />
          <span>to</span>
          <input
            name="max"
            type="number"
            min={0}
            inputMode="numeric"
            aria-label="Highest price in rupees"
            placeholder={inr(filters.price.max)}
            defaultValue={params.get('maxPrice') ? Number(params.get('maxPrice')) / 100 : ''}
            className="field field-sm"
          />
        </div>
        <button className="btn btn-outline btn-sm mt-3 w-full">Apply price</button>
      </form>
      {checks(
        'colour',
        'Colour',
        filters.colours.map((c) => ({ value: c.name, text: c.name, hex: c.hex })),
      )}
      {checks(
        'size',
        'Size',
        filters.sizes.map((s) => ({ value: s, text: s })),
      )}
      <fieldset className="border-t border-line py-5">
        <legend className="float-left mb-2 w-full font-display text-lg font-semibold text-denim">Availability</legend>
        <div className="clear-both">
          {[
            ['', 'All'],
            ['in', 'In stock'],
            ['out', 'Out of stock'],
          ].map(([v, t]) => (
            <label key={v} className="flex min-h-9 items-center gap-2.5">
              <input
                type="radio"
                name="availability"
                className="size-[1.125rem] accent-denim"
                checked={(params.get('availability') ?? '') === v}
                onChange={() => go({ availability: v || null })}
              />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
  const chips = [
    ...(params.get('q') ? [['q', `“${params.get('q')}”`, null]] : []),
    ...['category', 'colour', 'size'].flatMap((k) =>
      values(k).map((v) => [k, k === 'category' ? (filters.categories.find((c) => c.slug === v)?.name ?? v) : v, v]),
    ),
    ...(params.get('minPrice') ? [['minPrice', `From ${inr(Number(params.get('minPrice')))}`, null]] : []),
    ...(params.get('maxPrice') ? [['maxPrice', `Up to ${inr(Number(params.get('maxPrice')))}`, null]] : []),
    ...(params.get('availability')
      ? [['availability', params.get('availability') === 'in' ? 'In stock' : 'Out of stock', null]]
      : []),
  ] as [string, string, string | null][];
  const cats = values('category');
  const title = params.get('q')
    ? 'Search results'
    : cats.length === 1
      ? (filters.categories.find((c) => c.slug === cats[0])?.name ?? 'Shop')
      : 'Shop denim bags';
  return (
    <div className="wrap py-10">
      <h1 className="text-4xl sm:text-5xl">{title}</h1>
      <div className="mt-6 flex flex-wrap items-center gap-3 border-y border-line py-3">
        <button className="btn btn-outline btn-sm lg:hidden" onClick={() => setOpen(true)}>
          <SlidersHorizontal size={17} aria-hidden />
          Filters
        </button>
        <p role="status" className="mr-auto text-ink-soft">
          {data.total} {data.total === 1 ? 'bag' : 'bags'}
        </p>
        <label className="flex items-center gap-2 text-sm font-medium">
          <span className="max-sm:sr-only">Sort by</span>
          <select
            className="field field-sm w-auto"
            value={params.get('sort') ?? 'newest'}
            onChange={(e) => go({ sort: e.target.value })}
          >
            <option value="newest">Latest arrivals</option>
            <option value="popular">Popularity</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </select>
        </label>
        <div className="flex" role="group" aria-label="Layout">
          <button
            className={`icon-btn ${list ? '' : 'bg-linen'}`}
            aria-pressed={!list}
            aria-label="Grid view"
            onClick={() => go({ view: null }, true)}
          >
            <LayoutGrid size={20} />
          </button>
          <button
            className={`icon-btn ${list ? 'bg-linen' : ''}`}
            aria-pressed={list}
            aria-label="List view"
            onClick={() => go({ view: 'list' }, true)}
          >
            <List size={20} />
          </button>
        </div>
      </div>
      <div className="mt-6 grid gap-10 lg:grid-cols-[250px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          {panel}
        </aside>
        <div aria-busy={pending} className={`transition-opacity ${pending ? 'opacity-50' : ''}`}>
          {chips.length > 0 && (
            <ul className="mb-5 flex flex-wrap gap-2">
              {chips.map(([k, text, v]) => (
                <li key={k + text}>
                  <button
                    className="flex min-h-9 items-center gap-1.5 rounded-lg bg-linen px-3 text-sm font-medium"
                    onClick={() => (v ? toggle(k, v) : go({ [k]: null }))}
                  >
                    {text}
                    <X size={15} aria-hidden />
                    <span className="sr-only">remove filter</span>
                  </button>
                </li>
              ))}
              <li>
                <button className="link min-h-9 px-2 text-sm" onClick={() => router.push(path)}>
                  Clear all
                </button>
              </li>
            </ul>
          )}
          {data.items.length ? (
            list ? (
              <ProductGrid items={data.items} list />
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                {data.items.map((p, i) => (
                  <li key={p.id} className="grid">
                    <ProductCard product={p} priority={i < 3} />
                  </li>
                ))}
              </ul>
            )
          ) : (
            <Empty
              title="No bags match those filters"
              text="Remove a filter or widen the price range to see more."
              action={
                <button className="btn btn-primary" onClick={() => router.push(path)}>
                  Show all bags
                </button>
              }
            />
          )}
          <Pager
            page={data.page}
            pages={data.pages}
            onPage={(p) => {
              go({ page: String(p) }, true);
              window.scrollTo({ top: 0 });
            }}
          />
        </div>
      </div>
      <Dialog open={open} onClose={() => setOpen(false)} title="Filters" side="left">
        {panel}
        <button className="btn btn-primary sticky bottom-0 w-full" onClick={() => setOpen(false)}>
          Show {data.total} {data.total === 1 ? 'bag' : 'bags'}
        </button>
      </Dialog>
    </div>
  );
}
