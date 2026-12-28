import type { Request, Response } from 'express';
import { env } from '../config/env.js';
import { prisma, upserting } from '../lib/prisma.js';
import { webhookSignatureValid } from '../lib/razorpay.js';
import { courierTracking } from '../lib/shiprocket.js';
import { refreshRating } from '../services/catalogue.service.js';
import { invoicePdf } from '../services/invoice.service.js';
import * as orders from '../services/order.service.js';
import * as payments from '../services/payment.service.js';
import { sha256 } from '../utils/crypto.js';
import { AppError, badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { idParam, page } from '../validation/common.js';
import * as v from '../validation/order.schemas.js';

// Guests prove ownership with a private token kept by their browser, sent in a header (never logged in a URL).
const owned = (req: Request) =>
  orders.getOwnedOrder(String(req.params.number), req.user?.id, req.get('x-order-token') ?? undefined);

export async function create(req: Request, res: Response) {
  const { order, guestToken, created } = await orders.createOrder(v.checkoutSchema.parse(req.body), req.user ?? null);
  // If Razorpay is briefly unreachable the order still exists, and the customer can pay from its page.
  let payment = null;
  let paymentError: string | null = null;
  if (order.status === 'PENDING_PAYMENT') {
    try {
      payment = await payments.startPayment(order.id);
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      paymentError = err.message;
    }
  }
  res
    .status(created ? 201 : 200)
    .json({ orderNumber: order.orderNumber, guestToken, status: order.status, payment, paymentError });
}
export async function list(req: Request, res: Response) {
  const p = page.parse(req.query.page);
  const where = { userId: req.user!.id };
  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (p - 1) * 10,
      take: 10,
      include: { items: true },
    }),
  ]);
  res.json({
    total,
    page: p,
    pages: Math.max(1, Math.ceil(total / 10)),
    items: rows.map((o) => ({
      orderNumber: o.orderNumber,
      createdAt: o.createdAt,
      status: o.status,
      paymentStatus: o.paymentStatus,
      total: o.total,
      items: o.items.map((i) => ({ name: i.productName, image: i.imageUrl, quantity: i.quantity })),
    })),
  });
}
export async function get(req: Request, res: Response) {
  res.json(await orders.orderView(await owned(req)));
}
export async function pay(req: Request, res: Response) {
  const order = await owned(req);
  await payments.reconcile(order.id); // they may already have paid in another tab
  res.json(await payments.startPayment(order.id));
}
export async function verify(req: Request, res: Response) {
  const order = await owned(req);
  await payments.verifyCheckout(order.id, v.verifyPaymentSchema.parse(req.body));
  res.json(await orders.orderView(await owned(req)));
}
export async function checkPayment(req: Request, res: Response) {
  const order = await owned(req);
  if (order.status === 'PENDING_PAYMENT') await payments.reconcile(order.id);
  res.json(await orders.orderView(await owned(req)));
}
export async function cancel(req: Request, res: Response) {
  const order = await owned(req);
  if (order.status === 'PENDING_PAYMENT') await payments.reconcile(order.id);
  await orders.cancelOrder(order.id, v.cancelSchema.parse(req.body).reason, 'customer');
  res.json(await orders.orderView(await owned(req)));
}
export async function requestReturn(req: Request, res: Response) {
  await orders.requestReturn(await owned(req), v.returnSchema.parse(req.body));
  res.status(201).json(await orders.orderView(await owned(req)));
}
export async function invoice(req: Request, res: Response) {
  const order = await owned(req);
  const pdf = await invoicePdf(order);
  res.type('application/pdf').set('Content-Disposition', `attachment; filename="${order.invoiceNumber}.pdf"`).send(pdf);
}

/** Public tracking shows progress only: no name, address or phone number. */
export async function track(req: Request, res: Response) {
  const { orderNumber, email } = v.trackSchema.parse(req.body);
  const order = await prisma.order.findFirst({
    where: { orderNumber, email },
    include: { history: { orderBy: { createdAt: 'asc' } }, shipments: true, items: true },
  });
  if (!order) throw new AppError(404, 'NOT_FOUND', 'No order matches that number and email.');
  const shipment = order.shipments.at(-1);
  res.json({
    orderNumber,
    status: order.status,
    createdAt: order.createdAt,
    estimatedFrom: order.estimatedFrom,
    estimatedTo: order.estimatedTo,
    items: order.items.map((i) => ({ name: i.productName, quantity: i.quantity })),
    history: order.history.map((h) => ({ status: h.status, at: h.createdAt })),
    shipment: shipment
      ? { courier: shipment.courier, trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl }
      : null,
    scans: shipment ? await courierTracking(shipment.trackingNumber) : null,
  });
}

export async function razorpayWebhook(req: Request, res: Response) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) throw notFound();
  const raw = req.body as Buffer;
  if (!Buffer.isBuffer(raw) || !webhookSignatureValid(raw, req.get('x-razorpay-signature') ?? ''))
    throw badRequest('Invalid signature.', 'INVALID_SIGNATURE');
  const eventId = req.get('x-razorpay-event-id') ?? sha256(raw.toString('utf8'));
  res.json({ status: await payments.handleWebhook(eventId, JSON.parse(raw.toString('utf8'))) });
}

export async function addresses(req: Request, res: Response) {
  res.json(
    await prisma.address.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    }),
  );
}
export async function saveAddress(req: Request, res: Response) {
  const data = v.savedAddressSchema.parse(req.body);
  const userId = req.user!.id;
  const id = typeof req.params.id === 'string' ? req.params.id : null;
  await prisma.$transaction(async (tx) => {
    const others = await tx.address.count({ where: { userId } });
    if (!id && others >= 20) throw conflict('You can save up to 20 addresses.');
    if (data.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    if (id) {
      const { count } = await tx.address.updateMany({ where: { id, userId }, data });
      if (!count) throw notFound('Address');
    } else await tx.address.create({ data: { ...data, userId, isDefault: data.isDefault || others === 0 } });
  });
  await addresses(req, res);
}
export async function deleteAddress(req: Request, res: Response) {
  await prisma.address.deleteMany({ where: { id: idParam.parse(req.params).id, userId: req.user!.id } });
  await addresses(req, res);
}

export async function myReviews(req: Request, res: Response) {
  const userId = req.user!.id;
  const [written, bought] = await Promise.all([
    prisma.review.findMany({
      where: { userId },
      include: { product: { select: { id: true, name: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.orderItem.findMany({
      where: { order: { userId, status: 'DELIVERED' }, productId: { not: null } },
      distinct: ['productId'],
      select: { product: { select: { id: true, name: true, slug: true, status: true } } },
    }),
  ]);
  const done = new Set(written.map((r) => r.productId));
  res.json({
    written,
    toReview: bought.flatMap((b) =>
      b.product && b.product.status === 'PUBLISHED' && !done.has(b.product.id) ? b.product : [],
    ),
  });
}
/** Only someone with a delivered order for the product may review it, so every review is a verified purchase. */
export async function writeReview(req: Request, res: Response) {
  const productId = idParam.parse(req.params).id;
  const body = v.reviewSchema.parse(req.body);
  const userId = req.user!.id;
  const bought = await prisma.orderItem.findFirst({ where: { productId, order: { userId, status: 'DELIVERED' } } });
  if (!bought) throw forbidden('You can review a product once your order has been delivered.', 'NOT_PURCHASED');
  await upserting(() =>
    prisma.review.upsert({
      where: { productId_userId: { productId, userId } },
      create: { ...body, productId, userId },
      update: { ...body, status: 'PENDING' },
    }),
  );
  await refreshRating(productId);
  res.status(201).json({ message: 'Thank you. Your review will appear once it has been checked.' });
}
