import { env, integrations } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { hmacHex, safeEqual } from '../utils/crypto.js';

export interface RazorpayPayment {
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method?: string;
  error_description?: string | null;
}
export interface RazorpayRefund {
  id: string;
  payment_id: string;
  amount: number;
  status: 'pending' | 'processed' | 'failed';
  receipt?: string | null;
}

/** `definite` is true when Razorpay rejected the request, false when we cannot know whether it went through. */
export class RazorpayError extends AppError {
  constructor(
    message: string,
    public definite: boolean,
  ) {
    super(502, 'PAYMENT_PROVIDER_ERROR', message);
  }
}

async function call<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  if (!integrations.razorpay)
    throw new AppError(503, 'PAYMENTS_NOT_CONFIGURED', 'Online payment is not available right now.');
  let res: Response;
  try {
    res = await fetch(env.RAZORPAY_BASE_URL + path, {
      method,
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64'),
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new RazorpayError('The payment provider did not respond. Please try again.', false);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
  if (!res.ok)
    throw new RazorpayError(data.error?.description ?? 'The payment provider rejected the request.', res.status < 500);
  return data as T;
}

export const razorpay = {
  createOrder: (amount: number, receipt: string) =>
    call<{ id: string; amount: number; currency: string }>('POST', '/orders', {
      amount,
      currency: 'INR',
      receipt,
      notes: { order: receipt },
    }),
  getPayment: (id: string) => call<RazorpayPayment>('GET', `/payments/${encodeURIComponent(id)}`),
  getOrderPayments: (orderId: string) =>
    call<{ items: RazorpayPayment[] }>('GET', `/orders/${encodeURIComponent(orderId)}/payments`),
  capture: (id: string, amount: number) =>
    call<RazorpayPayment>('POST', `/payments/${encodeURIComponent(id)}/capture`, { amount, currency: 'INR' }),
  refund: (paymentId: string, amount: number, refundId: string) =>
    call<RazorpayRefund>(
      'POST',
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount, receipt: refundId, notes: { refund: refundId } },
      { 'X-Refund-Idempotency': refundId },
    ),
};

export const checkoutSignatureValid = (orderId: string, paymentId: string, signature: string) =>
  Boolean(env.RAZORPAY_KEY_SECRET) &&
  safeEqual(hmacHex(env.RAZORPAY_KEY_SECRET!, `${orderId}|${paymentId}`), signature);

export const webhookSignatureValid = (rawBody: Buffer, signature: string) =>
  Boolean(env.RAZORPAY_WEBHOOK_SECRET) && safeEqual(hmacHex(env.RAZORPAY_WEBHOOK_SECRET!, rawBody), signature);
