import type { Metadata } from 'next';
import Link from 'next/link';
import { MessageForm } from '@/components/message-form';
import { getSettings } from '@/lib/server';
export const metadata: Metadata = { title: 'Contact us', alternates: { canonical: '/contact' } };
export default async function Contact() {
  const { brand } = await getSettings();
  return (
    <div className="wrap grid gap-10 py-10 lg:grid-cols-[1fr_1.5fr]">
      <div>
        <h1 className="text-4xl sm:text-5xl">Contact us</h1>
        <p className="mt-4 text-lg text-ink-soft">Questions about a bag, an order or a repair are all welcome.</p>
        <dl className="mt-6 space-y-3">
          <div>
            <dt className="font-semibold">Email</dt>
            <dd>
              <a className="link" href={`mailto:${brand.email}`}>
                {brand.email}
              </a>
            </dd>
          </div>
          {brand.phone && (
            <div>
              <dt className="font-semibold">Phone</dt>
              <dd>
                <a className="link" href={`tel:${brand.phone}`}>
                  {brand.phone}
                </a>
              </dd>
            </div>
          )}
          {brand.address && (
            <div>
              <dt className="font-semibold">Address</dt>
              <dd className="whitespace-pre-line">{brand.address}</dd>
            </div>
          )}
          {brand.hours && (
            <div>
              <dt className="font-semibold">Hours</dt>
              <dd>{brand.hours}</dd>
            </div>
          )}
        </dl>
        <p className="mt-6">
          Looking for a parcel?{' '}
          <Link href="/track-order" className="link">
            Track your order
          </Link>
        </p>
      </div>
      <div className="card p-5 sm:p-8">
        <MessageForm type="CONTACT" messageLabel="Message" />
      </div>
    </div>
  );
}
