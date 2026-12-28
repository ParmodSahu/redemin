'use client';
import { useState } from 'react';
import { api, download } from '@/lib/api';
import { date, inr, label } from '@/lib/format';
import { ChangePassword } from '../account-view';
import { useApp, useData, useForm } from '../providers';
import { Badge, Field, Loading, Notice } from '../ui';
import { List, Panel, Title } from './kit';

const KINDS = [
  ['sales', 'Sales'],
  ['revenue', 'Revenue'],
  ['inventory', 'Inventory'],
  ['customers', 'Customers'],
  ['payments', 'Payments'],
  ['tax', 'Tax'],
] as const;
const day = (offset = 0) => new Date(Date.now() + 5.5 * 3600_000 + offset * 86400_000).toISOString().slice(0, 10);
export function Reports() {
  const { toast } = useApp();
  const [kind, setKind] = useState('sales');
  const [group, setGroup] = useState('day');
  const [from, setFrom] = useState(day(-29));
  const [to, setTo] = useState(day());
  const url = `/admin/reports/${kind}?${new URLSearchParams({ from, to, group })}`;
  const { data, error } = useData<{ columns: string[]; rows: (string | number | null)[][]; money: number[] }>(
    from && to ? url : null,
  );
  const cell = (v: string | number | null, i: number) =>
    v === null
      ? ''
      : data!.money.includes(i)
        ? inr(Number(v))
        : typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v)
          ? date(v)
          : typeof v === 'string' && /^[A-Z_]+$/.test(v) && v.length > 2
            ? label(v)
            : v;
  const numeric = (i: number) => data!.rows.some((r) => typeof r[i] === 'number');
  return (
    <>
      <Title
        actions={
          <button
            className="btn btn-primary btn-sm"
            onClick={() => download(`${url}&format=csv`, `${kind}.csv`).catch((e) => toast(e.message, 'error'))}
          >
            Export CSV
          </button>
        }
      >
        Reports
      </Title>
      <div className="card mb-5 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Report">
          {(a) => (
            <select {...a} className="field field-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map(([k, t]) => (
                <option key={k} value={k}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </Field>
        {['sales', 'revenue'].includes(kind) && (
          <Field label="Group by">
            {(a) => (
              <select {...a} className="field field-sm" value={group} onChange={(e) => setGroup(e.target.value)}>
                <option value="day">Day</option>
                <option value="week">Week</option>
                <option value="month">Month</option>
              </select>
            )}
          </Field>
        )}
        {kind !== 'inventory' && (
          <>
            <Field
              label="From"
              type="date"
              required
              className="field-sm"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
            <Field
              label="To"
              type="date"
              required
              className="field-sm"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </>
        )}
      </div>
      {error ? (
        <Notice tone="error">{error.message}</Notice>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="card overflow-x-auto p-4">
          {data.rows.length ? (
            <table className="table">
              <thead>
                <tr>
                  {data.columns.map((c, i) => (
                    <th key={c} scope="col" className={numeric(i) ? 'text-right' : ''}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, n) => (
                  <tr key={n}>
                    {r.map((v, i) => (
                      <td key={i} className={numeric(i) ? 'text-right tabular-nums' : ''}>
                        {cell(v, i)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-8 text-center text-ink-soft">Nothing in this period.</p>
          )}
        </div>
      )}
    </>
  );
}
export const Audit = () => (
  <>
    <Title>Activity log</Title>
    <List<{
      id: string;
      action: string;
      entity: string;
      entityId: string | null;
      details: object | null;
      ip: string | null;
      createdAt: string;
      user: { email: string } | null;
    }>
      path="/admin/audit-logs"
      search="Search by action or email"
      empty="No activity yet."
      columns={[
        { head: 'When', cell: (a) => <span className="whitespace-nowrap">{date(a.createdAt, true)}</span> },
        { head: 'Who', cell: (a) => a.user?.email ?? 'System' },
        { head: 'Action', cell: (a) => a.action.replaceAll(/[._]/g, ' ') },
        {
          head: 'Details',
          cell: (a) => (
            <span className="break-all text-ink-soft">
              {a.details
                ? Object.entries(a.details)
                    .filter(([, v]) => v !== null && v !== undefined)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(', ')
                : ''}
            </span>
          ),
        },
      ]}
    />
  </>
);
export function Security() {
  const { user, setUser, toast } = useApp();
  const form = useForm();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  if (!user) return null;
  const confirm = (enable: boolean) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = new FormData(e.currentTarget).get('code');
    if (await form.run(() => api.post(`/auth/two-factor/${enable ? 'enable' : 'disable'}`, { code }))) {
      setUser({ ...user, twoFactor: enable });
      setSetup(null);
      toast(enable ? 'Two-factor authentication is on.' : 'Two-factor authentication is off.');
    }
  };
  const code = (
    <Field
      label="6-digit code"
      name="code"
      required
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      error={form.fields.code}
    />
  );
  return (
    <>
      <Title>Security</Title>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel
          title={
            <span className="flex items-center gap-3">
              Two-factor authentication{' '}
              <Badge tone={user.twoFactor ? 'green' : 'amber'}>{user.twoFactor ? 'On' : 'Off'}</Badge>
            </span>
          }
        >
          {form.error && (
            <div className="mb-4">
              <Notice tone="error">{form.error}</Notice>
            </div>
          )}
          {user.twoFactor ? (
            <form className="space-y-4" onSubmit={confirm(false)}>
              <p>Your account asks for a code from your authenticator app at every sign-in.</p>
              {code}
              <button className="btn btn-danger" disabled={form.busy}>
                Turn off
              </button>
            </form>
          ) : setup ? (
            <form className="space-y-4" onSubmit={confirm(true)}>
              <p>Scan this with an authenticator app, then enter the code it shows.</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={setup.qr}
                alt="QR code for your authenticator app"
                width={220}
                height={220}
                className="rounded-lg border border-line"
              />
              <p className="text-sm">
                Cannot scan it? Type this key instead: <code className="font-semibold break-all">{setup.secret}</code>
              </p>
              {code}
              <button className="btn btn-primary" disabled={form.busy}>
                Turn on
              </button>
            </form>
          ) : (
            <>
              <p className="mb-4">
                Add a second step to your sign-in, so a stolen password is not enough to open the admin panel.
              </p>
              <button
                className="btn btn-primary"
                disabled={form.busy}
                onClick={async () => {
                  const r = await form.run(() => api.post('/auth/two-factor/begin'));
                  if (r) setSetup(r);
                }}
              >
                Set up
              </button>
            </>
          )}
        </Panel>
        <ChangePassword user={user} />
      </div>
    </>
  );
}
