'use client';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';
import type { Paged } from '@/lib/types';
import { useApp, useData } from '../providers';
import { Dialog, Field, Loading, Notice, Pager } from '../ui';

export const Title = ({ children, actions }: { children: ReactNode; actions?: ReactNode }) => (
  <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-3xl">{children}</h1>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);
export const Panel = ({
  title,
  children,
  actions,
  className = '',
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}) => (
  <section className={`card p-5 ${className}`}>
    {title && (
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl">{title}</h2>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export interface Column<T> {
  head: string;
  cell: (row: T) => ReactNode;
  right?: boolean;
}
export function Table<T>({
  columns,
  rows,
  empty = 'Nothing here yet.',
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  empty?: string;
  rowKey: (r: T) => string;
}) {
  if (!rows.length) return <p className="py-8 text-center text-ink-soft">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.head} scope="col" className={c.right ? 'text-right' : ''}>
                {c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              {columns.map((c) => (
                <td key={c.head} className={c.right ? 'text-right tabular-nums' : ''}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Search box, status filter, table and paging over any paged admin endpoint. */
export function List<T extends { id: string }>({
  path,
  columns,
  filters,
  search,
  empty,
  refreshKey = 0,
}: {
  path: string;
  columns: Column<T>[];
  filters?: [string, string][];
  search?: string;
  empty?: string;
  refreshKey?: number;
}) {
  const [q, setQ] = useState('');
  const [typed, setTyped] = useState('');
  const [status, setStatus] = useState(filters?.[0]?.[0] ?? '');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(typed);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [typed]);
  const { data, error, reload } = useData<Paged<T>>(
    `${path}?${new URLSearchParams({ page: String(page), q, status })}`,
  );
  useEffect(() => {
    if (refreshKey) void reload();
  }, [refreshKey, reload]);
  return (
    <div className="card p-4 sm:p-5">
      {(filters || search) && (
        <div className="mb-3 flex flex-wrap gap-3">
          {search && (
            <input
              type="search"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              aria-label={search}
              placeholder={search}
              className="field field-sm max-w-xs"
            />
          )}
          {filters && (
            <select
              aria-label="Filter"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="field field-sm w-auto"
            >
              {filters.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {error ? (
        <Notice tone="error">{error.message}</Notice>
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Table columns={columns} rows={data.items} empty={empty} rowKey={(r) => r.id} />
          <Pager page={data.page} pages={data.pages} onPage={setPage} />
        </>
      )}
    </div>
  );
}
/** A button that runs an action, optionally after a confirmation, and reports the result. */
export function Action({
  run,
  done,
  confirm,
  children,
  className = 'btn btn-outline btn-sm',
  disabled,
}: {
  run: () => Promise<unknown>;
  done?: string;
  confirm?: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false);
  const go = async () => {
    setAsk(false);
    setBusy(true);
    try {
      await run();
      if (done) toast(done);
    } catch (e) {
      toast((e as ApiError).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy || disabled}
        onClick={() => (confirm ? setAsk(true) : go())}
      >
        {children}
      </button>
      {confirm && (
        <Dialog open={ask} onClose={() => setAsk(false)} title="Please confirm">
          <p className="mb-5">{confirm}</p>
          <div className="flex gap-3">
            <button className="btn btn-danger" onClick={go}>
              {children}
            </button>
            <button className="btn btn-outline" onClick={() => setAsk(false)}>
              Go back
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
export const Check = ({ label, ...p }: { label: string } & ComponentProps<'input'>) => (
  <label className="flex min-h-9 items-center gap-2.5">
    <input type="checkbox" className="size-[1.125rem] accent-denim" {...p} />
    {label}
  </label>
);
export const toPaise = (v: unknown) => Math.round(Number(v || 0) * 100);
export const orNull = (v: unknown) => (v === '' || v === null || v === undefined ? null : v);
export function ImageUpload({
  onDone,
  multiple,
  text = 'Upload image',
}: {
  onDone: (images: { url: string; publicId: string | null }[]) => void;
  multiple?: boolean;
  text?: string;
}) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  return (
    <label
      className={`btn btn-outline btn-sm cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-thread ${busy ? 'opacity-55' : ''}`}
    >
      {busy ? 'Uploading' : text}
      <input
        type="file"
        className="sr-only"
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple={multiple}
        disabled={busy}
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])].slice(0, 8);
          e.target.value = '';
          if (!files.length) return;
          const f = new FormData();
          files.forEach((x) => f.append('images', x));
          setBusy(true);
          try {
            onDone((await api.post('/admin/uploads', f)).images);
          } catch (err) {
            toast((err as Error).message, 'error');
          }
          setBusy(false);
        }}
      />
    </label>
  );
}
export const Money = ({
  label,
  value,
  onChange,
  error,
  hint,
  optional,
}: {
  label: string;
  value: number | null;
  onChange: (paise: number | null) => void;
  error?: string;
  hint?: string;
  optional?: boolean;
}) => (
  <Field label={label} error={error} hint={hint}>
    {(a) => (
      <div className="relative">
        <span className="absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-soft">₹</span>
        <input
          {...a}
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          className="field pl-8"
          value={value === null ? '' : value / 100}
          onChange={(e) => onChange(e.target.value === '' ? (optional ? null : 0) : toPaise(e.target.value))}
        />
      </div>
    )}
  </Field>
);
