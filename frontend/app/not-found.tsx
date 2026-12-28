import Link from 'next/link';
import { Footer } from '@/components/footer';
import { Header } from '@/components/header';
export default function NotFound() {
  return (
    <>
      <Header />
      <main className="wrap grid min-h-[60vh] place-content-center justify-items-start gap-5 py-20">
        <h1 className="max-w-2xl text-5xl sm:text-6xl">This page has come apart at the seams</h1>
        <p className="text-lg text-ink-soft">Error 404. The link may be old, or the bag may have sold out for good.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/shop" className="btn btn-primary">
            Shop bags
          </Link>
          <Link href="/" className="btn btn-outline">
            Go to the homepage
          </Link>
        </div>
      </main>
      <Footer />
    </>
  );
}
