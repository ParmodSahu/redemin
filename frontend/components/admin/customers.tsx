'use client';
import Link from 'next/link';
import { api } from '@/lib/api';
import { date, inr } from '@/lib/format';
import type { Address } from '@/lib/types';
import { useData } from '../providers';
import { Badge, Loading, Notice, Status } from '../ui';
import { Action, List, Panel, Table, Title } from './kit';

interface Row {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  verified: boolean;
  createdAt: string;
  orders: number;
}
export const Customers = () => (
  <>
    <Title>Customers</Title>
    <List<Row>
      path="/admin/customers"
      search="Name, email or phone"
      empty="No customers match."
      columns={[
        {
          head: 'Name',
          cell: (c) => (
            <Link className="font-semibold text-denim underline" href={`/admin/customers/${c.id}`}>
              {c.fullName}
            </Link>
          ),
        },
        {
          head: 'Contact',
          cell: (c) => (
            <>
              {c.email}
              <br />
              <span className="text-ink-soft">{c.phone}</span>
            </>
          ),
        },
        { head: 'Joined', cell: (c) => date(c.createdAt) },
        {
          head: 'Account',
          cell: (c) =>
            !c.isActive ? (
              <Badge tone="red">Deactivated</Badge>
            ) : c.verified ? (
              <Badge tone="green">Active</Badge>
            ) : (
              <Badge tone="amber">Email not confirmed</Badge>
            ),
        },
        { head: 'Orders', cell: (c) => c.orders, right: true },
      ]}
    />
  </>
);

interface Full {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  addresses: Address[];
  orders: { id: string; orderNumber: string; createdAt: string; status: string; total: number }[];
  messages: { id: string; type: string; subject: string | null; message: string; status: string; createdAt: string }[];
}
export function Customer({ id }: { id?: string }) {
  const { data: c, error, reload } = useData<Full>(`/admin/customers/${id}`);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!c) return <Loading />;
  return (
    <>
      <Link href="/admin/customers" className="link text-sm">
        All customers
      </Link>
      <Title
        actions={
          <Action
            className={`btn btn-sm ${c.isActive ? 'btn-danger' : 'btn-primary'}`}
            confirm={c.isActive ? 'They will be signed out at once and will not be able to log in.' : undefined}
            run={async () => {
              await api.patch(`/admin/customers/${c.id}`, { isActive: !c.isActive });
              await reload();
            }}
            done={c.isActive ? 'Account deactivated.' : 'Account activated.'}
          >
            {c.isActive ? 'Deactivate account' : 'Activate account'}
          </Action>
        }
      >
        {c.fullName}
      </Title>
      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Panel title="Orders">
            <Table
              rowKey={(o) => o.id}
              rows={c.orders}
              empty="No orders yet."
              columns={[
                {
                  head: 'Order',
                  cell: (o) => (
                    <Link className="font-semibold text-denim underline" href={`/admin/orders/${o.id}`}>
                      {o.orderNumber}
                    </Link>
                  ),
                },
                { head: 'Date', cell: (o) => date(o.createdAt) },
                { head: 'Status', cell: (o) => <Status value={o.status} /> },
                { head: 'Total', cell: (o) => inr(o.total), right: true },
              ]}
            />
          </Panel>
          <Panel title="Messages">
            <Table
              rowKey={(m) => m.id}
              rows={c.messages}
              empty="No messages."
              columns={[
                { head: 'Date', cell: (m) => date(m.createdAt) },
                {
                  head: 'Message',
                  cell: (m) => (
                    <>
                      {m.subject && <strong className="block">{m.subject}</strong>}
                      {m.message}
                    </>
                  ),
                },
                { head: 'Status', cell: (m) => <Status value={m.status} /> },
              ]}
            />
          </Panel>
        </div>
        <Panel title="Contact">
          <p>
            {c.email}
            <br />
            {c.phone}
            <br />
            <span className="text-ink-soft">Joined {date(c.createdAt)}</span>
          </p>
          {c.addresses.map((a) => (
            <p key={a.id} className="mt-4 border-t border-line pt-4">
              {a.house}, {a.street}
              <br />
              {a.city}, {a.state} {a.pincode}
            </p>
          ))}
        </Panel>
      </div>
    </>
  );
}
