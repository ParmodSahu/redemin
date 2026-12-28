'use client';
import { Heart, Menu, Search, ShoppingBag, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useApp } from './providers';
import { Dialog } from './ui';

const LINKS = [
  ['/', 'Home'],
  ['/shop', 'Shop'],
  ['/collections', 'Collections'],
  ['/our-story', 'Our Story'],
  ['/sustainability', 'Sustainability'],
  ['/contact', 'Contact Us'],
] as const;

export function Logo({ light = true }: { light?: boolean }) {
  const { brand } = useApp().settings;
  // eslint-disable-next-line @next/next/no-img-element
  if (brand.logoUrl)
    return <img src={brand.logoUrl} alt={brand.name} className="h-10 w-auto max-w-44 object-contain" />;
  return (
    <span
      className={`flex items-center gap-2.5 font-display text-[1.6rem] leading-none font-bold tracking-tight ${light ? 'text-cream' : 'text-denim'}`}
    >
      <svg viewBox="0 0 64 64" className="h-9 w-8" aria-hidden>
        <path d="M4 4h56v40L32 61 4 44Z" fill={light ? '#F8F5EE' : '#23476A'} />
        <path
          d="M10 17v24l22 13 22-13V17M8 11h48M13 36 51 24"
          fill="none"
          stroke={light ? '#8A5F22' : '#D3A05C'}
          strokeWidth="3"
          strokeDasharray="6 3.2"
        />
      </svg>
      {brand.name}
    </span>
  );
}

export function Header() {
  const { count, user, wishlist, settings } = useApp();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));
  const banner = settings.banner;
  const account = user ? '/account' : '/login';
  return (
    <header className="sticky top-0 z-40">
      {banner.visible && banner.text && (
        <div className="bg-green-ink px-4 py-2 text-center text-sm font-medium text-white">
          {banner.link ? (
            <Link href={banner.link} className="underline underline-offset-2">
              {banner.text}
            </Link>
          ) : (
            banner.text
          )}
        </div>
      )}
      <div className="cloth-dark text-cream">
        <div className="wrap flex h-16 items-center gap-2 lg:h-[72px]">
          <button
            className="icon-btn -ml-2.5 hover:bg-white/10 lg:hidden"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
          >
            <Menu />
          </button>
          <Link href="/" aria-label={`${settings.brand.name} home`}>
            <Logo />
          </Link>
          <nav aria-label="Main" className="mx-auto hidden lg:block">
            <ul className="flex gap-7">
              {LINKS.map(([href, text]) => (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active(href) ? 'page' : undefined}
                    className={`border-b-2 border-dashed py-1.5 text-[.9688rem] font-medium ${active(href) ? 'border-thread' : 'border-transparent hover:border-thread/60'}`}
                  >
                    {text}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center lg:ml-0">
            <button className="icon-btn hover:bg-white/10" onClick={() => setSearch(true)} aria-label="Search">
              <Search size={21} />
            </button>
            <Link
              className="icon-btn relative hidden hover:bg-white/10 xs:inline-flex"
              href="/wishlist"
              aria-label={`Wishlist, ${wishlist.size} saved`}
            >
              <Heart size={21} />
              {wishlist.size > 0 && <span className="absolute top-2 right-2 size-2.5 rounded-full bg-thread" />}
            </Link>
            <Link className="icon-btn hover:bg-white/10" href={account} aria-label={user ? 'My account' : 'Log in'}>
              <UserRound size={21} />
            </Link>
            <Link
              className="icon-btn relative -mr-2.5 hover:bg-white/10"
              href="/cart"
              aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}
              data-testid="cart-link"
            >
              <ShoppingBag size={21} />
              {count > 0 && (
                <span className="absolute top-0.5 right-0 min-w-5 rounded-full bg-thread px-1 text-center text-xs leading-5 font-bold text-navy">
                  {count}
                </span>
              )}
            </Link>
          </div>
        </div>
      </div>
      <div className="cloth-dark px-0 pb-1.5">
        <div className="seam h-[2px]!" />
      </div>
      <Dialog open={menu} onClose={() => setMenu(false)} title="Menu" side="left">
        <nav aria-label="Mobile">
          <ul>
            {[
              ...LINKS,
              ['/wishlist', 'Wishlist'],
              ['/track-order', 'Track Order'],
              [account, user ? 'My Account' : 'Login'],
            ].map(([href, text]) => (
              <li key={text}>
                <Link
                  href={href!}
                  onClick={() => setMenu(false)}
                  className="block border-b border-line py-3.5 font-display text-xl text-denim"
                >
                  {text}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </Dialog>
      <Dialog open={search} onClose={() => setSearch(false)} title="Search bags">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get('q')).trim();
            setSearch(false);
            router.push(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
          }}
        >
          <input
            name="q"
            type="search"
            autoFocus
            aria-label="Search bags"
            placeholder="Try tote, laptop or patchwork"
            className="field"
            maxLength={100}
          />
          <button className="btn btn-primary">Search</button>
        </form>
      </Dialog>
    </header>
  );
}
