import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import sharp from 'sharp';
import { googleUser } from '../../backend/src/services/auth.service.js';
import { expireUnpaidOrders } from '../../backend/src/services/payment.service.js';
import { retryFailedEmails } from '../../backend/src/services/email.service.js';
import { currentStep, totpAt } from '../../backend/src/utils/totp.js';
import {
  app,
  checkout,
  client,
  linkToken,
  outbox,
  PASSWORD,
  prisma,
  resetDatabase,
  rzp,
  setStock,
  settle,
  signedIn,
  stockOf,
  variant,
  type Client,
} from './helpers.js';

let admin: Client;
let asha: Client & { user: { id: string } };
let ravi: Client & { user: { id: string } };

beforeAll(async () => {
  await resetDatabase();
  await rzp.start();
  admin = await signedIn('admin@example.com', 'ADMIN');
  asha = await signedIn('asha@example.com');
  ravi = await signedIn('ravi@example.com');
});
afterAll(async () => {
  await rzp.stop();
  await prisma.$disconnect();
});

describe('registration and sign-in', () => {
  const email = 'new@example.com';
  const form = {
    fullName: 'New Person',
    email,
    phone: '9876543210',
    password: PASSWORD,
    confirmPassword: PASSWORD,
    acceptTerms: true,
  };

  it('validates input', async () => {
    const res = await (
      await client()
    ).post('/auth/register', { ...form, password: 'short', confirmPassword: 'x', acceptTerms: false });
    expect(res.status).toBe(422);
    expect(res.body.error.fields).toHaveProperty('password');
    expect(res.body.error.fields).toHaveProperty('acceptTerms');
  });
  it('requires a confirmed email, once', async () => {
    const c = await client();
    expect((await c.post('/auth/register', form)).status).toBe(201);
    expect((await c.post('/auth/login', { email, password: PASSWORD })).body.error.code).toBe('EMAIL_NOT_VERIFIED');
    const token = linkToken(email, 'verify-email');
    expect((await c.post('/auth/verify-email', { token })).status).toBe(200);
    expect((await c.post('/auth/verify-email', { token })).body.error.code).toBe('INVALID_TOKEN');
    const res = await c.post('/auth/login', { email, password: PASSWORD, remember: true });
    expect(res.body.user).toMatchObject({ email, role: 'CUSTOMER' });
    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(
      cookies.filter((x) => /rd_(at|rt)=/.test(x)).every((x) => /HttpOnly/.test(x) && /SameSite=Lax/.test(x)),
    ).toBe(true);
    expect((await prisma.user.findUnique({ where: { email } }))!.passwordHash).toMatch(/^\$argon2id\$/);
  });
  it('gives the same answer for an address that is already registered', async () => {
    const a = await (await client()).post('/auth/register', form);
    const b = await (await client()).post('/auth/register', { ...form, email: 'other@example.com' });
    expect([a.status, a.body]).toEqual([b.status, b.body]);
  });
  it('resets a password once, ends other sessions and never stores the link', async () => {
    const old = await client();
    await old.post('/auth/login', { email, password: PASSWORD });
    const c = await client();
    await c.post('/auth/forgot-password', { email });
    await settle();
    const token = linkToken(email, 'reset-password');
    const next = 'another-long-passphrase';
    expect((await c.post('/auth/reset-password', { token, password: next, confirmPassword: next })).status).toBe(200);
    expect((await c.post('/auth/reset-password', { token, password: next, confirmPassword: next })).status).toBe(400);
    expect((await old.get('/orders')).status).toBe(401);
    expect((await c.post('/auth/login', { email, password: PASSWORD })).status).toBe(401);
    expect((await c.post('/auth/login', { email, password: next })).status).toBe(200);
    expect(JSON.stringify(await prisma.notification.findMany())).not.toContain(token);
  });
  it('locks an account after repeated failures', async () => {
    await signedIn('locked@example.com');
    const c = await client();
    for (let i = 0; i < 5; i++)
      expect((await c.post('/auth/login', { email: 'locked@example.com', password: 'wrong' })).status).toBe(401);
    expect((await c.post('/auth/login', { email: 'locked@example.com', password: PASSWORD })).body.error.code).toBe(
      'ACCOUNT_LOCKED',
    );
  });
  it('rotates refresh tokens and ends the session if an old one is reused', async () => {
    const c = await signedIn('rotate@example.com');
    const raw = (res: request.Response) =>
      (res.headers['set-cookie'] as unknown as string[]).find((x) => x.startsWith('rd_rt='))!.split(';')[0]!;
    const first = raw(await c.post('/auth/login', { email: 'rotate@example.com', password: PASSWORD }));
    expect((await c.post('/auth/refresh')).status).toBe(200);
    await prisma.session.updateMany({
      where: { userId: c.user.id },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    const thief = await client();
    const csrf = (await thief.agent.get('/api/auth/csrf')).body.token;
    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', [first, `rd_csrf=${csrf}`])
      .set('x-csrf-token', csrf);
    expect(res.status).toBe(401);
    expect((await c.get('/orders')).status).toBe(401);
  });
  it('links Google accounts without letting an unverified password survive', async () => {
    const role = await prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    await prisma.user.create({
      data: { email: 'victim@example.com', fullName: 'Attacker', passwordHash: 'attacker-hash', roleId: role.id },
    });
    const user = await googleUser('g-1', 'victim@example.com', 'Victim');
    expect(user).toMatchObject({ googleId: 'g-1', passwordHash: null });
    await expect(googleUser('g-2', 'admin@example.com', 'x')).rejects.toMatchObject({
      code: 'ADMIN_PASSWORD_REQUIRED',
    });
  });
});

describe('access control', () => {
  const adminPaths = [
    '/dashboard',
    '/products',
    '/orders',
    '/customers',
    '/settings',
    '/reports/sales?from=2026-01-01&to=2026-01-02',
    '/audit-logs',
    '/refunds',
  ];
  it('keeps everyone but administrators out of the admin API', async () => {
    const guest = await client();
    for (const p of adminPaths) {
      expect((await guest.get(`/admin${p}`)).status, p).toBe(401);
      expect((await asha.get(`/admin${p}`)).status, p).toBe(403);
      expect((await admin.get(`/admin${p}`)).status, p).toBe(200);
    }
    expect((await asha.put('/admin/settings/banner', { visible: true, text: 'x', link: '' })).status).toBe(403);
  });
  it('does not let a customer into the admin sign-in', async () => {
    expect(
      (await (await client()).post('/auth/login', { email: 'asha@example.com', password: PASSWORD, admin: true })).body
        .error.code,
    ).toBe('INVALID_CREDENTIALS');
  });
  it('rejects requests without a CSRF token or from another site', async () => {
    expect((await asha.agent.put('/api/cart/coupon').send({ code: 'X' })).body.error.code).toBe('CSRF');
    expect((await asha.put('/cart/coupon', { code: null }, { Origin: 'https://evil.example' })).body.error.code).toBe(
      'CSRF',
    );
  });
  it('keeps orders and addresses private to their owner', async () => {
    const { body } = await checkout(asha, 'DEMO-08-1');
    expect((await asha.get(`/orders/${body.orderNumber}`)).status).toBe(200);
    for (const path of ['', '/invoice'])
      expect((await ravi.get(`/orders/${body.orderNumber}${path}`)).status).toBe(404);
    expect((await ravi.post(`/orders/${body.orderNumber}/cancel`, { reason: 'not mine' })).status).toBe(404);
    const saved = await asha.post('/addresses', {
      fullName: 'Asha Rao',
      phone: '9876543210',
      house: '1',
      street: 'A Street',
      city: 'Pune',
      state: 'Maharashtra',
      pincode: '411001',
    });
    const id = saved.body[0].id;
    expect((await ravi.put(`/addresses/${id}`, { ...saved.body[0], city: 'Hacked' })).status).toBe(404);
    await ravi.del(`/addresses/${id}`);
    expect((await asha.get('/addresses')).body[0].city).toBe('Pune');
  });
  it('lets a guest open their own order only with their private token', async () => {
    const g = await client();
    const { body } = await checkout(g, 'DEMO-08-1');
    expect((await g.get(`/orders/${body.orderNumber}`)).status).toBe(404);
    expect((await g.get(`/orders/${body.orderNumber}`, { 'x-order-token': 'wrong' })).status).toBe(404);
    const pdf = await g.get(`/orders/${body.orderNumber}/invoice`, { 'x-order-token': body.guestToken });
    expect(pdf.headers['content-type']).toBe('application/pdf');
  });
  it('supports two-factor sign-in for administrators', async () => {
    const c = await signedIn('admin2@example.com', 'ADMIN');
    const { body } = await c.post('/auth/two-factor/begin');
    expect((await c.post('/auth/two-factor/enable', { code: '000000' })).status).toBe(400);
    expect((await c.post('/auth/two-factor/enable', { code: totpAt(body.secret, currentStep()) })).status).toBe(200);
    const creds = { email: 'admin2@example.com', password: PASSWORD, admin: true };
    const f = await client();
    expect((await f.post('/auth/login', creds)).body.error.code).toBe('TOTP_REQUIRED');
    expect((await f.post('/auth/login', { ...creds, totp: totpAt(body.secret, currentStep()) })).body.error.code).toBe(
      'TOTP_INVALID',
    ); // already used
    expect((await f.post('/auth/login', { ...creds, totp: totpAt(body.secret, currentStep() + 1) })).status).toBe(200);
  });
  it('signs a deactivated customer out at once', async () => {
    const c = await signedIn('bye@example.com');
    expect((await admin.patch(`/admin/customers/${c.user.id}`, { isActive: false })).status).toBe(200);
    expect((await c.get('/orders')).status).toBe(401);
    expect((await c.post('/auth/login', { email: 'bye@example.com', password: PASSWORD })).body.error.code).toBe(
      'ACCOUNT_INACTIVE',
    );
  });
});

describe('catalogue', () => {
  const list = async (q: string) => (await (await client()).get(`/products?${q}`)).body;
  it('seeds twelve labelled demo products', async () => {
    const all = await list('limit=48');
    expect(all.total).toBe(12);
    expect(all.items.every((p: { isDemo: boolean }) => p.isDemo)).toBe(true);
  });
  it('searches, filters, sorts and paginates', async () => {
    expect((await list('q=laptop')).items[0].slug).toBe('eco-denim-laptop-bag');
    expect((await list('category=pouches,sling-bags')).total).toBe(3);
    expect((await list('colour=Black&size=15.6%20inch')).total).toBe(1);
    expect((await list('minPrice=200000&maxPrice=230000')).items.map((p: { slug: string }) => p.slug).sort()).toEqual(
      ['eco-denim-laptop-bag', 'everyday-denim-backpack', 'premium-patchwork-tote'].sort(),
    );
    const prices = (await list('sort=price_asc&limit=48')).items.map((p: { price: number }) => p.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const [a, b] = [await list('limit=5&page=1'), await list('limit=5&page=2')];
    expect(a.pages).toBe(3);
    expect(new Set([...a.items, ...b.items].map((p: { id: string }) => p.id)).size).toBe(10);
    expect((await list('collection=patchwork')).total).toBe(2);
    expect((await list('page=abc&sort=nonsense&minPrice=x')).total).toBe(12);
  });
  it('treats search text as text, not as SQL', async () => {
    expect((await list(`q=${encodeURIComponent("'; DROP TABLE products; --")}`)).total).toBe(0);
    expect((await list('limit=1')).total).toBe(12);
  });
});

describe('admin products', () => {
  const variantInput = {
    sku: 'new-1',
    colour: 'Indigo',
    colourHex: '#23476A',
    size: 'One size',
    mrp: 100000,
    price: 80000,
    isActive: true,
    stock: 5,
  };
  const product = async () => ({
    name: 'Test Bag',
    categoryId: (await prisma.category.findFirstOrThrow()).id,
    description: 'A bag for testing things.',
    materials: '',
    dimensions: '',
    care: '',
    status: 'DRAFT',
    isFeatured: false,
    isCustomizable: false,
    isDemo: false,
    collectionIds: [],
    images: [],
    variants: [variantInput],
  });
  let id: string;
  it('creates a draft, hides it, then publishes it with an uploaded image', async () => {
    const res = await admin.post('/admin/products', await product());
    expect(res.status).toBe(201);
    id = res.body.id;
    expect((await (await client()).get('/products/test-bag')).status).toBe(404);
    expect((await admin.patch(`/admin/products/${id}`, { status: 'PUBLISHED' })).status).toBe(400);
    const png = await sharp({ create: { width: 60, height: 60, channels: 3, background: '#23476A' } })
      .png()
      .toBuffer();
    const csrf = (await admin.agent.get('/api/auth/csrf')).body.token;
    const up = await admin.agent.post('/api/admin/uploads').set('x-csrf-token', csrf).attach('images', png, 'bag.png');
    expect(up.body.images[0].url).toMatch(/\.webp$/);
    const bad = await admin.agent
      .post('/api/admin/uploads')
      .set('x-csrf-token', csrf)
      .attach('images', Buffer.from('<?php'), 'bag.png');
    expect(bad.body.error.code).toBe('INVALID_IMAGE');
    const saved = (await admin.get(`/admin/products/${id}`)).body;
    const update = {
      ...(await product()),
      status: 'PUBLISHED',
      images: [{ ...up.body.images[0], alt: 'Test bag' }],
      variants: [
        { ...variantInput, id: saved.variants[0].id, price: 75000 },
        { ...variantInput, sku: 'new-2', size: 'Large', price: 90000 },
      ],
    };
    expect((await admin.put(`/admin/products/${id}`, update)).status).toBe(200);
    expect((await (await client()).get('/products/test-bag')).body).toMatchObject({ name: 'Test Bag', price: 75000 });
  });
  it('rejects bad prices and duplicate SKUs', async () => {
    expect(
      (await admin.post('/admin/products', { ...(await product()), variants: [{ ...variantInput, price: 200000 }] }))
        .status,
    ).toBe(422);
    expect(
      (
        await admin.post('/admin/products', {
          ...(await product()),
          slug: 'x-y',
          variants: [{ ...variantInput, sku: 'DEMO-01-1' }],
        })
      ).body.error.code,
    ).toBe('DUPLICATE');
  });
  it('adjusts stock without going below zero, and archives', async () => {
    const v = await variant('NEW-1');
    expect((await admin.patch(`/admin/inventory/${v.id}`, { delta: 4 })).body.quantity).toBe(9);
    expect((await admin.patch(`/admin/inventory/${v.id}`, { delta: -10 })).status).toBe(409);
    await admin.patch(`/admin/products/${id}`, { status: 'ARCHIVED' });
    expect((await (await client()).get('/products/test-bag')).status).toBe(404);
    expect((await admin.get('/admin/audit-logs?q=stock')).body.total).toBe(1);
  });
});

describe('cart and coupons', () => {
  it('ignores client prices and merges a guest cart without double counting', async () => {
    const v = await variant('DEMO-01-1');
    const items = [{ variantId: v.id, quantity: 2, unitPrice: 1 }];
    expect((await ravi.post('/quote', { items })).body.subtotal).toBe(199800);
    await ravi.post('/cart/merge', { items });
    const again = await ravi.post('/cart/merge', { items });
    expect(again.body.lines[0].quantity).toBe(2);
    expect((await ravi.put('/cart/items', { variantId: v.id, quantity: 3 })).body.subtotal).toBe(299700);
    expect((await ravi.put('/cart/items', { variantId: v.id, quantity: 0 })).body.lines).toEqual([]);
  });
  it('explains why a coupon does not apply', async () => {
    const small = await variant('DEMO-09-1');
    const big = await variant('DEMO-03-1');
    const c = await client();
    expect(
      (await c.post('/quote', { items: [{ variantId: small.id, quantity: 1 }], couponCode: 'welcome10' })).body
        .couponError,
    ).toMatch(/more to use/);
    expect(
      (await c.post('/quote', { items: [{ variantId: big.id, quantity: 1 }], couponCode: 'nope' })).body.couponError,
    ).toMatch(/not valid/);
    expect(
      (await c.post('/quote', { items: [{ variantId: big.id, quantity: 1 }], couponCode: 'welcome10' })).body.discount,
    ).toBe(17990);
    await prisma.coupon.create({ data: { code: 'OLD', type: 'FIXED', value: 100, expiresAt: new Date(0) } });
    expect(
      (await c.post('/quote', { items: [{ variantId: big.id, quantity: 1 }], couponCode: 'OLD' })).body.couponError,
    ).toMatch(/expired/);
  });
  it('limits a coupon per customer and returns it when the order is cancelled', async () => {
    const c = await client();
    const email = 'coupon@example.com';
    const first = await checkout(c, 'DEMO-03-1', { coupon: 'WELCOME10', email });
    expect(first.status).toBe(201);
    expect((await checkout(c, 'DEMO-03-1', { coupon: 'WELCOME10', email })).body.error.code).toBe('COUPON_INVALID');
    await c.post(
      `/orders/${first.body.orderNumber}/cancel`,
      { reason: 'Changed my mind' },
      { 'x-order-token': first.body.guestToken },
    );
    expect((await checkout(c, 'DEMO-03-1', { coupon: 'WELCOME10', email })).status).toBe(201);
  });
  it('holds a total usage limit under simultaneous checkouts', async () => {
    await prisma.coupon.create({ data: { code: 'ONLY3', type: 'FIXED', value: 1000, usageLimit: 3 } });
    await setStock('DEMO-08-1', 50);
    const c = await client();
    const results = await Promise.all(Array.from({ length: 10 }, () => checkout(c, 'DEMO-08-1', { coupon: 'ONLY3' })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect((await prisma.coupon.findUniqueOrThrow({ where: { code: 'ONLY3' } })).usedCount).toBe(3);
    expect(await stockOf('DEMO-08-1')).toBe(47);
  });
});

describe('checkout', () => {
  it('never oversells when many people buy the last items at once', async () => {
    await setStock('DEMO-10-1', 5);
    const c = await client();
    const results = await Promise.all(Array.from({ length: 40 }, () => checkout(c, 'DEMO-10-1')));
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(results.filter((r) => r.status !== 201).every((r) => r.status === 409)).toBe(true);
    expect(await stockOf('DEMO-10-1')).toBe(0);
  });
  it('creates one order when the same request is sent twice', async () => {
    await setStock('DEMO-08-2', 10);
    const c = await client();
    const opts = { key: 'same-key-same-key-1', email: 'twice@example.com' };
    const [a, b] = await Promise.all([checkout(c, 'DEMO-08-2', opts), checkout(c, 'DEMO-08-2', opts)]);
    expect(a.body.orderNumber).toBe(b.body.orderNumber);
    expect(a.body.guestToken).toBe(b.body.guestToken);
    expect(await stockOf('DEMO-08-2')).toBe(9);
  });
  it('refuses a total the server does not agree with', async () => {
    expect((await checkout(await client(), 'DEMO-08-2', { total: 100 })).body.error.code).toBe('TOTAL_CHANGED');
  });
  it('respects delivery areas and cash on delivery limits', async () => {
    await admin.post('/admin/service-areas', {
      prefix: '56',
      label: 'No delivery',
      isActive: false,
      codAllowed: false,
      minDays: null,
      maxDays: null,
      surcharge: 0,
    });
    const c = await client();
    expect((await c.get('/pincode/560001')).body.serviceable).toBe(false);
    expect((await checkout(c, 'DEMO-08-2')).body.error.code).toBe('NOT_SERVICEABLE');
    const more = await admin.post('/admin/service-areas', {
      prefix: '560001',
      label: 'Exception',
      isActive: true,
      codAllowed: false,
      minDays: 1,
      maxDays: 2,
      surcharge: 5000,
    });
    expect((await c.get('/pincode/560001')).body).toMatchObject({
      serviceable: true,
      codAllowed: false,
      surcharge: 5000,
    });
    expect((await checkout(c, 'DEMO-08-2')).body.error.code).toBe('PAYMENT_METHOD_UNAVAILABLE');
    for (const a of (await admin.get('/admin/service-areas')).body) await admin.del(`/admin/service-areas/${a.id}`);
    expect(more.status).toBe(200);
  });
  it('keeps the price and address of past orders when the product changes', async () => {
    const { body } = await checkout(ravi, 'DEMO-09-1');
    await prisma.productVariant.update({ where: { sku: 'DEMO-09-1' }, data: { price: 100 } });
    expect((await ravi.get(`/orders/${body.orderNumber}`)).body.items[0].unitPrice).toBe(34900);
    await prisma.productVariant.update({ where: { sku: 'DEMO-09-1' }, data: { price: 34900 } });
  });
});

describe('Razorpay payments', () => {
  const online = async (c: Client, sku = 'DEMO-07-1') => {
    const { body } = await checkout(c, sku, { method: 'RAZORPAY' });
    return { ...body, token: { 'x-order-token': body.guestToken ?? '' } } as {
      orderNumber: string;
      payment: { razorpayOrderId: string; amount: number };
      token: Record<string, string>;
    };
  };
  const hook = (h: { body: string; headers: Record<string, string> }) =>
    request(app).post('/api/webhooks/razorpay').set(h.headers).send(h.body);
  const status = async (n: string) =>
    prisma.order.findUniqueOrThrow({
      where: { orderNumber: n },
      include: { payments: { include: { refunds: true } } },
    });

  it('marks an order paid after a verified checkout', async () => {
    const o = await online(asha);
    const p = rzp.pay(o.payment.razorpayOrderId);
    const input = { razorpayOrderId: o.payment.razorpayOrderId, razorpayPaymentId: p.id };
    expect(
      (await asha.post(`/orders/${o.orderNumber}/verify-payment`, { ...input, signature: 'f'.repeat(64) })).body.error
        .code,
    ).toBe('INVALID_SIGNATURE');
    expect((await status(o.orderNumber)).status).toBe('PENDING_PAYMENT');
    const ok = await asha.post(`/orders/${o.orderNumber}/verify-payment`, {
      ...input,
      signature: rzp.sign(input.razorpayOrderId, p.id),
    });
    expect(ok.body).toMatchObject({ status: 'PLACED', paymentStatus: 'PAID', hasInvoice: true });
    await settle();
    expect(outbox().filter((m) => m.includes(`Payment received for ${o.orderNumber}`)).length).toBeGreaterThan(0);
  });
  it('does not trust a correctly signed callback for a payment that failed', async () => {
    const c = await client();
    const o = await online(c);
    const p = rzp.pay(o.payment.razorpayOrderId, 'failed');
    const res = await c.post(
      `/orders/${o.orderNumber}/verify-payment`,
      {
        razorpayOrderId: o.payment.razorpayOrderId,
        razorpayPaymentId: p.id,
        signature: rzp.sign(o.payment.razorpayOrderId, p.id),
      },
      o.token,
    );
    expect(res.body).toMatchObject({ status: 'PENDING_PAYMENT', paymentStatus: 'FAILED', canPay: true });
  });
  it('lets a failed payment be retried on the same Razorpay order', async () => {
    const c = await client();
    const o = await online(c);
    await hook(rzp.webhook('payment.failed', { payment: rzp.pay(o.payment.razorpayOrderId, 'failed') }));
    expect((await status(o.orderNumber)).paymentStatus).toBe('FAILED');
    const retry = await c.post(`/orders/${o.orderNumber}/pay`, {}, o.token);
    expect(retry.body.razorpayOrderId).toBe(o.payment.razorpayOrderId);
    await hook(rzp.webhook('payment.captured', { payment: rzp.pay(o.payment.razorpayOrderId) }));
    expect(await status(o.orderNumber)).toMatchObject({ status: 'PLACED', paymentStatus: 'PAID' });
    await hook(rzp.webhook('payment.failed', { payment: rzp.pay(o.payment.razorpayOrderId, 'failed') })); // arrives late
    expect((await status(o.orderNumber)).paymentStatus).toBe('PAID');
  });
  it('processes a webhook once however often it is delivered', async () => {
    const o = await online(await client());
    const h = rzp.webhook('payment.captured', { payment: rzp.pay(o.payment.razorpayOrderId) });
    const all = await Promise.all(Array.from({ length: 6 }, () => hook(h)));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect((await hook(h)).body.status).toBe('duplicate');
    const row = await status(o.orderNumber);
    expect(await prisma.orderStatusHistory.count({ where: { orderId: row.id, status: 'PLACED' } })).toBe(1);
    const event = await prisma.paymentEvent.findUniqueOrThrow({ where: { eventId: h.headers['x-razorpay-event-id'] } });
    expect(JSON.stringify(event.payload)).not.toMatch(/someone@upi|9876543210/);
  });
  it('rejects forged webhooks and wrong amounts', async () => {
    const o = await online(await client());
    const h = rzp.webhook('payment.captured', { payment: rzp.pay(o.payment.razorpayOrderId) });
    expect((await hook({ ...h, headers: { ...h.headers, 'x-razorpay-signature': 'nope' } })).status).toBe(400);
    expect((await hook({ ...h, body: h.body.replace('"INR"', '"USD"') })).status).toBe(400);
    const o2 = await online(await client());
    await hook(
      rzp.webhook('payment.captured', { payment: rzp.pay(o2.payment.razorpayOrderId, 'captured', { amount: 100 }) }),
    );
    expect((await status(o2.orderNumber)).status).toBe('PENDING_PAYMENT');
  });
  it('keeps the order when Razorpay is down, so it can be paid later', async () => {
    rzp.down = true;
    const c = await client();
    const { body } = await checkout(c, 'DEMO-07-1', { method: 'RAZORPAY' });
    rzp.down = false;
    expect(body).toMatchObject({ status: 'PENDING_PAYMENT', payment: null });
    expect(
      (await c.post(`/orders/${body.orderNumber}/pay`, {}, { 'x-order-token': body.guestToken })).body.razorpayOrderId,
    ).toMatch(/^order_/);
  });

  const expire = (n: string) =>
    prisma.order.update({ where: { orderNumber: n }, data: { reservedUntil: new Date(Date.now() - 1000) } });

  it('releases stock from abandoned checkouts, unless a payment got through', async () => {
    await setStock('DEMO-06-1', 2);
    const lost = await online(await client(), 'DEMO-06-1');
    const paid = await online(await client(), 'DEMO-06-1');
    expect(await stockOf('DEMO-06-1')).toBe(0);
    rzp.pay(paid.payment.razorpayOrderId);
    await expire(lost.orderNumber);
    await expire(paid.orderNumber);
    await expireUnpaidOrders();
    expect((await status(lost.orderNumber)).status).toBe('CANCELLED');
    expect((await status(paid.orderNumber)).status).toBe('PLACED');
    expect(await stockOf('DEMO-06-1')).toBe(1);
    // The abandoned customer pays after all, and the bag is still there.
    await hook(rzp.webhook('payment.captured', { payment: rzp.pay(lost.payment.razorpayOrderId) }));
    expect((await status(lost.orderNumber)).status).toBe('PLACED');
    expect(await stockOf('DEMO-06-1')).toBe(0);
  });
  it('queues a refund when a late payment arrives for sold-out stock', async () => {
    await setStock('DEMO-06-1', 1);
    const late = await online(await client(), 'DEMO-06-1');
    await expire(late.orderNumber);
    await expireUnpaidOrders();
    await setStock('DEMO-06-1', 0);
    await hook(rzp.webhook('payment.captured', { payment: rzp.pay(late.payment.razorpayOrderId) }));
    const row = await status(late.orderNumber);
    expect(row).toMatchObject({ status: 'CANCELLED', paymentStatus: 'PAID' });
    expect(row.payments[0]!.refunds[0]).toMatchObject({ status: 'REQUESTED', amount: row.total });
  });
  it('refunds in part and in full, never more than was paid', async () => {
    const o = await online(asha);
    await hook(rzp.webhook('payment.captured', { payment: rzp.pay(o.payment.razorpayOrderId) }));
    const { id, total } = await status(o.orderNumber);
    const part = await admin.post(`/admin/orders/${id}/refunds`, { amount: 10000, reason: 'Loose strap' });
    const clicks = await Promise.all([1, 2, 3].map(() => admin.post(`/admin/refunds/${part.body.id}/process`, {})));
    expect(clicks.filter((r) => r.status === 200)).toHaveLength(1);
    expect((await status(o.orderNumber)).payments[0]).toMatchObject({
      refundedAmount: 10000,
      status: 'PARTIALLY_REFUNDED',
    });
    expect(
      (await admin.post(`/admin/orders/${id}/refunds`, { amount: total, reason: 'Too much' })).body.error.code,
    ).toBe('REFUND_TOO_LARGE');
    rzp.refundStatus = 'pending';
    const rest = await admin.post(`/admin/orders/${id}/refunds`, { reason: 'Everything else' });
    expect((await admin.post(`/admin/refunds/${rest.body.id}/process`, {})).body.status).toBe('PROCESSING');
    rzp.refundStatus = 'processed';
    const h = rzp.webhook('refund.processed', { refund: { ...rzp.refunds.get(rest.body.id)!, status: 'processed' } });
    await hook(h);
    await hook(rzp.webhook('refund.processed', { refund: { ...rzp.refunds.get(rest.body.id)!, status: 'processed' } }));
    expect((await status(o.orderNumber)).payments[0]).toMatchObject({ refundedAmount: total, status: 'REFUNDED' });
  });
  it('can resume a refund after Razorpay stopped answering, without paying twice', async () => {
    const o = await online(asha);
    await hook(rzp.webhook('payment.captured', { payment: rzp.pay(o.payment.razorpayOrderId) }));
    const { id } = await status(o.orderNumber);
    const r = await admin.post(`/admin/orders/${id}/refunds`, { amount: 5000, reason: 'Goodwill' });
    rzp.down = true;
    expect((await admin.post(`/admin/refunds/${r.body.id}/process`, {})).status).toBe(502);
    rzp.down = false;
    expect((await admin.post(`/admin/refunds/${r.body.id}/process`, {})).body.status).toBe('PROCESSED');
  });
});

describe('fulfilment, tracking, returns and reviews', () => {
  it('walks an order from placed to delivered, returned and refunded', async () => {
    await setStock('DEMO-11-1', 10);
    const { body } = await checkout(asha, 'DEMO-11-1', { quantity: 2 });
    const order = await prisma.order.findUniqueOrThrow({
      where: { orderNumber: body.orderNumber },
      include: { items: true },
    });
    const productId = order.items[0]!.productId!;
    const step = (status: string, extra = {}) => admin.post(`/admin/orders/${order.id}/status`, { status, ...extra });
    expect((await step('DELIVERED')).body.error.code).toBe('INVALID_STATUS');
    await step('CONFIRMED');
    await step('PACKED');
    expect((await step('SHIPPED')).status).toBe(400);
    expect(
      (await asha.post(`/products/${productId}/reviews`, { rating: 5, body: 'Lovely bag, really.' })).body.error.code,
    ).toBe('NOT_PURCHASED');
    expect((await step('SHIPPED', { courier: 'Test Courier', trackingNumber: 'TC123' })).status).toBe(200);
    expect((await asha.post(`/orders/${body.orderNumber}/cancel`, { reason: 'Too late' })).body.error.code).toBe(
      'NOT_CANCELLABLE',
    );

    const guest = await client();
    const t = await guest.post('/orders/track', { orderNumber: body.orderNumber.toLowerCase(), email: order.email });
    expect(t.body).toMatchObject({ status: 'SHIPPED', shipment: { trackingNumber: 'TC123' } });
    expect(JSON.stringify(t.body)).not.toMatch(/MG Road|9876543210|Asha Rao/);
    expect(
      (await guest.post('/orders/track', { orderNumber: body.orderNumber, email: 'wrong@example.com' })).status,
    ).toBe(404);

    expect((await step('DELIVERED')).body).toMatchObject({ status: 'DELIVERED', paymentStatus: 'PAID' });
    expect(
      (await asha.post(`/products/${productId}/reviews`, { rating: 4, body: 'Strong seams and a good size.' })).status,
    ).toBe(201);
    expect((await guest.get(`/products/${productId}/reviews`)).body).toEqual([]);
    const pending = (await admin.get('/admin/reviews?status=PENDING')).body.items[0];
    await admin.patch(`/admin/reviews/${pending.id}`, { status: 'APPROVED' });
    expect((await guest.get('/products/mini-denim-shoulder-bag')).body).toMatchObject({ ratingAvg: 4, ratingCount: 1 });

    const item = order.items[0]!.id;
    expect(
      (
        await asha.post(`/orders/${body.orderNumber}/returns`, {
          reason: 'Wrong size',
          items: [{ orderItemId: item, quantity: 3 }],
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await asha.post(`/orders/${body.orderNumber}/returns`, {
          reason: 'Wrong size',
          items: [{ orderItemId: item, quantity: 1 }],
        })
      ).status,
    ).toBe(201);
    const ret = (await admin.get('/admin/returns')).body.items[0];
    expect(ret.suggestedRefund).toBe(104900);
    await admin.patch(`/admin/returns/${ret.id}`, { status: 'APPROVED' });
    const before = await stockOf('DEMO-11-1');
    await admin.patch(`/admin/returns/${ret.id}`, { status: 'RECEIVED', restock: true });
    expect(await stockOf('DEMO-11-1')).toBe(before + 1);
    const refund = await admin.post(`/admin/orders/${order.id}/refunds`, {
      amount: ret.suggestedRefund,
      reason: 'Return',
      returnRequestId: ret.id,
    });
    expect((await admin.post(`/admin/refunds/${refund.body.id}/process`, {})).status).toBe(400); // cash refunds need a reference
    expect((await admin.post(`/admin/refunds/${refund.body.id}/process`, { reference: 'UPI 123' })).body.status).toBe(
      'PROCESSED',
    );
    expect((await asha.get(`/orders/${body.orderNumber}`)).body.returns[0].status).toBe('REFUNDED');
    await settle();
    for (const subject of ['received', 'has shipped', 'was delivered'])
      expect(
        outbox().some((m) => m.includes(`${body.orderNumber} ${subject}`)),
        subject,
      ).toBe(true);
    expect(outbox().some((m) => m.includes(`Refund processed for ${body.orderNumber}`))).toBe(true);
  });
  it('returns stock when an order is cancelled', async () => {
    const before = await stockOf('DEMO-11-1');
    const { body } = await checkout(ravi, 'DEMO-11-1', { quantity: 2 });
    expect(await stockOf('DEMO-11-1')).toBe(before - 2);
    expect((await ravi.post(`/orders/${body.orderNumber}/cancel`, { reason: 'Ordered by mistake' })).body.status).toBe(
      'CANCELLED',
    );
    expect((await ravi.post(`/orders/${body.orderNumber}/cancel`, { reason: 'Again' })).status).toBe(409);
    expect(await stockOf('DEMO-11-1')).toBe(before);
  });
});

describe('website management and reports', () => {
  it('publishes edits but hides unverified impact figures', async () => {
    const s = (await admin.get('/admin/settings')).body.settings;
    const stat = { value: '120', label: 'Pairs reused', source: 'Workshop log, June', verified: false };
    await admin.put('/admin/settings/sustainability', {
      ...s.sustainability,
      stats: [stat, { ...stat, value: '80', verified: true }, { ...stat, value: '9', verified: true, source: '' }],
    });
    const pub = (await (await client()).get('/settings')).body;
    expect(pub.sustainability.stats.map((x: { value: string }) => x.value)).toEqual(['80']);
    await admin.put('/admin/settings/brand', { ...s.brand, name: 'New Name' });
    expect((await (await client()).get('/settings')).body.brand.name).toBe('New Name');
    expect((await admin.put('/admin/settings/brand', { ...s.brand, logoUrl: 'javascript:alert(1)' })).status).toBe(422);
    expect((await admin.put('/admin/settings/constructor', {})).status).toBe(404);
  });
  it('never sends secrets to the admin panel', async () => {
    const text = JSON.stringify((await admin.get('/admin/settings')).body);
    expect(text).not.toContain('fake-secret');
    expect(text).not.toContain('fake-webhook-secret');
  });
  it('produces every report as JSON and CSV', async () => {
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
    for (const kind of ['sales', 'revenue', 'inventory', 'customers', 'payments', 'tax'])
      for (const group of ['day', 'week', 'month']) {
        const json = await admin.get(`/admin/reports/${kind}?from=${today}&to=${today}&group=${group}`);
        expect(json.status, kind).toBe(200);
        expect(json.body.rows.length, kind).toBeGreaterThan(0);
      }
    const csv = await admin.get(`/admin/reports/sales?from=${today}&to=${today}&format=csv`);
    expect(csv.text).toContain('Period starting,Orders');
    const d = (await admin.get('/admin/dashboard')).body;
    const sales = (await admin.get(`/admin/reports/sales?from=${today}&to=${today}&group=month`)).body.rows[0];
    expect(d.totalSales).toBe(sales[7]);
    expect(d.monthly).toHaveLength(12);
    expect(d.monthly[11].total).toBe(d.totalSales);
  });
  it('numbers invoices without gaps', async () => {
    const all = (
      await prisma.order.findMany({ where: { invoiceNumber: { not: null } }, orderBy: { invoiceNumber: 'asc' } })
    ).map((o) => Number(o.invoiceNumber!.slice(-5)));
    expect(all).toEqual(all.map((_, i) => i + 1));
  });
  it('accepts enquiries, ignores bots, and records newsletter sign-ups', async () => {
    const c = await client();
    const msg = {
      type: 'DENIM_DONATION',
      name: 'Meera',
      email: 'meera@example.com',
      message: 'I have six pairs to give.',
      details: { pairs: '6' },
    };
    expect((await c.post('/messages', msg)).status).toBe(201);
    expect((await c.post('/messages', { ...msg, website: 'http://spam' })).status).toBe(422);
    expect((await admin.get('/admin/messages?status=DENIM_DONATION')).body.items[0].details).toEqual({ pairs: '6' });
    await c.post('/newsletter', { email: 'meera@example.com' });
    expect((await c.post('/newsletter', { email: 'meera@example.com' })).status).toBe(201);
    expect((await admin.get('/admin/subscribers')).body.total).toBe(1);
  });
  it('retries failed order emails', async () => {
    const n = await prisma.notification.findFirstOrThrow({ where: { type: 'ORDER_CONFIRMATION' } });
    await prisma.$executeRaw`UPDATE notifications SET status = 'FAILED', attempts = 1, updatedAt = UTC_TIMESTAMP() - INTERVAL 1 HOUR WHERE id = ${n.id}`;
    await retryFailedEmails();
    expect((await prisma.notification.findUniqueOrThrow({ where: { id: n.id } })).status).toBe('SENT');
  });
});
