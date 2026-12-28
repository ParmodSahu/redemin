'use client';
import { Minus, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Card, Variant } from '@/lib/types';
import { useApp } from './providers';
import { Badge, Notice, Price } from './ui';

export function Quantity({
  value,
  max,
  onChange,
  name,
  small,
}: {
  value: number;
  max: number;
  onChange: (n: number) => void;
  name: string;
  small?: boolean;
}) {
  const s = small ? 'size-10' : 'size-12';
  return (
    <div
      className="inline-flex items-center rounded-[7px] border border-[#8794a0] bg-white"
      role="group"
      aria-label={`Quantity of ${name}`}
    >
      <button
        type="button"
        className={`${s} grid place-items-center disabled:opacity-40`}
        disabled={value <= 1}
        onClick={() => onChange(value - 1)}
        aria-label="Decrease quantity"
      >
        <Minus size={17} />
      </button>
      <span className="min-w-8 text-center font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className={`${s} grid place-items-center disabled:opacity-40`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        aria-label="Increase quantity"
      >
        <Plus size={17} />
      </button>
    </div>
  );
}

/** Colour, size and quantity pickers with Add to Cart and Buy Now. Used on the product page and in quick view. */
export function Buy({ product: p, onAdded }: { product: Card; onAdded?: () => void }) {
  const { add } = useApp();
  const router = useRouter();
  const [picked, setPicked] = useState<Variant | undefined>(p.variants.find((v) => v.stock > 0) ?? p.variants[0]);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  if (!picked) return <Notice>This bag is not available right now.</Notice>;
  const colours = [...new Map(p.variants.map((v) => [v.colour, v.colourHex]))];
  const sizes = [...new Set(p.variants.map((v) => v.size))];
  const choose = (colour: string, size: string) => {
    const v =
      p.variants.find((x) => x.colour === colour && x.size === size) ??
      p.variants.find((x) => x.colour === colour && x.stock > 0) ??
      p.variants.find((x) => x.colour === colour);
    if (v) {
      setPicked(v);
      setQuantity((q) => Math.max(1, Math.min(q, v.stock || 1)));
    }
  };
  const option =
    'cursor-pointer rounded-lg border-2 px-3.5 py-2 text-[.9375rem] font-medium has-checked:border-denim has-checked:bg-white border-line has-focus-visible:outline-3 has-focus-visible:outline-thread';
  return (
    <div className="space-y-5">
      <Price price={picked.price} mrp={picked.mrp} large />
      <fieldset>
        <legend className="mb-2 font-semibold">
          Colour: <span className="font-normal">{picked.colour}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {colours.map(([name, hex]) => (
            <label key={name} className={`${option} flex items-center gap-2`}>
              <input
                type="radio"
                name={`c-${p.id}`}
                className="sr-only"
                checked={picked.colour === name}
                onChange={() => choose(name, picked.size)}
              />
              <span className="size-5 rounded-full border border-black/20" style={{ background: hex }} />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">
          Size: <span className="font-normal">{picked.size}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {sizes.map((s) => {
            const v = p.variants.find((x) => x.colour === picked.colour && x.size === s);
            return (
              <label
                key={s}
                className={`${option} ${v?.stock ? '' : 'text-ink-soft line-through'} ${v ? '' : 'opacity-50'}`}
              >
                <input
                  type="radio"
                  name={`s-${p.id}`}
                  className="sr-only"
                  disabled={!v}
                  checked={picked.size === s}
                  onChange={() => choose(picked.colour, s)}
                />
                {s}
              </label>
            );
          })}
        </div>
      </fieldset>
      <p role="status">
        {picked.stock === 0 ? (
          <Badge tone="red">Out of stock</Badge>
        ) : picked.lowStock ? (
          <Badge tone="amber">Only {picked.stock} left</Badge>
        ) : (
          <Badge tone="green">In stock</Badge>
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Quantity value={quantity} max={Math.max(1, picked.stock)} onChange={setQuantity} name={p.name} />
        <button
          className="btn btn-primary min-w-40 flex-1"
          disabled={busy || picked.stock === 0}
          onClick={async () => {
            setBusy(true);
            if (await add(picked.id, quantity)) onAdded?.();
            setBusy(false);
          }}
        >
          Add to Cart
        </button>
        <button
          className="btn btn-thread min-w-32 flex-1"
          disabled={picked.stock === 0}
          onClick={() => router.push(`/checkout?buy=${picked.id}&qty=${quantity}`)}
        >
          Buy Now
        </button>
      </div>
    </div>
  );
}
