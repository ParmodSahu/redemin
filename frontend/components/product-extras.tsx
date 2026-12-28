'use client';
import { ZoomIn } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { api } from '@/lib/api';
import { dateRange } from '@/lib/format';
import type { Delivery } from '@/lib/types';
import { useForm } from './providers';
import { Dialog } from './ui';

export function Gallery({ images }: { images: { url: string; alt: string }[] }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const image = images[i];
  if (!image) return <div className="aspect-square rounded-[14px] bg-linen" />;
  return (
    <div className="lg:sticky lg:top-28 lg:self-start">
      <button
        className="relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-[14px] bg-linen"
        aria-label="Open larger image"
        onClick={() => setZoom(true)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAt(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
        }}
        onMouseLeave={() => setAt(null)}
      >
        <Image
          src={image.url}
          alt={image.alt}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 1200px"
          className="object-cover transition-transform duration-200"
          style={at ? { transform: 'scale(1.9)', transformOrigin: at } : undefined}
        />
        <span
          className="absolute right-3 bottom-3 grid size-11 place-items-center rounded-full bg-white/95 text-denim"
          aria-hidden
        >
          <ZoomIn size={20} />
        </span>
      </button>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-3 overflow-x-auto p-1">
          {images.map((x, n) => (
            <li key={x.url}>
              <button
                onClick={() => setI(n)}
                aria-label={`Show image ${n + 1} of ${images.length}`}
                aria-current={n === i}
                className={`relative block size-20 overflow-hidden rounded-lg border-2 ${n === i ? 'border-denim' : 'border-transparent'}`}
              >
                <Image src={x.url} alt="" fill sizes="80px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={zoom} onClose={() => setZoom(false)} title="Image" wide>
        <div className="overflow-auto">
          <Image
            src={image.url}
            alt={image.alt}
            width={1600}
            height={1600}
            className="h-auto w-[180%] max-w-none sm:w-full"
          />
        </div>
      </Dialog>
    </div>
  );
}
export function PincodeCheck() {
  const form = useForm();
  const [d, setD] = useState<Delivery | null>(null);
  return (
    <form
      noValidate
      className="mt-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setD(null);
        const pin = String(new FormData(e.currentTarget).get('pin')).trim();
        if (!/^[1-9]\d{5}$/.test(pin)) return form.setError('Enter a 6-digit PIN code');
        const r = await form.run(() => api.get<Delivery>(`/pincode/${pin}`));
        if (r) setD(r);
      }}
    >
      <label htmlFor="pin" className="mb-1.5 block font-semibold">
        Check delivery to your PIN code
      </label>
      <div className="flex max-w-xs gap-2">
        <input
          id="pin"
          name="pin"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          className="field"
          aria-invalid={Boolean(form.error)}
        />
        <button className="btn btn-outline" disabled={form.busy}>
          Check
        </button>
      </div>
      <p role="status" className={`mt-2 text-[.9375rem] ${form.error ? 'font-medium text-danger' : ''}`}>
        {form.error ||
          (d &&
            (d.serviceable && d.from && d.to
              ? `We deliver to ${d.pincode}. Estimated arrival ${dateRange(d.from, d.to)}.${d.codAllowed ? '' : ' Cash on delivery is not available there.'}`
              : `Sorry, we do not deliver to ${d.pincode} yet.`))}
      </p>
    </form>
  );
}
