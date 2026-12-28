'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api, download } from '@/lib/api';
import { date, inr, label } from '@/lib/format';
import type { Order as OrderData } from '@/lib/types';
import { Timeline } from '../order-view';
import { useApp, useData, useForm } from '../providers';
import { Totals } from '../totals';
import { Dialog, Field, Loading, Notice, Status } from '../ui';
import { Action, Check, List, Money, Panel, Table, Title } from './kit';

const STATUSES = ['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'];
const NEXT: Record<string, [string, string]> = {
  PLACED: ['CONFIRMED', 'Confirm order'],
  CONFIRMED: ['PACKED', 'Mark as packed'],
  PACKED: ['SHIPPED', 'Mark as shipped'],
  SHIPPED: ['DELIVERED', 'Mark as delivered'],
};
interface Row {
  id: string;
  orderNumber: string;
  createdAt: string;
  customer: string;
  email: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  total: number;
  items: number;
}
export const Orders = () => (
  <>
    <Title>Orders</Title>
    <List<Row>
      path="/admin/orders"
      search="Order number, name, email or phone"
      filters={[['', 'All orders'], ...STATUSES.map((s) => [s, label(s)] as [string, string])]}
      empty="No orders match."
      columns={[
        {
          head: 'Order',
          cell: (o) => (
            <Link className="font-semibold whitespace-nowrap text-denim underline" href={`/admin/orders/${o.id}`}>
              {o.orderNumber}
            </Link>
          ),
        },
        { head: 'Date', cell: (o) => <span className="whitespace-nowrap">{date(o.createdAt, true)}</span> },
        {
          head: 'Customer',
          cell: (o) => (
            <>
              {o.customer}
              <br />
              <span className="text-ink-soft">{o.email}</span>
            </>
          ),
        },
        { head: 'Status', cell: (o) => <Status value={o.status} /> },
        {
          head: 'Payment',
          cell: (o) => (
            <>
              <Status value={o.paymentStatus} />
              <br />
              <span className="text-ink-soft">{label(o.paymentMethod)}</span>
            </>
          ),
        },
        { head: 'Total', cell: (o) => inr(o.total), right: true },
      ]}
    />
  </>
);

interface RefundRow {
  id: string;
  amount: number;
  status: string;
  reason: string | null;
  error: string | null;
  razorpayRefundId: string | null;
  reference: string | null;
  createdAt: string;
}
interface Full extends OrderData {
  id: string;
  userId: string | null;
  invoiceNumber: string | null;
  payments: {
    id: string;
    method: string;
    status: string;
    amount: number;
    refundedAmount: number;
    instrument: string | null;
    razorpayOrderId: string | null;
    razorpayPaymentId: string | null;
    failureReason: string | null;
    paidAt: string | null;
    refunds: RefundRow[];
  }[];
  emails: { type: string; status: string; at: string; error: string | null }[];
}

/** Online refunds go through Razorpay. Cash on delivery refunds are paid by hand, so they need a reference. */
export function ProcessRefund({
  id,
  amount,
  method,
  onDone,
}: {
  id: string;
  amount: number;
  method: string;
  onDone: () => void;
}) {
  const { toast } = useApp();
  const form = useForm();
  const [open, setOpen] = useState(false);
  const cod = method === 'COD';
  return (
    <>
      <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
        Process refund
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Refund ${inr(amount)}`}>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await form.run(() =>
              api.post(`/admin/refunds/${id}/process`, { reference: new FormData(e.currentTarget).get('reference') }),
            );
            if (r) {
              setOpen(false);
              toast(
                r.status === 'PROCESSED'
                  ? 'Refund processed.'
                  : 'Refund sent to Razorpay. It will update when the bank confirms.',
              );
            }
            onDone();
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <p>
            {cod
              ? 'This order was paid in cash. Send the money by bank transfer or UPI first, then record the reference here.'
              : `Razorpay will return ${inr(amount)} to the original payment method. This cannot be undone.`}
          </p>
          {cod && <Field label="Bank or UPI reference" name="reference" required />}
          <button className="btn btn-danger" disabled={form.busy}>
            {cod ? 'Record refund' : `Refund ${inr(amount)}`}
          </button>
        </form>
      </Dialog>
    </>
  );
}

export function Order({ id }: { id?: string }) {
  const { data: o, error, setData, reload } = useData<Full>(`/admin/orders/${id}`);
  const { toast } = useApp();
  const form = useForm();
  const [dialog, setDialog] = useState<'ship' | 'cancel' | 'refund' | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!o) return <Loading />;
  const next = NEXT[o.status];
  const paid = o.payments.find((p) => ['PAID', 'PARTIALLY_REFUNDED'].includes(p.status));
  const left = paid
    ? paid.amount - paid.refunds.filter((r) => r.status !== 'FAILED').reduce((n, r) => n + r.amount, 0)
    : 0;
  const close = () => {
    setDialog(null);
    form.setError('');
  };
  return (
    <>
      <Link href="/admin/orders" className="link text-sm">
        All orders
      </Link>
      <Title
        actions={
          <>
            {o.invoiceNumber && (
              <button
                className="btn btn-outline btn-sm"
                onClick={() =>
                  download(`/admin/orders/${o.id}/invoice`, `${o.invoiceNumber}.pdf`).catch((e) =>
                    toast(e.message, 'error'),
                  )
                }
              >
                Invoice {o.invoiceNumber}
              </button>
            )}
            {['PENDING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED'].includes(o.status) && (
              <button className="btn btn-danger btn-sm" onClick={() => setDialog('cancel')}>
                Cancel order
              </button>
            )}
            {next &&
              (next[0] === 'SHIPPED' ? (
                <button className="btn btn-primary btn-sm" onClick={() => setDialog('ship')}>
                  {next[1]}
                </button>
              ) : (
                <Action
                  className="btn btn-primary btn-sm"
                  confirm={
                    next[0] === 'DELIVERED'
                      ? `Mark as delivered?${o.paymentMethod === 'COD' ? ` This also records ${inr(o.total)} as received in cash.` : ''}`
                      : undefined
                  }
                  run={async () => setData(await api.post(`/admin/orders/${o.id}/status`, { status: next[0] }))}
                  done={`Order ${label(next[0]).toLowerCase()}.`}
                >
                  {next[1]}
                </Action>
              ))}
          </>
        }
      >
        {o.orderNumber}
      </Title>
      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Panel
            title={
              <span className="flex items-center gap-3">
                Progress <Status value={o.status} />
              </span>
            }
          >
            <Timeline status={o.status} history={o.history} />
            {o.cancelReason && o.status === 'CANCELLED' && <p className="mt-3">Reason: {o.cancelReason}</p>}
            {o.shipments.map((s) => (
              <p key={s.trackingNumber} className="mt-4">
                {s.courier}, tracking number <strong>{s.trackingNumber}</strong>
              </p>
            ))}
          </Panel>
          <Panel title="Items">
            <Table
              rowKey={(i) => i.id}
              rows={o.items}
              columns={[
                {
                  head: 'Item',
                  cell: (i) => (
                    <>
                      <strong>{i.name}</strong>
                      <br />
                      <span className="text-ink-soft">
                        {i.colour}, {i.size}, {i.sku}
                      </span>
                    </>
                  ),
                },
                { head: 'Price', cell: (i) => inr(i.unitPrice), right: true },
                { head: 'Quantity', cell: (i) => i.quantity, right: true },
                { head: 'Amount', cell: (i) => inr(i.lineTotal), right: true },
              ]}
            />
            <div className="mt-4 ml-auto max-w-xs">
              <Totals q={o} />
            </div>
          </Panel>
          <Panel
            title="Payments"
            actions={
              left > 0 && (
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    setAmount(left);
                    setDialog('refund');
                  }}
                >
                  Create refund
                </button>
              )
            }
          >
            {o.payments.map((p) => (
              <div key={p.id} className="space-y-3">
                <p className="flex flex-wrap items-center gap-2">
                  {label(p.method)} {inr(p.amount)} <Status value={p.status} />
                  {p.instrument && <span className="text-ink-soft">{p.instrument}</span>}
                </p>
                {p.razorpayPaymentId && <p className="text-sm">Razorpay payment {p.razorpayPaymentId}</p>}
                {p.failureReason && <p className="text-sm text-danger">{p.failureReason}</p>}
                {p.refunds.length > 0 && (
                  <Table
                    rowKey={(r) => r.id}
                    rows={p.refunds}
                    columns={[
                      {
                        head: 'Refund',
                        cell: (r) => (
                          <>
                            {inr(r.amount)}
                            <br />
                            <span className="text-ink-soft">{r.reason}</span>
                            {r.error && <span className="block text-danger">{r.error}</span>}
                          </>
                        ),
                      },
                      { head: 'Status', cell: (r) => <Status value={r.status} /> },
                      { head: 'Reference', cell: (r) => r.razorpayRefundId ?? r.reference ?? '' },
                      {
                        head: 'Actions',
                        cell: (r) =>
                          r.status === 'REQUESTED' || (r.status === 'PROCESSING' && r.error) ? (
                            <ProcessRefund id={r.id} amount={r.amount} method={p.method} onDone={reload} />
                          ) : null,
                      },
                    ]}
                  />
                )}
              </div>
            ))}
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Customer">
            <p className="font-semibold">{o.customer.fullName}</p>
            <p>
              <a className="link" href={`mailto:${o.customer.email}`}>
                {o.customer.email}
              </a>
              <br />
              <a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a>
            </p>
            <p className="mt-2">
              {o.userId ? (
                <Link href={`/admin/customers/${o.userId}`} className="link">
                  View customer
                </Link>
              ) : (
                <span className="text-ink-soft">Guest order</span>
              )}
            </p>
          </Panel>
          <Panel title="Ship to">
            <p>
              {o.address.house}, {o.address.street}
              {o.address.landmark && (
                <>
                  <br />
                  {o.address.landmark}
                </>
              )}
              <br />
              {o.address.city}, {o.address.state} {o.address.pincode}
              <br />
              {o.address.country}
            </p>
          </Panel>
          <Panel title="Emails sent">
            {o.emails.length ? (
              <ul className="space-y-2 text-sm">
                {o.emails.map((e, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                    <span>{label(e.type)}</span>
                    <Status value={e.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-soft">None yet.</p>
            )}
          </Panel>
        </div>
      </div>
      <Dialog open={dialog === 'ship'} onClose={close} title="Mark as shipped">
        <form
          noValidate
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.currentTarget));
            const r = await form.run(() => api.post<Full>(`/admin/orders/${o.id}/status`, { status: 'SHIPPED', ...f }));
            if (r) {
              setData(r);
              close();
              toast('Order shipped. The customer has been emailed.');
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <Field label="Courier" name="courier" required />
          <Field label="Tracking number" name="trackingNumber" required />
          <Field label="Tracking link" name="trackingUrl" type="url" error={form.fields.trackingUrl} />
          <button className="btn btn-primary" disabled={form.busy}>
            Mark as shipped
          </button>
        </form>
      </Dialog>
      <Dialog open={dialog === 'cancel'} onClose={close} title="Cancel this order">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get('reason');
            const r = await form.run(() => api.post<Full>(`/admin/orders/${o.id}/cancel`, { reason }));
            if (r) {
              setData(r);
              close();
              toast('Order cancelled and stock returned.');
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <p>
            Stock goes back on sale and the customer is emailed.
            {paid ? ' A refund will be created for you to process.' : ''}
          </p>
          <Field label="Reason (the customer sees this)" name="reason" required />
          <button className="btn btn-danger" disabled={form.busy}>
            Cancel order
          </button>
        </form>
      </Dialog>
      <Dialog open={dialog === 'refund'} onClose={close} title="Create refund">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get('reason');
            const r = await form.run(() => api.post(`/admin/orders/${o.id}/refunds`, { amount, reason }));
            if (r) {
              close();
              await reload();
              toast('Refund created. Process it to send the money.');
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <Money label="Amount" value={amount} onChange={setAmount} hint={`Up to ${inr(left)}`} />
          <Field label="Reason" name="reason" required error={form.fields.reason} />
          <button className="btn btn-primary" disabled={form.busy}>
            Create refund
          </button>
        </form>
      </Dialog>
    </>
  );
}

interface Ret {
  id: string;
  status: string;
  reason: string;
  details: string | null;
  adminNote: string | null;
  createdAt: string;
  order: { id: string; orderNumber: string; customerName: string; paymentMethod: string };
  items: { name: string; sku: string; quantity: number }[];
  refunds: RefundRow[];
  suggestedRefund: number;
}
interface Ref {
  id: string;
  amount: number;
  status: string;
  reason: string | null;
  error: string | null;
  reference: string | null;
  createdAt: string;
  method: string;
  order: { id: string; orderNumber: string; customerName: string };
}
export function Returns() {
  const [key, setKey] = useState(0);
  const { toast } = useApp();
  const form = useForm();
  const [act, setAct] = useState<{ r: Ret; to: 'APPROVED' | 'REJECTED' | 'RECEIVED' | 'REFUND' } | null>(null);
  const [amount, setAmount] = useState<number | null>(0);
  const bump = () => setKey((k) => k + 1);
  const open = (r: Ret, to: 'APPROVED' | 'REJECTED' | 'RECEIVED' | 'REFUND') => {
    setAmount(r.suggestedRefund);
    form.setError('');
    setAct({ r, to });
  };
  const words = {
    APPROVED: 'Approve return',
    REJECTED: 'Reject return',
    RECEIVED: 'Mark as received',
    REFUND: 'Create refund',
  };
  return (
    <>
      <Title>Returns and refunds</Title>
      <h2 className="mb-3 text-xl">Return requests</h2>
      <List<Ret>
        path="/admin/returns"
        refreshKey={key}
        filters={[
          ['', 'All returns'],
          ...['REQUESTED', 'APPROVED', 'RECEIVED', 'REFUNDED', 'REJECTED'].map(
            (s) => [s, label(s)] as [string, string],
          ),
        ]}
        empty="No return requests."
        columns={[
          {
            head: 'Order',
            cell: (r) => (
              <>
                <Link className="font-semibold text-denim underline" href={`/admin/orders/${r.order.id}`}>
                  {r.order.orderNumber}
                </Link>
                <br />
                {r.order.customerName}
              </>
            ),
          },
          { head: 'Items', cell: (r) => r.items.map((i) => `${i.name} x ${i.quantity}`).join(', ') },
          {
            head: 'Reason',
            cell: (r) => (
              <>
                {r.reason}
                {r.details && <span className="block text-ink-soft">{r.details}</span>}
              </>
            ),
          },
          { head: 'Status', cell: (r) => <Status value={r.status} /> },
          {
            head: 'Actions',
            cell: (r) => (
              <div className="flex flex-wrap gap-2">
                {r.status === 'REQUESTED' && (
                  <button className="btn btn-primary btn-sm" onClick={() => open(r, 'APPROVED')}>
                    Approve
                  </button>
                )}
                {r.status === 'APPROVED' && (
                  <button className="btn btn-primary btn-sm" onClick={() => open(r, 'RECEIVED')}>
                    Received
                  </button>
                )}
                {['REQUESTED', 'APPROVED'].includes(r.status) && (
                  <button className="btn btn-danger btn-sm" onClick={() => open(r, 'REJECTED')}>
                    Reject
                  </button>
                )}
                {r.status === 'RECEIVED' && !r.refunds.some((x) => x.status !== 'FAILED') && (
                  <button className="btn btn-primary btn-sm" onClick={() => open(r, 'REFUND')}>
                    Create refund
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />
      <h2 className="mt-8 mb-3 text-xl">Refunds</h2>
      <List<Ref>
        path="/admin/refunds"
        refreshKey={key}
        filters={[
          ['', 'All refunds'],
          ...['REQUESTED', 'PROCESSING', 'PROCESSED', 'FAILED'].map((s) => [s, label(s)] as [string, string]),
        ]}
        empty="No refunds."
        columns={[
          {
            head: 'Order',
            cell: (r) => (
              <Link className="font-semibold text-denim underline" href={`/admin/orders/${r.order.id}`}>
                {r.order.orderNumber}
              </Link>
            ),
          },
          {
            head: 'Reason',
            cell: (r) => (
              <>
                {r.reason}
                {r.error && <span className="block text-danger">{r.error}</span>}
              </>
            ),
          },
          { head: 'Status', cell: (r) => <Status value={r.status} /> },
          { head: 'Reference', cell: (r) => r.reference ?? '' },
          { head: 'Amount', cell: (r) => inr(r.amount), right: true },
          {
            head: 'Actions',
            cell: (r) =>
              r.status === 'REQUESTED' || (r.status === 'PROCESSING' && r.error) ? (
                <ProcessRefund id={r.id} amount={r.amount} method={r.method} onDone={bump} />
              ) : null,
          },
        ]}
      />
      <Dialog open={Boolean(act)} onClose={() => setAct(null)} title={act ? words[act.to] : ''}>
        {act && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const r = await form.run(() =>
                act.to === 'REFUND'
                  ? api.post(`/admin/orders/${act.r.order.id}/refunds`, {
                      amount,
                      reason: 'Return',
                      returnRequestId: act.r.id,
                    })
                  : api.patch(`/admin/returns/${act.r.id}`, {
                      status: act.to,
                      adminNote: f.get('note'),
                      restock: f.get('restock') === 'on',
                    }),
              );
              if (r) {
                setAct(null);
                bump();
                toast('Saved.');
              }
            }}
          >
            {form.error && <Notice tone="error">{form.error}</Notice>}
            {act.to === 'REFUND' ? (
              <Money
                label="Amount"
                value={amount}
                onChange={setAmount}
                hint="Item price less its share of any coupon. Change it if you are also refunding shipping."
              />
            ) : (
              <Field
                label="Note to the customer"
                name="note"
                hint={act.to === 'APPROVED' ? 'Tell them how to send the item back.' : undefined}
              />
            )}
            {act.to === 'RECEIVED' && <Check label="Put the items back in stock" name="restock" />}
            <button className="btn btn-primary" disabled={form.busy}>
              {words[act.to]}
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}
