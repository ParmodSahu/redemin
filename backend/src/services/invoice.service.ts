import PDFDocument from 'pdfkit';
import { conflict } from '../utils/errors.js';
import { istDate, rupees } from '../utils/format.js';
import type { FullOrder } from './order.service.js';
import { getSettings } from './settings.service.js';

const inr = (p: number) => `Rs. ${rupees(p)}`; // the built-in PDF fonts have no rupee sign

/** Splits GST into CGST + SGST for sales within the seller's state, or IGST for sales outside it. */
export function gstSplit(tax: number, rate: number, sellerState: string, buyerState: string): [string, number][] {
  if (!tax) return [];
  if (!sellerState) return [[`GST ${rate}%`, tax]];
  if (sellerState.trim().toLowerCase() === buyerState.trim().toLowerCase()) {
    const half = Math.floor(tax / 2);
    return [
      [`CGST ${rate / 2}%`, half],
      [`SGST ${rate / 2}%`, tax - half],
    ];
  }
  return [[`IGST ${rate}%`, tax]];
}

export async function invoicePdf(order: FullOrder): Promise<Buffer> {
  if (!order.invoiceNumber) throw conflict('An invoice is available once the order is confirmed.', 'NO_INVOICE');
  const { brand, tax } = await getSettings();
  const doc = new PDFDocument({
    size: 'A4',
    margin: 48,
    info: { Title: `Invoice ${order.invoiceNumber}`, Author: brand.legalName || brand.name },
  });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  const left = 48;
  const right = 547;
  const navy = '#142C44';

  doc.fillColor(navy).font('Times-Bold').fontSize(24).text(brand.name, left, 48);
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(brand.gstin ? 'Tax invoice' : 'Invoice', left, 52, { width: right - left, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .text(
      [brand.legalName, brand.address, brand.email, brand.phone, brand.gstin && `GSTIN: ${brand.gstin}`]
        .filter(Boolean)
        .join('\n'),
      left,
      80,
      { width: 260 },
    );
  const leftEnd = doc.y;
  doc.text(
    [
      `Invoice: ${order.invoiceNumber}`,
      `Date: ${istDate(order.invoicedAt!)}`,
      `Order: ${order.orderNumber}`,
      `Payment: ${order.paymentMethod === 'COD' ? 'Cash on delivery' : 'Paid online'}`,
    ].join('\n'),
    320,
    80,
    { width: right - 320, align: 'right' },
  );
  let y = Math.max(leftEnd, doc.y) + 18;
  doc.font('Helvetica-Bold').text('Deliver to', left, y);
  doc
    .font('Helvetica')
    .text(
      [
        order.customerName,
        `${order.shipHouse}, ${order.shipStreet}`,
        order.shipLandmark,
        `${order.shipCity}, ${order.shipState} ${order.shipPincode}`,
        order.shipCountry,
        order.phone,
      ]
        .filter(Boolean)
        .join('\n'),
      left,
      y + 14,
      { width: 300 },
    );
  y = doc.y + 20;

  const cols = [left, 330, 380, 465];
  const row = (cells: string[], bold = false) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5);
    const h = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: [272, 40, 75, 82][i] })));
    if (y + h > 740) {
      doc.addPage();
      y = 48;
    }
    cells.forEach((c, i) => doc.text(c, cols[i]!, y, { width: [272, 40, 75, 82][i], align: i ? 'right' : 'left' }));
    y += h + 6;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.5).strokeColor('#A68A64').stroke();
    y += 6;
  };
  row(['Item', 'Qty', 'Price', 'Amount'], true);
  for (const i of order.items)
    row([
      `${i.productName} (${i.colour}, ${i.size})\nSKU ${i.sku}${tax.hsnCode ? `, HSN ${tax.hsnCode}` : ''}`,
      String(i.quantity),
      inr(i.unitPrice),
      inr(i.lineTotal),
    ]);
  y += 6;
  const line = (label: string, value: string, bold = false) => {
    if (y > 750) {
      doc.addPage();
      y = 48;
    }
    doc
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(bold ? 11 : 9.5)
      .text(label, 300, y, { width: 150 });
    doc.text(value, 450, y, { width: right - 450, align: 'right' });
    y += bold ? 20 : 16;
  };
  line('Subtotal', inr(order.subtotal));
  if (order.discount) line(`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`, `-${inr(order.discount)}`);
  line('Shipping', order.shippingFee ? inr(order.shippingFee) : 'Free');
  if (order.codFee) line('Cash on delivery fee', inr(order.codFee));
  if (order.tax) line('Taxable value', inr(order.total - order.tax));
  for (const [label, amount] of gstSplit(order.tax, order.taxRate, brand.state, order.shipState))
    line(label + (order.taxInclusive ? ' (included)' : ''), inr(amount));
  line('Total', inr(order.total), true);
  if (order.status === 'CANCELLED') line('This order was cancelled', '', true);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor('#4c5d6e')
    .text('This is a computer-generated invoice and does not need a signature.', left, y + 16);
  doc.end();
  return done;
}
