'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, saveOrderToken } from '@/lib/api';
import { dateRange, inr } from '@/lib/format';
import { payOnline } from '@/lib/razorpay';
import type { Address, PaymentStart, Quote } from '@/lib/types';
import { AddressFields, readAddress } from './address-fields';
import { useApp, useForm } from './providers';
import { Totals } from './totals';
import { Empty, Field, Loading, Notice } from './ui';

const STEPS = ['Your details', 'Shipping address', 'Order summary', 'Payment'];
type Method = 'RAZORPAY' | 'COD';

export function CheckoutView() {
  const { user, cartItems, couponCode, removeBought, settings, applyCoupon } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const form = useForm();
  const [step, setStep] = useState(0);
  const [who, setWho] = useState<Record<string, string> | null>(null);
  const [address, setAddress] = useState<Record<string, string> | null>(null);
  const [saved, setSaved] = useState<Address[]>([]);
  const [pick, setPick] = useState<Address | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [method, setMethod] = useState<Method | null>(null);
  const [placing, setPlacing] = useState(false);
  const attempt = useRef({ body: '', key: '' });
  const heading = useRef<HTMLHeadingElement>(null);

  const buy = params.get('buy');
  const buyQty = Math.min(10, Math.max(1, Number(params.get('qty')) || 1));
  const items = buy ? [{ variantId: buy, quantity: buyQty }] : cartItems;
  const itemsKey = JSON.stringify(items);

  useEffect(() => {
    if (user)
      api
        .get<Address[]>('/addresses')
        .then((a) => {
          setSaved(a);
          setPick((p) => p ?? a[0] ?? null);
        })
        .catch(() => undefined);
  }, [user]);
  const load = useCallback(
    async (m: Method | null) => {
      const list = JSON.parse(itemsKey);
      if (!list.length) return null;
      const q = await api.post<Quote>('/quote', {
        items: list,
        couponCode,
        pincode: address?.pincode,
        paymentMethod: m ?? undefined,
        email: who?.email,
      });
      setQuote(q);
      return q;
    },
    [itemsKey, couponCode, address?.pincode, who?.email],
  );
  useEffect(() => {
    if (user !== undefined && !placing) void load(method).catch(() => undefined);
  }, [load, method, user, placing]);

  const goTo = (n: number) => {
    form.setError('');
    form.setFields({});
    setStep(n);
    setTimeout(() => {
      heading.current?.focus();
      window.scrollTo({ top: 0 });
    }, 30);
  };

  if (user === undefined || placing)
    return (
      <div className="wrap py-10">
        <h1 className="mb-6 text-4xl">Checkout</h1>
        <Loading />
        {placing && (
          <p role="status" className="mt-4">
            Placing your order. Please keep this page open.
          </p>
        )}
      </div>
    );
  if (!items.length)
    return (
      <div className="wrap py-10">
        <h1 className="mb-6 text-4xl">Checkout</h1>
        <Empty
          title="There is nothing to check out"
          action={
            <Link href="/shop" className="btn btn-primary">
              Shop bags
            </Link>
          }
        />
      </div>
    );

  const place = async () => {
    if (!quote || !method || !who || !address) return;
    const payload = {
      ...who,
      address,
      items,
      couponCode: quote.coupon?.code ?? null,
      paymentMethod: method,
      expectedTotal: quote.total,
    };
    const body = JSON.stringify(payload);
    // The same details always reuse the same key, so an impatient retry cannot create a second order.
    if (attempt.current.body !== body) attempt.current = { body, key: crypto.randomUUID() };
    let r: { orderNumber: string; guestToken: string | null; payment: PaymentStart | null } | undefined;
    r = await form.run(async () => {
      try {
        return await api.post('/orders', { ...payload, idempotencyKey: attempt.current.key });
      } catch (e) {
        if (
          e instanceof ApiError &&
          ['TOTAL_CHANGED', 'CART_CHANGED', 'OUT_OF_STOCK', 'COUPON_INVALID', 'PAYMENT_METHOD_UNAVAILABLE'].includes(
            e.code,
          )
        )
          await load(method);
        throw e;
      }
    });
    if (!r) return;
    setPlacing(true);
    if (r.guestToken) saveOrderToken(r.orderNumber, r.guestToken);
    removeBought(items.map((i) => i.variantId));
    // Closing the window or a failed payment is fine: the order page offers to pay again.
    if (r.payment) await payOnline(r.orderNumber, r.payment).catch(() => undefined);
    router.replace(`/order-confirmation/${r.orderNumber}`);
  };
  const badAddress = quote?.delivery && !quote.delivery.serviceable;

  return (
    <div className="wrap py-10">
      <h1 className="text-4xl">Checkout</h1>
      {user === null && (
        <p className="mt-2">
          Checking out as a guest.{' '}
          <Link
            className="link"
            href={`/login?next=${encodeURIComponent(`/checkout${params.size ? `?${params}` : ''}`)}`}
          >
            Log in
          </Link>{' '}
          to use saved addresses.
        </p>
      )}
      <ol className="mt-6 flex gap-2" aria-label="Checkout steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1" aria-current={i === step ? 'step' : undefined}>
            <div className={`mb-2 border-t-4 ${i <= step ? 'border-dashed border-thread' : 'border-line'}`} />
            <button
              className={`text-left text-sm ${i === step ? 'font-semibold' : 'text-ink-soft'} ${i < step ? 'underline underline-offset-4' : ''}`}
              disabled={i >= step}
              onClick={() => goTo(i)}
            >
              <span className="max-sm:sr-only">
                {i + 1}. {s}
              </span>
              <span className="sm:hidden" aria-hidden>
                {i + 1}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1fr_380px]">
        <section className="card p-5 sm:p-8">
          <h2 ref={heading} tabIndex={-1} className="mb-5 text-2xl outline-none">
            {STEPS[step]}
          </h2>
          {form.error && (
            <div className="mb-5">
              <Notice tone="error">{form.error}</Notice>
            </div>
          )}
          {step === 0 && (
            <form
              noValidate
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const v = {
                  fullName: String(f.get('fullName')).trim(),
                  email: String(f.get('email')).trim(),
                  phone: String(f.get('phone')).trim(),
                };
                const err: Record<string, string> = {};
                if (v.fullName.length < 2) err.fullName = 'Enter your full name';
                if (!/^\S+@\S+\.\S+$/.test(v.email)) err.email = 'Enter a valid email address';
                if (!/^[6-9]\d{9}$/.test(v.phone.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0)/, '')))
                  err.phone = 'Enter a 10-digit Indian mobile number';
                form.setFields(err);
                if (!Object.keys(err).length) {
                  setWho(v);
                  goTo(1);
                }
              }}
            >
              <Field
                label="Full name"
                name="fullName"
                required
                autoComplete="name"
                defaultValue={who?.fullName ?? user?.fullName}
                error={form.fields.fullName}
              />
              <Field
                label="Email"
                name="email"
                type="email"
                required
                autoComplete="email"
                defaultValue={who?.email ?? user?.email}
                error={form.fields.email}
                hint="Your order confirmation goes here."
              />
              <Field
                label="Mobile number"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                defaultValue={who?.phone ?? user?.phone ?? ''}
                error={form.fields.phone}
                hint="For the courier to reach you."
              />
              <button className="btn btn-primary">Continue to address</button>
            </form>
          )}
          {step === 1 && (
            <form
              noValidate
              className="space-y-5"
              key={pick?.id ?? 'new'}
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const a = readAddress(f);
                const err: Record<string, string> = {};
                for (const k of ['house', 'street', 'city', 'state']) if (!a[k]) err[k] = 'This field is required';
                if (!/^[1-9]\d{5}$/.test(a.pincode!)) err.pincode = 'Enter a 6-digit PIN code';
                form.setFields(err);
                if (Object.keys(err).length) return;
                const d = await form.run(() => api.get(`/pincode/${a.pincode}`));
                if (!d) return;
                if (!d.serviceable) return form.setFields({ pincode: 'We do not deliver to this PIN code yet' });
                if (f.get('save'))
                  void api
                    .post('/addresses', { ...a, fullName: who!.fullName, phone: who!.phone })
                    .catch(() => undefined);
                setAddress(a);
                goTo(2);
              }}
            >
              {saved.length > 0 && (
                <fieldset className="space-y-2">
                  <legend className="mb-2 font-semibold">Saved addresses</legend>
                  {[...saved, null].map((a) => (
                    <label
                      key={a?.id ?? 'new'}
                      className="flex gap-3 rounded-lg border border-line p-3 has-checked:border-denim has-checked:bg-cream"
                    >
                      <input
                        type="radio"
                        name="saved"
                        className="mt-1 size-4 accent-denim"
                        checked={pick?.id === a?.id}
                        onChange={() => {
                          setAddress(null);
                          setPick(a);
                        }}
                      />
                      {a ? (
                        <span>
                          {a.house}, {a.street}, {a.city}, {a.state} {a.pincode}
                        </span>
                      ) : (
                        'Use a new address'
                      )}
                    </label>
                  ))}
                </fieldset>
              )}
              <AddressFields value={(address as Partial<Address> | null) ?? pick} errors={form.fields} />
              {user && !pick && (
                <label className="flex items-center gap-2.5">
                  <input type="checkbox" name="save" className="size-[1.125rem] accent-denim" />
                  Save this address to my account
                </label>
              )}
              <button className="btn btn-primary" disabled={form.busy}>
                Continue to summary
              </button>
            </form>
          )}
          {step === 2 && quote && (
            <div className="space-y-6">
              <ul className="divide-y divide-line">
                {quote.lines.map((l) => (
                  <li key={l.variantId} className="flex gap-4 py-4">
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-linen">
                      {l.image && <Image src={l.image} alt="" fill sizes="80px" className="object-cover" />}
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold">{l.name}</p>
                      <p className="text-sm text-ink-soft">
                        {l.colour}, {l.size}. Quantity {l.quantity}
                      </p>
                      {l.problem && (
                        <p role="alert" className="text-sm font-medium text-danger">
                          {l.problem}
                        </p>
                      )}
                    </div>
                    <p className="font-semibold tabular-nums">{inr(l.lineTotal)}</p>
                  </li>
                ))}
              </ul>
              <dl className="grid gap-4 rounded-lg bg-cream p-4 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold">Contact</dt>
                  <dd>
                    {who!.fullName}
                    <br />
                    {who!.email}
                    <br />
                    {who!.phone}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">Deliver to</dt>
                  <dd>
                    {[
                      address!.house,
                      address!.street,
                      address!.landmark,
                      address!.city,
                      address!.state,
                      address!.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </dd>
                </div>
                {quote.delivery?.from && quote.delivery.to && (
                  <div className="sm:col-span-2">
                    <dt className="font-semibold">Estimated delivery</dt>
                    <dd>{dateRange(quote.delivery.from, quote.delivery.to)}. This is an estimate, not a guarantee.</dd>
                  </div>
                )}
              </dl>
              {quote.couponError && (
                <Notice tone="warn">
                  {quote.couponError}{' '}
                  <button className="link" onClick={() => void applyCoupon(null).catch(() => undefined)}>
                    Remove coupon
                  </button>
                </Notice>
              )}
              <button
                className="btn btn-primary"
                disabled={!quote.ready || Boolean(badAddress)}
                onClick={() => goTo(3)}
              >
                Continue to payment
              </button>
            </div>
          )}
          {step === 3 && quote && (
            <div className="space-y-5">
              <fieldset className="space-y-3">
                <legend className="sr-only">Payment method</legend>
                {(
                  [
                    [
                      'RAZORPAY',
                      'Pay online',
                      'UPI, debit or credit card, net banking or a supported wallet, through Razorpay.',
                    ],
                    [
                      'COD',
                      'Cash on delivery',
                      quote.methods.COD.fee
                        ? `Pay when your parcel arrives. A fee of ${inr(quote.methods.COD.fee)} applies.`
                        : 'Pay when your parcel arrives.',
                    ],
                  ] as const
                ).map(([m, title, text]) => {
                  const o = quote.methods[m];
                  return (
                    <label
                      key={m}
                      className={`flex gap-3 rounded-lg border-2 border-line p-4 has-checked:border-denim has-checked:bg-cream ${o.available ? '' : 'opacity-65'}`}
                    >
                      <input
                        type="radio"
                        name="method"
                        className="mt-1 size-5 accent-denim"
                        disabled={!o.available}
                        checked={method === m}
                        onChange={() => setMethod(m)}
                      />
                      <span>
                        <span className="block font-semibold">{title}</span>
                        <span className="text-[.9375rem]">{o.available ? text : o.reason}</span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              {settings.features.testPayments && method === 'RAZORPAY' && (
                <Notice tone="warn">Razorpay is in test mode. No real money will be taken.</Notice>
              )}
              <p className="text-sm text-ink-soft">
                We never see or store your card number, CVV or UPI PIN. By placing this order you accept the{' '}
                <Link href="/terms" className="underline">
                  terms
                </Link>{' '}
                and{' '}
                <Link href="/return-policy" className="underline">
                  return policy
                </Link>
                .
              </p>
              <button
                className="btn btn-thread w-full text-lg sm:w-auto"
                disabled={!method || !quote.methods[method].available || !quote.ready || form.busy}
                onClick={place}
              >
                {form.busy
                  ? 'Placing order'
                  : method === 'COD'
                    ? `Place order for ${inr(quote.total)}`
                    : `Pay ${inr(quote.total)}`}
              </button>
            </div>
          )}
        </section>
        <aside className="card p-5 sm:p-6" aria-label="Order total">
          <h2 className="mb-4 text-2xl">Total</h2>
          {quote ? (
            <>
              <Totals q={quote} delivery={Boolean(quote.delivery)} />
              <p className="mt-4 text-sm text-ink-soft">
                {quote.lines.reduce((n, l) => n + l.quantity, 0)}{' '}
                {quote.lines.reduce((n, l) => n + l.quantity, 0) === 1 ? 'item' : 'items'}
              </p>
            </>
          ) : (
            <Loading rows={3} />
          )}
        </aside>
      </div>
    </div>
  );
}
