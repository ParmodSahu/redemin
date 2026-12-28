import type { Order, OrderStatus } from '../generated/prisma/client.js';
import { prisma, transaction, isUniqueViolation, Prisma, type Tx } from '../lib/prisma.js';
import { orderNumber, safeEqual, sha256 } from '../utils/crypto.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';
import type { CheckoutInput } from '../validation/order.schemas.js';
import { sendOrderEmail } from './email.service.js';
import { buildQuote, couponProblem } from './quote.service.js';
import { getSettings } from './settings.service.js';
import { checkPincode } from './shipping.service.js';

export const PAYMENT_EXPIRED = 'Payment was not completed in time';

export const orderInclude = {
  items: { orderBy: { id: 'asc' as const } },
  history: { orderBy: { createdAt: 'asc' as const } },
  shipments: { orderBy: { createdAt: 'asc' as const } },
  payments: {
    orderBy: { createdAt: 'asc' as const },
    include: { refunds: { orderBy: { createdAt: 'asc' as const } } },
  },
  returnRequests: { orderBy: { createdAt: 'desc' as const }, include: { items: true } },
} satisfies Prisma.OrderInclude;
export type FullOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

/** Locks one order row for the rest of the transaction, so status changes happen one at a time. */
export async function lockOrder(tx: Tx, orderId: string): Promise<Order> {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id: orderId } });
  if (!order) throw notFound('Order');
  return order;
}

/**
 * Takes stock with a conditional UPDATE. The database only applies it while enough is left, so two
 * customers can never both buy the last bag. Rows are taken in a fixed order to avoid deadlocks.
 */
export async function reserveStock(tx: Tx, items: { variantId: string | null; quantity: number; name: string }[]) {
  const sorted = [...items].sort((a, b) => (a.variantId ?? '').localeCompare(b.variantId ?? ''));
  for (const item of sorted) {
    const { count } = item.variantId
      ? await tx.inventory.updateMany({
          where: { variantId: item.variantId, quantity: { gte: item.quantity } },
          data: { quantity: { decrement: item.quantity } },
        })
      : { count: 0 };
    if (count !== 1)
      throw conflict(`${item.name} has just sold out or has fewer left than you chose.`, 'OUT_OF_STOCK', {
        variantId: item.variantId,
      });
  }
}

async function restoreStock(tx: Tx, orderId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { variantId: 'asc' } });
  for (const i of items)
    if (i.variantId)
      await tx.inventory.updateMany({
        where: { variantId: i.variantId },
        data: { quantity: { increment: i.quantity } },
      });
}

async function countSales(tx: Tx, orderId: string, direction: 1 | -1) {
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { productId: 'asc' } });
  for (const i of items)
    if (i.productId)
      await tx.product.updateMany({
        where: { id: i.productId },
        data: { soldCount: { increment: direction * i.quantity } },
      });
}

/** Gapless invoice numbers, one series per Indian financial year. */
export async function assignInvoice(tx: Tx, order: { id: string; invoiceNumber: string | null }) {
  if (order.invoiceNumber) return;
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  const start = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  const series = `INV-${start}-${String(start + 1).slice(2)}`;
  // One statement creates or advances the counter and locks it until this order is saved, so two orders
  // can never share a number and a failed order leaves no gap.
  await tx.$executeRaw`INSERT INTO counters (name, value) VALUES (${series}, 1) ON DUPLICATE KEY UPDATE value = value + 1`;
  const { value } = await tx.counter.findUniqueOrThrow({ where: { name: series } });
  await tx.order.update({
    where: { id: order.id },
    data: { invoiceNumber: `${series}-${String(value).padStart(5, '0')}`, invoicedAt: new Date() },
  });
}

/** Moves an order into the PLACED state: used for COD at checkout and for online orders once paid. */
export async function markPlaced(tx: Tx, order: Order, note: string) {
  await tx.order.update({
    where: { id: order.id },
    data: { status: 'PLACED', reservedUntil: null, cancelReason: null },
  });
  await tx.orderStatusHistory.create({ data: { orderId: order.id, status: 'PLACED', note } });
  await countSales(tx, order.id, 1);
  await assignInvoice(tx, order);
}

export async function createOrder(input: CheckoutInput, user: { id: string; email: string } | null) {
  const email = input.email.toLowerCase();
  const keyOwner = user?.id ?? email;
  const idempotencyKey = sha256(`${keyOwner}:${input.idempotencyKey}`);
  // A guest's order token is derived from their own random key, so a repeated request returns the same one.
  const guestToken = user ? null : sha256(`guest:${input.idempotencyKey}:${email}`);

  const existing = await prisma.order.findUnique({ where: { idempotencyKey } });
  if (existing) return { order: existing, guestToken, created: false };

  const delivery = await checkPincode(input.address.pincode);
  if (!delivery.serviceable) throw badRequest('We do not deliver to this PIN code yet.', 'NOT_SERVICEABLE');
  const settings = await getSettings();

  try {
    const order = await transaction(async (tx) => {
      const quote = await buildQuote(
        { items: input.items, couponCode: input.couponCode, paymentMethod: input.paymentMethod, email },
        { tx, settings, delivery },
      );
      if (quote.removed.length || !quote.ready) {
        const issue = quote.lines.find((l) => l.problem);
        throw conflict(
          issue ? `${issue.name}: ${issue.problem}` : 'Some items are no longer available. Please review your cart.',
          'CART_CHANGED',
        );
      }
      const method = quote.methods[input.paymentMethod];
      if (!method.available)
        throw badRequest(method.reason ?? 'This payment method is not available.', 'PAYMENT_METHOD_UNAVAILABLE');
      if (input.couponCode && quote.couponError) throw conflict(quote.couponError, 'COUPON_INVALID');
      // The customer agreed to a specific amount. If anything moved since then, show it before charging.
      if (input.expectedTotal !== quote.total)
        throw conflict('Prices or charges have changed. Please review the updated total.', 'TOTAL_CHANGED', {
          total: quote.total,
        });

      await reserveStock(tx, quote.lines);

      const online = input.paymentMethod === 'RAZORPAY';
      const a = input.address;
      const created = await tx.order.create({
        data: {
          orderNumber: orderNumber(),
          userId: user?.id,
          guestTokenHash: guestToken ? sha256(guestToken) : null,
          idempotencyKey,
          customerName: input.fullName,
          email,
          phone: input.phone,
          shipHouse: a.house,
          shipStreet: a.street,
          shipLandmark: a.landmark,
          shipCity: a.city,
          shipState: a.state,
          shipPincode: a.pincode,
          shipCountry: a.country,
          status: 'PENDING_PAYMENT',
          paymentMethod: input.paymentMethod,
          subtotal: quote.subtotal,
          discount: quote.discount,
          shippingFee: quote.shippingFee,
          codFee: quote.codFee,
          tax: quote.tax,
          taxRate: quote.taxRate,
          taxInclusive: quote.taxInclusive,
          total: quote.total,
          couponCode: quote.coupon?.code,
          estimatedFrom: delivery.from,
          estimatedTo: delivery.to,
          reservedUntil: online ? new Date(Date.now() + settings.payments.reservationMinutes * 60_000) : null,
          items: {
            create: quote.lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.name,
              sku: l.sku,
              colour: l.colour,
              size: l.size,
              imageUrl: l.image,
              mrp: l.mrp,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              lineTotal: l.lineTotal,
            })),
          },
          payments: { create: { method: input.paymentMethod, amount: quote.total } },
        },
      });

      if (quote.coupon) {
        // Re-check under a row lock so usage limits hold when many people redeem at once.
        await tx.$queryRaw`SELECT id FROM coupons WHERE id = ${quote.coupon.id} FOR UPDATE`;
        const problem = await couponProblem(
          tx,
          await tx.coupon.findUnique({ where: { id: quote.coupon.id } }),
          quote.subtotal,
          email,
        );
        if (problem) throw conflict(problem, 'COUPON_INVALID');
        await tx.coupon.update({ where: { id: quote.coupon.id }, data: { usedCount: { increment: 1 } } });
        await tx.couponRedemption.create({
          data: { couponId: quote.coupon.id, orderId: created.id, userId: user?.id, email, amount: quote.discount },
        });
      }

      if (online)
        await tx.orderStatusHistory.create({
          data: { orderId: created.id, status: 'PENDING_PAYMENT', note: 'Waiting for payment' },
        });
      else {
        await markPlaced(tx, created, 'Order placed with cash on delivery');
        if (user) await clearCart(tx, user.id, created.id);
      }
      return tx.order.findUniqueOrThrow({ where: { id: created.id } });
    });
    if (order.status === 'PLACED') void sendOrderEmail('ORDER_CONFIRMATION', order.id);
    return { order, guestToken, created: true };
  } catch (err) {
    if (isUniqueViolation(err)) {
      const winner = await prisma.order.findUnique({ where: { idempotencyKey } });
      if (winner) return { order: winner, guestToken, created: false };
    }
    throw err;
  }
}

/** Removes what was just bought. Anything else in the cart stays (for example after "Buy now"). */
export async function clearCart(tx: Tx, userId: string, orderId: string) {
  const bought = await tx.orderItem.findMany({ where: { orderId }, select: { variantId: true } });
  await tx.cartItem.deleteMany({
    where: { cart: { userId }, variantId: { in: bought.flatMap((b) => b.variantId ?? []) } },
  });
  await tx.cart.updateMany({ where: { userId }, data: { couponCode: null } });
}

const CUSTOMER_CANCELLABLE: OrderStatus[] = ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED'];
const ADMIN_CANCELLABLE: OrderStatus[] = [...CUSTOMER_CANCELLABLE, 'PACKED'];

/** Cancels an order, returns its stock and coupon, and queues a refund if money was taken. */
export async function cancelOrder(orderId: string, reason: string, actor: 'customer' | 'admin' | 'system') {
  const cancelled = await transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (
      actor === 'system' &&
      (order.status !== 'PENDING_PAYMENT' || !order.reservedUntil || order.reservedUntil > new Date())
    )
      return false;
    if (!(actor === 'admin' ? ADMIN_CANCELLABLE : CUSTOMER_CANCELLABLE).includes(order.status))
      throw conflict('This order can no longer be cancelled.', 'NOT_CANCELLABLE');
    if (order.stockReserved) await restoreStock(tx, orderId);
    if (order.status !== 'PENDING_PAYMENT') await countSales(tx, orderId, -1);
    const redemption = await tx.couponRedemption.findUnique({ where: { orderId } });
    if (redemption) {
      await tx.couponRedemption.delete({ where: { orderId } });
      await tx.coupon.update({ where: { id: redemption.couponId }, data: { usedCount: { decrement: 1 } } });
    }
    await tx.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED', stockReserved: false, reservedUntil: null, cancelReason: reason },
    });
    await tx.orderStatusHistory.create({ data: { orderId, status: 'CANCELLED', note: reason } });
    for (const p of await tx.payment.findMany({
      where: { orderId, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } },
      include: { refunds: true },
    })) {
      const open = p.refunds.filter((r) => r.status !== 'FAILED').reduce((n, r) => n + r.amount, 0);
      if (p.amount > open)
        await tx.refund.create({ data: { paymentId: p.id, amount: p.amount - open, reason: 'Order cancelled' } });
    }
    return true;
  });
  if (cancelled) void sendOrderEmail('ORDER_CANCELLED', orderId);
  return cancelled;
}

/** After a late payment, takes the stock again if it is still there. Returns false if it has gone. */
export async function tryRevive(tx: Tx, order: Order) {
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, orderBy: { variantId: 'asc' } });
  for (const i of items)
    if (i.variantId) await tx.$queryRaw`SELECT id FROM inventory WHERE variantId = ${i.variantId} FOR UPDATE`;
  const stock = await tx.inventory.findMany({ where: { variantId: { in: items.flatMap((i) => i.variantId ?? []) } } });
  const enough = items.every((i) => (stock.find((s) => s.variantId === i.variantId)?.quantity ?? 0) >= i.quantity);
  if (!enough) return false;
  await reserveStock(
    tx,
    items.map((i) => ({ ...i, name: i.productName })),
  );
  await tx.order.update({ where: { id: order.id }, data: { stockReserved: true } });
  return true;
}

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'PACKED',
  PACKED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
};

export async function advanceOrder(
  orderId: string,
  to: OrderStatus,
  shipment?: { courier: string; trackingNumber: string; trackingUrl?: string | null },
  note?: string,
) {
  await transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (NEXT[order.status] !== to)
      throw conflict(
        `An order that is ${order.status.toLowerCase().replace('_', ' ')} cannot be marked ${to.toLowerCase()}.`,
        'INVALID_STATUS',
      );
    if (to === 'SHIPPED') {
      if (!shipment) throw badRequest('Enter the courier and tracking number.');
      await tx.shipment.create({ data: { orderId, ...shipment } });
    }
    const now = new Date();
    if (to === 'DELIVERED') {
      await tx.shipment.updateMany({ where: { orderId, deliveredAt: null }, data: { deliveredAt: now } });
      if (order.paymentMethod === 'COD') {
        await tx.payment.updateMany({
          where: { orderId, method: 'COD', status: 'PENDING' },
          data: { status: 'PAID', paidAt: now, instrument: 'cash' },
        });
        await tx.order.update({ where: { id: orderId }, data: { paymentStatus: 'PAID' } });
      }
    }
    await tx.order.update({
      where: { id: orderId },
      data: { status: to, ...(to === 'DELIVERED' && { deliveredAt: now }) },
    });
    await tx.orderStatusHistory.create({ data: { orderId, status: to, note } });
  });
  if (to === 'SHIPPED') void sendOrderEmail('ORDER_SHIPPED', orderId);
  if (to === 'DELIVERED') void sendOrderEmail('ORDER_DELIVERED', orderId);
}

/** Loads an order only for the person it belongs to. Everyone else gets the same "not found". */
export async function getOwnedOrder(
  number: string,
  userId: string | undefined,
  guestToken?: string,
): Promise<FullOrder> {
  const order = await prisma.order.findUnique({ where: { orderNumber: number }, include: orderInclude });
  const owns =
    order &&
    ((userId && order.userId === userId) ||
      (guestToken && order.guestTokenHash && safeEqual(sha256(guestToken), order.guestTokenHash)));
  if (!owns) throw notFound('Order');
  return order;
}

export function returnState(order: FullOrder, windowDays: number) {
  const returned = new Map<string, number>();
  for (const r of order.returnRequests)
    if (r.status !== 'REJECTED')
      for (const i of r.items) returned.set(i.orderItemId, (returned.get(i.orderItemId) ?? 0) + i.quantity);
  const until = order.deliveredAt ? new Date(order.deliveredAt.getTime() + windowDays * 86400_000) : null;
  const remaining = order.items
    .map((i) => ({ orderItemId: i.id, quantity: i.quantity - (returned.get(i.id) ?? 0) }))
    .filter((i) => i.quantity > 0);
  return {
    until,
    remaining,
    canReturn: order.status === 'DELIVERED' && !!until && until > new Date() && remaining.length > 0,
  };
}

export async function orderView(order: FullOrder) {
  const { shipping } = await getSettings();
  const state = returnState(order, shipping.returnWindowDays);
  return {
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    customer: { fullName: order.customerName, email: order.email, phone: order.phone },
    address: {
      house: order.shipHouse,
      street: order.shipStreet,
      landmark: order.shipLandmark,
      city: order.shipCity,
      state: order.shipState,
      pincode: order.shipPincode,
      country: order.shipCountry,
    },
    items: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      name: i.productName,
      sku: i.sku,
      colour: i.colour,
      size: i.size,
      image: i.imageUrl,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      lineTotal: i.lineTotal,
    })),
    subtotal: order.subtotal,
    discount: order.discount,
    shippingFee: order.shippingFee,
    codFee: order.codFee,
    tax: order.tax,
    taxInclusive: order.taxInclusive,
    total: order.total,
    couponCode: order.couponCode,
    estimatedFrom: order.estimatedFrom,
    estimatedTo: order.estimatedTo,
    deliveredAt: order.deliveredAt,
    reservedUntil: order.reservedUntil,
    cancelReason: order.cancelReason,
    history: order.history.map((h) => ({ status: h.status, note: h.note, at: h.createdAt })),
    shipments: order.shipments.map((s) => ({
      courier: s.courier,
      trackingNumber: s.trackingNumber,
      trackingUrl: s.trackingUrl,
      shippedAt: s.shippedAt,
      deliveredAt: s.deliveredAt,
    })),
    refunds: order.payments
      .flatMap((p) => p.refunds)
      .filter((r) => r.status !== 'FAILED')
      .map((r) => ({ amount: r.amount, status: r.status, at: r.processedAt ?? r.createdAt })),
    returns: order.returnRequests.map((r) => ({
      id: r.id,
      status: r.status,
      reason: r.reason,
      adminNote: r.adminNote,
      createdAt: r.createdAt,
      items: r.items.map((i) => ({ orderItemId: i.orderItemId, quantity: i.quantity })),
    })),
    canCancel: CUSTOMER_CANCELLABLE.includes(order.status),
    canPay: order.status === 'PENDING_PAYMENT' && order.paymentMethod === 'RAZORPAY',
    canReturn: state.canReturn,
    returnUntil: state.until,
    returnable: state.remaining,
    hasInvoice: Boolean(order.invoiceNumber),
  };
}

export async function requestReturn(
  order: FullOrder,
  input: { reason: string; details?: string; items: { orderItemId: string; quantity: number }[] },
) {
  const { shipping } = await getSettings();
  return transaction(async (tx) => {
    await lockOrder(tx, order.id);
    const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id }, include: orderInclude });
    const state = returnState(fresh, shipping.returnWindowDays);
    if (!state.canReturn) throw conflict('This order is not eligible for a return.', 'NOT_RETURNABLE');
    for (const i of input.items) {
      const left = state.remaining.find((r) => r.orderItemId === i.orderItemId)?.quantity ?? 0;
      if (i.quantity > left) throw new AppError(422, 'INVALID_QUANTITY', 'You cannot return more than you bought.');
    }
    return tx.returnRequest.create({
      data: {
        orderId: order.id,
        userId: order.userId,
        reason: input.reason,
        details: input.details,
        items: { create: input.items },
      },
    });
  });
}
