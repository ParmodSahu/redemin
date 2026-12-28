import type { Request, Response } from 'express';
import { env, integrations } from '../config/env.js';
import { settingsSchemas, type SettingsKey } from '../config/settings.js';
import { prisma, transaction, type Prisma } from '../lib/prisma.js';
import { storeImage } from '../lib/storage.js';
import { audit } from '../services/audit.service.js';
import { revokeSessions } from '../services/auth.service.js';
import { refreshRating } from '../services/catalogue.service.js';
import { invoicePdf } from '../services/invoice.service.js';
import * as orders from '../services/order.service.js';
import * as payments from '../services/payment.service.js';
import { dashboard as dashboardData, report, reportCsv } from '../services/report.service.js';
import { getSettings, saveSetting } from '../services/settings.service.js';
import { toCsv } from '../utils/csv.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { slugify } from '../utils/format.js';
import { idParam, listQuery } from '../validation/common.js';
import * as v from '../validation/admin.schemas.js';

const PAGE = 20;
const paged = <T>(items: T[], total: number, page: number) => ({
  items,
  total,
  page,
  pages: Math.max(1, Math.ceil(total / PAGE)),
});
const window = (page: number) => ({ skip: (page - 1) * PAGE, take: PAGE });
// Text columns ignore case, except emails, which are always stored in lower case.
const has = (q: string) => ({ contains: q });
const hasEmail = (q: string) => ({ contains: q.toLowerCase() });
const idOf = (req: Request) => idParam.parse(req.params).id;

export const dashboard = async (_req: Request, res: Response) => {
  res.json(await dashboardData());
};

// ---------------------------------------------------------------- Products
export async function listProducts(req: Request, res: Response) {
  const { page, q, status } = listQuery.parse(req.query);
  const where: Prisma.ProductWhereInput = {
    ...(['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)
      ? { status: status as 'DRAFT' }
      : { status: { not: 'ARCHIVED' } }),
    ...(q && { OR: [{ name: has(q) }, { variants: { some: { sku: has(q) } } }] }),
  };
  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' }, take: 1 },
        variants: { include: { inventory: true } },
      },
    }),
  ]);
  res.json(
    paged(
      rows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        status: p.status,
        isFeatured: p.isFeatured,
        isDemo: p.isDemo,
        category: p.category.name,
        image: p.images[0]?.url ?? null,
        price: p.minPrice,
        soldCount: p.soldCount,
        variants: p.variants.length,
        stock: p.variants.reduce((n, x) => n + (x.inventory?.quantity ?? 0), 0),
      })),
      total,
      page,
    ),
  );
}
export async function getProduct(req: Request, res: Response) {
  const p = await prisma.product.findUnique({
    where: { id: idOf(req) },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      variants: { orderBy: { createdAt: 'asc' }, include: { inventory: true } },
      collections: true,
    },
  });
  if (!p) throw notFound('Product');
  res.json(p);
}
export async function saveProduct(req: Request, res: Response) {
  const id = typeof req.params.id === 'string' ? req.params.id : null;
  const { variants, images, collectionIds, slug, ...data } = v.productSchema.parse(req.body);
  const productId = await transaction(async (tx) => {
    const current = id ? await tx.product.findUnique({ where: { id }, include: { variants: true } }) : null;
    if (id && !current) throw notFound('Product');
    const active = variants.filter((x) => x.isActive);
    const fields = {
      ...data,
      slug: slug || current?.slug || slugify(data.name),
      minPrice: Math.min(...(active.length ? active : variants).map((x) => x.price)),
      publishedAt: data.status === 'PUBLISHED' ? (current?.publishedAt ?? new Date()) : (current?.publishedAt ?? null),
    };
    const product = current
      ? await tx.product.update({ where: { id: current.id }, data: fields })
      : await tx.product.create({ data: fields });
    await tx.productImage.deleteMany({ where: { productId: product.id } });
    await tx.productImage.createMany({
      data: images.map((i, sortOrder) => ({ ...i, sortOrder, productId: product.id })),
    });
    await tx.collectionProduct.deleteMany({ where: { productId: product.id } });
    await tx.collectionProduct.createMany({
      data: collectionIds.map((collectionId) => ({ collectionId, productId: product.id })),
    });
    const keep = variants.flatMap((x) => x.id ?? []);
    if (keep.some((k) => !current?.variants.some((c) => c.id === k)))
      throw badRequest('One of the variants does not belong to this product.');
    await tx.productVariant.deleteMany({ where: { productId: product.id, id: { notIn: keep } } });
    for (const { id: variantId, stock, lowStockThreshold, ...x } of variants) {
      if (variantId) {
        await tx.productVariant.update({ where: { id: variantId }, data: x });
        // Existing stock is only changed by adjustments, so saving this form cannot undo a sale made meanwhile.
        await tx.inventory.update({ where: { variantId }, data: { lowStockThreshold } });
      } else
        await tx.productVariant.create({
          data: { ...x, productId: product.id, inventory: { create: { quantity: stock ?? 0, lowStockThreshold } } },
        });
    }
    return product.id;
  });
  await audit(req, id ? 'product.updated' : 'product.created', 'Product', productId, {
    name: data.name,
    status: data.status,
  });
  res.status(id ? 200 : 201).json({ id: productId });
}
export async function patchProduct(req: Request, res: Response) {
  const data = v.statusSchema.parse(req.body);
  const p = await prisma.product.findUnique({ where: { id: idOf(req) }, include: { images: true } });
  if (!p) throw notFound('Product');
  if (data.status === 'PUBLISHED' && !p.images.length) throw badRequest('Add at least one image before publishing.');
  await prisma.product.update({
    where: { id: p.id },
    data: { ...data, ...(data.status === 'PUBLISHED' && !p.publishedAt && { publishedAt: new Date() }) },
  });
  await audit(req, 'product.updated', 'Product', p.id, data);
  res.json({ ok: true });
}
export async function deleteProduct(req: Request, res: Response) {
  const id = idOf(req);
  if (await prisma.orderItem.count({ where: { productId: id } }))
    throw conflict('This product has been ordered, so it cannot be deleted. Archive it instead.', 'HAS_ORDERS');
  const p = await prisma.product.delete({ where: { id } });
  await audit(req, 'product.deleted', 'Product', id, { name: p.name });
  res.json({ ok: true });
}
export async function upload(req: Request, res: Response) {
  const files = (req.files ?? []) as Express.Multer.File[];
  if (!files.length) throw badRequest('Choose at least one image.');
  const images = [];
  for (const f of files) images.push(await storeImage(f.buffer));
  await audit(req, 'image.uploaded', 'ProductImage', null, { count: images.length });
  res.status(201).json({ images });
}

// Categories and collections share a shape, so they share handlers.
export const listGroups = (kind: 'category' | 'collection') => async (_req: Request, res: Response) => {
  const args = { orderBy: { sortOrder: 'asc' as const }, include: { _count: { select: { products: true } } } };
  res.json(kind === 'category' ? await prisma.category.findMany(args) : await prisma.collection.findMany(args));
};
export const saveGroup = (kind: 'category' | 'collection') => async (req: Request, res: Response) => {
  const body = v.groupSchema.parse(req.body);
  const data = { ...body, slug: body.slug || slugify(body.name) };
  const id = typeof req.params.id === 'string' ? req.params.id : undefined;
  const row =
    kind === 'category'
      ? id
        ? await prisma.category.update({ where: { id }, data })
        : await prisma.category.create({ data })
      : id
        ? await prisma.collection.update({ where: { id }, data })
        : await prisma.collection.create({ data });
  await audit(req, `${kind}.${id ? 'updated' : 'created'}`, kind, row.id, { name: row.name });
  res.json(row);
};
export const deleteGroup = (kind: 'category' | 'collection') => async (req: Request, res: Response) => {
  const id = idOf(req);
  if (kind === 'category') {
    if (await prisma.product.count({ where: { categoryId: id } }))
      throw conflict('Move the products in this category first.', 'IN_USE');
    await prisma.category.delete({ where: { id } });
  } else await prisma.collection.delete({ where: { id } });
  await audit(req, `${kind}.deleted`, kind, id);
  res.json({ ok: true });
};

// ---------------------------------------------------------------- Inventory
export async function inventory(req: Request, res: Response) {
  const { page, q, status } = listQuery.parse(req.query);
  const where: Prisma.ProductVariantWhereInput = {
    product: { status: { not: 'ARCHIVED' } },
    ...(q && { OR: [{ sku: has(q) }, { product: { name: has(q) } }] }),
    ...(status === 'low' && { inventory: { quantity: { lte: prisma.inventory.fields.lowStockThreshold } } }),
    ...(status === 'out' && { inventory: { quantity: 0 } }),
  };
  const [total, rows] = await Promise.all([
    prisma.productVariant.count({ where }),
    prisma.productVariant.findMany({
      where,
      orderBy: { sku: 'asc' },
      ...window(page),
      include: { inventory: true, product: { select: { name: true } } },
    }),
  ]);
  res.json(
    paged(
      rows.map((x) => ({
        id: x.id,
        sku: x.sku,
        product: x.product.name,
        colour: x.colour,
        size: x.size,
        quantity: x.inventory?.quantity ?? 0,
        lowStockThreshold: x.inventory?.lowStockThreshold ?? 0,
      })),
      total,
      page,
    ),
  );
}
export async function adjustStock(req: Request, res: Response) {
  const variantId = idOf(req);
  const { delta, lowStockThreshold, note } = v.stockSchema.parse(req.body);
  const { count } = await prisma.inventory.updateMany({
    where: { variantId, ...(delta < 0 && { quantity: { gte: -delta } }) },
    data: { quantity: { increment: delta }, lowStockThreshold },
  });
  if (!count) throw conflict('There is not enough stock to remove that many.', 'NEGATIVE_STOCK');
  const row = await prisma.inventory.findUniqueOrThrow({ where: { variantId } });
  await audit(req, 'stock.adjusted', 'ProductVariant', variantId, { delta, quantity: row.quantity, note });
  res.json({ quantity: row.quantity, lowStockThreshold: row.lowStockThreshold });
}

// ---------------------------------------------------------------- Orders
const ORDER_STATUSES = ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
export async function listOrders(req: Request, res: Response) {
  const { page, q, status } = listQuery.parse(req.query);
  const where: Prisma.OrderWhereInput = {
    ...(ORDER_STATUSES.includes(status) && { status: status as 'PLACED' }),
    ...(q && {
      OR: [{ orderNumber: has(q) }, { customerName: has(q) }, { email: hasEmail(q) }, { phone: { contains: q } }],
    }),
  };
  const [total, rows] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: { _count: { select: { items: true } } },
    }),
  ]);
  res.json(
    paged(
      rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        createdAt: o.createdAt,
        customer: o.customerName,
        email: o.email,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        total: o.total,
        items: o._count.items,
      })),
      total,
      page,
    ),
  );
}
async function adminOrder(id: string) {
  const o = await prisma.order.findUnique({
    where: { id },
    include: { ...orders.orderInclude, notifications: { orderBy: { createdAt: 'desc' }, take: 20 } },
  });
  if (!o) throw notFound('Order');
  return {
    id: o.id,
    userId: o.userId,
    ...(await orders.orderView(o)),
    invoiceNumber: o.invoiceNumber,
    payments: o.payments.map((p) => ({
      id: p.id,
      method: p.method,
      status: p.status,
      amount: p.amount,
      refundedAmount: p.refundedAmount,
      instrument: p.instrument,
      razorpayOrderId: p.razorpayOrderId,
      razorpayPaymentId: p.razorpayPaymentId,
      failureReason: p.failureReason,
      paidAt: p.paidAt,
      refunds: p.refunds,
    })),
    emails: o.notifications.map((n) => ({ type: n.type, status: n.status, at: n.createdAt, error: n.error })),
  };
}
export const getOrder = async (req: Request, res: Response) => {
  res.json(await adminOrder(idOf(req)));
};
export async function advance(req: Request, res: Response) {
  const id = idOf(req);
  const b = v.orderActionSchema.parse(req.body);
  if (b.status === 'SHIPPED' && (!b.courier || !b.trackingNumber))
    throw badRequest('Enter the courier and tracking number.');
  await orders.advanceOrder(
    id,
    b.status,
    b.status === 'SHIPPED'
      ? { courier: b.courier!, trackingNumber: b.trackingNumber!, trackingUrl: b.trackingUrl }
      : undefined,
    b.note ?? undefined,
  );
  await audit(req, `order.${b.status.toLowerCase()}`, 'Order', id);
  res.json(await adminOrder(id));
}
export async function cancelOrder(req: Request, res: Response) {
  const id = idOf(req);
  const reason =
    String(req.body?.reason ?? '')
      .trim()
      .slice(0, 300) || 'Cancelled by the store';
  if (integrations.razorpay) await payments.reconcile(id);
  await orders.cancelOrder(id, reason, 'admin');
  await audit(req, 'order.cancelled', 'Order', id, { reason });
  res.json(await adminOrder(id));
}
export async function orderInvoice(req: Request, res: Response) {
  const o = await prisma.order.findUnique({ where: { id: idOf(req) }, include: orders.orderInclude });
  if (!o) throw notFound('Order');
  res
    .type('application/pdf')
    .set('Content-Disposition', `attachment; filename="${o.invoiceNumber ?? o.orderNumber}.pdf"`)
    .send(await invoicePdf(o));
}

// ---------------------------------------------------------------- Returns and refunds
export async function listReturns(req: Request, res: Response) {
  const { page, status } = listQuery.parse(req.query);
  const where: Prisma.ReturnRequestWhereInput = ['REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'REFUNDED'].includes(
    status,
  )
    ? { status: status as 'REQUESTED' }
    : {};
  const [total, rows] = await Promise.all([
    prisma.returnRequest.count({ where }),
    prisma.returnRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerName: true,
            total: true,
            subtotal: true,
            discount: true,
            paymentMethod: true,
          },
        },
        items: { include: { orderItem: true } },
        refunds: true,
      },
    }),
  ]);
  res.json(
    paged(
      rows.map((r) => {
        const goods = r.items.reduce((n, i) => n + i.orderItem.unitPrice * i.quantity, 0);
        return {
          id: r.id,
          status: r.status,
          reason: r.reason,
          details: r.details,
          adminNote: r.adminNote,
          createdAt: r.createdAt,
          order: r.order,
          items: r.items.map((i) => ({ name: i.orderItem.productName, sku: i.orderItem.sku, quantity: i.quantity })),
          refunds: r.refunds,
          // The coupon discount is shared across items, so a partial return refunds what was really paid for them.
          suggestedRefund: goods - (r.order.subtotal ? Math.round((r.order.discount * goods) / r.order.subtotal) : 0),
        };
      }),
      total,
      page,
    ),
  );
}
export async function updateReturn(req: Request, res: Response) {
  const id = idOf(req);
  const b = v.returnActionSchema.parse(req.body);
  await transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM return_requests WHERE id = ${id} FOR UPDATE`;
    const r = await tx.returnRequest.findUnique({
      where: { id },
      include: { items: { include: { orderItem: true } } },
    });
    if (!r) throw notFound('Return');
    const allowed: Record<string, string[]> = {
      REQUESTED: ['APPROVED', 'REJECTED'],
      APPROVED: ['RECEIVED', 'REJECTED'],
    };
    if (!allowed[r.status]?.includes(b.status))
      throw conflict(
        `A return that is ${r.status.toLowerCase()} cannot be marked ${b.status.toLowerCase()}.`,
        'INVALID_STATUS',
      );
    const restock = b.status === 'RECEIVED' && b.restock && !r.restocked;
    if (restock)
      for (const i of r.items)
        if (i.orderItem.variantId)
          await tx.inventory.updateMany({
            where: { variantId: i.orderItem.variantId },
            data: { quantity: { increment: i.quantity } },
          });
    await tx.returnRequest.update({
      where: { id },
      data: { status: b.status, adminNote: b.adminNote ?? r.adminNote, ...(restock && { restocked: true }) },
    });
  });
  await audit(req, `return.${b.status.toLowerCase()}`, 'ReturnRequest', id, { restock: b.restock });
  res.json({ ok: true });
}
export async function listRefunds(req: Request, res: Response) {
  const { page, status } = listQuery.parse(req.query);
  const where: Prisma.RefundWhereInput = ['REQUESTED', 'PROCESSING', 'PROCESSED', 'FAILED'].includes(status)
    ? { status: status as 'REQUESTED' }
    : {};
  const [total, rows] = await Promise.all([
    prisma.refund.count({ where }),
    prisma.refund.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: { payment: { include: { order: { select: { id: true, orderNumber: true, customerName: true } } } } },
    }),
  ]);
  res.json(
    paged(
      rows.map((r) => ({
        id: r.id,
        amount: r.amount,
        status: r.status,
        reason: r.reason,
        error: r.error,
        reference: r.razorpayRefundId ?? r.reference,
        createdAt: r.createdAt,
        method: r.payment.method,
        order: r.payment.order,
      })),
      total,
      page,
    ),
  );
}
export async function createRefund(req: Request, res: Response) {
  const body = v.refundCreateSchema.parse(req.body);
  if (body.returnRequestId) {
    const r = await prisma.returnRequest.findFirst({ where: { id: body.returnRequestId, orderId: idOf(req) } });
    if (!r || !['APPROVED', 'RECEIVED'].includes(r.status))
      throw conflict('Approve the return before refunding it.', 'INVALID_STATUS');
  }
  const refund = await payments.requestRefund({ orderId: idOf(req), ...body });
  await audit(req, 'refund.requested', 'Refund', refund.id, { amount: refund.amount });
  res.status(201).json(refund);
}
export async function processRefund(req: Request, res: Response) {
  const id = idOf(req);
  await payments.processRefund(id, v.refundProcessSchema.parse(req.body ?? {}).reference ?? undefined);
  await audit(req, 'refund.processed', 'Refund', id);
  res.json(await prisma.refund.findUnique({ where: { id } }));
}

// ---------------------------------------------------------------- Customers
export async function listCustomers(req: Request, res: Response) {
  const { page, q } = listQuery.parse(req.query);
  const where: Prisma.UserWhereInput = {
    role: { name: 'CUSTOMER' },
    ...(q && { OR: [{ fullName: has(q) }, { email: hasEmail(q) }, { phone: { contains: q } }] }),
  };
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: { _count: { select: { orders: true } } },
    }),
  ]);
  res.json(
    paged(
      rows.map((u) => ({
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        isActive: u.isActive,
        verified: Boolean(u.emailVerifiedAt),
        createdAt: u.createdAt,
        orders: u._count.orders,
      })),
      total,
      page,
    ),
  );
}
export async function getCustomer(req: Request, res: Response) {
  const u = await prisma.user.findFirst({
    where: { id: idOf(req), role: { name: 'CUSTOMER' } },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      isActive: true,
      emailVerifiedAt: true,
      createdAt: true,
      addresses: true,
      orders: {
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, orderNumber: true, createdAt: true, status: true, total: true },
      },
      messages: { orderBy: { createdAt: 'desc' }, take: 20 },
    },
  });
  if (!u) throw notFound('Customer');
  res.json(u);
}
export async function setCustomerActive(req: Request, res: Response) {
  const id = idOf(req);
  const { isActive } = v.activeSchema.parse(req.body);
  const { count } = await prisma.user.updateMany({ where: { id, role: { name: 'CUSTOMER' } }, data: { isActive } });
  if (!count) throw notFound('Customer');
  if (!isActive) await revokeSessions(id);
  await audit(req, isActive ? 'customer.activated' : 'customer.deactivated', 'User', id);
  res.json({ ok: true });
}
export async function listMessages(req: Request, res: Response) {
  const { page, status, q } = listQuery.parse(req.query);
  const where: Prisma.ContactMessageWhereInput = {
    ...(['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status) && { status: status as 'OPEN' }),
    ...(['CONTACT', 'COMPLAINT', 'DENIM_DONATION', 'CUSTOM_BAG'].includes(status) && { type: status as 'CONTACT' }),
    ...(q && { OR: [{ name: has(q) }, { email: hasEmail(q) }, { message: has(q) }] }),
  };
  const [total, rows] = await Promise.all([
    prisma.contactMessage.count({ where }),
    prisma.contactMessage.findMany({ where, orderBy: { createdAt: 'desc' }, ...window(page) }),
  ]);
  res.json(paged(rows, total, page));
}
export async function updateMessage(req: Request, res: Response) {
  const row = await prisma.contactMessage.update({ where: { id: idOf(req) }, data: v.messageUpdate.parse(req.body) });
  await audit(req, 'message.updated', 'ContactMessage', row.id, { status: row.status });
  res.json(row);
}
export async function listReviews(req: Request, res: Response) {
  const { page, status } = listQuery.parse(req.query);
  const where: Prisma.ReviewWhereInput = ['PENDING', 'APPROVED', 'REJECTED'].includes(status)
    ? { status: status as 'PENDING' }
    : {};
  const [total, rows] = await Promise.all([
    prisma.review.count({ where }),
    prisma.review.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: { product: { select: { name: true, slug: true } }, user: { select: { fullName: true } } },
    }),
  ]);
  res.json(paged(rows, total, page));
}
export async function updateReview(req: Request, res: Response) {
  const row = await prisma.review.update({ where: { id: idOf(req) }, data: v.reviewUpdate.parse(req.body) });
  await refreshRating(row.productId);
  await audit(req, `review.${row.status.toLowerCase()}`, 'Review', row.id);
  res.json(row);
}

// ---------------------------------------------------------------- Marketing
export const listCoupons = async (_req: Request, res: Response) => {
  res.json(await prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } }));
};
export async function saveCoupon(req: Request, res: Response) {
  const data = v.couponInput.parse(req.body);
  const id = typeof req.params.id === 'string' ? req.params.id : null;
  const row = id ? await prisma.coupon.update({ where: { id }, data }) : await prisma.coupon.create({ data });
  await audit(req, id ? 'coupon.updated' : 'coupon.created', 'Coupon', row.id, { code: row.code });
  res.json(row);
}
export async function deleteCoupon(req: Request, res: Response) {
  const id = idOf(req);
  if (await prisma.couponRedemption.count({ where: { couponId: id } }))
    throw conflict('This coupon has been used, so it cannot be deleted. Turn it off instead.', 'IN_USE');
  await prisma.coupon.delete({ where: { id } });
  await audit(req, 'coupon.deleted', 'Coupon', id);
  res.json({ ok: true });
}
export async function listSubscribers(req: Request, res: Response) {
  const { page, q } = listQuery.parse(req.query);
  const where: Prisma.NewsletterSubscriberWhereInput = { unsubscribedAt: null, ...(q && { email: hasEmail(q) }) };
  if (req.query.format === 'csv') {
    const rows = await prisma.newsletterSubscriber.findMany({ where, orderBy: { createdAt: 'desc' } });
    await audit(req, 'subscribers.exported', 'NewsletterSubscriber', null, { count: rows.length });
    // The unsubscribe link must go in every newsletter you send.
    res
      .type('text/csv')
      .attachment('newsletter-subscribers.csv')
      .send(
        toCsv(
          ['Email', 'Joined', 'Unsubscribe link'],
          rows.map((r) => [r.email, r.createdAt, `${env.APP_URL}/unsubscribe?token=${r.unsubscribeToken}`]),
        ),
      );
    return;
  }
  const [total, rows] = await Promise.all([
    prisma.newsletterSubscriber.count({ where }),
    prisma.newsletterSubscriber.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      select: { id: true, email: true, createdAt: true },
    }),
  ]);
  res.json(paged(rows, total, page));
}
export async function deleteSubscriber(req: Request, res: Response) {
  await prisma.newsletterSubscriber.delete({ where: { id: idOf(req) } });
  await audit(req, 'subscriber.deleted', 'NewsletterSubscriber', idOf(req));
  res.json({ ok: true });
}

// ---------------------------------------------------------------- Website, shipping, reports
export async function settings(_req: Request, res: Response) {
  // Secrets live in environment variables. The panel only learns whether they are present.
  res.json({
    settings: await getSettings(),
    integrations: { ...integrations, razorpayWebhook: Boolean(env.RAZORPAY_WEBHOOK_SECRET), environment: env.NODE_ENV },
  });
}
export async function updateSettings(req: Request, res: Response) {
  const key = String(req.params.key);
  if (!Object.hasOwn(settingsSchemas, key)) throw notFound('Setting');
  const value = await saveSetting(key as SettingsKey, req.body);
  await audit(req, 'settings.updated', 'WebsiteSetting', key);
  res.json(value);
}
export const listAreas = async (_req: Request, res: Response) => {
  res.json(await prisma.serviceArea.findMany({ orderBy: { prefix: 'asc' } }));
};
export async function saveArea(req: Request, res: Response) {
  const data = v.areaSchema.parse(req.body);
  const id = typeof req.params.id === 'string' ? req.params.id : null;
  const row = id ? await prisma.serviceArea.update({ where: { id }, data }) : await prisma.serviceArea.create({ data });
  await audit(req, 'service_area.saved', 'ServiceArea', row.id, { prefix: row.prefix });
  res.json(row);
}
export async function deleteArea(req: Request, res: Response) {
  await prisma.serviceArea.delete({ where: { id: idOf(req) } });
  await audit(req, 'service_area.deleted', 'ServiceArea', idOf(req));
  res.json({ ok: true });
}
export async function reports(req: Request, res: Response) {
  const { kind } = v.reportKind.parse(req.params);
  const { from, to, group, format } = v.reportQuery.parse(req.query);
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400_000);
  const data = await report(kind, start, end, group);
  if (format === 'csv') {
    await audit(req, 'report.exported', 'Report', kind, { from, to });
    res.type('text/csv').attachment(`${kind}-${from}-to-${to}.csv`).send(reportCsv(data));
  } else res.json(data);
}
export async function auditLogs(req: Request, res: Response) {
  const { page, q } = listQuery.parse(req.query);
  const where: Prisma.AuditLogWhereInput = q
    ? { OR: [{ action: has(q) }, { entityId: q }, { user: { email: hasEmail(q) } }] }
    : {};
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...window(page),
      include: { user: { select: { email: true } } },
    }),
  ]);
  res.json(paged(rows, total, page));
}
