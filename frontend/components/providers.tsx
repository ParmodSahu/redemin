'use client';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, refresh, store } from '@/lib/api';
import type { Quote, SiteSettings, User } from '@/lib/types';

interface Item {
  variantId: string;
  quantity: number;
}
interface Ctx {
  settings: SiteSettings;
  user: User | null | undefined; // undefined while we find out
  setUser: (u: User | null) => void;
  signIn: (u: User) => Promise<void>;
  signOut: () => Promise<void>;
  cart: Quote | null;
  cartItems: Item[];
  count: number;
  couponCode: string | null;
  add: (variantId: string, quantity?: number) => Promise<boolean>;
  setQuantity: (variantId: string, quantity: number) => Promise<void>;
  applyCoupon: (code: string | null) => Promise<string | null>;
  reloadCart: () => Promise<void>;
  removeBought: (ids: string[]) => void;
  wishlist: Set<string>;
  toggleWish: (id: string, name: string) => Promise<void>;
  toast: (message: string, tone?: 'success' | 'error') => void;
}
const Context = createContext<Ctx | null>(null);
export const useApp = () => useContext(Context)!;
const MAX = 10;

export function Providers({ settings, children }: { settings: SiteSettings; children: ReactNode }) {
  const [user, setUser] = useState<User | null>();
  const [cart, setCart] = useState<Quote | null>(null);
  const [guest, setGuest] = useState<{ items: Item[]; coupon: string | null }>({ items: [], coupon: null });
  const [wishlist, setWishlist] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<{ id: number; message: string; tone: 'success' | 'error' }[]>([]);
  const router = useRouter();
  const guestRef = useRef(guest);

  const toast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 4000);
  }, []);
  const saveGuest = useCallback((next: { items: Item[]; coupon: string | null }) => {
    guestRef.current = next;
    setGuest(next);
    store.set('rd_cart', next);
  }, []);
  const quoteGuest = useCallback(async () => {
    const { items, coupon } = guestRef.current;
    const q = await api.post<Quote & { removed: string[] }>('/quote', { items, couponCode: coupon });
    if (q.removed.length)
      saveGuest({ ...guestRef.current, items: guestRef.current.items.filter((i) => !q.removed.includes(i.variantId)) });
    setCart(q);
    return q;
  }, [saveGuest]);

  const afterSignIn = useCallback(
    async (u: User) => {
      const { items, coupon } = guestRef.current;
      setUser(u);
      try {
        setCart(
          items.length
            ? await api.post<Quote>('/cart/merge', { items, couponCode: coupon })
            : await api.get<Quote>('/cart'),
        );
        if (items.length) saveGuest({ items: [], coupon: null });
        const local = store.get<string[]>('rd_wish', []);
        await Promise.allSettled(local.map((id) => api.put(`/wishlist/${id}`)));
        store.set('rd_wish', []);
        setWishlist(new Set((await api.get<{ ids: string[] }>('/wishlist')).ids));
      } catch {
        /* pages show their own errors */
      }
    },
    [saveGuest],
  );

  useEffect(() => {
    guestRef.current = store.get('rd_cart', { items: [] as Item[], coupon: null as string | null });
    setGuest(guestRef.current);
    setWishlist(new Set(store.get<string[]>('rd_wish', [])));
    void (async () => {
      let me = await api.get<{ user: User | null }>('/auth/session').catch(() => ({ user: null }));
      if (!me.user && store.get('rd_signed_in', false) && (await refresh()))
        me = await api.get('/auth/session').catch(() => ({ user: null }));
      store.set('rd_signed_in', Boolean(me.user));
      if (me.user) return afterSignIn(me.user);
      setUser(null);
      await quoteGuest().catch(() => undefined);
    })();
  }, [afterSignIn, quoteGuest]);

  const value = useMemo<Ctx>(() => {
    const reloadCart = async () => {
      if (user) setCart(await api.get<Quote>('/cart'));
      else await quoteGuest();
    };
    const change = async (variantId: string, quantity: number, mode: 'set' | 'add') => {
      if (user) {
        setCart(await api.put<Quote>('/cart/items', { variantId, quantity, mode }));
        return;
      }
      const { items } = guestRef.current;
      const now = items.find((i) => i.variantId === variantId)?.quantity ?? 0;
      const next = Math.min(MAX, mode === 'add' ? now + quantity : quantity);
      saveGuest({
        ...guestRef.current,
        items:
          next === 0
            ? items.filter((i) => i.variantId !== variantId)
            : now
              ? items.map((i) => (i.variantId === variantId ? { ...i, quantity: next } : i))
              : [...items, { variantId, quantity: next }],
      });
      await quoteGuest();
    };
    const cartItems = user
      ? (cart?.lines ?? []).map((l) => ({ variantId: l.variantId, quantity: l.quantity }))
      : guest.items;
    return {
      settings,
      user,
      setUser,
      cart,
      cartItems,
      count: cartItems.reduce((n, i) => n + i.quantity, 0),
      couponCode: user ? (cart?.couponCode ?? null) : guest.coupon,
      wishlist,
      toast,
      reloadCart,
      signIn: async (u) => {
        store.set('rd_signed_in', true);
        await afterSignIn(u);
      },
      signOut: async () => {
        await api.post('/auth/logout').catch(() => undefined);
        store.set('rd_signed_in', false);
        setUser(null);
        setWishlist(new Set());
        await quoteGuest().catch(() => undefined);
        router.push('/');
        toast('You are signed out.');
      },
      add: async (variantId, quantity = 1) => {
        try {
          await change(variantId, quantity, 'add');
          toast('Added to cart.');
          return true;
        } catch (e) {
          toast((e as ApiError).message, 'error');
          return false;
        }
      },
      setQuantity: async (variantId, quantity) => {
        try {
          await change(variantId, quantity, 'set');
        } catch (e) {
          toast((e as ApiError).message, 'error');
        }
      },
      applyCoupon: async (code) => {
        let q: Quote;
        if (user) {
          q = await api.put<Quote>('/cart/coupon', { code });
          setCart(q);
        } else {
          saveGuest({ ...guestRef.current, coupon: code });
          q = await quoteGuest();
        }
        return q.couponError;
      },
      removeBought: (ids) => {
        if (user) void reloadCart().catch(() => undefined);
        else {
          saveGuest({ items: guestRef.current.items.filter((i) => !ids.includes(i.variantId)), coupon: null });
          void quoteGuest().catch(() => undefined);
        }
      },
      toggleWish: async (id, name) => {
        const has = wishlist.has(id);
        const next = new Set(wishlist);
        if (has) next.delete(id);
        else next.add(id);
        setWishlist(next);
        try {
          if (user) await (has ? api.del(`/wishlist/${id}`) : api.put(`/wishlist/${id}`));
          else store.set('rd_wish', [...next]);
          toast(has ? `${name} removed from your wishlist.` : `${name} saved to your wishlist.`);
        } catch (e) {
          setWishlist(wishlist);
          toast((e as ApiError).message, 'error');
        }
      },
    };
  }, [settings, user, cart, guest, wishlist, toast, quoteGuest, saveGuest, afterSignIn, router]);

  return (
    <MotionConfig reducedMotion="user">
      <Context.Provider value={value}>
        {children}
        <div
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
        >
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-lg py-2 pr-2 pl-4 text-white shadow-lg ${t.tone === 'error' ? 'bg-danger' : 'bg-navy'}`}
              >
                {t.tone === 'error' ? (
                  <CircleAlert size={20} aria-hidden />
                ) : (
                  <CircleCheck size={20} aria-hidden className="text-thread" />
                )}
                <span className="text-[.9375rem]">{t.message}</span>
                <button
                  aria-label="Dismiss"
                  className="icon-btn size-9 hover:bg-white/15"
                  onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}
                >
                  <X size={18} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </Context.Provider>
    </MotionConfig>
  );
}

/** Loads data for a client page, with error text and a reload function. */
export function useData<T>(path: string | null, headers?: Record<string, string>) {
  const [state, set] = useState<{ data: T | null; error: ApiError | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const head = JSON.stringify(headers ?? {});
  const reload = useCallback(async () => {
    if (!path) return;
    set((s) => ({ ...s, loading: true }));
    try {
      set({ data: await api.get<T>(path, JSON.parse(head)), error: null, loading: false });
    } catch (e) {
      set((s) => ({ ...s, error: e as ApiError, loading: false }));
    }
  }, [path, head]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { ...state, reload, setData: (data: T) => set({ data, error: null, loading: false }) };
}

/** Shared form behaviour: busy state, field errors from the server, and focus on the first problem. */
export function useForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const run = async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError('');
    setFields({});
    try {
      return await work();
    } catch (e) {
      const err = e as ApiError;
      setFields(err.fields ?? {});
      setError(err.message);
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 50);
      if (!(e instanceof ApiError)) console.error(e);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, fields, run, setError, setFields };
}
