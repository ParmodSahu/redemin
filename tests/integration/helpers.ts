import { readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../backend/src/app.js';
import { outboxDir } from '../../backend/src/lib/mailer.js';
import { prisma } from '../../backend/src/lib/prisma.js';
import { hashPassword } from '../../backend/src/services/auth.service.js';
import { clearSettingsCache } from '../../backend/src/services/settings.service.js';
import { seed } from '../../database/seed.js';
import { FakeRazorpay } from '../fake-razorpay.js';
import { rebuildDatabase } from '../reset-database.js';

export { prisma };
export const app = createApp();
export const rzp = new FakeRazorpay();
export const PASSWORD = 'a-long-test-passphrase';

/** Rebuilds the test database from the real migration files, then seeds it. */
export async function resetDatabase() {
  await rebuildDatabase(process.env.DATABASE_URL!);
  await seed();
  clearSettingsCache();
  rmSync(outboxDir, { recursive: true, force: true });
}

export const outbox = () => {
  try {
    return readdirSync(outboxDir)
      .sort()
      .map((f) => readFileSync(path.join(outboxDir, f), 'utf8'));
  } catch {
    return [];
  }
};
export const settle = () => new Promise((r) => setTimeout(r, 250)); // emails are sent after the response
export function linkToken(to: string, page: string) {
  const mail = outbox()
    .filter((m) => m.includes(`to: ${to} `) && m.includes(page))
    .at(-1);
  return mail!.match(new RegExp(`${page}\\?token=([\\w-]+)`))![1]!;
}

/** A browser-like client: keeps cookies and sends the CSRF header. */
export async function client() {
  const agent = request.agent(app);
  const { body } = await agent.get('/api/auth/csrf');
  const send =
    (method: 'post' | 'put' | 'patch' | 'delete') =>
    (url: string, data?: object, headers: Record<string, string> = {}) =>
      agent[method](`/api${url}`).set('x-csrf-token', body.token).set(headers).send(data);
  return {
    agent,
    get: (url: string, headers: Record<string, string> = {}) => agent.get(`/api${url}`).set(headers),
    post: send('post'),
    put: send('put'),
    patch: send('patch'),
    del: send('delete'),
  };
}
export type Client = Awaited<ReturnType<typeof client>>;

export async function signedIn(email: string, role: 'CUSTOMER' | 'ADMIN' = 'CUSTOMER') {
  const r = await prisma.role.findUniqueOrThrow({ where: { name: role } });
  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      fullName: 'Test Person',
      phone: '9876543210',
      roleId: r.id,
      emailVerifiedAt: new Date(),
      passwordHash: await hashPassword(PASSWORD),
    },
    update: {},
  });
  const c = await client();
  const res = await c.post('/auth/login', { email, password: PASSWORD, admin: role === 'ADMIN' });
  if (res.status !== 200) throw new Error(JSON.stringify(res.body));
  return { ...c, user };
}

export const variant = (sku: string) =>
  prisma.productVariant.findUniqueOrThrow({ where: { sku }, include: { inventory: true } });
export const setStock = async (sku: string, quantity: number) =>
  prisma.inventory.update({ where: { variantId: (await variant(sku)).id }, data: { quantity } });
export const stockOf = async (sku: string) => (await variant(sku)).inventory!.quantity;

const address = {
  house: '12',
  street: 'MG Road',
  landmark: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
};
let n = 0;
export async function checkout(
  c: Client,
  sku: string,
  opts: {
    quantity?: number;
    method?: 'COD' | 'RAZORPAY';
    email?: string;
    coupon?: string;
    key?: string;
    total?: number;
  } = {},
) {
  const v = await variant(sku);
  const items = [{ variantId: v.id, quantity: opts.quantity ?? 1 }];
  const paymentMethod = opts.method ?? 'COD';
  const email = opts.email ?? `guest${n++}@example.com`;
  const quote = await c.post('/quote', {
    items,
    paymentMethod,
    pincode: address.pincode,
    couponCode: opts.coupon,
    email,
  });
  return c.post('/orders', {
    fullName: 'Asha Rao',
    email,
    phone: '98765 43210',
    address,
    items,
    paymentMethod,
    couponCode: opts.coupon,
    expectedTotal: opts.total ?? quote.body.total,
    idempotencyKey: opts.key ?? `key-${Date.now()}-${n++}-abcdef`,
  });
}
