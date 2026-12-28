import { z } from 'zod';
import { email, phone, str } from './common.js';

const COMMON = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwertyuiop',
  'iloveyou',
  'admin123',
  'welcome123',
  'letmein123',
]);
export const password = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(200)
  .refine((p) => !COMMON.has(p.toLowerCase()), 'That password is too easy to guess');
const token = z.string().min(20).max(200);

export const registerSchema = z
  .object({
    fullName: str(100, 2),
    email,
    phone,
    password,
    confirmPassword: z.string(),
    acceptTerms: z.literal(true, 'Accept the terms to continue'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });
export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
  remember: z.boolean().default(false),
  totp: z.string().trim().optional(),
  admin: z.boolean().default(false),
});
export const emailSchema = z.object({ email });
export const tokenSchema = z.object({ token });
export const resetSchema = z
  .object({ token, password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });
export const changePasswordSchema = z
  .object({ currentPassword: z.string().max(200).optional(), password, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The passwords do not match',
  });
export const profileSchema = z.object({ fullName: str(100, 2), phone });
export const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
