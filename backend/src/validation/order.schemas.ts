import { z } from 'zod';
import { email, id, optStr, phone, pincode, str } from './common.js';

export const itemSchema = z.object({ variantId: id, quantity: z.number().int().min(1).max(10) });
export const cartItemSchema = z.object({
  variantId: id,
  quantity: z.number().int().min(0).max(10),
  mode: z.enum(['set', 'add']).default('set'),
});
export const couponCode = z
  .string()
  .trim()
  .toUpperCase()
  .max(40)
  .nullish()
  .transform((v) => v || null);
export const couponSchema = z.object({ code: couponCode });
export const mergeSchema = z.object({ items: z.array(itemSchema).max(50), couponCode });
export const quoteSchema = z.object({
  items: z.array(itemSchema).max(50),
  couponCode,
  pincode: pincode.nullish().catch(null),
  paymentMethod: z.enum(['RAZORPAY', 'COD']).optional(),
  email: email.optional().catch(undefined),
});

export const addressSchema = z.object({
  house: str(100),
  street: str(200),
  landmark: optStr(150),
  city: str(80),
  state: str(60),
  pincode,
  country: z.literal('India').default('India'),
});
export const savedAddressSchema = addressSchema.extend({
  fullName: str(100, 2),
  phone,
  isDefault: z.boolean().default(false),
});

export const checkoutSchema = z.object({
  fullName: str(100, 2),
  email,
  phone,
  address: addressSchema,
  items: z.array(itemSchema).min(1, 'Your cart is empty').max(50),
  couponCode,
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  expectedTotal: z.number().int().min(0),
  idempotencyKey: z.string().min(16).max(100),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const verifyPaymentSchema = z.object({
  razorpayOrderId: z.string().max(60),
  razorpayPaymentId: z.string().max(60),
  signature: z.string().max(200),
});
export const cancelSchema = z.object({ reason: str(300, 3) });
export const returnSchema = z.object({
  reason: str(200, 3),
  details: optStr(2000).transform((v) => v ?? undefined),
  items: z
    .array(z.object({ orderItemId: id, quantity: z.number().int().min(1).max(10) }))
    .min(1, 'Choose at least one item')
    .max(50)
    .refine((v) => new Set(v.map((i) => i.orderItemId)).size === v.length, 'Each item can appear once'),
});
export const trackSchema = z.object({ orderNumber: z.string().trim().toUpperCase().max(40), email });
export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: optStr(120),
  body: str(2000, 10),
});
export const messageSchema = z.object({
  type: z.enum(['CONTACT', 'COMPLAINT', 'DENIM_DONATION', 'CUSTOM_BAG']),
  name: str(100, 2),
  email,
  phone: z
    .union([z.literal(''), phone])
    .nullish()
    .transform((v) => v || null),
  subject: optStr(200),
  message: str(4000, 10),
  details: z
    .record(z.string().max(60), z.string().max(500))
    .optional()
    .refine((v) => !v || Object.keys(v).length <= 12, 'Too many fields'),
  website: z.string().max(0).optional(), // honeypot: people never see this field
});
