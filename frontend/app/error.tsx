'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap grid min-h-[70vh] place-content-center gap-4 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="text-ink-soft">The page could not be loaded. Your cart is safe.</p>
      <button className="btn btn-primary justify-self-center" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
