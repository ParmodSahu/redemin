'use client';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { inr } from '@/lib/format';
import { useApp, useData, useForm } from '../providers';
import { Badge, Dialog, Field, Loading, Notice } from '../ui';
import { Action, Check, ImageUpload, Money, Panel, Table, Title } from './kit';

type Json = string | number | boolean | Json[] | { [k: string]: Json };
const NAMES: Record<string, string> = {
  gstin: 'GSTIN',
  hsnCode: 'HSN code',
  logoUrl: 'Logo',
  freeAbovePaise: 'Free shipping above',
  flatFeePaise: 'Shipping charge',
  codEnabled: 'Offer cash on delivery',
  codFeePaise: 'Cash on delivery fee',
  codMaxOrderPaise: 'Largest cash on delivery order',
  onlineEnabled: 'Offer online payment',
  reservationMinutes: 'Minutes to hold stock while waiting for payment',
  ratePercent: 'Tax rate (percent)',
  pricesIncludeTax: 'Product prices already include tax',
  minDays: 'Fastest delivery (days)',
  maxDays: 'Slowest delivery (days)',
  deliverEverywhere: 'Deliver to every PIN code unless a rule below says no',
  returnWindowDays: 'Days a customer has to request a return',
  verified: 'We hold records that prove this figure',
  source: 'Where the figure comes from',
  why: 'Reasons',
  stats: 'Impact figures',
  items: 'Entries',
  legalName: 'Registered business name',
  state: 'State of registration (decides CGST and SGST or IGST)',
};
const nice = (k: string) =>
  NAMES[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replace(/(?!^)([A-Z])/g, (c) => ` ${c.toLowerCase()}`);
const LONG = /text|intro|description|answer|privacy|terms|shipping|returns|packaging|address/i;
const HINTS: Record<string, string> = {
  stats: 'Only figures marked as proven, with a source, appear on the website.',
  freeAbovePaise: 'Use 0 to always charge for shipping.',
  codMaxOrderPaise: 'Use 0 for no limit.',
  gstin: 'Printed on invoices.',
};
// New list entries start as an empty copy of this shape.
const SHAPES: Record<string, Json> = {
  gallery: { image: '', alt: '', link: '' },
  stats: { value: '', label: '', source: '', verified: false },
  items: { question: '', answer: '' },
};

/** Draws a form for any settings object, so a new setting needs no new admin code. */
function Editor({
  name,
  value,
  onChange,
  path,
  errors,
}: {
  name: string;
  value: Json;
  onChange: (v: Json) => void;
  path: string;
  errors: Record<string, string>;
}) {
  const error = errors[path];
  const label = nice(name);
  if (typeof value === 'boolean')
    return <Check label={label} checked={value} onChange={(e) => onChange(e.target.checked)} />;
  if (typeof value === 'number')
    return name.endsWith('Paise') ? (
      <Money label={label} value={value} onChange={(v) => onChange(v ?? 0)} error={error} hint={HINTS[name]} />
    ) : (
      <Field
        label={label}
        type="number"
        required
        step="any"
        min={0}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        error={error}
      />
    );
  if (typeof value === 'string') {
    if (/image|logourl/i.test(name))
      return (
        <div>
          <p className="mb-1.5 text-[.9375rem] font-semibold">{label}</p>
          <div className="flex flex-wrap items-center gap-3">
            {value && (
              <Image src={value} alt="" width={96} height={96} className="size-24 rounded-lg bg-linen object-contain" />
            )}
            <ImageUpload onDone={([x]) => onChange(x!.url)} />
            {value && (
              <button type="button" className="link" onClick={() => onChange('')}>
                Remove
              </button>
            )}
          </div>
          {error && <p className="mt-1 text-sm font-medium text-danger">{error}</p>}
        </div>
      );
    if (LONG.test(name))
      return (
        <Field label={label} error={error} hint={HINTS[name]}>
          {(a) => (
            <textarea
              {...a}
              className={`field ${path.length < 9 && value.length > 200 ? 'min-h-72' : ''}`}
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
        </Field>
      );
    return (
      <Field
        label={label}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        error={error}
        hint={HINTS[name]}
      />
    );
  }
  if (Array.isArray(value))
    return (
      <fieldset className="rounded-lg border border-line p-4">
        <legend className="px-1.5 font-semibold">{label}</legend>
        {HINTS[name] && <p className="mb-3 text-sm text-ink-soft">{HINTS[name]}</p>}
        <ol className="space-y-4">
          {value.map((v, i) => (
            <li key={i} className="space-y-3 border-b border-line pb-4">
              <Editor
                name=""
                value={v}
                path={`${path}.${i}`}
                errors={errors}
                onChange={(n) => onChange(value.map((x, k) => (k === i ? n : x)))}
              />
              <div className="flex gap-4">
                {i > 0 && (
                  <button
                    type="button"
                    className="link text-sm"
                    onClick={() => {
                      const c = [...value];
                      [c[i - 1], c[i]] = [c[i]!, c[i - 1]!];
                      onChange(c);
                    }}
                  >
                    Move up
                  </button>
                )}
                <button
                  type="button"
                  className="link text-sm"
                  onClick={() => onChange(value.filter((_, k) => k !== i))}
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn btn-outline btn-sm mt-4"
          onClick={() => onChange([...value, structuredClone(SHAPES[name] ?? { title: '', text: '' })])}
        >
          Add entry
        </button>
      </fieldset>
    );
  return (
    <div className="space-y-4">
      {Object.entries(value).map(([k, v]) => (
        <Editor
          key={k}
          name={k}
          value={v}
          path={path ? `${path}.${k}` : k}
          errors={errors}
          onChange={(n) => onChange({ ...value, [k]: n })}
        />
      ))}
    </div>
  );
}
function SettingForm({ k, title, value }: { k: string; title: string; value: Json }) {
  const { toast } = useApp();
  const form = useForm();
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <Panel title={title}>
      <form
        noValidate
        className="max-w-2xl space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await form.run(() => api.put(`/admin/settings/${k}`, v)))
            toast('Saved. The website updates within a few seconds.');
        }}
      >
        {form.error && <Notice tone="error">{form.error}</Notice>}
        <Editor name="" value={v} onChange={setV} path="" errors={form.fields} />
        <button className="btn btn-primary" disabled={form.busy}>
          Save {title.toLowerCase()}
        </button>
      </form>
    </Panel>
  );
}
interface All {
  settings: Record<string, Json>;
  integrations: Record<string, boolean | string>;
}
const CONTENT = [
  ['brand', 'Brand and contact'],
  ['home', 'Homepage'],
  ['banner', 'Promotional banner'],
  ['about', 'About us'],
  ['story', 'Our story'],
  ['sustainability', 'Sustainability'],
  ['faqs', 'FAQs'],
  ['policies', 'Policies'],
] as const;
export function Content() {
  const { data, error, reload } = useData<All>('/admin/settings');
  const [tab, setTab] = useState<string>('brand');
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  return (
    <>
      <Title>Website content</Title>
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Content sections">
        {CONTENT.map(([k, t]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              void reload();
            }}
            className={`min-h-10 rounded-lg px-3.5 whitespace-nowrap ${tab === k ? 'bg-denim font-semibold text-white' : 'bg-linen hover:bg-line'}`}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === 'policies' && (
        <div className="mb-5">
          <Notice tone="warn">
            Start a line with ## to make a heading. Have these policies checked by a professional before you launch.
          </Notice>
        </div>
      )}
      <SettingForm key={tab} k={tab} title={CONTENT.find(([k]) => k === tab)![1]} value={data.settings[tab]!} />
    </>
  );
}
interface Area {
  id: string;
  prefix: string;
  label: string | null;
  isActive: boolean;
  codAllowed: boolean;
  minDays: number | null;
  maxDays: number | null;
  surcharge: number;
}
function Areas() {
  const { data, reload } = useData<Area[]>('/admin/service-areas');
  const { toast } = useApp();
  const form = useForm();
  const [e, setE] = useState<Partial<Area> | null>(null);
  const [extra, setExtra] = useState<number | null>(0);
  const open = (a: Partial<Area>) => {
    setExtra(a.surcharge ?? 0);
    form.setError('');
    setE(a);
  };
  return (
    <Panel
      title="PIN code rules"
      actions={
        <button className="btn btn-primary btn-sm" onClick={() => open({ isActive: true, codAllowed: true })}>
          Add rule
        </button>
      }
    >
      <p className="mb-3 max-w-2xl text-ink-soft">
        A rule covers every PIN code that starts with its digits: 56 covers Karnataka&apos;s 56xxxx, 560001 covers one
        post office. The longest match wins.
      </p>
      {data ? (
        <Table
          rowKey={(a) => a.id}
          rows={data}
          empty="No rules. The shipping settings above apply everywhere."
          columns={[
            {
              head: 'Starts with',
              cell: (a) => (
                <>
                  <strong>{a.prefix}</strong> {a.label}
                </>
              ),
            },
            {
              head: 'Delivery',
              cell: (a) => (
                <Badge tone={a.isActive ? 'green' : 'red'}>{a.isActive ? 'We deliver' : 'No delivery'}</Badge>
              ),
            },
            { head: 'Cash on delivery', cell: (a) => (a.isActive && a.codAllowed ? 'Yes' : 'No') },
            {
              head: 'Days',
              cell: (a) => (a.minDays !== null ? `${a.minDays} to ${a.maxDays ?? a.minDays}` : 'Default'),
            },
            { head: 'Extra charge', cell: (a) => inr(a.surcharge), right: true },
            {
              head: 'Actions',
              cell: (a) => (
                <div className="flex gap-2">
                  <button className="btn btn-outline btn-sm" onClick={() => open(a)}>
                    Edit
                  </button>
                  <Action
                    className="btn btn-danger btn-sm"
                    confirm={`Delete the rule for ${a.prefix}?`}
                    run={async () => {
                      await api.del(`/admin/service-areas/${a.id}`);
                      await reload();
                    }}
                    done="Rule deleted."
                  >
                    Delete
                  </Action>
                </div>
              ),
            },
          ]}
        />
      ) : (
        <Loading rows={2} />
      )}
      <Dialog open={Boolean(e)} onClose={() => setE(null)} title="PIN code rule">
        {e && (
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (x) => {
              x.preventDefault();
              const f = new FormData(x.currentTarget);
              const n = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
              const body = {
                prefix: f.get('prefix'),
                label: f.get('label'),
                isActive: f.get('isActive') === 'on',
                codAllowed: f.get('codAllowed') === 'on',
                minDays: n('minDays'),
                maxDays: n('maxDays'),
                surcharge: extra ?? 0,
              };
              const r = await form.run(() =>
                e.id ? api.put(`/admin/service-areas/${e.id}`, body) : api.post('/admin/service-areas', body),
              );
              if (r) {
                setE(null);
                toast('Rule saved.');
                await reload();
              }
            }}
          >
            {form.error && <Notice tone="error">{form.error}</Notice>}
            <Field
              label="PIN code starts with"
              name="prefix"
              required
              inputMode="numeric"
              maxLength={6}
              defaultValue={e.prefix}
              error={form.fields.prefix}
            />
            <Field label="Name" name="label" defaultValue={e.label ?? ''} />
            <Check label="We deliver here" name="isActive" defaultChecked={e.isActive} />
            <Check label="Cash on delivery allowed" name="codAllowed" defaultChecked={e.codAllowed} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Fastest (days)" name="minDays" type="number" min={0} defaultValue={e.minDays ?? ''} />
              <Field label="Slowest (days)" name="maxDays" type="number" min={0} defaultValue={e.maxDays ?? ''} />
            </div>
            <Money label="Extra shipping charge" value={extra} onChange={setExtra} />
            <button className="btn btn-primary" disabled={form.busy}>
              Save rule
            </button>
          </form>
        )}
      </Dialog>
    </Panel>
  );
}
export function StoreSettings() {
  const { data, error } = useData<All>('/admin/settings');
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  const i = data.integrations;
  const rows = [
    ['Razorpay payments', i.razorpay, i.razorpayLive ? 'Live mode: real money' : 'Test mode'],
    ['Razorpay webhook', i.razorpayWebhook, 'Connected'],
    ['Email (SMTP)', i.smtp, 'Connected'],
    ['Cloudinary images', i.cloudinary, 'Connected'],
    ['Google sign-in', i.google, 'Connected'],
    ['Shiprocket', i.shiprocket, 'Connected'],
  ] as const;
  return (
    <>
      <Title>Shipping, tax and payments</Title>
      <div className="space-y-5">
        <Panel title="Connected services">
          <p className="mb-4 max-w-2xl text-ink-soft">
            Keys are set as environment variables on the server. They are never shown here or sent to the browser.
          </p>
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
            {rows.map(([t, on, text]) => (
              <li key={t} className="flex items-center justify-between gap-3 border-b border-line py-2">
                <span>{t}</span>
                <Badge tone={on ? 'green' : 'amber'}>{on ? text : 'Not set up'}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
        <SettingForm k="payments" title="Payment settings" value={data.settings.payments!} />
        <SettingForm k="shipping" title="Shipping settings" value={data.settings.shipping!} />
        <Areas />
        <SettingForm k="tax" title="Tax settings" value={data.settings.tax!} />
      </div>
    </>
  );
}
