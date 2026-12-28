import { prisma, Prisma } from '../lib/prisma.js';
import { toCsv } from '../utils/csv.js';

// "Sales" are orders that were actually placed: abandoned checkouts and cancellations do not count.
const PLACED = Prisma.sql`o.status IN ('PLACED','CONFIRMED','PACKED','SHIPPED','DELIVERED')`;
// Times are stored in UTC. India is always 5 hours 30 minutes ahead, so a fixed shift is exact.
const ist = (column: Prisma.Sql) => Prisma.sql`(${column} + INTERVAL 330 MINUTE)`;
/** First day of the period a time falls in, as YYYY-MM-DD. Weeks start on Monday. */
const bucket = (column: Prisma.Sql, group: 'day' | 'week' | 'month') =>
  ({
    day: Prisma.sql`DATE_FORMAT(${ist(column)}, '%Y-%m-%d')`,
    week: Prisma.sql`DATE_FORMAT(${ist(column)} - INTERVAL WEEKDAY(${ist(column)}) DAY, '%Y-%m-%d')`,
    month: Prisma.sql`DATE_FORMAT(${ist(column)}, '%Y-%m-01')`,
  })[group];
/** The last 12 calendar months in India, oldest first, as YYYY-MM. */
const lastMonths = () => {
  const now = new Date(Date.now() + 330 * 60_000);
  return Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1)).toISOString().slice(0, 7),
  );
};
const n = (v: unknown) => Number(v ?? 0);

export async function dashboard() {
  const months = lastMonths();
  const [sales, revenue, byStatus, customers, products, lowStock, refunds, returns, monthly, best, recent, complaints] =
    await Promise.all([
      prisma.$queryRaw<
        { total: bigint; orders: bigint }[]
      >`SELECT COALESCE(SUM(o.total),0) total, COUNT(*) orders FROM orders o WHERE ${PLACED}`,
      prisma.payment.aggregate({
        where: { status: { in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] } },
        _sum: { amount: true, refundedAmount: true },
      }),
      prisma.order.groupBy({ by: ['status'], _count: true }),
      prisma.user.count({ where: { role: { name: 'CUSTOMER' } } }),
      prisma.product.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.$queryRaw<{ sku: string; name: string; colour: string; size: string; quantity: number }[]>`
      SELECT v.sku, p.name, v.colour, v.size, i.quantity FROM inventory i JOIN product_variants v ON v.id = i.variantId JOIN products p ON p.id = v.productId
      WHERE v.isActive AND p.status = 'PUBLISHED' AND i.quantity <= i.lowStockThreshold ORDER BY i.quantity, p.name LIMIT 20`,
      prisma.refund.count({ where: { status: { in: ['REQUESTED', 'PROCESSING'] } } }),
      prisma.returnRequest.count({ where: { status: { in: ['REQUESTED', 'APPROVED', 'RECEIVED'] } } }),
      prisma.$queryRaw<{ month: string; total: bigint; orders: bigint }[]>`
      SELECT month, SUM(total) total, COUNT(*) orders FROM (
        SELECT DATE_FORMAT(${ist(Prisma.sql`o.createdAt`)}, '%Y-%m') AS month, o.total FROM orders o
        WHERE ${PLACED} AND o.createdAt >= ${new Date(`${months[0]}-01T00:00:00+05:30`)}) t GROUP BY month`,
      prisma.$queryRaw<{ name: string; units: bigint; total: bigint }[]>`
      SELECT oi.productName AS name, SUM(oi.quantity) units, SUM(oi.lineTotal) total FROM order_items oi JOIN orders o ON o.id = oi.orderId WHERE ${PLACED} GROUP BY oi.productName ORDER BY units DESC, name LIMIT 5`,
      prisma.payment.findMany({
        where: { OR: [{ status: { not: 'PENDING' } }, { method: 'COD' }] },
        orderBy: { updatedAt: 'desc' },
        take: 8,
        include: { order: { select: { orderNumber: true, customerName: true } } },
      }),
      prisma.contactMessage.count({ where: { status: 'OPEN' } }),
    ]);
  const count = (s: string) => byStatus.find((x) => x.status === s)?._count ?? 0;
  return {
    totalSales: n(sales[0]?.total),
    totalRevenue: n(revenue._sum.amount) - n(revenue._sum.refundedAmount),
    totalOrders: n(sales[0]?.orders),
    totalCustomers: customers,
    totalProducts: products,
    pendingOrders: count('PLACED') + count('CONFIRMED') + count('PACKED'),
    awaitingPayment: count('PENDING_PAYMENT'),
    shippedOrders: count('SHIPPED'),
    deliveredOrders: count('DELIVERED'),
    cancelledOrders: count('CANCELLED'),
    lowStock,
    refundRequests: refunds + returns,
    openMessages: complaints,
    monthly: months.map((month) => {
      const m = monthly.find((x) => x.month === month);
      return { month, total: n(m?.total), orders: n(m?.orders) };
    }),
    bestSellers: best.map((b) => ({ name: b.name, units: n(b.units), total: n(b.total) })),
    recent: recent.map((p) => ({
      id: p.id,
      orderNumber: p.order.orderNumber,
      customer: p.order.customerName,
      amount: p.amount,
      method: p.method,
      status: p.status,
      at: p.updatedAt,
    })),
  };
}

export type ReportKind = 'sales' | 'revenue' | 'inventory' | 'customers' | 'payments' | 'tax';
export interface Report {
  columns: string[];
  rows: unknown[][];
  money: number[];
}

export async function report(kind: ReportKind, from: Date, to: Date, group: 'day' | 'week' | 'month'): Promise<Report> {
  const range = Prisma.sql`o.createdAt >= ${from} AND o.createdAt < ${to}`;
  switch (kind) {
    case 'sales': {
      const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT period, COUNT(*) orders, SUM(units) units, SUM(subtotal) subtotal, SUM(discount) discount, SUM(shipping) shipping, SUM(tax) tax, SUM(total) total FROM (
          SELECT ${bucket(Prisma.sql`o.createdAt`, group)} AS period, o.subtotal, o.discount, o.shippingFee + o.codFee shipping, o.tax, o.total, (SELECT SUM(quantity) FROM order_items WHERE orderId = o.id) units
          FROM orders o WHERE ${PLACED} AND ${range}) t GROUP BY period ORDER BY period`;
      return {
        columns: ['Period starting', 'Orders', 'Units', 'Subtotal', 'Discounts', 'Shipping and fees', 'Tax', 'Total'],
        money: [3, 4, 5, 6, 7],
        rows: r.map((x) => [
          x.period,
          n(x.orders),
          n(x.units),
          n(x.subtotal),
          n(x.discount),
          n(x.shipping),
          n(x.tax),
          n(x.total),
        ]),
      };
    }
    case 'revenue': {
      const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT period, SUM(received) received, SUM(refunded) refunded FROM (
          SELECT ${bucket(Prisma.sql`paidAt`, group)} AS period, amount received, 0 refunded FROM payments WHERE paidAt >= ${from} AND paidAt < ${to}
          UNION ALL SELECT ${bucket(Prisma.sql`processedAt`, group)}, 0, amount FROM refunds WHERE status = 'PROCESSED' AND processedAt >= ${from} AND processedAt < ${to}) t GROUP BY period ORDER BY period`;
      return {
        columns: ['Period starting', 'Payments received', 'Refunds', 'Net revenue'],
        money: [1, 2, 3],
        rows: r.map((x) => [x.period, n(x.received), n(x.refunded), n(x.received) - n(x.refunded)]),
      };
    }
    case 'inventory': {
      const r = await prisma.productVariant.findMany({
        include: { product: true, inventory: true },
        orderBy: { sku: 'asc' },
      });
      return {
        columns: [
          'SKU',
          'Product',
          'Colour',
          'Size',
          'Status',
          'In stock',
          'Low-stock level',
          'Price',
          'Stock value',
          'Demo',
        ],
        money: [7, 8],
        rows: r.map((v) => [
          v.sku,
          v.product.name,
          v.colour,
          v.size,
          v.product.status,
          v.inventory?.quantity ?? 0,
          v.inventory?.lowStockThreshold ?? 0,
          v.price,
          v.price * (v.inventory?.quantity ?? 0),
          v.product.isDemo ? 'Yes' : 'No',
        ]),
      };
    }
    case 'customers': {
      const r = await prisma.$queryRaw<Record<string, unknown>[]>`
        SELECT u.fullName name, u.email, u.phone, u.createdAt joined, COUNT(o.id) orders, COALESCE(SUM(o.total),0) spent, MAX(o.createdAt) last
        FROM users u JOIN roles r ON r.id = u.roleId AND r.name = 'CUSTOMER' LEFT JOIN orders o ON o.userId = u.id AND ${PLACED} AND ${range} GROUP BY u.id ORDER BY spent DESC, u.createdAt DESC`;
      return {
        columns: ['Name', 'Email', 'Phone', 'Joined', 'Orders', 'Spent', 'Last order'],
        money: [5],
        rows: r.map((x) => [x.name, x.email, x.phone, x.joined, n(x.orders), n(x.spent), x.last]),
      };
    }
    case 'payments': {
      const r = await prisma.payment.findMany({
        where: { createdAt: { gte: from, lt: to } },
        include: { order: true },
        orderBy: { createdAt: 'desc' },
      });
      return {
        columns: [
          'Date',
          'Order',
          'Method',
          'Paid by',
          'Status',
          'Amount',
          'Refunded',
          'Razorpay payment',
          'Failure reason',
        ],
        money: [5, 6],
        rows: r.map((p) => [
          p.createdAt,
          p.order.orderNumber,
          p.method,
          p.instrument,
          p.status,
          p.amount,
          p.refundedAmount,
          p.razorpayPaymentId,
          p.failureReason,
        ]),
      };
    }
    case 'tax': {
      const r = await prisma.order.findMany({
        where: { invoiceNumber: { not: null }, invoicedAt: { gte: from, lt: to } },
        orderBy: { invoiceNumber: 'asc' },
      });
      return {
        columns: [
          'Invoice',
          'Date',
          'Order',
          'Ship-to state',
          'Order status',
          'Tax rate %',
          'Taxable value',
          'Tax',
          'Invoice total',
        ],
        money: [6, 7, 8],
        rows: r.map((o) => [
          o.invoiceNumber,
          o.invoicedAt,
          o.orderNumber,
          o.shipState,
          o.status,
          o.taxRate,
          o.total - o.tax,
          o.tax,
          o.total,
        ]),
      };
    }
  }
}

export const reportCsv = (r: Report) =>
  toCsv(
    r.columns,
    r.rows.map((row) => row.map((v, i) => (r.money.includes(i) ? (Number(v) / 100).toFixed(2) : v))),
  );
