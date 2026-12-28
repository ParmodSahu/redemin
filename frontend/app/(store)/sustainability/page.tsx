import type { Metadata } from 'next';
import Link from 'next/link';
import { TextPage } from '@/components/text-page';
import { getSettings } from '@/lib/server';
import type { Block } from '@/lib/types';
export const metadata: Metadata = {
  title: 'Sustainability',
  description: 'How discarded jeans become bags, what is reused, what is new, and how to care for yours.',
  alternates: { canonical: '/sustainability' },
};
const Pair = ({ items }: { items: Block[] }) => (
  <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
    {items.map((m) => (
      <div key={m.title} className="border-t-2 border-dashed border-thread pt-4">
        <dt className="font-display text-xl font-semibold text-denim">{m.title}</dt>
        <dd className="mt-1.5">{m.text}</dd>
      </div>
    ))}
  </dl>
);
export default async function Sustainability() {
  const { sustainability: s } = await getSettings();
  return (
    <TextPage title={s.title} intro={s.intro}>
      <div className="wrap space-y-16 py-14">
        <section>
          <h2 className="mb-7 text-3xl sm:text-4xl">From discarded jeans to finished bags</h2>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {s.journey.map((j, i) => (
              <li key={j.title}>
                <div className="mb-3 flex items-center gap-3" aria-hidden>
                  <span className="font-display text-3xl font-bold text-denim">{i + 1}</span>
                  <span className="flex-1 border-t-2 border-dashed border-thread" />
                </div>
                <h3 className="text-xl">{j.title}</h3>
                <p className="mt-1.5 text-ink-soft">{j.text}</p>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2 className="mb-7 text-3xl sm:text-4xl">What is reused and what is new</h2>
          <Pair items={s.materials} />
        </section>
        <section className="rounded-[14px] bg-green p-7 text-white sm:p-10">
          <h2 className="text-3xl text-white!">Verified impact</h2>
          {s.stats.length ? (
            <dl className="mt-6 grid gap-6 sm:grid-cols-3">
              {s.stats.map((x) => (
                <div key={x.label}>
                  <dd className="font-display text-4xl font-bold">{x.value}</dd>
                  <dt className="mt-1 font-medium">{x.label}</dt>
                  <p className="mt-1 text-sm">Source: {x.source}</p>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 max-w-[60ch] text-lg">
              We have not published any figures yet. When we do, each one will name the record it comes from.
            </p>
          )}
        </section>
        {s.packaging && (
          <section>
            <h2 className="mb-4 text-3xl sm:text-4xl">Packaging</h2>
            <p className="max-w-[65ch] text-lg">{s.packaging}</p>
          </section>
        )}
        <section>
          <h2 className="mb-7 text-3xl sm:text-4xl">Care and repair</h2>
          <Pair items={s.care} />
        </section>
        <section className="flex flex-wrap items-center gap-3 border-t border-line pt-10">
          <h2 className="mr-auto text-2xl">Have jeans you no longer wear?</h2>
          <Link href="/donate-denim" className="btn btn-primary">
            Donate old jeans
          </Link>
          <Link href="/custom-bag" className="btn btn-outline">
            Turn them into a bag
          </Link>
        </section>
      </div>
    </TextPage>
  );
}
