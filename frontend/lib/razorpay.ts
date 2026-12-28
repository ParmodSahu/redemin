'use client';
import { api, orderToken } from './api';
import type { PaymentStart } from './types';

let script: Promise<void> | null = null;
const load = () =>
  (script ??= new Promise<void>((resolve, reject) => {
    const el = Object.assign(document.createElement('script'), {
      src: 'https://checkout.razorpay.com/v1/checkout.js',
      onload: () => resolve(),
      onerror: () => {
        script = null;
        reject(new Error('The payment window could not be loaded. Check your connection or ad blocker and try again.'));
      },
    });
    document.head.append(el);
  }));

/** Opens Razorpay. Resolves true once the server has verified the payment, false if the window was closed. */
export async function payOnline(orderNumber: string, start: PaymentStart): Promise<boolean> {
  await load();
  return new Promise((resolve, reject) => {
    const checkout = new (window as any).Razorpay({
      key: start.keyId,
      order_id: start.razorpayOrderId,
      amount: start.amount,
      currency: start.currency,
      name: start.name,
      description: start.description,
      prefill: start.prefill,
      timeout: start.timeoutSeconds,
      theme: { color: '#23476A' },
      retry: { enabled: true },
      handler: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
        api
          .post(
            `/orders/${orderNumber}/verify-payment`,
            {
              razorpayOrderId: r.razorpay_order_id,
              razorpayPaymentId: r.razorpay_payment_id,
              signature: r.razorpay_signature,
            },
            orderToken(orderNumber),
          )
          .then(() => resolve(true), reject);
      },
      modal: { ondismiss: () => resolve(false), confirm_close: true },
    });
    checkout.open();
  });
}
