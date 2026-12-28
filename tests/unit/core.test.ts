import { describe, expect, it } from 'vitest';
import { gstSplit } from '../../backend/src/services/invoice.service.js';
import { computeTotals, couponDiscount, type PriceInput } from '../../backend/src/services/pricing.js';
import { decrypt, encrypt, hmacHex, orderNumber } from '../../backend/src/utils/crypto.js';
import { toCsv } from '../../backend/src/utils/csv.js';
import { escapeHtml, rupees, slugify } from '../../backend/src/utils/format.js';
import { base32Encode, totpAt, verifyTotp } from '../../backend/src/utils/totp.js';
import { checkoutSignatureValid, webhookSignatureValid } from '../../backend/src/lib/razorpay.js';
import { settingsSchemas, defaultSettings, type SettingsKey } from '../../backend/src/config/settings.js';
import { phone } from '../../backend/src/validation/common.js';
import { normaliseImage } from '../../backend/src/lib/storage.js';

const base: PriceInput = {
  lines: [{ unitPrice: 99900, mrp: 129900, quantity: 2 }],
  coupon: null,
  flatFee: 7900,
  freeAbove: 0,
  surcharge: 0,
  codFee: 0,
  taxRate: 0,
  taxInclusive: true,
};

describe('pricing', () => {
  it('adds lines and shipping', () =>
    expect(computeTotals(base)).toMatchObject({ subtotal: 199800, savings: 60000, shippingFee: 7900, total: 207700 }));
  it('gives free shipping based on the discounted amount', () => {
    expect(computeTotals({ ...base, freeAbove: 199800 }).shippingFee).toBe(0);
    expect(
      computeTotals({ ...base, freeAbove: 199800, coupon: { type: 'FIXED', value: 1, maxDiscount: null } }),
    ).toMatchObject({ shippingFee: 7900, amountToFreeShipping: 1 });
  });
  it('caps discounts', () => {
    expect(couponDiscount({ type: 'PERCENT', value: 10, maxDiscount: 5000 }, 100000)).toBe(5000);
    expect(couponDiscount({ type: 'FIXED', value: 50000, maxDiscount: null }, 20000)).toBe(20000);
  });
  it('handles inclusive and exclusive tax', () => {
    const one = { ...base, lines: [{ unitPrice: 105000, mrp: 105000, quantity: 1 }], flatFee: 0, taxRate: 5 };
    expect(computeTotals(one)).toMatchObject({ tax: 5000, total: 105000 });
    expect(computeTotals({ ...one, taxInclusive: false })).toMatchObject({ tax: 5250, total: 110250 });
  });
  it('splits GST by state without losing a paisa', () => {
    expect(gstSplit(101, 5, 'Karnataka', 'karnataka ')).toEqual([
      ['CGST 2.5%', 50],
      ['SGST 2.5%', 51],
    ]);
    expect(gstSplit(101, 5, 'Karnataka', 'Kerala')).toEqual([['IGST 5%', 101]]);
  });
});

describe('security helpers', () => {
  it('matches the RFC 6238 test vectors and blocks replays', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    expect(totpAt(secret, Math.floor(59 / 30))).toBe('287082');
    expect(totpAt(secret, Math.floor(1111111109 / 30))).toBe('081804');
    const step = verifyTotp(secret, '287082', null, 59_000);
    expect(step).toBe(1);
    expect(verifyTotp(secret, '287082', step, 59_000)).toBeNull();
    expect(verifyTotp(secret, '000000', null, 59_000)).toBeNull();
  });
  it('encrypts and detects tampering', () => {
    const box = encrypt('hello');
    expect(decrypt(box)).toBe('hello');
    const bad = Buffer.from(box, 'base64');
    bad[bad.length - 1]! ^= 1;
    expect(() => decrypt(bad.toString('base64'))).toThrow();
  });
  it('checks Razorpay signatures', () => {
    expect(checkoutSignatureValid('o', 'p', hmacHex('fake-secret', 'o|p'))).toBe(true);
    expect(checkoutSignatureValid('o', 'p2', hmacHex('fake-secret', 'o|p'))).toBe(false);
    expect(webhookSignatureValid(Buffer.from('{}'), '')).toBe(false);
  });
  it('neutralises spreadsheet formulas and HTML', () => {
    expect(toCsv(['a'], [['=HYPERLINK("x")'], [-5]])).toBe('\uFEFFa\r\n"\'=HYPERLINK(""x"")"\r\n-5');
    expect(escapeHtml('<img onerror="x">')).toBe('&lt;img onerror=&quot;x&quot;&gt;');
  });
  it('rejects files that only pretend to be images', async () => {
    await expect(normaliseImage(Buffer.from('<svg onload="alert(1)"/>'))).rejects.toMatchObject({
      code: 'INVALID_IMAGE',
    });
    await expect(normaliseImage(Buffer.from('MZ not an image'))).rejects.toMatchObject({ code: 'INVALID_IMAGE' });
  });
});

describe('formatting and settings', () => {
  it('formats', () => {
    expect(rupees(12345678)).toBe('1,23,456.78');
    expect(slugify(' Café Denim & Co. ')).toBe('cafe-denim-co');
    expect(orderNumber(new Date('2026-01-02T00:00:00Z'))).toMatch(/^RD-260102-[2-9A-Z]{7}$/);
  });
  it('normalises Indian mobile numbers', () => {
    for (const p of ['+91 98765 43210', '09876543210', '919876543210', '9876543210'])
      expect(phone.parse(p)).toBe('9876543210');
    expect(phone.safeParse('12345').success).toBe(false);
  });
  it('ships defaults that pass their own validation, with no invented impact figures', () => {
    for (const key of Object.keys(settingsSchemas) as SettingsKey[])
      expect(settingsSchemas[key].safeParse(defaultSettings[key]).success, key).toBe(true);
    expect(defaultSettings.sustainability.stats).toEqual([]);
    expect(settingsSchemas.banner.safeParse({ visible: true, text: 'x', link: 'javascript:alert(1)' }).success).toBe(
      false,
    );
  });
});
