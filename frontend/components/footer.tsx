'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Logo } from './header';
import { useApp, useForm } from './providers';

export function Newsletter() {
  const form = useForm();
  const [done, setDone] = useState(false);
  if (done)
    return (
      <p role="status" className="font-medium">
        You are on the list. Every email has an unsubscribe link.
      </p>
    );
  return (
    <form
      noValidate
      className="max-w-md"
      onSubmit={async (e) => {
        e.preventDefault();
        const email = new FormData(e.currentTarget).get('email');
        if (await form.run(() => api.post('/newsletter', { email }))) setDone(true);
      }}
    >
      <div className="flex gap-2">
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-label="Email address"
          aria-invalid={Boolean(form.error)}
          placeholder="Your email address"
          className="field"
        />
        <button className="btn btn-thread" disabled={form.busy}>
          Subscribe
        </button>
      </div>
      {form.error && (
        <p role="alert" className="mt-2 text-sm font-medium text-[#ffd9d2]">
          {form.fields.email ?? form.error}
        </p>
      )}
    </form>
  );
}
const COLUMNS = [
  [
    'Shop',
    [
      ['/shop', 'All bags'],
      ['/collections', 'Collections'],
      ['/custom-bag', 'Custom bags'],
      ['/track-order', 'Track order'],
    ],
  ],
  [
    'About',
    [
      ['/about', 'About us'],
      ['/our-story', 'Our story'],
      ['/sustainability', 'Sustainability'],
      ['/donate-denim', 'Donate old jeans'],
    ],
  ],
  [
    'Help',
    [
      ['/faq', 'FAQ'],
      ['/contact', 'Contact us'],
      ['/shipping-policy', 'Shipping policy'],
      ['/return-policy', 'Return and refund policy'],
    ],
  ],
] as const;

export function Footer() {
  const { brand } = useApp().settings;
  const social = [
    [brand.instagram, 'Instagram'],
    [brand.facebook, 'Facebook'],
    [brand.whatsapp, 'WhatsApp'],
  ].filter(([url]) => url);
  return (
    <footer className="cloth-dark text-cream">
      <div className="seam" />
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.3fr_2fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs font-display text-lg text-cream/90">{brand.tagline}</p>
          <address className="mt-5 space-y-1 text-[.9375rem] text-cream/85 not-italic">
            {brand.address && <p className="whitespace-pre-line">{brand.address}</p>}
            <p>
              <a className="underline underline-offset-4" href={`mailto:${brand.email}`}>
                {brand.email}
              </a>
            </p>
            {brand.phone && (
              <p>
                <a className="underline underline-offset-4" href={`tel:${brand.phone}`}>
                  {brand.phone}
                </a>
              </p>
            )}
            {brand.hours && <p>{brand.hours}</p>}
          </address>
          {social.length > 0 && (
            <p className="mt-4 flex gap-4">
              {social.map(([url, name]) => (
                <a
                  key={name}
                  href={url}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="underline underline-offset-4"
                >
                  {name}
                </a>
              ))}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <h2 className="mb-3 text-lg text-thread!">{title}</h2>
              <ul className="space-y-1">
                {links.map(([href, text]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="inline-block py-1 text-[.9375rem] text-cream/90 hover:text-white hover:underline"
                    >
                      {text}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="wrap flex flex-wrap gap-x-6 gap-y-2 border-t border-dashed border-thread/40 py-5 text-sm text-cream/80">
        <span>
          © {new Date().getFullYear()} {brand.legalName || brand.name}
        </span>
        <Link href="/privacy-policy" className="hover:underline">
          Privacy policy
        </Link>
        <Link href="/terms" className="hover:underline">
          Terms and conditions
        </Link>
      </div>
    </footer>
  );
}
