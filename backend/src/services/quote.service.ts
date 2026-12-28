import type { Coupon, PaymentMethod } from '../generated/prisma/client.js';
import { integrations } from '../config/env.js';
import { prisma, type Tx } from '../lib/prisma.js';
import { computeTotals } from './pricing.js';
import type { Settings } from '../config/settings.js';
import { getSettings } from './settings.service.js';
import { checkPincode, type Serviceability } from './shipping.service.js';

export const MAX_PER_LINE = 10;
export interface ItemInput {
  variantId: string;
  quantity: number;
}

/** Explains why a coupon cannot be used, or returns null if it can. */
export async function couponProblem(
  db: Tx,
  coupon: Coupon | null,
  subtotal: number,
  email?: string,
): Promise<string | null> {
  const now = new Date();
  if (!coupon || !coupon.isActive || (coupon.startsAt && coupon.startsAt > now))
    return 'This coupon code is not valid.';
  if (coupon.expiresAt && coupon.expiresAt < now) return 'This coupon has expired.';
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return 'This coupon has been fully used.';
  if (subtotal < coupon.minOrderValue)
    return `Add items worth ₹${Math.ceil((coupon.minOrderValue - subtotal) / 100).toLocaleString('en-IN')} more to use this coupon.`;
  if (coupon.perUserLimit !== null && email) {
    const used = await db.couponRedemption.count({ where: { couponId: coupon.id, email: email.toLowerCase() } });
    if (used >= coupon.perUserLimit) return 'You have already used this coupon.';
  }
  return null;
}

/**
 * The single place where a cart becomes a price. The cart page, the checkout and order creation all
 * use it, and it only trusts variant ids and quantities from the browser: never prices.
 */
export async function buildQuote(
  input: {
    items: ItemInput[];
    couponCode?: string | null;
    pincode?: string | null;
    paymentMethod?: PaymentMethod;
    email?: string;
  },
  inTransaction?: { tx: Tx; settings: Settings; delivery: Serviceability },
) {
  // Inside a transaction, settings and delivery are passed in. Fetching them here would need a second
  // connection while holding the first, and a rush of orders could then exhaust the pool and stall.
  const db = inTransaction?.tx ?? prisma;
  const settings = inTransaction?.settings ?? (await getSettings());
  const wanted = new Map<string, number>();
  for (const i of input.items) wanted.set(i.variantId, (wanted.get(i.variantId) ?? 0) + i.quantity);
  const variants = await db.productVariant.findMany({
    where: { id: { in: [...wanted.keys()] } },
    include: { inventory: true, product: { include: { images: { orderBy: { sortOrder: 'asc' }, take: 1 } } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const removed: string[] = [];
  const lines = [];
  for (const [variantId, quantity] of wanted) {
    const v = byId.get(variantId);
    if (!v || !v.isActive || v.product.status !== 'PUBLISHED') {
      removed.push(variantId);
      continue;
    }
    const available = Math.min(v.inventory?.quantity ?? 0, MAX_PER_LINE);
    const demoBlocked = v.product.isDemo && integrations.razorpayLive;
    const problem = demoBlocked
      ? 'This is a sample product and cannot be bought.'
      : available === 0
        ? 'Out of stock'
        : quantity > available
          ? `Only ${available} available`
          : null;
    lines.push({
      variantId,
      productId: v.productId,
      name: v.product.name,
      slug: v.product.slug,
      image: v.product.images[0]?.url ?? null,
      isDemo: v.product.isDemo,
      sku: v.sku,
      colour: v.colour,
      size: v.size,
      mrp: v.mrp,
      unitPrice: v.price,
      quantity,
      available,
      lineTotal: v.price * quantity,
      problem,
    });
  }
  const subtotal = lines.reduce((n, l) => n + l.lineTotal, 0);

  let coupon: Coupon | null = null;
  let couponError: string | null = null;
  if (input.couponCode) {
    coupon = await db.coupon.findUnique({ where: { code: input.couponCode.toUpperCase() } });
    couponError = await couponProblem(db, coupon, subtotal, input.email);
    if (couponError) coupon = null;
  }

  const delivery = inTransaction ? inTransaction.delivery : input.pincode ? await checkPincode(input.pincode) : null;
  const common = {
    lines,
    coupon,
    flatFee: settings.shipping.flatFeePaise,
    freeAbove: settings.shipping.freeAbovePaise,
    surcharge: delivery?.surcharge ?? 0,
    taxRate: settings.tax.ratePercent,
    taxInclusive: settings.tax.pricesIncludeTax,
  };
  const totals = computeTotals({
    ...common,
    codFee: input.paymentMethod === 'COD' ? settings.payments.codFeePaise : 0,
  });
  const codTotal = computeTotals({ ...common, codFee: settings.payments.codFeePaise }).total;

  const cod = !settings.payments.codEnabled
    ? 'Cash on delivery is not offered.'
    : delivery && !delivery.codAllowed
      ? 'Cash on delivery is not available for this PIN code.'
      : settings.payments.codMaxOrderPaise > 0 && codTotal > settings.payments.codMaxOrderPaise
        ? 'This order is above the cash on delivery limit.'
        : null;
  const online = settings.payments.onlineEnabled && integrations.razorpay ? null : 'Online payment is not set up yet.';

  return {
    lines,
    removed,
    ...totals,
    taxRate: settings.tax.ratePercent,
    taxInclusive: settings.tax.pricesIncludeTax,
    coupon: coupon ? { id: coupon.id, code: coupon.code, description: coupon.description } : null,
    couponError,
    delivery,
    methods: {
      RAZORPAY: { available: !online, reason: online },
      COD: { available: !cod, reason: cod, fee: settings.payments.codFeePaise },
    },
    ready: lines.length > 0 && lines.every((l) => !l.problem),
  };
}
export type Quote = Awaited<ReturnType<typeof buildQuote>>;
