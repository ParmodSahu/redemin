'use client';
import { useState } from 'react';
import { api, download } from '@/lib/api';
import { date, inr, label } from '@/lib/format';
import { useApp, useData, useForm } from '../providers';
import { Badge, Dialog, Field, Loading, Notice, Stars, Status } from '../ui';
import { Action, Check, List, Money, orNull, Panel, Table, Title } from './kit';

interface Coupon {
  id: string;
  code: string;
  description: string | null;
  type: 'PERCENT' | 'FIXED';
  value: number;
  maxDiscount: number | null;
  minOrderValue: number;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
}
const local = (d?: string | null) =>
  d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
export function Coupons() {
  const { data, reload, error } = useData<Coupon[]>('/admin/coupons');
  const { toast } = useApp();
  const form = useForm();
  const [e, setE] = useState<Partial<Coupon> | null>(null);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  const set = (c: Partial<Coupon>) => setE((p) => ({ ...p, ...c }));
  const save = async () => {
    const { id, usedCount, ...b } = e as Coupon;
    void usedCount;
    const body = {
      code: b.code ?? '',
      description: b.description,
      type: b.type,
      value: b.value,
      maxDiscount: b.maxDiscount,
      minOrderValue: b.minOrderValue,
      usageLimit: b.usageLimit,
      perUserLimit: b.perUserLimit,
      isActive: b.isActive,
      startsAt: orNull(b.startsAt),
      expiresAt: orNull(b.expiresAt),
    };
    const r = await form.run(() => (id ? api.put(`/admin/coupons/${id}`, body) : api.post('/admin/coupons', body)));
    if (r) {
      setE(null);
      toast('Coupon saved.');
      await reload();
    }
  };
  const state = (c: Coupon) =>
    !c.isActive ? (
      <Badge tone="red">Off</Badge>
    ) : c.expiresAt && new Date(c.expiresAt) < new Date() ? (
      <Badge tone="red">Expired</Badge>
    ) : c.startsAt && new Date(c.startsAt) > new Date() ? (
      <Badge tone="amber">Scheduled</Badge>
    ) : (
      <Badge tone="green">On</Badge>
    );
  return (
    <>
      <Title
        actions={
          <button
            className="btn btn-primary btn-sm"
            onClick={() => {
              form.setFields({});
              form.setError('');
              setE({
                type: 'PERCENT',
                value: 10,
                minOrderValue: 0,
                maxDiscount: null,
                usageLimit: null,
                perUserLimit: 1,
                isActive: true,
              });
            }}
          >
            Create coupon
          </button>
        }
      >
        Coupons
      </Title>
      <Panel>
        <Table
          rowKey={(c) => c.id}
          rows={data}
          empty="No coupons yet."
          columns={[
            {
              head: 'Code',
              cell: (c) => (
                <>
                  <strong>{c.code}</strong>
                  <br />
                  <span className="text-ink-soft">{c.description}</span>
                </>
              ),
            },
            {
              head: 'Discount',
              cell: (c) =>
                c.type === 'PERCENT'
                  ? `${c.value}%${c.maxDiscount ? `, up to ${inr(c.maxDiscount)}` : ''}`
                  : inr(c.value),
            },
            { head: 'Minimum order', cell: (c) => (c.minOrderValue ? inr(c.minOrderValue) : 'None') },
            { head: 'Used', cell: (c) => `${c.usedCount}${c.usageLimit ? ` of ${c.usageLimit}` : ''}`, right: true },
            { head: 'Expires', cell: (c) => (c.expiresAt ? date(c.expiresAt) : 'Never') },
            { head: 'Status', cell: state },
            {
              head: 'Actions',
              cell: (c) => (
                <div className="flex gap-2">
                  <button className="btn btn-outline btn-sm" onClick={() => setE(c)}>
                    Edit
                  </button>
                  <Action
                    className="btn btn-danger btn-sm"
                    confirm={`Delete ${c.code}?`}
                    run={async () => {
                      await api.del(`/admin/coupons/${c.id}`);
                      await reload();
                    }}
                    done="Coupon deleted."
                  >
                    Delete
                  </Action>
                </div>
              ),
            },
          ]}
        />
      </Panel>
      <Dialog open={Boolean(e)} onClose={() => setE(null)} title={e?.id ? `Edit ${e.code}` : 'Create coupon'}>
        {e && (
          <form
            noValidate
            className="space-y-4"
            onSubmit={(x) => {
              x.preventDefault();
              void save();
            }}
          >
            {form.error && <Notice tone="error">{form.error}</Notice>}
            <Field
              label="Code"
              required
              value={e.code ?? ''}
              onChange={(x) => set({ code: x.target.value.toUpperCase() })}
              error={form.fields.code}
            />
            <Field
              label="Description"
              value={e.description ?? ''}
              onChange={(x) => set({ description: x.target.value })}
              hint="Customers see this."
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Type">
                {(a) => (
                  <select
                    {...a}
                    className="field"
                    value={e.type}
                    onChange={(x) =>
                      set({ type: x.target.value as 'PERCENT', value: x.target.value === 'PERCENT' ? 10 : 10000 })
                    }
                  >
                    <option value="PERCENT">Percentage</option>
                    <option value="FIXED">Fixed amount</option>
                  </select>
                )}
              </Field>
              {e.type === 'PERCENT' ? (
                <Field
                  label="Percent off"
                  type="number"
                  required
                  min={1}
                  max={100}
                  value={e.value}
                  onChange={(x) => set({ value: Number(x.target.value) })}
                  error={form.fields.value}
                />
              ) : (
                <Money
                  label="Amount off"
                  value={e.value ?? 0}
                  onChange={(v) => set({ value: v ?? 0 })}
                  error={form.fields.value}
                />
              )}
              {e.type === 'PERCENT' && (
                <Money
                  label="Largest discount"
                  optional
                  value={e.maxDiscount ?? null}
                  onChange={(v) => set({ maxDiscount: v })}
                  hint="Empty means no limit"
                />
              )}
              <Money
                label="Minimum order value"
                value={e.minOrderValue ?? 0}
                onChange={(v) => set({ minOrderValue: v ?? 0 })}
              />
              <Field
                label="Total uses"
                type="number"
                min={1}
                value={e.usageLimit ?? ''}
                onChange={(x) => set({ usageLimit: x.target.value ? Number(x.target.value) : null })}
                hint="Empty means no limit"
              />
              <Field
                label="Uses per customer"
                type="number"
                min={1}
                value={e.perUserLimit ?? ''}
                onChange={(x) => set({ perUserLimit: x.target.value ? Number(x.target.value) : null })}
                hint="Empty means no limit"
              />
              <Field
                label="Starts"
                type="datetime-local"
                value={local(e.startsAt)}
                onChange={(x) => set({ startsAt: x.target.value ? new Date(x.target.value).toISOString() : null })}
              />
              <Field
                label="Expires"
                type="datetime-local"
                value={local(e.expiresAt)}
                onChange={(x) => set({ expiresAt: x.target.value ? new Date(x.target.value).toISOString() : null })}
              />
            </div>
            <Check
              label="Customers can use this coupon"
              checked={e.isActive}
              onChange={(x) => set({ isActive: x.target.checked })}
            />
            <button className="btn btn-primary" disabled={form.busy}>
              Save coupon
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}
export function Subscribers() {
  const [key, setKey] = useState(0);
  const { toast } = useApp();
  return (
    <>
      <Title
        actions={
          <button
            className="btn btn-outline btn-sm"
            onClick={() =>
              download('/admin/subscribers?format=csv', 'newsletter-subscribers.csv').catch((e) =>
                toast(e.message, 'error'),
              )
            }
          >
            Export CSV
          </button>
        }
      >
        Newsletter subscribers
      </Title>
      <List<{ id: string; email: string; createdAt: string }>
        path="/admin/subscribers"
        refreshKey={key}
        search="Search by email"
        empty="No subscribers yet."
        columns={[
          { head: 'Email', cell: (s) => s.email },
          { head: 'Joined', cell: (s) => date(s.createdAt) },
          {
            head: 'Actions',
            cell: (s) => (
              <Action
                className="btn btn-danger btn-sm"
                confirm={`Remove ${s.email}?`}
                run={async () => {
                  await api.del(`/admin/subscribers/${s.id}`);
                  setKey((k) => k + 1);
                }}
                done="Subscriber removed."
              >
                Remove
              </Action>
            ),
          },
        ]}
      />
    </>
  );
}
interface Msg {
  id: string;
  type: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  details: Record<string, string> | null;
  status: string;
  adminNote: string | null;
  createdAt: string;
}
export function Messages() {
  const [key, setKey] = useState(0);
  const [m, setM] = useState<Msg | null>(null);
  const { toast } = useApp();
  const form = useForm();
  return (
    <>
      <Title>Messages and complaints</Title>
      <List<Msg>
        path="/admin/messages"
        refreshKey={key}
        search="Search messages"
        filters={[
          ['', 'Everything'],
          ['OPEN', 'Open'],
          ['IN_PROGRESS', 'In progress'],
          ['RESOLVED', 'Resolved'],
          ['COMPLAINT', 'Complaints'],
          ['DENIM_DONATION', 'Denim donations'],
          ['CUSTOM_BAG', 'Custom bags'],
        ]}
        empty="No messages."
        columns={[
          {
            head: 'From',
            cell: (x) => (
              <>
                <strong>{x.name}</strong>
                <br />
                <span className="text-ink-soft">{x.email}</span>
              </>
            ),
          },
          { head: 'Type', cell: (x) => <Badge tone={x.type === 'COMPLAINT' ? 'red' : 'blue'}>{label(x.type)}</Badge> },
          {
            head: 'Message',
            cell: (x) => (
              <span className="line-clamp-2 max-w-md">
                {x.subject ? `${x.subject}: ` : ''}
                {x.message}
              </span>
            ),
          },
          { head: 'Date', cell: (x) => <span className="whitespace-nowrap">{date(x.createdAt)}</span> },
          { head: 'Status', cell: (x) => <Status value={x.status} /> },
          {
            head: 'Actions',
            cell: (x) => (
              <button className="btn btn-outline btn-sm" onClick={() => setM(x)}>
                Open
              </button>
            ),
          },
        ]}
      />
      <Dialog open={Boolean(m)} onClose={() => setM(null)} title={m ? `${label(m.type)} from ${m.name}` : ''}>
        {m && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              const r = await form.run(() => api.patch(`/admin/messages/${m.id}`, f));
              if (r) {
                setM(null);
                setKey((k) => k + 1);
                toast('Saved.');
              }
            }}
          >
            <p className="text-sm text-ink-soft">
              {date(m.createdAt, true)}
              {m.phone && `, ${m.phone}`}
            </p>
            {m.subject && <p className="font-semibold">{m.subject}</p>}
            <p className="whitespace-pre-line">{m.message}</p>
            {m.details && (
              <dl className="rounded-lg bg-linen p-3">
                {Object.entries(m.details).map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="font-semibold">{k}:</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <a
              className="btn btn-outline btn-sm"
              href={`mailto:${m.email}?subject=${encodeURIComponent(m.subject ? `Re: ${m.subject}` : 'Your message to us')}`}
            >
              Reply by email
            </a>
            <Field label="Status">
              {(a) => (
                <select {...a} name="status" className="field" defaultValue={m.status}>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="RESOLVED">Resolved</option>
                </select>
              )}
            </Field>
            <Field label="Private note">
              {(a) => <textarea {...a} name="adminNote" className="field" defaultValue={m.adminNote ?? ''} />}
            </Field>
            <button className="btn btn-primary" disabled={form.busy}>
              Save
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}
interface Rev {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  status: string;
  createdAt: string;
  product: { name: string };
  user: { fullName: string };
}
export function Reviews() {
  const [key, setKey] = useState(0);
  const set = (id: string, status: string) => async () => {
    await api.patch(`/admin/reviews/${id}`, { status });
    setKey((k) => k + 1);
  };
  return (
    <>
      <Title>Reviews</Title>
      <p className="mb-4 max-w-2xl text-ink-soft">
        Every review is from a customer whose order was delivered. Reject only reviews that are abusive, private or off
        topic, not ones that are critical.
      </p>
      <List<Rev>
        path="/admin/reviews"
        refreshKey={key}
        filters={[
          ['', 'All reviews'],
          ['PENDING', 'Waiting'],
          ['APPROVED', 'Approved'],
          ['REJECTED', 'Rejected'],
        ]}
        empty="No reviews yet."
        columns={[
          {
            head: 'Review',
            cell: (r) => (
              <div className="max-w-lg">
                <Stars value={r.rating} />
                <strong className="block">{r.title}</strong>
                {r.body}
              </div>
            ),
          },
          {
            head: 'Product',
            cell: (r) => (
              <>
                {r.product.name}
                <br />
                <span className="text-ink-soft">{r.user.fullName}</span>
              </>
            ),
          },
          { head: 'Status', cell: (r) => <Status value={r.status} /> },
          {
            head: 'Actions',
            cell: (r) => (
              <div className="flex gap-2">
                {r.status !== 'APPROVED' && (
                  <Action run={set(r.id, 'APPROVED')} done="Review approved.">
                    Approve
                  </Action>
                )}
                {r.status !== 'REJECTED' && (
                  <Action className="btn btn-danger btn-sm" run={set(r.id, 'REJECTED')} done="Review rejected.">
                    Reject
                  </Action>
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}
