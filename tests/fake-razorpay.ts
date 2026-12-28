import { createHmac, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';

/**
 * A stand-in for Razorpay's API that behaves like test mode. It exists only in the test folder:
 * the application itself has no way to simulate a payment, and refuses a custom API address in production.
 */
export class FakeRazorpay {
  orders = new Map<string, { id: string; amount: number; currency: string; receipt: string }>();
  payments = new Map<string, Record<string, any>>();
  refunds = new Map<string, Record<string, any>>();
  down = false;
  refundStatus: 'processed' | 'pending' = 'processed';
  private server!: Server;
  constructor(
    private secret = 'fake-secret',
    private webhookSecret = 'fake-webhook-secret',
  ) {}

  start(port = 4599) {
    this.server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        const send = (status: number, body: unknown) => {
          res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
        };
        if (this.down) return send(500, { error: { description: 'Service unavailable' } });
        const body = raw ? JSON.parse(raw) : {};
        // Used by the browser tests: does what a shopper would do inside the Razorpay window.
        const test = req.url!.match(/^\/test\/pay\/(\w+)\/(captured|failed)$/);
        if (test) {
          const p = this.pay(test[1]!, test[2] as 'captured');
          return send(200, {
            razorpay_order_id: test[1],
            razorpay_payment_id: p.id,
            razorpay_signature: this.sign(test[1]!, p.id),
          });
        }
        const parts = req.url!.replace('/v1/', '').split('/');
        if (req.method === 'POST' && parts[0] === 'orders') {
          const order = {
            id: `order_${randomBytes(7).toString('hex')}`,
            amount: body.amount,
            currency: body.currency,
            receipt: body.receipt,
          };
          this.orders.set(order.id, order);
          return send(200, order);
        }
        if (parts[0] === 'orders' && parts[2] === 'payments')
          return send(200, { items: [...this.payments.values()].filter((p) => p.order_id === parts[1]) });
        const payment = this.payments.get(parts[1] ?? '');
        if (!payment) return send(400, { error: { description: 'The id provided does not exist' } });
        if (parts[2] === 'capture') {
          payment.status = 'captured';
          return send(200, payment);
        }
        if (parts[2] === 'refund') {
          const key = String(req.headers['x-refund-idempotency'] ?? body.receipt);
          const existing = this.refunds.get(key);
          if (existing) return send(200, existing);
          const done = [...this.refunds.values()]
            .filter((r) => r.payment_id === payment.id)
            .reduce((n, r) => n + r.amount, 0);
          if (done + body.amount > payment.amount)
            return send(400, {
              error: { description: 'The total refund amount is greater than the refund payment amount' },
            });
          const refund = {
            id: `rfnd_${randomBytes(7).toString('hex')}`,
            payment_id: payment.id,
            amount: body.amount,
            receipt: body.receipt,
            status: this.refundStatus,
          };
          this.refunds.set(key, refund);
          return send(200, refund);
        }
        return send(200, payment);
      });
    });
    return new Promise<void>((resolve) => this.server.listen(port, '127.0.0.1', resolve));
  }
  stop() {
    return new Promise((resolve) => this.server.close(resolve));
  }

  /** What happens when a shopper completes (or fails) the Razorpay window. */
  pay(
    orderId: string,
    status: 'captured' | 'authorized' | 'failed' = 'captured',
    override: Record<string, unknown> = {},
  ) {
    const order = this.orders.get(orderId)!;
    const payment = {
      id: `pay_${randomBytes(7).toString('hex')}`,
      order_id: orderId,
      amount: order.amount,
      currency: 'INR',
      status,
      method: 'upi',
      vpa: 'someone@upi',
      contact: '+919876543210',
      error_description: status === 'failed' ? 'Payment declined by the bank' : null,
      ...override,
    };
    this.payments.set(payment.id, payment);
    return payment;
  }
  sign(orderId: string, paymentId: string) {
    return createHmac('sha256', this.secret).update(`${orderId}|${paymentId}`).digest('hex');
  }
  webhook(event: string, payload: Record<string, unknown>, eventId = `evt_${randomBytes(7).toString('hex')}`) {
    const body = JSON.stringify({
      event,
      created_at: Math.floor(Date.now() / 1000),
      payload: Object.fromEntries(Object.entries(payload).map(([k, entity]) => [k, { entity }])),
    });
    return {
      body,
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-event-id': eventId,
        'x-razorpay-signature': createHmac('sha256', this.webhookSecret).update(body).digest('hex'),
      },
    };
  }
}
