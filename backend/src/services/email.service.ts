import { env } from '../config/env.js';
import { sendMail } from '../lib/mailer.js';
import { prisma, type Prisma } from '../lib/prisma.js';
import { escapeHtml as e, istDate, rupees } from '../utils/format.js';
import { getSettings } from './settings.service.js';

type Row = [string, string];
interface Content {
  subject: string;
  heading: string;
  paragraphs: string[];
  button?: { label: string; url: string };
  items?: Row[];
  totals?: Row[];
  note?: string;
}

/** One responsive, table-based layout for every message, with a matching plain-text version. */
function layout(brand: { name: string; tagline: string; email: string }, c: Content) {
  const rows = (list: Row[] | undefined, bold = false) =>
    (list ?? [])
      .map(
        ([a, b]) =>
          `<tr><td style="padding:8px 0;border-bottom:1px solid #e6dfd1;color:#142C44;${bold ? 'font-weight:600;' : ''}">${e(a)}</td><td align="right" style="padding:8px 0 8px 16px;border-bottom:1px solid #e6dfd1;color:#142C44;white-space:nowrap;${bold ? 'font-weight:600;' : ''}">${e(b)}</td></tr>`,
      )
      .join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.subject)}</title></head>
<body style="margin:0;background:#F8F5EE;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#142C44">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden">
<tr><td style="background:#142C44;padding:22px 28px;border-bottom:3px dashed #A68A64"><span style="font-family:Georgia,serif;font-size:24px;font-weight:bold;color:#F8F5EE">${e(brand.name)}</span></td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;line-height:1.25;color:#23476A">${e(c.heading)}</h1>
${c.paragraphs.map((p) => `<p style="margin:0 0 14px">${e(p)}</p>`).join('')}
${c.items || c.totals ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 18px;font-size:15px">${rows(c.items)}${rows(c.totals, true)}</table>` : ''}
${c.button ? `<p style="margin:22px 0"><a href="${e(c.button.url)}" style="display:inline-block;background:#23476A;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:6px">${e(c.button.label)}</a></p><p style="margin:0 0 14px;font-size:13px;color:#4c5d6e">If the button does not work, copy this link:<br><span style="word-break:break-all">${e(c.button.url)}</span></p>` : ''}
${c.note ? `<p style="margin:0;font-size:14px;color:#4c5d6e">${e(c.note)}</p>` : ''}</td></tr>
<tr><td style="padding:18px 28px;background:#efe9dc;font-size:13px;color:#4c5d6e">${e(brand.tagline)}<br>Questions? Write to ${e(brand.email)}</td></tr></table></td></tr></table></body></html>`;
  const text = [
    c.heading,
    ...c.paragraphs,
    ...(c.items ?? []).map((r) => r.join(': ')),
    ...(c.totals ?? []).map((r) => r.join(': ')),
    c.button ? `${c.button.label}: ${c.button.url}` : '',
    c.note ?? '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return { html, text };
}

export type OrderEmail =
  | 'ORDER_CONFIRMATION'
  | 'PAYMENT_CONFIRMATION'
  | 'ORDER_SHIPPED'
  | 'ORDER_DELIVERED'
  | 'ORDER_CANCELLED'
  | 'REFUND_CONFIRMATION';

async function orderContent(
  type: OrderEmail,
  orderId: string,
  data: { amount?: number; reference?: string },
): Promise<Content & { to: string }> {
  const o = await prisma.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: true,
      shipments: { orderBy: { createdAt: 'desc' }, take: 1 },
      payments: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });
  const items: Row[] = o.items.map((i) => [
    `${i.productName} (${i.colour}, ${i.size}) x ${i.quantity}`,
    `₹${rupees(i.lineTotal)}`,
  ]);
  const total: Row = ['Total', `₹${rupees(o.total)}`];
  const button = {
    label: o.userId ? 'View your order' : 'Track your order',
    url: o.userId
      ? `${env.APP_URL}/account/orders/${o.orderNumber}`
      : `${env.APP_URL}/track-order?order=${o.orderNumber}`,
  };
  const n = o.orderNumber;
  const base = { to: o.email, button };
  const ship = o.shipments[0];
  switch (type) {
    case 'ORDER_CONFIRMATION': {
      const extra: Row[] = [['Subtotal', `₹${rupees(o.subtotal)}`]];
      if (o.discount) extra.push(['Discount', `-₹${rupees(o.discount)}`]);
      extra.push(['Shipping', o.shippingFee ? `₹${rupees(o.shippingFee)}` : 'Free']);
      if (o.codFee) extra.push(['Cash on delivery fee', `₹${rupees(o.codFee)}`]);
      if (o.tax) extra.push([o.taxInclusive ? 'Tax (included)' : 'Tax', `₹${rupees(o.tax)}`]);
      return {
        ...base,
        subject: `Order ${n} received`,
        heading: `Thank you, ${o.customerName.split(' ')[0]}`,
        items: [...items, ...extra],
        totals: [total],
        paragraphs: [
          `We have your order ${n}. ${o.paymentMethod === 'COD' ? 'Please keep the amount ready to pay on delivery.' : 'Your payment has been received.'}`,
          `Delivering to: ${[o.shipHouse, o.shipStreet, o.shipLandmark, o.shipCity, o.shipState, o.shipPincode].filter(Boolean).join(', ')}`,
        ],
        note: `${o.estimatedFrom && o.estimatedTo ? `Estimated delivery: ${istDate(o.estimatedFrom)} to ${istDate(o.estimatedTo)}. ` : ''}Every bag is cut from different jeans, so shade, texture and stitching will vary from the photos.`,
      };
    }
    case 'PAYMENT_CONFIRMATION':
      return {
        ...base,
        subject: `Payment received for ${n}`,
        heading: 'Payment received',
        paragraphs: [
          `We received ₹${rupees(o.total)} for order ${n}.`,
          ...(o.payments[0]?.razorpayPaymentId ? [`Payment reference: ${o.payments[0].razorpayPaymentId}`] : []),
        ],
        note: 'Your invoice is available on the order page.',
      };
    case 'ORDER_SHIPPED':
      return {
        ...base,
        subject: `Order ${n} has shipped`,
        heading: 'Your bag is on its way',
        paragraphs: [`Order ${n} has been handed to ${ship?.courier ?? 'the courier'}.`],
        items: ship
          ? [
              ['Courier', ship.courier],
              ['Tracking number', ship.trackingNumber],
            ]
          : undefined,
        ...(ship?.trackingUrl && { button: { label: 'Track the parcel', url: ship.trackingUrl } }),
      };
    case 'ORDER_DELIVERED':
      return {
        ...base,
        subject: `Order ${n} was delivered`,
        heading: 'Delivered',
        paragraphs: [
          `Order ${n} has been marked as delivered. We hope you enjoy your bag.`,
          'You can leave a review or request a return from your order page.',
        ],
      };
    case 'ORDER_CANCELLED':
      return {
        ...base,
        subject: `Order ${n} was cancelled`,
        heading: 'Order cancelled',
        items,
        paragraphs: [
          `Order ${n} has been cancelled.${o.cancelReason ? ` Reason: ${o.cancelReason}.` : ''}`,
          o.paymentStatus === 'PAID'
            ? 'We will email you again when your refund has been processed.'
            : 'You have not been charged for this order.',
        ],
      };
    case 'REFUND_CONFIRMATION':
      return {
        ...base,
        subject: `Refund processed for ${n}`,
        heading: 'Refund processed',
        paragraphs: [
          `We have refunded ₹${rupees(data.amount ?? 0)} for order ${n}.`,
          ...(data.reference ? [`Reference: ${data.reference}`] : []),
        ],
        note: 'Banks can take a few working days to show the amount in your account.',
      };
  }
}

async function deliver(id: string, to: string, content: Content) {
  const { brand } = await getSettings();
  const { html, text } = layout(brand, content);
  try {
    await sendMail(to, content.subject, html, text);
    await prisma.notification.update({
      where: { id },
      data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, error: null },
    });
    return true;
  } catch (err) {
    await prisma.notification.update({
      where: { id },
      data: { status: 'FAILED', attempts: { increment: 1 }, error: String((err as Error).message).slice(0, 500) },
    });
    return false;
  }
}

/** Order emails are recorded first and never block or fail the order itself. Failures are retried by the job runner. */
export async function sendOrderEmail(
  type: OrderEmail,
  orderId: string,
  data: { amount?: number; reference?: string } = {},
) {
  try {
    const content = await orderContent(type, orderId, data);
    const row = await prisma.notification.create({
      data: { type, orderId, recipient: content.to, subject: content.subject, data: data as Prisma.InputJsonValue },
    });
    await deliver(row.id, content.to, content);
  } catch (err) {
    console.error(`[mail] could not send ${type} for order ${orderId}:`, (err as Error).message);
  }
}

export async function retryFailedEmails() {
  const rows = await prisma.notification.findMany({
    where: {
      status: { in: ['FAILED', 'QUEUED'] },
      orderId: { not: null },
      attempts: { lt: 5 },
      updatedAt: { lt: new Date(Date.now() - 120_000) },
    },
    take: 20,
  });
  for (const row of rows) {
    const content = await orderContent(row.type as OrderEmail, row.orderId!, (row.data ?? {}) as object);
    await deliver(row.id, row.recipient, content);
  }
}

/** Emails that carry a one-time link. The link is deliberately not stored in the notifications table. */
async function sendAccountEmail(type: string, to: string, content: Content) {
  const row = await prisma.notification.create({ data: { type, recipient: to, subject: content.subject } });
  if (!(await deliver(row.id, to, content)))
    console.error(`[mail] ${type} could not be delivered; see the notifications table`);
}
const mins = (label: string) =>
  `This link works once and expires in ${label}. If you did not ask for it, you can ignore this email.`;

export const accountEmails = {
  verify: (to: string, name: string, token: string) =>
    sendAccountEmail('EMAIL_VERIFICATION', to, {
      subject: 'Confirm your email address',
      heading: `Welcome, ${name.split(' ')[0]}`,
      paragraphs: ['Your account is almost ready. Confirm your email address to sign in.'],
      button: { label: 'Confirm email', url: `${env.APP_URL}/verify-email?token=${token}` },
      note: mins('24 hours'),
    }),
  registered: (to: string, name: string) =>
    sendAccountEmail('ACCOUNT_REGISTRATION', to, {
      subject: 'Your account is ready',
      heading: `You are all set, ${name.split(' ')[0]}`,
      paragraphs: ['Your email is confirmed. You can now track orders, save addresses and keep a wishlist.'],
      button: { label: 'Start shopping', url: `${env.APP_URL}/shop` },
    }),
  alreadyRegistered: (to: string) =>
    sendAccountEmail('ACCOUNT_EXISTS', to, {
      subject: 'You already have an account',
      heading: 'You already have an account',
      paragraphs: [
        'Someone tried to register with this email address, which already has an account. If that was you, sign in or reset your password.',
      ],
      button: { label: 'Reset password', url: `${env.APP_URL}/forgot-password` },
    }),
  reset: (to: string, token: string) =>
    sendAccountEmail('PASSWORD_RESET', to, {
      subject: 'Reset your password',
      heading: 'Reset your password',
      paragraphs: ['Use the button below to choose a new password.'],
      button: { label: 'Choose a new password', url: `${env.APP_URL}/reset-password?token=${token}` },
      note: mins('30 minutes'),
    }),
  passwordChanged: (to: string) =>
    sendAccountEmail('PASSWORD_CHANGED', to, {
      subject: 'Your password was changed',
      heading: 'Your password was changed',
      paragraphs: [
        'The password for your account was just changed and other devices were signed out. If this was not you, reset your password now.',
      ],
      button: { label: 'Reset password', url: `${env.APP_URL}/forgot-password` },
    }),
};
