/** Pure price arithmetic: integers in, integers out (paise). No database, so it is easy to test. */
export interface PriceLine {
  unitPrice: number;
  mrp: number;
  quantity: number;
}
export interface CouponRule {
  type: 'PERCENT' | 'FIXED';
  value: number;
  maxDiscount: number | null;
}
export interface PriceInput {
  lines: PriceLine[];
  coupon: CouponRule | null;
  flatFee: number;
  freeAbove: number;
  surcharge: number;
  codFee: number;
  taxRate: number;
  taxInclusive: boolean;
}

export function couponDiscount(coupon: CouponRule | null, subtotal: number) {
  if (!coupon) return 0;
  const raw = coupon.type === 'PERCENT' ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
  return Math.min(raw, coupon.maxDiscount ?? Infinity, subtotal);
}

export function computeTotals(input: PriceInput) {
  const subtotal = input.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  const savings = input.lines.reduce((n, l) => n + (l.mrp - l.unitPrice) * l.quantity, 0);
  const discount = couponDiscount(input.coupon, subtotal);
  const goods = subtotal - discount;
  const isFree = input.freeAbove > 0 && goods >= input.freeAbove;
  const shippingFee = input.lines.length === 0 ? 0 : (isFree ? 0 : input.flatFee) + input.surcharge;
  // Delivery and handling are part of the same supply, so they are taxed at the same rate as the goods.
  const taxable = goods + shippingFee + input.codFee;
  const tax = input.taxInclusive
    ? Math.round((taxable * input.taxRate) / (100 + input.taxRate))
    : Math.round((taxable * input.taxRate) / 100);
  const total = input.taxInclusive ? taxable : taxable + tax;
  return {
    subtotal,
    savings,
    discount,
    shippingFee,
    codFee: input.codFee,
    tax,
    total,
    amountToFreeShipping: input.freeAbove > 0 ? Math.max(0, input.freeAbove - goods) : null,
  };
}
