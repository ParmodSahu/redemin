import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers';
import { getSettings, SITE_URL } from '@/lib/server';
import './globals.css';

export const viewport: Viewport = { themeColor: '#142C44' };
export async function generateMetadata(): Promise<Metadata> {
  const { brand, home } = await getSettings();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${brand.name} | ${brand.tagline}`, template: `%s | ${brand.name}` },
    description: home.heroDescription,
    openGraph: {
      type: 'website',
      siteName: brand.name,
      locale: 'en_IN',
      images: home.heroImage ? [home.heroImage] : undefined,
    },
    twitter: { card: 'summary_large_image' },
  };
}
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // always rendered per request: the security policy needs a fresh nonce
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body>
        <Providers settings={await getSettings()}>{children}</Providers>
      </body>
    </html>
  );
}
