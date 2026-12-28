'use client';
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { inr } from '@/lib/format';
import { useApp, useData, useForm } from '../providers';
import { Badge, Dialog, Field, Loading, Notice, Status } from '../ui';
import { Action, Check, ImageUpload, List, Money, Panel, Table, Title } from './kit';

interface Row {
  id: string;
  name: string;
  slug: string;
  status: string;
  isFeatured: boolean;
  isDemo: boolean;
  category: string;
  image: string | null;
  price: number;
  stock: number;
  soldCount: number;
}
export function Products() {
  const [key, setKey] = useState(0);
  const patch = (id: string, body: object) => async () => {
    await api.patch(`/admin/products/${id}`, body);
    setKey((k) => k + 1);
  };
  return (
    <>
      <Title
        actions={
          <Link href="/admin/products/new" className="btn btn-primary btn-sm">
            Add product
          </Link>
        }
      >
        Products
      </Title>
      <List<Row>
        path="/admin/products"
        refreshKey={key}
        search="Search by name or SKU"
        filters={[
          ['', 'All active'],
          ['PUBLISHED', 'Published'],
          ['DRAFT', 'Drafts'],
          ['ARCHIVED', 'Archived'],
        ]}
        empty="No products match."
        columns={[
          {
            head: 'Product',
            cell: (p) => (
              <div className="flex min-w-56 items-center gap-3">
                <span className="relative size-12 shrink-0 overflow-hidden rounded-md bg-linen">
                  {p.image && <Image src={p.image} alt="" fill sizes="48px" className="object-cover" />}
                </span>
                <span>
                  <Link href={`/admin/products/${p.id}`} className="font-semibold text-denim underline">
                    {p.name}
                  </Link>
                  <br />
                  <span className="text-ink-soft">{p.category}</span>
                </span>
              </div>
            ),
          },
          {
            head: 'Status',
            cell: (p) => (
              <span className="flex flex-wrap gap-1">
                <Status value={p.status} />
                {p.isDemo && <Badge>Demo</Badge>}
                {p.isFeatured && <Badge>Featured</Badge>}
              </span>
            ),
          },
          { head: 'From', cell: (p) => inr(p.price), right: true },
          { head: 'Stock', cell: (p) => p.stock, right: true },
          { head: 'Sold', cell: (p) => p.soldCount, right: true },
          {
            head: 'Actions',
            cell: (p) => (
              <div className="flex gap-2">
                <Action
                  run={patch(p.id, { status: p.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED' })}
                  done={p.status === 'PUBLISHED' ? 'Unpublished.' : 'Published.'}
                >
                  {p.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}
                </Action>
                <Action run={patch(p.id, { isFeatured: !p.isFeatured })} done="Saved.">
                  {p.isFeatured ? 'Unfeature' : 'Feature'}
                </Action>
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

interface V {
  id?: string;
  sku: string;
  colour: string;
  colourHex: string;
  size: string;
  mrp: number;
  price: number;
  isActive: boolean;
  stock?: number;
  lowStockThreshold: number;
  current?: number;
}
interface Draft {
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  materials: string;
  dimensions: string;
  care: string;
  status: string;
  isFeatured: boolean;
  isCustomizable: boolean;
  isDemo: boolean;
  metaTitle: string;
  metaDescription: string;
  collectionIds: string[];
  images: { url: string; publicId: string | null; alt: string }[];
  variants: V[];
}
const blankVariant = (): V => ({
  sku: '',
  colour: '',
  colourHex: '#23476A',
  size: 'One size',
  mrp: 0,
  price: 0,
  isActive: true,
  stock: 0,
  lowStockThreshold: 5,
});
const blank: Draft = {
  name: '',
  slug: '',
  categoryId: '',
  description: '',
  materials: '',
  dimensions: '',
  care: '',
  status: 'DRAFT',
  isFeatured: false,
  isCustomizable: false,
  isDemo: false,
  metaTitle: '',
  metaDescription: '',
  collectionIds: [],
  images: [],
  variants: [blankVariant()],
};

export function ProductEditor({ id }: { id?: string }) {
  const isNew = id === 'new';
  const router = useRouter();
  const { toast } = useApp();
  const form = useForm();
  const { data: groups } = useData<{ id: string; name: string }[]>('/admin/categories');
  const { data: collections } = useData<{ id: string; name: string }[]>('/admin/collections');
  const loaded = useData<any>(isNew ? null : `/admin/products/${id}`);
  const [d, setD] = useState<Draft | null>(isNew ? blank : null);
  useEffect(() => {
    const p = loaded.data;
    if (p)
      setD({
        ...p,
        metaTitle: p.metaTitle ?? '',
        metaDescription: p.metaDescription ?? '',
        collectionIds: p.collections.map((c: any) => c.collectionId),
        images: p.images.map((i: any) => ({ url: i.url, publicId: i.publicId, alt: i.alt })),
        variants: p.variants.map((v: any) => ({
          id: v.id,
          sku: v.sku,
          colour: v.colour,
          colourHex: v.colourHex,
          size: v.size,
          mrp: v.mrp,
          price: v.price,
          isActive: v.isActive,
          lowStockThreshold: v.inventory?.lowStockThreshold ?? 5,
          current: v.inventory?.quantity ?? 0,
        })),
      });
  }, [loaded.data]);
  if (loaded.error) return <Notice tone="error">{loaded.error.message}</Notice>;
  if (!d || !groups || !collections) return <Loading />;
  const set = (c: Partial<Draft>) => setD({ ...d, ...c });
  const text = (
    k: 'name' | 'slug' | 'dimensions' | 'metaTitle' | 'metaDescription',
    label: string,
    extra: object = {},
  ) => (
    <Field
      label={label}
      value={d[k]}
      onChange={(e) => set({ [k]: e.target.value })}
      error={form.fields[k]}
      {...extra}
    />
  );
  const area = (k: 'description' | 'materials' | 'care', label: string) => (
    <Field label={label} error={form.fields[k]}>
      {(a) => <textarea {...a} className="field" value={d[k]} onChange={(e) => set({ [k]: e.target.value })} />}
    </Field>
  );
  const setV = (i: number, c: Partial<V>) =>
    set({ variants: d.variants.map((v, n) => (n === i ? { ...v, ...c } : v)) });
  const move = (i: number, by: number) => {
    const images = [...d.images];
    const [x] = images.splice(i, 1);
    images.splice(i + by, 0, x!);
    set({ images });
  };
  const save = async () => {
    const { slug, ...rest } = d;
    const body = {
      ...Object.fromEntries(
        Object.keys(blank)
          .filter((k) => k !== 'slug')
          .map((k) => [k, rest[k as keyof typeof rest]]),
      ),
      ...(slug && { slug }),
      variants: d.variants.map(({ current, ...v }) => {
        void current;
        return v;
      }),
    };
    const r = await form.run(() =>
      isNew ? api.post('/admin/products', body) : api.put(`/admin/products/${id}`, body),
    );
    if (r) {
      toast('Product saved.');
      if (isNew) router.replace(`/admin/products/${r.id}`);
      else await loaded.reload();
    }
  };
  return (
    <>
      <Title
        actions={
          <>
            {!isNew && d.status === 'PUBLISHED' && (
              <Link className="btn btn-outline btn-sm" href={`/product/${d.slug}`}>
                View in shop
              </Link>
            )}
            {!isNew && (
              <Action
                className="btn btn-danger btn-sm"
                confirm="Archiving hides the product everywhere but keeps it in past orders."
                run={async () => {
                  await api.patch(`/admin/products/${id}`, { status: 'ARCHIVED' });
                  router.push('/admin/products');
                }}
                done="Product archived."
              >
                Archive
              </Action>
            )}
            {!isNew && (
              <Action
                className="btn btn-danger btn-sm"
                confirm="Delete this product for good? Products that have been ordered can only be archived."
                run={async () => {
                  await api.del(`/admin/products/${id}`);
                  router.push('/admin/products');
                }}
                done="Product deleted."
              >
                Delete
              </Action>
            )}
            <button className="btn btn-primary btn-sm" onClick={save} disabled={form.busy}>
              Save product
            </button>
          </>
        }
      >
        {isNew ? 'Add product' : d.name}
      </Title>
      {form.error && (
        <div className="mb-5">
          <Notice tone="error">
            {form.error}
            {Object.entries(form.fields).map(([k, v]) => (
              <span key={k} className="block text-sm">
                {k.replace(/\.(\d+)\./, (_, n) => ` ${Number(n) + 1}, `)}: {v}
              </span>
            ))}
          </Notice>
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-5">
          <Panel title="Details">
            <div className="space-y-4">
              {text('name', 'Name', { required: true })}
              {area('description', 'Description')}
              {area('materials', 'Materials')}
              {text('dimensions', 'Dimensions')}
              {area('care', 'Care instructions')}
            </div>
          </Panel>
          <Panel
            title="Images"
            actions={
              <ImageUpload
                multiple
                text="Upload images"
                onDone={(x) =>
                  setD(
                    (p) =>
                      p && { ...p, images: [...p.images, ...x.map((i) => ({ ...i, alt: p.name || 'Denim bag' }))] },
                  )
                }
              />
            }
          >
            <p className="mb-3 text-sm text-ink-soft">
              The first image is the main one. JPG, PNG, WebP or AVIF, up to 5 MB each.
            </p>
            <ul className="grid gap-4 sm:grid-cols-2">
              {d.images.map((im, i) => (
                <li key={im.url} className="rounded-lg border border-line p-3">
                  <div className="relative aspect-square overflow-hidden rounded-md bg-linen">
                    <Image src={im.url} alt="" fill sizes="300px" className="object-cover" />
                  </div>
                  <div className="mt-3">
                    <Field
                      label="Description for screen readers"
                      required
                      value={im.alt}
                      onChange={(e) =>
                        set({ images: d.images.map((x, n) => (n === i ? { ...x, alt: e.target.value } : x)) })
                      }
                      error={form.fields[`images.${i}.alt`]}
                    />
                  </div>
                  <div className="mt-2 flex">
                    <button
                      className="icon-btn hover:bg-linen disabled:opacity-35"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label="Move earlier"
                    >
                      <ArrowLeft size={18} />
                    </button>
                    <button
                      className="icon-btn hover:bg-linen disabled:opacity-35"
                      disabled={i === d.images.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label="Move later"
                    >
                      <ArrowRight size={18} />
                    </button>
                    <button
                      className="icon-btn ml-auto text-danger hover:bg-linen"
                      onClick={() => set({ images: d.images.filter((_, n) => n !== i) })}
                      aria-label="Remove image"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {!d.images.length && (
              <p className="text-ink-soft">No images yet. A product needs one before it can be published.</p>
            )}
          </Panel>
          <Panel
            title="Variants, prices and SKUs"
            actions={
              <button
                className="btn btn-outline btn-sm"
                onClick={() =>
                  set({
                    variants: [
                      ...d.variants,
                      { ...blankVariant(), mrp: d.variants[0]?.mrp ?? 0, price: d.variants[0]?.price ?? 0 },
                    ],
                  })
                }
              >
                Add variant
              </button>
            }
          >
            <ul className="space-y-4">
              {d.variants.map((v, i) => {
                const e = (k: string) => form.fields[`variants.${i}.${k}`];
                return (
                  <li key={v.id ?? i} className="rounded-lg border border-line p-4">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field
                        label="SKU"
                        required
                        value={v.sku}
                        onChange={(x) => setV(i, { sku: x.target.value })}
                        error={e('sku')}
                      />
                      <div className="flex items-end gap-2">
                        <div className="flex-1">
                          <Field
                            label="Colour"
                            required
                            value={v.colour}
                            onChange={(x) => setV(i, { colour: x.target.value })}
                            error={e('colour')}
                          />
                        </div>
                        <input
                          type="color"
                          aria-label="Colour swatch"
                          value={v.colourHex}
                          onChange={(x) => setV(i, { colourHex: x.target.value })}
                          className="h-12 w-12 rounded border border-line bg-white p-1"
                        />
                      </div>
                      <Field
                        label="Size"
                        required
                        value={v.size}
                        onChange={(x) => setV(i, { size: x.target.value })}
                        error={e('size')}
                      />
                      <Money
                        label="Original price"
                        value={v.mrp}
                        onChange={(n) => setV(i, { mrp: n ?? 0 })}
                        error={e('mrp')}
                      />
                      <Money
                        label="Selling price"
                        value={v.price}
                        onChange={(n) => setV(i, { price: n ?? 0 })}
                        error={e('price')}
                      />
                      {v.id ? (
                        <Field
                          label="In stock"
                          required
                          readOnly
                          value={v.current}
                          className="bg-linen"
                          hint="Change it under Inventory"
                        />
                      ) : (
                        <Field
                          label="Opening stock"
                          required
                          type="number"
                          min={0}
                          value={v.stock}
                          onChange={(x) => setV(i, { stock: Number(x.target.value) })}
                          error={e('stock')}
                        />
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-5">
                      <Check
                        label="Available to buy"
                        checked={v.isActive}
                        onChange={(x) => setV(i, { isActive: x.target.checked })}
                      />
                      <label className="flex items-center gap-2 text-[.9375rem]">
                        Low-stock warning at{' '}
                        <input
                          type="number"
                          min={0}
                          className="field field-sm w-20"
                          value={v.lowStockThreshold}
                          onChange={(x) => setV(i, { lowStockThreshold: Number(x.target.value) })}
                        />
                      </label>
                      {d.variants.length > 1 && (
                        <button
                          className="link ml-auto"
                          onClick={() => set({ variants: d.variants.filter((_, n) => n !== i) })}
                        >
                          Remove variant
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title="Visibility">
            <div className="space-y-3">
              <Field label="Status">
                {(a) => (
                  <select {...a} className="field" value={d.status} onChange={(e) => set({ status: e.target.value })}>
                    <option value="DRAFT">Draft (hidden)</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                )}
              </Field>
              <Check
                label="Featured on the homepage"
                checked={d.isFeatured}
                onChange={(e) => set({ isFeatured: e.target.checked })}
              />
              <Check
                label="Can be customised"
                checked={d.isCustomizable}
                onChange={(e) => set({ isCustomizable: e.target.checked })}
              />
              <Check
                label="Demo content, not real stock"
                checked={d.isDemo}
                onChange={(e) => set({ isDemo: e.target.checked })}
              />
            </div>
          </Panel>
          <Panel title="Organisation">
            <div className="space-y-4">
              <Field label="Category" error={form.fields.categoryId}>
                {(a) => (
                  <select
                    {...a}
                    className="field"
                    value={d.categoryId}
                    onChange={(e) => set({ categoryId: e.target.value })}
                  >
                    <option value="" disabled>
                      Choose one
                    </option>
                    {groups.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <fieldset>
                <legend className="mb-1 font-semibold">Collections</legend>
                {collections.map((c) => (
                  <Check
                    key={c.id}
                    label={c.name}
                    checked={d.collectionIds.includes(c.id)}
                    onChange={(e) =>
                      set({
                        collectionIds: e.target.checked
                          ? [...d.collectionIds, c.id]
                          : d.collectionIds.filter((x) => x !== c.id),
                      })
                    }
                  />
                ))}
              </fieldset>
            </div>
          </Panel>
          <Panel title="Search engines">
            <div className="space-y-4">
              {text('slug', 'Web address', { hint: `/product/${d.slug || 'made-from-the-name'}` })}
              {text('metaTitle', 'Page title', { maxLength: 120 })}
              {text('metaDescription', 'Page description', { maxLength: 300 })}
            </div>
          </Panel>
        </div>
      </div>
    </>
  );
}

interface G {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  _count: { products: number };
}
function GroupPanel({ path, title, one }: { path: string; title: string; one: string }) {
  const { data, reload, error } = useData<G[]>(`/admin/${path}`);
  const { toast } = useApp();
  const form = useForm();
  const [edit, setEdit] = useState<Partial<G> | null>(null);
  if (error) return <Notice tone="error">{error.message}</Notice>;
  if (!data) return <Loading />;
  return (
    <Panel
      title={title}
      actions={
        <button className="btn btn-primary btn-sm" onClick={() => setEdit({ isActive: true, sortOrder: data.length })}>
          Add {one}
        </button>
      }
    >
      <Table
        rowKey={(g) => g.id}
        rows={data}
        columns={[
          {
            head: 'Name',
            cell: (g) => (
              <>
                <strong>{g.name}</strong>
                <br />
                <span className="text-ink-soft">{g.description}</span>
              </>
            ),
          },
          { head: 'Products', cell: (g) => g._count.products, right: true },
          { head: 'Order', cell: (g) => g.sortOrder, right: true },
          { head: 'Shown', cell: (g) => (g.isActive ? 'Yes' : 'No') },
          {
            head: 'Actions',
            cell: (g) => (
              <div className="flex gap-2">
                <button className="btn btn-outline btn-sm" onClick={() => setEdit(g)}>
                  Edit
                </button>
                <Action
                  className="btn btn-danger btn-sm"
                  confirm={`Delete ${g.name}?`}
                  run={async () => {
                    await api.del(`/admin/${path}/${g.id}`);
                    await reload();
                  }}
                  done="Deleted."
                >
                  Delete
                </Action>
              </div>
            ),
          },
        ]}
      />
      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : `Add ${one}`}>
        {edit && (
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const body = {
                name: f.get('name'),
                ...(f.get('slug') && { slug: f.get('slug') }),
                description: f.get('description'),
                imageUrl: edit.imageUrl ?? '',
                sortOrder: Number(f.get('sortOrder')),
                isActive: f.get('isActive') === 'on',
              };
              const r = await form.run(() =>
                edit.id ? api.put(`/admin/${path}/${edit.id}`, body) : api.post(`/admin/${path}`, body),
              );
              if (r) {
                setEdit(null);
                toast('Saved.');
                await reload();
              }
            }}
          >
            {form.error && <Notice tone="error">{form.error}</Notice>}
            <Field label="Name" name="name" required defaultValue={edit.name} error={form.fields.name} />
            <Field
              label="Web address"
              name="slug"
              defaultValue={edit.slug}
              error={form.fields.slug}
              hint="Leave empty to create it from the name."
            />
            <Field label="Description" name="description" defaultValue={edit.description ?? ''} />
            <Field
              label="Position"
              name="sortOrder"
              type="number"
              required
              min={0}
              defaultValue={edit.sortOrder ?? 0}
            />
            {edit.imageUrl && <Image src={edit.imageUrl} alt="" width={120} height={120} className="rounded-lg" />}
            <div>
              <ImageUpload onDone={([x]) => setEdit((p) => ({ ...p, imageUrl: x!.url }))} />
            </div>
            <Check label="Show in the shop" name="isActive" defaultChecked={edit.isActive} />
            <button className="btn btn-primary" disabled={form.busy}>
              Save {one}
            </button>
          </form>
        )}
      </Dialog>
    </Panel>
  );
}
export const Groups = () => (
  <>
    <Title>Categories and collections</Title>
    <div className="space-y-5">
      <GroupPanel path="categories" title="Categories" one="category" />
      <GroupPanel path="collections" title="Collections" one="collection" />
    </div>
  </>
);

interface Inv {
  id: string;
  sku: string;
  product: string;
  colour: string;
  size: string;
  quantity: number;
  lowStockThreshold: number;
}
export function Inventory() {
  const [key, setKey] = useState(0);
  const [edit, setEdit] = useState<Inv | null>(null);
  const { toast } = useApp();
  const form = useForm();
  return (
    <>
      <Title>Inventory</Title>
      <List<Inv>
        path="/admin/inventory"
        refreshKey={key}
        search="Search by product or SKU"
        filters={[
          ['', 'All items'],
          ['low', 'Low stock'],
          ['out', 'Out of stock'],
        ]}
        columns={[
          { head: 'SKU', cell: (v) => <strong>{v.sku}</strong> },
          {
            head: 'Item',
            cell: (v) => (
              <>
                {v.product}
                <br />
                <span className="text-ink-soft">
                  {v.colour}, {v.size}
                </span>
              </>
            ),
          },
          {
            head: 'In stock',
            cell: (v) => (
              <strong
                className={v.quantity === 0 ? 'text-danger' : v.quantity <= v.lowStockThreshold ? 'text-brown-ink' : ''}
              >
                {v.quantity}
              </strong>
            ),
            right: true,
          },
          { head: 'Warn at', cell: (v) => v.lowStockThreshold, right: true },
          {
            head: 'Actions',
            cell: (v) => (
              <button className="btn btn-outline btn-sm" onClick={() => setEdit(v)}>
                Adjust
              </button>
            ),
          },
        ]}
      />
      <Dialog open={Boolean(edit)} onClose={() => setEdit(null)} title={`Adjust ${edit?.sku ?? ''}`}>
        {edit && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const r = await form.run(() =>
                api.patch(`/admin/inventory/${edit.id}`, {
                  delta: Number(f.get('delta')) || 0,
                  lowStockThreshold: Number(f.get('low')),
                  note: f.get('note'),
                }),
              );
              if (r) {
                setEdit(null);
                setKey((k) => k + 1);
                toast(`Stock is now ${r.quantity}.`);
              }
            }}
          >
            {form.error && <Notice tone="error">{form.error}</Notice>}
            <p>There are {edit.quantity} in stock now.</p>
            <Field
              label="Add or remove"
              name="delta"
              type="number"
              required
              defaultValue={0}
              hint="Use a minus sign to remove, for example -2."
            />
            <Field
              label="Low-stock warning at"
              name="low"
              type="number"
              required
              min={0}
              defaultValue={edit.lowStockThreshold}
            />
            <Field label="Reason" name="note" placeholder="New batch, damaged, stock count" />
            <button className="btn btn-primary" disabled={form.busy}>
              Save stock
            </button>
          </form>
        )}
      </Dialog>
    </>
  );
}
