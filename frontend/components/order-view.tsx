'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, download, orderToken } from '@/lib/api';
import { date, dateRange, inr, label } from '@/lib/format';
import { payOnline } from '@/lib/razorpay';
import type { Order, PaymentStart } from '@/lib/types';
import { useApp, useData, useForm } from './providers';
import { Totals } from './totals';
import { Dialog, Empty, Field, Loading, Notice, Status } from './ui';

const FLOW = ['PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED'];
export function Timeline({ status, history }: { status: string; history: { status: string; at: string }[] }) {
  if (status === 'CANCELLED' || status === 'PENDING_PAYMENT')
    return (
      <ul className="space-y-1">
        {history.map((h, i) => (
          <li key={i}>
            <strong>{label(h.status)}</strong> <span className="text-ink-soft">{date(h.at, true)}</span>
          </li>
        ))}
      </ul>
    );
  const now = FLOW.indexOf(status);
  return (
    <ol className="flex flex-col sm:flex-row" aria-label="Order progress">
      {FLOW.map((s, i) => {
        const at = history.find((h) => h.status === s)?.at;
        const on = i <= now;
        return (
          <li
            key={s}
            aria-current={i === now ? 'step' : undefined}
            className="relative flex flex-1 gap-3 pb-5 sm:flex-col sm:gap-2 sm:pb-0"
          >
            <div className="flex flex-col items-center sm:w-full sm:flex-row">
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-denim bg-denim' : 'border-[#8794a0] bg-white'}`}
              >
                {on && <span className="size-2 rounded-full bg-thread" />}
              </span>
              {i < FLOW.length - 1 && (
                <span
                  className={`flex-1 border-dashed max-sm:border-l-2 sm:border-t-2 ${i < now ? 'border-thread' : 'border-line'}`}
                />
              )}
            </div>
            <div>
              <p className={on ? 'font-semibold' : 'text-ink-soft'}>{label(s)}</p>
              {at && <p className="text-sm text-ink-soft">{date(at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function OrderView({ number, confirmation }: { number: string; confirmation?: boolean }) {
  const { user, toast, reloadCart } = useApp();
  const head = orderToken(number);
  const { data: o, error, setData, reload } = useData<Order>(user === undefined ? null : `/orders/${number}`, head);
  const form = useForm();
  const [dialog, setDialog] = useState<'cancel' | 'return' | null>(null);
  const waiting = o?.status === 'PENDING_PAYMENT' && o.paymentStatus === 'PENDING';
  // Payment confirmations can arrive a few seconds after the window closes, so check a few times.
  useEffect(() => {
    if (!waiting) return;
    let n = 0;
    const t = setInterval(async () => {
      if (++n > 5) return clearInterval(t);
      const next = await api.post<Order>(`/orders/${number}/check-payment`, {}, orderToken(number)).catch(() => null);
      if (next && next.status !== 'PENDING_PAYMENT') {
        clearInterval(t);
        setData(next);
      }
    }, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, number]);
  // Once paid, the server has removed the items from the cart: update the badge too.
  const settled = confirmation && o?.status === 'PLACED';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (settled && user) void reloadCart().catch(() => undefined);
  }, [settled]);
  if (error)
    return (
      <Empty
        title="We could not open this order"
        text={
          error.status === 404
            ? 'Guest orders open only in the browser used to place them. You can still follow the delivery with your order number and email.'
            : error.message
        }
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={`/track-order?order=${number}`} className="btn btn-primary">
              Track order
            </Link>
            {!user && (
              <Link href={`/login?next=/account/orders/${number}`} className="btn btn-outline">
                Log in
              </Link>
            )}
          </div>
        }
      />
    );
  if (!o) return <Loading />;
  const pay = async () => {
    const paid = await form.run(async () =>
      payOnline(number, await api.post<PaymentStart>(`/orders/${number}/pay`, {}, head)),
    );
    if (paid) toast('Payment received.');
    await reload();
  };
  const title = !confirmation
    ? `Order ${o.orderNumber}`
    : o.status === 'PENDING_PAYMENT'
      ? 'Your order is waiting for payment'
      : o.status === 'CANCELLED'
        ? 'This order was cancelled'
        : 'Thank you. Your order is placed.';
  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          {confirmation && (
            <span>
              Order <strong data-testid="order-number">{o.orderNumber}</strong>
            </span>
          )}
          <span className="text-ink-soft">{date(o.createdAt, true)}</span>
          <Status value={o.status} />
        </p>
      </header>
      {form.error && <Notice tone="error">{form.error}</Notice>}
      {o.canPay && (
        <Notice tone="warn">
          <p className="font-semibold">
            {o.paymentStatus === 'FAILED'
              ? 'The last payment did not go through. You can try again.'
              : 'We have not received your payment yet.'}
          </p>
          <p className="mt-1">
            {o.reservedUntil && `Your items are held until ${date(o.reservedUntil, true)}. `}If money has left your
            account, wait a minute before paying again: this page updates by itself.
          </p>
          <button className="btn btn-primary mt-3" disabled={form.busy} onClick={pay}>
            Pay {inr(o.total)}
          </button>
        </Notice>
      )}
      {o.cancelReason && o.status === 'CANCELLED' && <Notice>Reason: {o.cancelReason}.</Notice>}
      {confirmation && !['PENDING_PAYMENT', 'CANCELLED'].includes(o.status) && (
        <Notice tone="success">We have sent the details to {o.customer.email}.</Notice>
      )}
      <section className="card p-5 sm:p-7">
        <h2 className="mb-5 text-xl">Progress</h2>
        <Timeline status={o.status} history={o.history} />
        {o.estimatedFrom && o.estimatedTo && !['DELIVERED', 'CANCELLED'].includes(o.status) && (
          <p className="mt-5">
            Estimated delivery: <strong>{dateRange(o.estimatedFrom, o.estimatedTo)}</strong>
          </p>
        )}
        {o.shipments.map((s) => (
          <p key={s.trackingNumber} className="mt-3">
            Shipped with {s.courier}, tracking number <strong>{s.trackingNumber}</strong>.{' '}
            {s.trackingUrl && (
              <a className="link" href={s.trackingUrl} target="_blank" rel="noopener noreferrer">
                Track the parcel
              </a>
            )}
          </p>
        ))}
      </section>
      <div className="grid items-start gap-7 lg:grid-cols-[1fr_360px]">
        <section className="card p-5 sm:p-7">
          <h2 className="mb-2 text-xl">Items</h2>
          <ul className="divide-y divide-line">
            {o.items.map((i) => (
              <li key={i.id} className="flex gap-4 py-4">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-linen">
                  {i.image && <Image src={i.image} alt="" fill sizes="80px" className="object-cover" />}
                </div>
                <div className="flex-1">
                  <p className="font-semibold">{i.name}</p>
                  <p className="text-sm text-ink-soft">
                    {i.colour}, {i.size}. Quantity {i.quantity}
                  </p>
                </div>
                <p className="font-semibold tabular-nums">{inr(i.lineTotal)}</p>
              </li>
            ))}
          </ul>
        </section>
        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-4 text-xl">Payment</h2>
            <Totals q={o} />
            <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              {label(o.paymentMethod)} <Status value={o.paymentStatus} />
            </p>
            {o.refunds.map((r, i) => (
              <p key={i} className="mt-2 text-sm">
                Refund of {inr(r.amount)}: {r.status === 'PROCESSED' ? `processed ${date(r.at)}` : 'being reviewed'}
              </p>
            ))}
          </section>
          <section className="card p-5">
            <h2 className="mb-2 text-xl">Delivering to</h2>
            <p>
              {o.customer.fullName}
              <br />
              {o.address.house}, {o.address.street}
              {o.address.landmark && (
                <>
                  <br />
                  {o.address.landmark}
                </>
              )}
              <br />
              {o.address.city}, {o.address.state} {o.address.pincode}
              <br />
              {o.address.country}
              <br />
              {o.customer.phone}
            </p>
          </section>
        </div>
      </div>
      {o.returns.map((r) => (
        <section key={r.id} className="card p-5">
          <h2 className="flex items-center gap-3 text-xl">
            Return request <Status value={r.status} />
          </h2>
          <p className="mt-1">
            {r.items.map((i) => `${o.items.find((x) => x.id === i.orderItemId)?.name} x ${i.quantity}`).join(', ')}.{' '}
            {r.reason}.
          </p>
          {r.adminNote && <p className="mt-1 text-ink-soft">{r.adminNote}</p>}
        </section>
      ))}
      <div className="flex flex-wrap gap-3">
        {o.hasInvoice && (
          <button
            className="btn btn-outline"
            onClick={() =>
              download(`/orders/${number}/invoice`, `${number}.pdf`, head).catch((e) => toast(e.message, 'error'))
            }
          >
            Download invoice
          </button>
        )}
        {o.canReturn && (
          <button className="btn btn-outline" onClick={() => setDialog('return')}>
            Request a return
          </button>
        )}
        {o.status === 'DELIVERED' && user && (
          <Link href="/account/reviews" className="btn btn-outline">
            Write a review
          </Link>
        )}
        {o.canCancel && (
          <button className="btn btn-danger" onClick={() => setDialog('cancel')}>
            Cancel order
          </button>
        )}
        {confirmation && (
          <Link href="/shop" className="btn btn-primary">
            Continue shopping
          </Link>
        )}
      </div>
      <Dialog open={dialog === 'cancel'} onClose={() => setDialog(null)} title="Cancel this order">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get('reason');
            const r = await form.run(() => api.post<Order>(`/orders/${number}/cancel`, { reason }, head));
            setDialog(null);
            if (r) {
              setData(r);
              toast('Order cancelled.');
            }
          }}
        >
          <p>
            {o.paymentStatus === 'PAID'
              ? 'Your payment will be refunded to the original method after we review the cancellation.'
              : 'You have not been charged.'}
          </p>
          <Field label="Reason">
            {(a) => (
              <select {...a} name="reason" className="field">
                <option>Ordered by mistake</option>
                <option>Changed my mind</option>
                <option>Delivery takes too long</option>
                <option>Found something else</option>
                <option>Need a different address or size</option>
              </select>
            )}
          </Field>
          <div className="flex gap-3">
            <button className="btn btn-danger" disabled={form.busy}>
              Cancel order
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setDialog(null)}>
              Keep order
            </button>
          </div>
        </form>
      </Dialog>
      <Dialog open={dialog === 'return'} onClose={() => setDialog(null)} title="Request a return">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const items = o.returnable
              .map((i) => ({ orderItemId: i.orderItemId, quantity: Number(f.get(i.orderItemId)) }))
              .filter((i) => i.quantity > 0);
            if (!items.length) return form.setError('Choose at least one item to return.');
            const r = await form.run(() =>
              api.post<Order>(
                `/orders/${number}/returns`,
                { reason: f.get('reason'), details: f.get('details'), items },
                head,
              ),
            );
            if (r) {
              setData(r);
              setDialog(null);
              toast('Return requested. We will reply by email.');
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <p>You can request a return until {date(o.returnUntil)}.</p>
          {o.returnable.map((r) => {
            const i = o.items.find((x) => x.id === r.orderItemId)!;
            return (
              <Field key={r.orderItemId} label={`${i.name} (${i.colour}, ${i.size})`}>
                {(a) => (
                  <select
                    {...a}
                    name={r.orderItemId}
                    className="field"
                    defaultValue={o.returnable.length === 1 ? 1 : 0}
                  >
                    {Array.from({ length: r.quantity + 1 }, (_, n) => (
                      <option key={n} value={n}>
                        {n === 0 ? 'Keep' : `Return ${n}`}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            );
          })}
          <Field label="Reason">
            {(a) => (
              <select {...a} name="reason" className="field">
                <option>Damaged or faulty</option>
                <option>Wrong item received</option>
                <option>Not as described</option>
                <option>Size or style does not suit me</option>
              </select>
            )}
          </Field>
          <Field label="Tell us more (optional)">
            {(a) => <textarea {...a} name="details" className="field" maxLength={2000} />}
          </Field>
          <button className="btn btn-primary" disabled={form.busy}>
            Request return
          </button>
        </form>
      </Dialog>
    </div>
  );
}

interface Tracked {
  orderNumber: string;
  status: string;
  estimatedFrom: string | null;
  estimatedTo: string | null;
  items: { name: string; quantity: number }[];
  history: { status: string; at: string }[];
  shipment: { courier: string; trackingNumber: string; trackingUrl: string | null } | null;
  scans: { status: string; location: string; at: string }[] | null;
}
export function TrackView() {
  const params = useSearchParams();
  const form = useForm();
  const [t, setT] = useState<Tracked | null>(null);
  return (
    <div className="wrap max-w-4xl! py-10">
      <h1 className="text-4xl">Track your order</h1>
      <p className="mt-2 text-lg text-ink-soft">Your order number is in the confirmation email and starts with RD.</p>
      <form
        noValidate
        className="card mt-6 grid items-start gap-4 p-5 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          setT(null);
          const r = await form.run(() => api.post<Tracked>('/orders/track', f));
          if (r) setT(r);
        }}
      >
        <Field
          label="Order number"
          name="orderNumber"
          required
          defaultValue={params.get('order') ?? ''}
          error={form.fields.orderNumber}
        />
        <Field label="Email" name="email" type="email" required autoComplete="email" error={form.fields.email} />
        <button className="btn btn-primary sm:mt-[1.95rem]" disabled={form.busy}>
          Track
        </button>
      </form>
      {form.error && (
        <div className="mt-5">
          <Notice tone="error">{form.error}</Notice>
        </div>
      )}
      {t && (
        <section className="card mt-6 p-5 sm:p-7">
          <h2 className="mb-1 flex flex-wrap items-center gap-3 text-2xl">
            {t.orderNumber} <Status value={t.status} />
          </h2>
          <p className="mb-6 text-ink-soft">{t.items.map((i) => `${i.name} x ${i.quantity}`).join(', ')}</p>
          <Timeline status={t.status} history={t.history} />
          {t.estimatedFrom && t.estimatedTo && !['DELIVERED', 'CANCELLED'].includes(t.status) && (
            <p className="mt-5">
              Estimated delivery: <strong>{dateRange(t.estimatedFrom, t.estimatedTo)}</strong>
            </p>
          )}
          {t.shipment ? (
            <p className="mt-3">
              Shipped with {t.shipment.courier}, tracking number <strong>{t.shipment.trackingNumber}</strong>.{' '}
              {t.shipment.trackingUrl && (
                <a className="link" href={t.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
                  Track the parcel
                </a>
              )}
            </p>
          ) : (
            t.status !== 'CANCELLED' && (
              <p className="mt-3 text-ink-soft">Courier details will appear here once the parcel is handed over.</p>
            )
          )}
          {t.scans?.length ? (
            <ul className="mt-5 space-y-2 border-t border-line pt-4">
              {t.scans.map((s, i) => (
                <li key={i}>
                  <strong>{s.status}</strong>, {s.location} <span className="text-ink-soft">{s.at}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      )}
    </div>
  );
}
