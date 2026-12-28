'use client';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Package,
  RotateCcw,
  ScrollText,
  Settings,
  ShieldCheck,
  Star,
  Store,
  Tag,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ComponentType } from 'react';
import { Logo } from '../header';
import { useApp } from '../providers';
import { Empty, Loading } from '../ui';
import { Coupons, Messages, Reviews, Subscribers } from './marketing';
import { Customer, Customers } from './customers';
import { Dashboard } from './dashboard';
import { Order, Orders, Returns } from './orders';
import { Groups, Inventory, ProductEditor, Products } from './products';
import { Audit, Reports, Security } from './reports';
import { Content, StoreSettings } from './settings';

type View = ComponentType<{ id?: string }>;
const SECTIONS: {
  path: string;
  text: string;
  icon: ComponentType<{ size?: number }>;
  view: View;
  detail?: View;
  group?: string;
}[] = [
  { path: '', text: 'Dashboard', icon: LayoutDashboard, view: Dashboard },
  { path: 'orders', text: 'Orders', icon: ClipboardList, view: Orders, detail: Order, group: 'Sell' },
  { path: 'returns', text: 'Returns and refunds', icon: RotateCcw, view: Returns },
  { path: 'customers', text: 'Customers', icon: Users, view: Customers, detail: Customer },
  { path: 'messages', text: 'Messages', icon: MessageSquare, view: Messages },
  { path: 'products', text: 'Products', icon: Package, view: Products, detail: ProductEditor, group: 'Catalogue' },
  { path: 'categories', text: 'Categories', icon: FolderTree, view: Groups },
  { path: 'inventory', text: 'Inventory', icon: Boxes, view: Inventory },
  { path: 'reviews', text: 'Reviews', icon: Star, view: Reviews },
  { path: 'coupons', text: 'Coupons', icon: Tag, view: Coupons, group: 'Marketing' },
  { path: 'subscribers', text: 'Newsletter', icon: Mail, view: Subscribers },
  { path: 'content', text: 'Website content', icon: FileText, view: Content, group: 'Set up' },
  { path: 'settings', text: 'Shipping, tax, payments', icon: Settings, view: StoreSettings },
  { path: 'reports', text: 'Reports', icon: BarChart3, view: Reports },
  { path: 'audit', text: 'Activity log', icon: ScrollText, view: Audit },
  { path: 'security', text: 'Security', icon: ShieldCheck, view: Security },
];

export function AdminApp({ path }: { path: string[] }) {
  const { user, signOut } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name = '', id] = path;
  const here = `/admin${path.length ? `/${path.join('/')}` : ''}`;
  useEffect(() => {
    if (user === null) router.replace(`/admin/login?next=${encodeURIComponent(here)}`);
  }, [user, router, here]);
  useEffect(() => setOpen(false), [here]);
  if (!user)
    return (
      <main className="wrap py-10">
        <Loading />
      </main>
    );
  if (user.role !== 'ADMIN')
    return (
      <main className="wrap py-16">
        <Empty
          title="This area is for administrators"
          action={
            <Link href="/" className="btn btn-primary">
              Go to the shop
            </Link>
          }
        />
      </main>
    );
  const section = SECTIONS.find((s) => s.path === name);
  const View = id ? section?.detail : section?.view;
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <header className="cloth-dark sticky top-0 z-30 flex h-14 items-center justify-between px-4 text-cream lg:hidden">
        <Logo />
        <button className="icon-btn" aria-expanded={open} aria-label="Admin menu" onClick={() => setOpen(!open)}>
          {open ? <X /> : <Menu />}
        </button>
      </header>
      <aside
        className={`cloth-dark text-cream max-lg:fixed max-lg:inset-x-0 max-lg:top-14 max-lg:bottom-0 max-lg:z-30 max-lg:overflow-y-auto lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto ${open ? '' : 'max-lg:hidden'}`}
      >
        <div className="px-5 py-5 max-lg:hidden">
          <Logo />
        </div>
        <nav aria-label="Admin" className="px-3 pb-6">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.path}>
                {s.group && <p className="mt-4 mb-1 px-3 text-sm text-thread">{s.group}</p>}
                <Link
                  href={`/admin${s.path && `/${s.path}`}`}
                  aria-current={name === s.path ? 'page' : undefined}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-[.9375rem] ${name === s.path ? 'bg-cream font-semibold text-navy' : 'hover:bg-white/10'}`}
                >
                  <Icon size={18} />
                  {s.text}
                </Link>
              </div>
            );
          })}
          <div className="mt-5 border-t border-dashed border-thread/40 pt-3">
            <Link
              href="/"
              className="flex min-h-10 items-center gap-3 rounded-lg px-3 text-[.9375rem] hover:bg-white/10"
            >
              <Store size={18} />
              View shop
            </Link>
            <button
              onClick={signOut}
              className="flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-[.9375rem] hover:bg-white/10"
            >
              <LogOut size={18} />
              Log out
            </button>
          </div>
        </nav>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
        {View ? (
          <View key={here} id={id} />
        ) : (
          <Empty
            title="That page does not exist"
            action={
              <Link href="/admin" className="btn btn-primary">
                Go to the dashboard
              </Link>
            }
          />
        )}
      </main>
    </div>
  );
}
