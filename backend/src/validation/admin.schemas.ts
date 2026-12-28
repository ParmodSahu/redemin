import { z } from 'zod';
import { id, optStr, paise, str } from './common.js';

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens')
  .max(80);
const url = z
  .string()
  .trim()
  .max(500)
  .regex(/^(https:\/\/|\/(?!\/))/, 'Use an https:// link or an uploaded image');
const date = z
  .union([z.literal(''), z.null(), z.coerce.date()])
  .optional()
  .transform((v) => (v instanceof Date ? v : null));

export const productSchema = z
  .object({
    name: str(140, 3),
    slug: slug.optional(),
    categoryId: id,
    description: str(8000, 10),
    materials: str(3000, 0),
    dimensions: str(500, 0),
    care: str(3000, 0),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
    isFeatured: z.boolean(),
    isCustomizable: z.boolean(),
    isDemo: z.boolean(),
    metaTitle: optStr(120),
    metaDescription: optStr(300),
    collectionIds: z.array(id).max(30),
    images: z.array(z.object({ url, publicId: z.string().max(200).nullish(), alt: str(200) })).max(12),
    variants: z
      .array(
        z
          .object({
            id: id.optional(),
            sku: str(60, 2).transform((v) => v.toUpperCase()),
            colour: str(40),
            colourHex: z.string().regex(/^#[0-9a-f]{6}$/i),
            size: str(40),
            mrp: paise,
            price: paise,
            isActive: z.boolean(),
            stock: z.number().int().min(0).max(100000).optional(),
            lowStockThreshold: z.number().int().min(0).max(10000).default(5),
          })
          .refine((v) => v.price <= v.mrp, {
            path: ['price'],
            message: 'The selling price cannot be higher than the original price',
          }),
      )
      .min(1, 'Add at least one variant')
      .max(60),
  })
  .refine((p) => p.status !== 'PUBLISHED' || p.images.length > 0, {
    path: ['images'],
    message: 'Add at least one image before publishing',
  });
export type ProductInput = z.infer<typeof productSchema>;
export const statusSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
  isFeatured: z.boolean().optional(),
});

export const groupSchema = z.object({
  name: str(80, 2),
  slug: slug.optional(),
  description: optStr(500),
  imageUrl: z
    .union([z.literal(''), z.null(), url])
    .optional()
    .transform((v) => v || null),
  sortOrder: z.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});
export const stockSchema = z.object({
  delta: z.number().int().min(-100000).max(100000).default(0),
  lowStockThreshold: z.number().int().min(0).max(10000).optional(),
  note: optStr(200),
});

export const orderActionSchema = z.object({
  status: z.enum(['CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED']),
  courier: optStr(80),
  trackingNumber: optStr(80),
  trackingUrl: z
    .union([z.literal(''), z.null(), z.url({ protocol: /^https?$/ })])
    .optional()
    .transform((v) => v || null),
  note: optStr(300),
});
export const refundCreateSchema = z.object({
  amount: paise.optional(),
  reason: str(300, 3),
  returnRequestId: id.optional(),
});
export const refundProcessSchema = z.object({ reference: optStr(100) });
export const returnActionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'RECEIVED']),
  adminNote: optStr(500),
  restock: z.boolean().default(false),
});

export const couponInput = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{3,30}$/, 'Use 3 to 30 letters, numbers, - or _'),
    description: optStr(200),
    type: z.enum(['PERCENT', 'FIXED']),
    value: z.number().int().min(1),
    maxDiscount: paise.nullable().default(null),
    minOrderValue: paise.default(0),
    usageLimit: z.number().int().min(1).nullable().default(null),
    perUserLimit: z.number().int().min(1).nullable().default(1),
    startsAt: date,
    expiresAt: date,
    isActive: z.boolean().default(true),
  })
  .refine((c) => c.type !== 'PERCENT' || c.value <= 100, {
    path: ['value'],
    message: 'A percentage cannot be more than 100',
  });
export const areaSchema = z.object({
  prefix: z
    .string()
    .trim()
    .regex(/^[1-9]\d{0,5}$/, 'Enter 1 to 6 digits'),
  label: optStr(100),
  isActive: z.boolean(),
  codAllowed: z.boolean(),
  minDays: z.number().int().min(0).max(90).nullable(),
  maxDays: z.number().int().min(0).max(120).nullable(),
  surcharge: paise,
});
export const messageUpdate = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']), adminNote: optStr(2000) });
export const reviewUpdate = z.object({ status: z.enum(['APPROVED', 'REJECTED', 'PENDING']) });
export const activeSchema = z.object({ isActive: z.boolean() });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const reportQuery = z.object({
  from: day,
  to: day,
  group: z.enum(['day', 'week', 'month']).catch('day'),
  format: z.enum(['json', 'csv']).catch('json'),
});
export const reportKind = z.object({ kind: z.enum(['sales', 'revenue', 'inventory', 'customers', 'payments', 'tax']) });
