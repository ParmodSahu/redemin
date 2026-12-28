import type { Payment } from '../generated/prisma/client.js';
import { env } from '../config/env.js';
import { prisma, transaction, isUniqueViolation, type Tx } from '../lib/prisma.js';
import {
  checkoutSignatureValid,
  razorpay,
  RazorpayError,
  type RazorpayPayment,
  type RazorpayRefund,
} from '../lib/razorpay.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';
import { sendOrderEmail } from './email.service.js';
import { cancelOrder, clearCart, lockOrder, markPlaced, PAYMENT_EXPIRED, tryRevive } from './order.service.js';
import { getSettings } from './settings.service.js';

async function lockPayment(tx: Tx, id: string): Promise<Payment> {
  await tx.$queryRaw`SELECT id FROM payments WHERE id = ${id} FOR UPDATE`;
  return tx.payment.findUniqueOrThrow({ where: { id } });
}

/**
 * Creates (or reuses) the Razorpay order for an unpaid order. Reusing it means every retry pays the
 * same Razorpay order, which Razorpay will only ever let be paid once.
 */
export async function startPayment(orderId: string) {
  const { brand, payments } = await getSettings();
  // The row lock is held while Razorpay is called so two tabs cannot create two payable orders.
  const { order, payment } = await transaction(async (tx) => {
    const order = await lockOrder(tx, orderId);
    if (order.status !== 'PENDING_PAYMENT')
      throw conflict('This order is no longer waiting for payment.', 'NOT_PAYABLE');
    let payment = await tx.payment.findFirstOrThrow({
      where: { orderId, method: 'RAZORPAY' },
      orderBy: { createdAt: 'desc' },
    });
    if (payment.amount !== order.total)
      throw new AppError(500, 'AMOUNT_MISMATCH', 'The payment amount does not match the order.');
    if (!payment.razorpayOrderId) {
      const created = await razorpay.createOrder(payment.amount, order.orderNumber);
      if (created.amount !== payment.amount || created.currency !== 'INR')
        throw new AppError(502, 'AMOUNT_MISMATCH', 'The payment provider returned a different amount.');
      payment = await tx.payment.update({ where: { id: payment.id }, data: { razorpayOrderId: created.id } });
    }
    await tx.order.update({
      where: { id: orderId },
      data: { reservedUntil: new Date(Date.now() + payments.reservationMinutes * 60_000) },
    });
    return { order, payment };
  });
  return {
    keyId: env.RAZORPAY_KEY_ID,
    razorpayOrderId: payment.razorpayOrderId,
    amount: payment.amount,
    currency: payment.currency,
    name: brand.name,
    description: `Order ${order.orderNumber}`,
    prefill: { name: order.customerName, email: order.email, contact: order.phone },
    // Close the payment window a little before the stock reservation ends.
    timeoutSeconds: Math.max(300, payments.reservationMinutes * 60 - 120),
  };
}

/**
 * Records a captured payment. This is the only code that marks an online order as paid, and it only
 * accepts data that came from Razorpay's servers. Safe to call any number of times.
 */
export async function recordCapture(p: RazorpayPayment): Promise<'paid' | 'already' | 'unknown'> {
  if (!p.order_id || p.status !== 'captured') return 'unknown';
  const found = await prisma.payment.findUnique({ where: { razorpayOrderId: p.order_id } });
  if (!found) return 'unknown';
  const outcome = await transaction(async (tx) => {
    const order = await lockOrder(tx, found.orderId);
    const payment = await lockPayment(tx, found.id);
    if (payment.status !== 'PENDING' && payment.status !== 'FAILED') {
      if (payment.razorpayPaymentId !== p.id)
        throw new AppError(
          409,
          'DUPLICATE_PAYMENT',
          `Order ${order.orderNumber} was paid twice. Refund ${p.id} in the Razorpay dashboard.`,
        );
      return 'already' as const;
    }
    if (p.amount !== payment.amount || p.currency !== payment.currency) {
      throw new AppError(
        409,
        'AMOUNT_MISMATCH',
        `Payment ${p.id} is for ${p.amount} ${p.currency} but order ${order.orderNumber} needs ${payment.amount} ${payment.currency}.`,
      );
    }
    await tx.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID', razorpayPaymentId: p.id, instrument: p.method, paidAt: new Date(), failureReason: null },
    });
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID' } });
    if (order.status === 'PENDING_PAYMENT') {
      await markPlaced(tx, order, 'Payment received');
    } else if (order.status === 'CANCELLED' && order.cancelReason === PAYMENT_EXPIRED && (await tryRevive(tx, order))) {
      await markPlaced(tx, order, 'Payment received after the reservation ended; items were still in stock');
    } else {
      // Paid for something we can no longer supply: queue the money back.
      await tx.refund.create({
        data: {
          paymentId: payment.id,
          amount: payment.amount,
          reason: 'Payment arrived after the order was cancelled',
        },
      });
      return 'refund' as const;
    }
    if (order.userId) await clearCart(tx, order.userId, order.id);
    return 'paid' as const;
  });
  if (outcome === 'paid') {
    void sendOrderEmail('PAYMENT_CONFIRMATION', found.orderId);
    void sendOrderEmail('ORDER_CONFIRMATION', found.orderId);
  }
  return outcome === 'already' ? 'already' : 'paid';
}

export async function recordFailure(p: RazorpayPayment) {
  if (!p.order_id) return;
  const reason = (p.error_description || 'The payment did not go through.').slice(0, 300);
  const { count } = await prisma.payment.updateMany({
    where: { razorpayOrderId: p.order_id, status: { in: ['PENDING', 'FAILED'] } },
    data: { status: 'FAILED', failureReason: reason },
  });
  if (count)
    await prisma.order.updateMany({
      where: { payments: { some: { razorpayOrderId: p.order_id } }, status: 'PENDING_PAYMENT' },
      data: { paymentStatus: 'FAILED' },
    });
}

/** Handles the browser's callback: checks the signature, then asks Razorpay itself what happened. */
export async function verifyCheckout(
  orderId: string,
  input: { razorpayOrderId: string; razorpayPaymentId: string; signature: string },
) {
  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: input.razorpayOrderId } });
  if (!payment || payment.orderId !== orderId) throw notFound('Payment');
  if (!checkoutSignatureValid(input.razorpayOrderId, input.razorpayPaymentId, input.signature))
    throw badRequest('The payment could not be verified.', 'INVALID_SIGNATURE');
  let remote = await razorpay.getPayment(input.razorpayPaymentId);
  if (remote.order_id !== input.razorpayOrderId)
    throw badRequest('The payment could not be verified.', 'PAYMENT_MISMATCH');
  if (remote.status === 'authorized' && remote.amount === payment.amount)
    remote = await razorpay.capture(remote.id, payment.amount);
  if (remote.status === 'captured') await recordCapture(remote);
  else if (remote.status === 'failed') await recordFailure(remote);
}

/** Pulls the true state from Razorpay when no webhook or callback has arrived. */
export async function reconcile(orderId: string) {
  const payments = await prisma.payment.findMany({
    where: { orderId, method: 'RAZORPAY', razorpayOrderId: { not: null }, status: { in: ['PENDING', 'FAILED'] } },
  });
  for (const payment of payments) {
    const { items } = await razorpay.getOrderPayments(payment.razorpayOrderId!);
    const captured = items.find((p) => p.status === 'captured');
    const authorized = items.find((p) => p.status === 'authorized');
    if (captured) await recordCapture(captured);
    else if (authorized) await recordCapture(await razorpay.capture(authorized.id, payment.amount));
  }
}

/** Webhook payloads contain contact and card metadata. Only the fields we need are kept. */
function slim(body: WebhookBody) {
  const p = body.payload?.payment?.entity;
  const r = body.payload?.refund?.entity;
  return {
    event: body.event,
    createdAt: body.created_at ?? null,
    payment: p
      ? {
          id: p.id,
          order_id: p.order_id,
          amount: p.amount,
          currency: p.currency,
          status: p.status,
          method: p.method ?? null,
          error: p.error_description ?? null,
        }
      : null,
    refund: r
      ? { id: r.id, payment_id: r.payment_id, amount: r.amount, status: r.status, receipt: r.receipt ?? null }
      : null,
  };
}
export interface WebhookBody {
  event: string;
  created_at?: number;
  payload?: {
    payment?: { entity: RazorpayPayment };
    refund?: { entity: RazorpayRefund & { notes?: { refund?: string } } };
  };
}

/** Processes each Razorpay event once. The unique event id absorbs redeliveries. */
export async function handleWebhook(eventId: string, body: WebhookBody): Promise<'processed' | 'duplicate'> {
  const entity = body.payload?.payment?.entity;
  const payment = entity?.order_id
    ? await prisma.payment.findUnique({ where: { razorpayOrderId: entity.order_id } })
    : null;
  try {
    await prisma.paymentEvent.create({
      data: { eventId, type: body.event, paymentId: payment?.id, payload: slim(body) },
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    const seen = await prisma.paymentEvent.findUnique({ where: { eventId } });
    if (seen?.processedAt) return 'duplicate';
    // Seen but never finished (for example the server restarted): the handlers below are idempotent, so run again.
  }
  try {
    const refund = body.payload?.refund?.entity;
    if ((body.event === 'payment.captured' || body.event === 'order.paid') && entity) await recordCapture(entity);
    else if (
      body.event === 'payment.authorized' &&
      entity &&
      payment &&
      payment.status !== 'PAID' &&
      entity.amount === payment.amount
    )
      await recordCapture(await razorpay.capture(entity.id, payment.amount));
    else if (body.event === 'payment.failed' && entity) await recordFailure(entity);
    else if (body.event === 'refund.processed' && refund) await settleRefund(refund);
    else if (body.event === 'refund.failed' && refund) await failRefund(refund);
    await prisma.paymentEvent.update({ where: { eventId }, data: { processedAt: new Date(), error: null } });
    return 'processed';
  } catch (err) {
    // Business conflicts need a person, not a retry; anything else is returned as an error so Razorpay retries.
    const needsPerson = err instanceof AppError && err.status === 409;
    await prisma.paymentEvent.update({
      where: { eventId },
      data: { error: (err as Error).message.slice(0, 500), ...(needsPerson && { processedAt: new Date() }) },
    });
    if (needsPerson) {
      console.error('[payments] needs attention:', (err as Error).message);
      return 'processed';
    }
    throw err;
  }
}

// ---------------------------------------------------------------- Refunds

export async function requestRefund(input: {
  orderId: string;
  amount?: number;
  reason: string;
  returnRequestId?: string;
}) {
  return transaction(async (tx) => {
    await lockOrder(tx, input.orderId);
    const paid = await tx.payment.findFirst({
      where: { orderId: input.orderId, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } },
    });
    if (!paid) throw conflict('There is no completed payment to refund.', 'NOTHING_TO_REFUND');
    const payment = await lockPayment(tx, paid.id);
    const taken = await tx.refund.aggregate({
      where: { paymentId: payment.id, status: { not: 'FAILED' } },
      _sum: { amount: true },
    });
    const left = payment.amount - (taken._sum.amount ?? 0);
    const amount = input.amount ?? left;
    if (amount <= 0 || amount > left)
      throw conflict(`At most ₹${(left / 100).toFixed(2)} can still be refunded.`, 'REFUND_TOO_LARGE', { left });
    return tx.refund.create({
      data: { paymentId: payment.id, amount, reason: input.reason, returnRequestId: input.returnRequestId },
    });
  });
}

export async function processRefund(refundId: string, reference?: string) {
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, include: { payment: true } });
  if (!refund) throw notFound('Refund');
  const online = refund.payment.method === 'RAZORPAY';
  if (!online && !reference) throw badRequest('Enter the bank or UPI reference for this manual refund.');
  // Claim it, so a double click cannot send the money twice. A stuck attempt (error set) may be resumed:
  // the same idempotency key makes Razorpay return the original refund instead of creating another.
  const { count } = await prisma.refund.updateMany({
    where: { id: refundId, OR: [{ status: 'REQUESTED' }, { status: 'PROCESSING', error: { not: null } }] },
    data: { status: 'PROCESSING', error: null, reference: reference ?? null },
  });
  if (!count) throw conflict('This refund is already being processed.', 'REFUND_IN_PROGRESS');
  if (!online) {
    await completeRefund(refundId, null);
    return;
  }
  try {
    const result = await razorpay.refund(refund.payment.razorpayPaymentId!, refund.amount, refundId);
    await prisma.refund.update({ where: { id: refundId }, data: { razorpayRefundId: result.id } });
    if (result.status === 'processed') await completeRefund(refundId, result.id);
  } catch (err) {
    const definite = err instanceof RazorpayError && err.definite;
    await prisma.refund.update({
      where: { id: refundId },
      data: { error: (err as Error).message.slice(0, 500), ...(definite && { status: 'FAILED' }) },
    });
    throw err;
  }
}

async function completeRefund(refundId: string, razorpayRefundId: string | null) {
  const done = await transaction(async (tx) => {
    const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
    await lockOrder(tx, refund.payment.orderId);
    const { count } = await tx.refund.updateMany({
      where: { id: refundId, status: { not: 'PROCESSED' } },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
        error: null,
        ...(razorpayRefundId && { razorpayRefundId }),
      },
    });
    if (!count) return null;
    const payment = await lockPayment(tx, refund.paymentId);
    const refundedAmount = payment.refundedAmount + refund.amount;
    const status = refundedAmount >= payment.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
    await tx.payment.update({ where: { id: payment.id }, data: { refundedAmount, status } });
    await tx.order.update({ where: { id: payment.orderId }, data: { paymentStatus: status } });
    if (refund.returnRequestId)
      await tx.returnRequest.update({ where: { id: refund.returnRequestId }, data: { status: 'REFUNDED' } });
    return {
      orderId: payment.orderId,
      amount: refund.amount,
      reference: razorpayRefundId ?? refund.reference ?? undefined,
    };
  });
  if (done)
    void sendOrderEmail('REFUND_CONFIRMATION', done.orderId, { amount: done.amount, reference: done.reference });
}

const findRefund = (r: RazorpayRefund & { notes?: { refund?: string } }) =>
  prisma.refund.findFirst({
    where: {
      OR: [
        { razorpayRefundId: r.id },
        ...(r.receipt ? [{ id: r.receipt }] : []),
        ...(r.notes?.refund ? [{ id: r.notes.refund }] : []),
      ],
    },
  });

async function settleRefund(r: RazorpayRefund) {
  const refund = await findRefund(r);
  if (refund) return completeRefund(refund.id, r.id);
  // A refund made directly in the Razorpay dashboard: record it so our books match theirs.
  const payment = await prisma.payment.findUnique({ where: { razorpayPaymentId: r.payment_id } });
  if (!payment) return;
  const created = await prisma.refund.create({
    data: {
      paymentId: payment.id,
      amount: r.amount,
      status: 'PROCESSING',
      reason: 'Refunded in the Razorpay dashboard',
      razorpayRefundId: r.id,
    },
  });
  await completeRefund(created.id, r.id);
}

async function failRefund(r: RazorpayRefund) {
  const refund = await findRefund(r);
  if (refund)
    await prisma.refund.updateMany({
      where: { id: refund.id, status: { not: 'PROCESSED' } },
      data: { status: 'FAILED', error: 'Razorpay reported that the refund failed.' },
    });
}

/** Releases stock held by abandoned checkouts, but only after checking that no payment slipped through. */
export async function expireUnpaidOrders() {
  const stale = await prisma.order.findMany({
    where: { status: 'PENDING_PAYMENT', reservedUntil: { lt: new Date() } },
    select: { id: true },
    take: 50,
  });
  let cancelled = 0;
  for (const { id } of stale) {
    try {
      await reconcile(id);
      if (await cancelOrder(id, PAYMENT_EXPIRED, 'system')) cancelled++;
    } catch (err) {
      console.error(`[jobs] could not expire order ${id}:`, (err as Error).message);
    }
  }
  return cancelled;
}
