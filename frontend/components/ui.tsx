'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { Star, X } from 'lucide-react';
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { inr, label, offPercent } from '@/lib/format';

export function Price({ price, mrp, large }: { price: number; mrp: number; large?: boolean }) {
  const off = offPercent(mrp, price);
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className={`font-semibold tabular-nums ${large ? 'text-3xl' : ''}`}>{inr(price)}</span>
      {off > 0 && (
        <>
          <s className="text-sm text-ink-soft tabular-nums">
            <span className="sr-only">Original price </span>
            {inr(mrp)}
          </s>
          <span className="text-sm font-semibold text-green-ink">{off}% off</span>
        </>
      )}
    </span>
  );
}
export function Stars({ value, count, size = 16 }: { value: number; count?: number; size?: number }) {
  if (count === 0) return <span className="text-sm text-ink-soft">No reviews yet</span>;
  return (
    <span
      className="inline-flex items-center gap-1 text-sm text-ink-soft"
      role="img"
      aria-label={`Rated ${value.toFixed(1)} out of 5${count ? ` from ${count} ${count === 1 ? 'review' : 'reviews'}` : ''}`}
    >
      <span className="flex" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={size}
            className={n <= Math.round(value) ? 'fill-thread text-[#a8743f]' : 'text-[#a3aab0]'}
          />
        ))}
      </span>
      {count !== undefined && (
        <span aria-hidden>
          {value.toFixed(1)} ({count})
        </span>
      )}
    </span>
  );
}
const TONES: Record<string, string> = {
  DELIVERED: 'green',
  PAID: 'green',
  PROCESSED: 'green',
  APPROVED: 'green',
  PUBLISHED: 'green',
  RESOLVED: 'green',
  SENT: 'green',
  CANCELLED: 'red',
  FAILED: 'red',
  REJECTED: 'red',
  PENDING_PAYMENT: 'amber',
  PENDING: 'amber',
  REQUESTED: 'amber',
  OPEN: 'amber',
  DRAFT: 'amber',
};
export function Badge({ children, tone = 'blue' }: { children: ReactNode; tone?: string }) {
  const c = {
    green: 'bg-[#e1ecdf] text-[#2f4f2e]',
    red: 'bg-[#f7e0dc] text-[#83231b]',
    amber: 'bg-[#f7e8cd] text-[#6b4710]',
    blue: 'bg-[#dfe8f0] text-denim',
  }[tone];
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-[.8125rem] font-semibold leading-snug whitespace-nowrap ${c}`}
    >
      {children}
    </span>
  );
}
export const Status = ({ value }: { value: string }) => <Badge tone={TONES[value]}>{label(value)}</Badge>;
export const Skeleton = ({ className = '' }: { className?: string }) => (
  <div className={`skeleton ${className}`} aria-hidden />
);
export const Loading = ({ rows = 4 }: { rows?: number }) => (
  <div role="status" aria-label="Loading" className="space-y-3">
    {Array.from({ length: rows }, (_, i) => (
      <Skeleton key={i} className="h-14" />
    ))}
  </div>
);

export function Field({
  label: text,
  error,
  hint,
  children,
  ...props
}: {
  label: string;
  error?: string;
  hint?: string;
  children?: (a: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
} & Omit<ComponentProps<'input'>, 'children'>) {
  const id = useId();
  const described = error || hint ? `${id}-d` : undefined;
  const a11y = { id, 'aria-invalid': Boolean(error), 'aria-describedby': described };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[.9375rem] font-semibold">
        {text}
        {!props.required && !children && props.type !== 'password' && (
          <span className="font-normal text-ink-soft"> (optional)</span>
        )}
      </label>
      {children ? children(a11y) : <input {...a11y} {...props} className={`field ${props.className ?? ''}`} />}
      {described && (
        <p id={described} className={`mt-1.5 text-sm ${error ? 'font-medium text-danger' : 'text-ink-soft'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
export function Notice({
  tone = 'info',
  children,
  role,
}: {
  tone?: 'info' | 'error' | 'success' | 'warn';
  children: ReactNode;
  role?: string;
}) {
  const c = {
    info: 'border-denim bg-[#e8eff5]',
    error: 'border-danger bg-[#fbebe8]',
    success: 'border-green bg-[#e8f0e7]',
    warn: 'border-thread bg-[#fbf1de]',
  }[tone];
  return (
    <div
      role={role ?? (tone === 'error' ? 'alert' : undefined)}
      className={`rounded-lg border-l-4 px-4 py-3 text-[.9375rem] ${c}`}
    >
      {children}
    </div>
  );
}
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="rounded-[14px] border-2 border-dashed border-brown/60 px-6 py-14 text-center">
      <h2 className="text-2xl">{title}</h2>
      {text && <p className="mx-auto mt-2 max-w-md text-ink-soft">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

/** Modal built on the native dialog element, which handles focus trapping and Escape. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  side,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: 'left' | 'right';
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!open || !d) return;
    if (!d.open) d.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [open]);
  const from = side === 'left' ? { x: '-100%' } : side === 'right' ? { x: '100%' } : { opacity: 0, y: 14 };
  return (
    <AnimatePresence>
      {open && (
        <dialog
          ref={ref}
          aria-labelledby={titleId}
          onCancel={(e) => {
            e.preventDefault();
            onClose();
          }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
          className={`fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent backdrop:bg-navy/55 ${side ? '' : 'flex items-end justify-center sm:items-center sm:p-6'}`}
        >
          <motion.div
            initial={from}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={from}
            transition={{ type: 'tween', duration: 0.22, ease: 'easeOut' }}
            className={`flex flex-col bg-cream text-navy ${side ? `absolute inset-y-0 w-[min(92vw,400px)] ${side}-0` : `max-h-[92dvh] w-full rounded-t-2xl sm:rounded-2xl ${wide ? 'max-w-4xl' : 'max-w-lg'}`}`}
          >
            <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3">
              <h2 id={titleId} className="text-xl">
                {title}
              </h2>
              <button className="icon-btn -mr-2 hover:bg-linen" onClick={onClose} aria-label="Close">
                <X size={22} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          </motion.div>
        </dialog>
      )}
    </AnimatePresence>
  );
}
export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3">
      <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="text-sm">
        Page {page} of {pages}
      </span>
      <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}
/** Formats admin-written text: blank lines make paragraphs and "## " makes a heading. Never treated as HTML. */
export function RichText({ text }: { text: string }) {
  return (
    <div className="prose-text">
      {text
        .split(/\n(?=## )|\n\s*\n/)
        .filter((p) => p.trim())
        .flatMap((p, i) => {
          if (!p.startsWith('## '))
            return (
              <p key={i} className="whitespace-pre-line">
                {p}
              </p>
            );
          const [head, ...rest] = p.slice(3).split('\n');
          return [
            <h2 key={i}>{head}</h2>,
            rest.length ? (
              <p key={`${i}b`} className="whitespace-pre-line">
                {rest.join('\n')}
              </p>
            ) : null,
          ];
        })}
    </div>
  );
}
