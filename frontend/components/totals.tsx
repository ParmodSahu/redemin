import { inr } from '@/lib/format';
export function Totals({
  q,
  delivery = true,
}: {
  q: {
    subtotal: number;
    discount: number;
    shippingFee: number;
    codFee: number;
    tax: number;
    taxInclusive: boolean;
    total: number;
    couponCode?: string | null;
    coupon?: { code: string } | null;
  };
  delivery?: boolean;
}) {
  const code = q.coupon?.code ?? q.couponCode;
  const row = 'flex justify-between gap-4';
  return (
    <dl className="space-y-2 tabular-nums">
      <div className={row}>
        <dt>Subtotal</dt>
        <dd>{inr(q.subtotal)}</dd>
      </div>
      {q.discount > 0 && (
        <div className={`${row} text-green-ink`}>
          <dt>Discount{code ? ` (${code})` : ''}</dt>
          <dd>-{inr(q.discount)}</dd>
        </div>
      )}
      <div className={row}>
        <dt>Shipping{delivery ? '' : ' (estimate)'}</dt>
        <dd>{q.shippingFee ? inr(q.shippingFee) : 'Free'}</dd>
      </div>
      {q.codFee > 0 && (
        <div className={row}>
          <dt>Cash on delivery fee</dt>
          <dd>{inr(q.codFee)}</dd>
        </div>
      )}
      {q.tax > 0 && (
        <div className={`${row} text-ink-soft`}>
          <dt>{q.taxInclusive ? 'Tax (already included)' : 'Tax'}</dt>
          <dd>{inr(q.tax)}</dd>
        </div>
      )}
      <div className={`${row} border-t-2 border-dashed border-thread pt-3 text-xl font-semibold`}>
        <dt>Total</dt>
        <dd data-testid="total">{inr(q.total)}</dd>
      </div>
    </dl>
  );
}
