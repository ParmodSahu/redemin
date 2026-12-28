import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { report } from '../../backend/src/services/report.service.js';
import { clearSettingsCache, getSettings } from '../../backend/src/services/settings.service.js';
import { defaultSettings } from '../../backend/src/config/settings.js';
import { googleUser } from '../../backend/src/services/auth.service.js';
import { databaseConfig } from '../../backend/src/lib/database-url.js';
import { Prisma } from '../../backend/src/lib/prisma.js';
import { checkout, client, prisma, resetDatabase, setStock, signedIn, stockOf, variant } from './helpers.js';

beforeAll(resetDatabase);
afterAll(() => prisma.$disconnect());

describe('behaviour that depends on MySQL', () => {
  it('has a readable table for every model in the schema', async () => {
    for (const name of Object.values(Prisma.ModelName)) {
      const model = (prisma as any)[name.charAt(0).toLowerCase() + name.slice(1)];
      await expect(model.findMany({ take: 1 }), name).resolves.toBeInstanceOf(Array);
    }
  });

  it('never treats an accented email as someone else', async () => {
    const { user } = await signedIn('jose@example.com');
    const other = await googleUser('google-jose', 'josé@example.com', 'José');
    expect(other.id).not.toBe(user.id);
  });

  it('finds customers whatever case an administrator types', async () => {
    const admin = await signedIn('boss@example.com', 'ADMIN');
    expect((await admin.get('/admin/customers?q=JOSE@Example')).body.total).toBe(1);
    expect((await (await client()).get('/products?q=LAPTOP')).body.total).toBeGreaterThan(0);
  });

  it('stores long text, emoji and Indian scripts in full', async () => {
    const message = 'डेनिम 👖 '.repeat(350).trim();
    expect(
      (await (await client()).post('/messages', { type: 'CONTACT', name: 'आशा राव', email: 'a@example.com', message }))
        .status,
    ).toBe(201);
    expect(await prisma.contactMessage.findFirst()).toMatchObject({ name: 'आशा राव', message });
  });

  it('survives simultaneous first requests that all create the same cart', async () => {
    const c = await signedIn('cart-race@example.com');
    const v = await variant('DEMO-08-1');
    const all = await Promise.all([
      ...Array.from({ length: 8 }, () => c.get('/cart')),
      ...Array.from({ length: 8 }, () => c.put('/cart/items', { variantId: v.id, quantity: 2 })),
      ...Array.from({ length: 4 }, () => c.put(`/wishlist/${v.productId}`)),
    ]);
    expect(all.map((r) => r.status)).toEqual(all.map(() => 200));
    expect((await c.get('/cart')).body.lines).toMatchObject([{ quantity: 2 }]);
  });

  it('keeps invoice numbers gapless and stock exact when different baskets overlap', async () => {
    const skus = ['DEMO-01-1', 'DEMO-02-1', 'DEMO-08-1'];
    for (const sku of skus) await setStock(sku, 40);
    const c = await client();
    const results = await Promise.all(Array.from({ length: 45 }, (_, i) => checkout(c, skus[i % 3]!)));
    expect(results.every((r) => r.status === 201)).toBe(true);
    for (const sku of skus) expect(await stockOf(sku)).toBe(25);
    const numbers = (await prisma.order.findMany({ orderBy: { invoiceNumber: 'asc' } })).map((o) =>
      Number(o.invoiceNumber!.slice(-5)),
    );
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it('refuses impossible data even if the application had a bug', async () => {
    const v = await variant('DEMO-01-1');
    await expect(prisma.inventory.update({ where: { variantId: v.id }, data: { quantity: -1 } })).rejects.toThrow();
    await expect(prisma.productVariant.update({ where: { id: v.id }, data: { price: v.mrp + 1 } })).rejects.toThrow();
  });

  it('groups sales by Indian days, Monday weeks and months', async () => {
    const [a, b, c] = await prisma.order.findMany({ take: 3 });
    // 18:29 and 18:30 UTC are one minute apart but on either side of midnight in India.
    await prisma.order.update({ where: { id: a!.id }, data: { createdAt: new Date('2025-05-31T18:29:00Z') } });
    await prisma.order.update({ where: { id: b!.id }, data: { createdAt: new Date('2025-05-31T18:30:00Z') } });
    await prisma.order.update({ where: { id: c!.id }, data: { createdAt: new Date('2025-06-02T06:00:00Z') } });
    const periods = async (g: 'day' | 'week' | 'month') =>
      (await report('sales', new Date('2025-05-01T00:00:00+05:30'), new Date('2025-07-01T00:00:00+05:30'), g)).rows.map(
        (r) => [r[0], r[1]],
      );
    expect(await periods('day')).toEqual([
      ['2025-05-31', 1],
      ['2025-06-01', 1],
      ['2025-06-02', 1],
    ]);
    expect(await periods('week')).toEqual([
      ['2025-05-26', 2],
      ['2025-06-02', 1],
    ]);
    expect(await periods('month')).toEqual([
      ['2025-05-01', 1],
      ['2025-06-01', 2],
    ]);
  });

  it('keeps settings fields in the order the admin forms show them', async () => {
    await prisma.websiteSetting.create({ data: { key: 'about', value: defaultSettings.about } });
    clearSettingsCache();
    expect(JSON.stringify((await getSettings()).about)).toBe(JSON.stringify(defaultSettings.about));
  });

  it('reads connection settings from the address', () => {
    expect(databaseConfig('mysql://me:p%40ss%2F1@db.example.com:3307/shop?sslaccept=strict')).toEqual({
      host: 'db.example.com',
      port: 3307,
      user: 'me',
      password: 'p@ss/1',
      database: 'shop',
      ssl: { rejectUnauthorized: true },
    });
    expect(() => databaseConfig('postgresql://a:b@c/d')).toThrow(/mysql/);
  });
});
