'use client';
import Link from 'next/link';
import { useState } from 'react';
import { date, inr, label } from '@/lib/format';
import { useData } from '../providers';
import { Loading, Notice, Status } from '../ui';
import { Panel, Table, Title } from './kit';

interface Data {
  totalSales: number;
  totalRevenue: number;
  totalOrders: number;
  totalCustomers: number;
  totalProducts: number;
  pendingOrders: number;
  awaitingPayment: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  refundRequests: number;
  openMessages: number;
  lowStock: { sku: string; name: string; colour: string; size: string; quantity: number }[];
  monthly: { month: string; total: number; orders: number }[];
  bestSellers: { name: string; units: number; total: number }[];
  recent: {
    id: string;
    orderNumber: string;
    customer: string;
    amount: number;
    method: string;
    status: string;
    at: string;
  }[];
}
const monthName = (m: string, long = false) =>
  new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-IN', {
    month: long ? 'long' : 'short',
    ...(long && { year: 'numeric' }),
  });

/** One series, one colour, bars from zero. Hover or focus a month for its figures; a table holds the same data for screen readers. */
function MonthlyChart({ data }: { data: Data['monthly'] }) {
  const [on, setOn] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.total), 1);
  const shown = on ?? data.length - 1;
  return (
    <div>
      <p className="mb-3" aria-hidden>
        <strong className="text-lg tabular-nums">{inr(data[shown]!.total)}</strong>{' '}
        <span className="text-ink-soft">
          in {monthName(data[shown]!.month, true)}, {data[shown]!.orders}{' '}
          {data[shown]!.orders === 1 ? 'order' : 'orders'}
        </span>
      </p>
      <div
        className="flex h-48 items-end gap-1.5 border-b border-[#8794a0]"
        aria-hidden
        onMouseLeave={() => setOn(null)}
      >
        {data.map((d, i) => (
          <div key={d.month} className="flex h-full flex-1 items-end" onMouseEnter={() => setOn(i)}>
            <div
              className={`w-full rounded-t ${i === shown ? 'bg-denim' : 'bg-[#8fa9c2]'}`}
              style={{ height: d.total ? `${Math.max(1.5, (d.total / max) * 100)}%` : 0 }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-center text-xs text-ink-soft" aria-hidden>
        {data.map((d, i) => (
          <span key={d.month} className={`flex-1 ${i % 2 ? '' : 'max-sm:invisible'}`}>
            {monthName(d.month)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Monthly sales</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.month}>
              <th scope="row">{monthName(d.month, true)}</th>
              <td>{inr(d.total)}</td>
              <td>{d.orders} orders</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Dashboard() {
  const { data: d, error, reload } = useData<Data>('/admin/dashboard');
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!d) return <Loading rows={6} />;
  const todo = [
    ['Orders to fulfil', d.pendingOrders, '/admin/orders'],
    ['Refund and return requests', d.refundRequests, '/admin/returns'],
    ['Low-stock items', d.lowStock.length, '/admin/inventory'],
    ['Open messages', d.openMessages, '/admin/messages'],
  ] as const;
  const facts = [
    ['Total orders', d.totalOrders],
    ['Awaiting payment', d.awaitingPayment],
    ['Shipped', d.shippedOrders],
    ['Delivered', d.deliveredOrders],
    ['Cancelled', d.cancelledOrders],
    ['Customers', d.totalCustomers],
    ['Products', d.totalProducts],
  ] as const;
  return (
    <>
      <Title
        actions={
          <button className="btn btn-outline btn-sm" onClick={reload}>
            Refresh
          </button>
        }
      >
        Dashboard
      </Title>
      <div className="grid gap-5 xl:grid-cols-[1fr_1.6fr]">
        <div className="cloth rounded-[14px] p-6 text-white">
          <dl className="space-y-5">
            <div>
              <dt>Total sales</dt>
              <dd className="font-display text-4xl font-bold tabular-nums">{inr(d.totalSales)}</dd>
              <p className="text-sm text-cream/90">Value of all orders placed and not cancelled</p>
            </div>
            <div className="border-t border-dashed border-thread pt-5">
              <dt>Total revenue</dt>
              <dd className="font-display text-4xl font-bold tabular-nums">{inr(d.totalRevenue)}</dd>
              <p className="text-sm text-cream/90">Money received, less refunds</p>
            </div>
          </dl>
        </div>
        <Panel title="Monthly sales">
          <MonthlyChart data={d.monthly} />
        </Panel>
      </div>
      <ul className="my-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {todo.map(([text, n, href]) => (
          <li key={text}>
            <Link
              href={href}
              className={`card flex h-full flex-col justify-between gap-1 p-4 hover:border-denim ${n ? 'border-l-4 border-l-thread' : ''}`}
            >
              <span className="text-[.9375rem]">{text}</span>
              <span className="font-display text-3xl font-bold tabular-nums">{n}</span>
            </Link>
          </li>
        ))}
      </ul>
      <dl className="card mb-5 flex flex-wrap gap-x-8 gap-y-3 px-5 py-4">
        {facts.map(([text, n]) => (
          <div key={text} className="flex items-baseline gap-2">
            <dt className="text-ink-soft">{text}</dt>
            <dd className="font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Best sellers">
          <Table
            rowKey={(r) => r.name}
            rows={d.bestSellers}
            empty="No sales yet."
            columns={[
              { head: 'Product', cell: (r) => r.name },
              { head: 'Units', cell: (r) => r.units, right: true },
              { head: 'Sales', cell: (r) => inr(r.total), right: true },
            ]}
          />
        </Panel>
        <Panel
          title="Low stock"
          actions={
            <Link href="/admin/inventory" className="link text-sm">
              Manage stock
            </Link>
          }
        >
          <Table
            rowKey={(r) => r.sku}
            rows={d.lowStock.slice(0, 6)}
            empty="Everything is well stocked."
            columns={[
              {
                head: 'Item',
                cell: (r) => (
                  <>
                    {r.name}
                    <br />
                    <span className="text-ink-soft">
                      {r.colour}, {r.size}
                    </span>
                  </>
                ),
              },
              { head: 'SKU', cell: (r) => r.sku },
              {
                head: 'Left',
                cell: (r) => <strong className={r.quantity === 0 ? 'text-danger' : ''}>{r.quantity}</strong>,
                right: true,
              },
            ]}
          />
        </Panel>
        <Panel title="Recent transactions" className="xl:col-span-2">
          <Table
            rowKey={(r) => r.id}
            rows={d.recent}
            empty="No transactions yet."
            columns={[
              { head: 'Order', cell: (r) => <strong>{r.orderNumber}</strong> },
              { head: 'Customer', cell: (r) => r.customer },
              { head: 'Method', cell: (r) => label(r.method) },
              { head: 'Status', cell: (r) => <Status value={r.status} /> },
              { head: 'Date', cell: (r) => date(r.at, true) },
              { head: 'Amount', cell: (r) => inr(r.amount), right: true },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
