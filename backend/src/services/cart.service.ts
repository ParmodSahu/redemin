import { prisma, upserting } from '../lib/prisma.js';
import { notFound } from '../utils/errors.js';
import { buildQuote, MAX_PER_LINE, type ItemInput } from './quote.service.js';

async function cartFor(userId: string) {
  return upserting(() =>
    prisma.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      include: { items: { orderBy: { createdAt: 'asc' } } },
    }),
  );
}

export async function getCart(userId: string, email: string) {
  const cart = await cartFor(userId);
  const quote = await buildQuote({ items: cart.items, couponCode: cart.couponCode, email });
  if (quote.removed.length)
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, variantId: { in: quote.removed } } });
  return { ...quote, couponCode: cart.couponCode };
}

export async function setItem(userId: string, item: ItemInput, mode: 'set' | 'add') {
  const cart = await cartFor(userId);
  if (mode === 'set' && item.quantity === 0) {
    await prisma.cartItem.deleteMany({ where: { cartId: cart.id, variantId: item.variantId } });
    return;
  }
  const variant = await prisma.productVariant.findFirst({
    where: { id: item.variantId, isActive: true, product: { status: 'PUBLISHED' } },
  });
  if (!variant) throw notFound('Product');
  const existing = cart.items.find((i) => i.variantId === item.variantId)?.quantity ?? 0;
  const quantity = Math.min(MAX_PER_LINE, mode === 'add' ? existing + item.quantity : item.quantity);
  await upserting(() =>
    prisma.cartItem.upsert({
      where: { cartId_variantId: { cartId: cart.id, variantId: item.variantId } },
      create: { cartId: cart.id, variantId: item.variantId, quantity },
      update: { quantity },
    }),
  );
}

/** Brings a guest cart into the account after sign-in. The larger quantity wins, so merging twice is harmless. */
export async function mergeCart(userId: string, items: ItemInput[], couponCode?: string | null) {
  const cart = await cartFor(userId);
  const valid = await prisma.productVariant.findMany({
    where: { id: { in: items.map((i) => i.variantId) }, isActive: true, product: { status: 'PUBLISHED' } },
    select: { id: true },
  });
  const ids = new Set(valid.map((v) => v.id));
  for (const item of items) {
    if (!ids.has(item.variantId)) continue;
    const existing = cart.items.find((i) => i.variantId === item.variantId)?.quantity ?? 0;
    const quantity = Math.min(MAX_PER_LINE, Math.max(existing, item.quantity));
    await upserting(() =>
      prisma.cartItem.upsert({
        where: { cartId_variantId: { cartId: cart.id, variantId: item.variantId } },
        create: { cartId: cart.id, variantId: item.variantId, quantity },
        update: { quantity },
      }),
    );
  }
  if (couponCode) await setCoupon(userId, couponCode);
}

export async function setCoupon(userId: string, code: string | null) {
  await upserting(() =>
    prisma.cart.upsert({ where: { userId }, create: { userId, couponCode: code }, update: { couponCode: code } }),
  );
}
