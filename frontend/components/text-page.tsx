import type { ReactNode } from 'react';
import type { Block } from '@/lib/types';
import { RichText } from './ui';
export function TextPage({
  title,
  intro,
  sections,
  children,
}: {
  title: string;
  intro?: string;
  sections?: Block[];
  children?: ReactNode;
}) {
  return (
    <article>
      <header className="cloth text-white">
        <div className="wrap py-12 sm:py-16">
          <h1 className="max-w-3xl text-4xl text-white! sm:text-6xl">{title}</h1>
          {intro && <p className="mt-5 max-w-[60ch] text-lg text-cream/95 sm:text-xl">{intro}</p>}
        </div>
        <div className="seam" />
      </header>
      {sections && (
        <div className="wrap divide-y divide-line py-6">
          {sections.map((s) => (
            <section key={s.title} className="grid gap-x-12 gap-y-2 py-9 md:grid-cols-[1fr_2fr]">
              <h2 className="text-2xl sm:text-3xl">{s.title}</h2>
              <p className="max-w-[65ch] text-lg whitespace-pre-line">{s.text}</p>
            </section>
          ))}
        </div>
      )}
      {children}
    </article>
  );
}
export const Policy = ({ title, text }: { title: string; text: string }) => (
  <div className="wrap max-w-3xl! py-10">
    <h1 className="mb-6 text-4xl">{title}</h1>
    <RichText text={text} />
  </div>
);
