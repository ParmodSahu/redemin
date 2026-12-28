import type { Metadata } from 'next';
import Link from 'next/link';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Frequently asked questions', alternates: { canonical: '/faq' } };
export default async function Faq() {
  const { faqs } = await getSettings();
  return (
    <div className="wrap max-w-3xl! py-10">
      <h1 className="mb-6 text-4xl">Frequently asked questions</h1>
      {faqs.items.map((f) => (
        <details key={f.question} className="group border-b border-line">
          <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 font-display text-lg font-semibold text-denim [&::-webkit-details-marker]:hidden">
            {f.question}
            <span aria-hidden className="text-2xl leading-none group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="max-w-[65ch] pb-5 whitespace-pre-line">{f.answer}</p>
        </details>
      ))}
      <p className="mt-8">
        Still stuck?{' '}
        <Link href="/contact" className="link">
          Write to us
        </Link>
      </p>
    </div>
  );
}
