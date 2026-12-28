'use client';
import { Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { date, inr } from '@/lib/format';
import type { Address, Paged, User } from '@/lib/types';
import { AddressFields, readAddress } from './address-fields';
import { Password } from './auth-views';
import { OrderView } from './order-view';
import { useApp, useData, useForm } from './providers';
import { Dialog, Empty, Field, Loading, Notice, Pager, Stars, Status } from './ui';

const TABS = [
  ['', 'Orders'],
  ['profile', 'Profile'],
  ['addresses', 'Addresses'],
  ['reviews', 'Reviews'],
  ['password', 'Password'],
] as const;

export function AccountView() {
  const { user, signOut } = useApp();
  const router = useRouter();
  const section = (useParams<{ section?: string[] }>().section ?? []) as string[];
  const [tab = '', id] = section;
  const path = `/account${section.length ? `/${section.join('/')}` : ''}`;
  useEffect(() => {
    if (user === null) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [user, router, path]);
  if (!user)
    return (
      <div className="wrap py-10">
        <Loading />
      </div>
    );
  const on = tab === 'orders' ? '' : tab;
  return (
    <div className="wrap py-10">
      <h1 className={id ? 'sr-only' : 'mb-7 text-4xl'}>Hello, {user.fullName.split(' ')[0]}</h1>
      <div className="grid items-start gap-8 lg:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-1 lg:flex-col">
            {TABS.map(([t, text]) => (
              <li key={t}>
                <Link
                  href={`/account${t && `/${t}`}`}
                  aria-current={on === t ? 'page' : undefined}
                  className={`block rounded-lg px-4 py-2.5 whitespace-nowrap ${on === t ? 'bg-denim font-semibold text-white' : 'hover:bg-linen'}`}
                >
                  {text}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/wishlist" className="block rounded-lg px-4 py-2.5 hover:bg-linen">
                Wishlist
              </Link>
            </li>
            {user.role === 'ADMIN' && (
              <li>
                <Link href="/admin" className="block rounded-lg px-4 py-2.5 whitespace-nowrap hover:bg-linen">
                  Admin panel
                </Link>
              </li>
            )}
            <li>
              <button
                onClick={signOut}
                className="w-full rounded-lg px-4 py-2.5 text-left whitespace-nowrap hover:bg-linen"
              >
                Log out
              </button>
            </li>
          </ul>
        </nav>
        <div>
          {id && tab === 'orders' ? (
            <OrderView number={id} />
          ) : on === '' ? (
            <Orders />
          ) : on === 'profile' ? (
            <Profile user={user} />
          ) : on === 'addresses' ? (
            <Addresses />
          ) : on === 'reviews' ? (
            <Reviews />
          ) : on === 'password' ? (
            <ChangePassword user={user} />
          ) : (
            <Empty title="That page does not exist" />
          )}
        </div>
      </div>
    </div>
  );
}
function Orders() {
  const [page, setPage] = useState(1);
  const { data, error } = useData<
    Paged<{
      orderNumber: string;
      createdAt: string;
      status: string;
      total: number;
      items: { name: string; image: string | null; quantity: number }[];
    }>
  >(`/orders?page=${page}`);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  if (!data.total)
    return (
      <Empty
        title="No orders yet"
        text="Your orders and their delivery progress will appear here."
        action={
          <Link href="/shop" className="btn btn-primary">
            Shop bags
          </Link>
        }
      />
    );
  return (
    <section>
      <h2 className="mb-4 text-2xl">Your orders</h2>
      <ul className="space-y-4">
        {data.items.map((o) => (
          <li key={o.orderNumber}>
            <Link
              href={`/account/orders/${o.orderNumber}`}
              className="card flex flex-wrap items-center gap-4 p-4 hover:border-denim"
            >
              <div className="flex -space-x-5">
                {o.items.slice(0, 3).map((i, n) => (
                  <span key={n} className="relative size-16 overflow-hidden rounded-lg border-2 border-white bg-linen">
                    {i.image && <Image src={i.image} alt="" fill sizes="64px" className="object-cover" />}
                  </span>
                ))}
              </div>
              <div className="min-w-44 flex-1">
                <p className="font-semibold">{o.orderNumber}</p>
                <p className="text-sm text-ink-soft">
                  {date(o.createdAt)}. {o.items.map((i) => i.name).join(', ')}
                </p>
              </div>
              <Status value={o.status} />
              <p className="font-semibold tabular-nums">{inr(o.total)}</p>
            </Link>
          </li>
        ))}
      </ul>
      <Pager page={data.page} pages={data.pages} onPage={setPage} />
    </section>
  );
}
function Profile({ user }: { user: User }) {
  const { setUser, toast } = useApp();
  const form = useForm();
  return (
    <section className="card max-w-xl p-6">
      <h2 className="mb-5 text-2xl">Personal information</h2>
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          const r = await form.run(() => api.put<{ user: User }>('/auth/profile', f));
          if (r) {
            setUser(r.user);
            toast('Profile saved.');
          }
        }}
      >
        {form.error && <Notice tone="error">{form.error}</Notice>}
        <Field
          label="Full name"
          name="fullName"
          required
          autoComplete="name"
          defaultValue={user.fullName}
          error={form.fields.fullName}
        />
        <Field
          label="Email"
          value={user.email}
          readOnly
          required
          className="bg-linen"
          hint="To change your email address, contact us."
        />
        <Field
          label="Mobile number"
          name="phone"
          type="tel"
          required
          autoComplete="tel"
          defaultValue={user.phone ?? ''}
          error={form.fields.phone}
        />
        <button className="btn btn-primary" disabled={form.busy}>
          Save changes
        </button>
      </form>
    </section>
  );
}
function Addresses() {
  const { data, setData, error } = useData<Address[]>('/addresses');
  const { user, toast } = useApp();
  const form = useForm();
  const [edit, setEdit] = useState<Partial<Address> | null>(null);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl">Saved addresses</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setEdit({})}>
          Add address
        </button>
      </div>
      {data.length === 0 && <Empty title="No saved addresses" text="Save one to make checkout quicker." />}
      <ul className="grid gap-4 sm:grid-cols-2">
        {data.map((a) => (
          <li key={a.id} className="card p-5">
            <p className="font-semibold">
              {a.fullName} {a.isDefault && <span className="text-sm font-normal text-green-ink">Default</span>}
            </p>
            <p className="mt-1">
              {a.house}, {a.street}
              {a.landmark && `, ${a.landmark}`}
              <br />
              {a.city}, {a.state} {a.pincode}
              <br />
              {a.phone}
            </p>
            <div className="mt-3 flex gap-4">
              <button className="link min-h-9" onClick={() => setEdit(a)}>
                Edit
              </button>
              <button
                className="link min-h-9"
                onClick={async () => {
                  const r = await form.run(() => api.del<Address[]>(`/addresses/${a.id}`));
                  if (r) {
                    setData(r);
                    toast('Address removed.');
                  }
                }}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit address' : 'Add address'}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = {
              ...readAddress(f),
              fullName: f.get('fullName'),
              phone: f.get('phone'),
              isDefault: f.get('isDefault') === 'on',
            };
            const r = await form.run(() =>
              edit?.id ? api.put<Address[]>(`/addresses/${edit.id}`, body) : api.post<Address[]>('/addresses', body),
            );
            if (r) {
              setData(r);
              setEdit(null);
              toast('Address saved.');
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <Field
            label="Full name"
            name="fullName"
            required
            defaultValue={edit?.fullName ?? user?.fullName}
            error={form.fields.fullName}
          />
          <Field
            label="Mobile number"
            name="phone"
            required
            type="tel"
            defaultValue={edit?.phone ?? user?.phone ?? ''}
            error={form.fields.phone}
          />
          <AddressFields value={edit} errors={form.fields} />
          <label className="flex items-center gap-2.5">
            <input
              type="checkbox"
              name="isDefault"
              defaultChecked={edit?.isDefault}
              className="size-[1.125rem] accent-denim"
            />
            Use as my default address
          </label>
          <button className="btn btn-primary" disabled={form.busy}>
            Save address
          </button>
        </form>
      </Dialog>
    </section>
  );
}
interface Mine {
  written: {
    id: string;
    rating: number;
    title: string | null;
    body: string;
    status: string;
    createdAt: string;
    product: { id: string; name: string; slug: string };
  }[];
  toReview: { id: string; name: string; slug: string }[];
}
function Reviews() {
  const { data, reload, error } = useData<Mine>('/reviews/mine');
  const { toast } = useApp();
  const form = useForm();
  const [target, setTarget] = useState<{ id: string; name: string; title?: string | null; body?: string } | null>(null);
  const [rating, setRating] = useState(0);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  const open = (t: typeof target, r = 0) => {
    setRating(r);
    setTarget(t);
    form.setError('');
  };
  return (
    <section className="space-y-8">
      {data.toReview.length > 0 && (
        <div>
          <h2 className="mb-4 text-2xl">Waiting for your review</h2>
          <ul className="space-y-3">
            {data.toReview.map((p) => (
              <li key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <span className="font-semibold">{p.name}</span>
                <button className="btn btn-primary btn-sm" onClick={() => open(p)}>
                  Write a review
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h2 className="mb-4 text-2xl">Your reviews</h2>
        {data.written.length ? (
          <ul className="space-y-3">
            {data.written.map((r) => (
              <li key={r.id} className="card p-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={`/product/${r.product.slug}`} className="font-semibold underline">
                    {r.product.name}
                  </Link>
                  <Status value={r.status} />
                </div>
                <div className="mt-2">
                  <Stars value={r.rating} />
                </div>
                {r.title && <p className="mt-1 font-semibold">{r.title}</p>}
                <p>{r.body}</p>
                <button
                  className="link mt-2 min-h-9"
                  onClick={() => open({ ...r.product, title: r.title, body: r.body }, r.rating)}
                >
                  Edit
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No reviews yet" text="Once an order is delivered you can review what you bought." />
        )}
      </div>
      <Dialog open={Boolean(target)} onClose={() => setTarget(null)} title={`Review ${target?.name ?? ''}`}>
        <form
          noValidate
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!rating) return form.setError('Choose a star rating.');
            const f = Object.fromEntries(new FormData(e.currentTarget));
            const r = await form.run(() =>
              api.post(`/products/${target!.id}/reviews`, { rating, title: f.title, body: f.body }),
            );
            if (r) {
              setTarget(null);
              toast(r.message);
              await reload();
            }
          }}
        >
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <fieldset>
            <legend className="mb-1 font-semibold">Rating</legend>
            <div className="flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  key={n}
                  className="grid size-11 cursor-pointer place-items-center rounded-lg has-focus-visible:outline-3 has-focus-visible:outline-thread"
                >
                  <input
                    type="radio"
                    name="stars"
                    value={n}
                    className="sr-only"
                    checked={rating === n}
                    onChange={() => setRating(n)}
                  />
                  <span className="sr-only">
                    {n} {n === 1 ? 'star' : 'stars'}
                  </span>
                  <Star aria-hidden className={n <= rating ? 'fill-thread text-[#a8743f]' : 'text-[#8794a0]'} />
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Title" name="title" maxLength={120} defaultValue={target?.title ?? ''} />
          <Field label="Your review" error={form.fields.body}>
            {(a) => <textarea {...a} name="body" className="field" maxLength={2000} defaultValue={target?.body} />}
          </Field>
          <button className="btn btn-primary" disabled={form.busy}>
            Send review
          </button>
        </form>
      </Dialog>
    </section>
  );
}
export function ChangePassword({ user }: { user: User }) {
  const form = useForm();
  const [done, setDone] = useState('');
  return (
    <section className="card max-w-xl p-6">
      <h2 className="mb-5 text-2xl">{user.hasPassword ? 'Change password' : 'Set a password'}</h2>
      {done && (
        <div className="mb-4">
          <Notice tone="success" role="status">
            {done}
          </Notice>
        </div>
      )}
      {form.error && (
        <div className="mb-4">
          <Notice tone="error">{form.error}</Notice>
        </div>
      )}
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const el = e.currentTarget;
          const f = Object.fromEntries(new FormData(el));
          setDone('');
          const r = await form.run(() => api.post('/auth/change-password', f));
          if (r) {
            setDone(r.message);
            el.reset();
          }
        }}
      >
        {user.hasPassword && (
          <Password label="Current password" name="currentPassword" error={form.fields.currentPassword} />
        )}
        <Password
          label="New password"
          name="password"
          auto="new-password"
          error={form.fields.password}
          hint="At least 10 characters."
        />
        <Password
          label="Confirm new password"
          name="confirmPassword"
          auto="new-password"
          error={form.fields.confirmPassword}
        />
        <button className="btn btn-primary" disabled={form.busy}>
          Save password
        </button>
      </form>
    </section>
  );
}
