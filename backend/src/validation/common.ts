import { z } from 'zod';

// Control characters are never legitimate in form input.
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
export const str = (max: number, min = 1) =>
  z
    .string()
    .transform(clean)
    .pipe(
      z
        .string()
        .min(min, min === 1 ? 'This field is required' : `Use at least ${min} characters`)
        .max(max, `Use at most ${max} characters`),
    );
export const optStr = (max: number) =>
  z
    .string()
    .nullish()
    .transform((v) => (v ? clean(v) : '') || null)
    .pipe(z.string().max(max).nullable());
export const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(200));
export const phone = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+91|91(?=\d{10}$)|0(?=\d{10}$))/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number'));
export const pincode = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code');
export const id = z.string().min(1).max(64);
export const paise = z.coerce.number().int().min(0).max(100_000_000);
export const page = z.coerce.number().int().min(1).max(10_000).catch(1);
export const idParam = z.object({ id });
export const listQuery = z.object({
  page,
  q: z.string().trim().max(100).catch(''),
  status: z.string().max(40).catch(''),
});
