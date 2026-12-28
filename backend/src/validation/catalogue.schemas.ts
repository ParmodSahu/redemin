import { z } from 'zod';
import { page, pincode } from './common.js';

const list = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) =>
    (Array.isArray(v) ? v : v ? v.split(',') : [])
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30),
  );
const price = z.coerce.number().int().min(0).optional().catch(undefined);

export const productQuery = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: list,
  colour: list,
  size: list,
  collection: z.string().max(100).optional().catch(undefined),
  minPrice: price,
  maxPrice: price,
  availability: z.enum(['in', 'out']).optional().catch(undefined),
  featured: z.stringbool().optional().catch(undefined),
  ids: z
    .string()
    .max(4000)
    .optional()
    .transform((v) => v?.split(',').filter(Boolean).slice(0, 60)),
  sort: z.enum(['newest', 'popular', 'price_asc', 'price_desc']).catch('newest'),
  page,
  limit: z.coerce.number().int().min(1).max(48).catch(12),
});
export type ProductQuery = z.infer<typeof productQuery>;
export const pincodeParam = z.object({ pincode });
