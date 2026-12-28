'use client';
import { Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { safePath } from '@/lib/format';
import type { User } from '@/lib/types';
import { useApp, useForm } from './providers';
import { Field, Loading, Notice } from './ui';

export function Password({
  label,
  name,
  error,
  hint,
  auto = 'current-password',
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  auto?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint}>
      {(a) => (
        <div className="relative">
          <input {...a} name={name} type={show ? 'text' : 'password'} autoComplete={auto} className="field pr-12" />
          <button
            type="button"
            className="icon-btn absolute top-0.5 right-0.5 text-ink-soft"
            onClick={() => setShow(!show)}
            aria-label={show ? 'Hide password' : 'Show password'}
            aria-pressed={show}
          >
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
      )}
    </Field>
  );
}
const Shell = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="wrap flex justify-center py-12">
    <div className="card w-full max-w-md overflow-hidden">
      <div className="cloth px-6 pt-6 pb-5 sm:px-8">
        <h1 className="text-3xl text-white!">{title}</h1>
      </div>
      <div className="seam mt-1.5" />
      <div className="space-y-5 p-6 sm:p-8">{children}</div>
    </div>
  </div>
);
const data = (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
};
const GOOGLE_ERRORS: Record<string, string> = {
  ADMIN_PASSWORD_REQUIRED: 'Administrators must sign in with a password.',
  ACCOUNT_INACTIVE: 'This account has been deactivated. Contact us for help.',
};

function Google({ next }: { next: string }) {
  const { settings } = useApp();
  return settings.features.google ? (
    <>
      <div className="flex items-center gap-3 text-sm text-ink-soft">
        <span className="flex-1 border-t border-line" />
        or
        <span className="flex-1 border-t border-line" />
      </div>
      <a
        className="btn btn-outline w-full"
        href={`/api/auth/google?next=${encodeURIComponent(next)}`}
        onClick={() => {
          try {
            localStorage.setItem('rd_signed_in', 'true');
          } catch {
            /* unavailable */
          }
        }}
      >
        Continue with Google
      </a>
    </>
  ) : null;
}

export function LoginView({ admin = false }: { admin?: boolean }) {
  const { user, signIn } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const form = useForm();
  const [creds, setCreds] = useState<Record<string, unknown> | null>(null);
  const next = safePath(params.get('next'), admin ? '/admin' : '/account');
  useEffect(() => {
    if (user && (!admin || user.role === 'ADMIN')) router.replace(next);
  }, [user, next, router, admin]);
  const submit = async (body: Record<string, unknown>) => {
    const r = await form.run(async () => {
      try {
        return await api.post<{ user: User }>('/auth/login', body);
      } catch (e: any) {
        if (e.code === 'TOTP_REQUIRED') {
          setCreds(body);
          return null;
        }
        throw e;
      }
    });
    if (r) await signIn(r.user);
  };
  const googleError = params.get('error');
  return (
    <Shell title={admin ? 'Admin sign-in' : 'Log in'}>
      {googleError && !form.error && (
        <Notice tone="error">
          {GOOGLE_ERRORS[googleError] ?? 'Google sign-in did not complete. Please try again.'}
        </Notice>
      )}
      {form.error && <Notice tone="error">{form.error}</Notice>}
      {creds ? (
        <form noValidate className="space-y-4" onSubmit={(e) => submit({ ...creds, totp: data(e).totp })}>
          <Field
            label="Code from your authenticator app"
            name="totp"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
          />
          <button className="btn btn-primary w-full" disabled={form.busy}>
            Confirm code
          </button>
          <button type="button" className="link" onClick={() => setCreds(null)}>
            Start again
          </button>
        </form>
      ) : (
        <form
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            const d = data(e);
            void submit({ email: d.email, password: d.password, remember: d.remember === 'on', admin });
          }}
        >
          <Field label="Email" name="email" type="email" required autoComplete="username" error={form.fields.email} />
          <Password label="Password" name="password" error={form.fields.password} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            {admin ? (
              <span />
            ) : (
              <label className="flex min-h-9 items-center gap-2">
                <input type="checkbox" name="remember" className="size-[1.125rem] accent-denim" />
                Remember me
              </label>
            )}
            <Link href="/forgot-password" className="link text-sm">
              Forgot password?
            </Link>
          </div>
          <button className="btn btn-primary w-full" disabled={form.busy}>
            {form.busy ? 'Logging in' : 'Log in'}
          </button>
        </form>
      )}
      {!admin && !creds && (
        <>
          <Google next={next} />
          <p>
            New here?{' '}
            <Link href="/register" className="link">
              Create an account
            </Link>
          </p>
        </>
      )}
    </Shell>
  );
}
export function RegisterView() {
  const form = useForm();
  const [done, setDone] = useState('');
  if (done)
    return (
      <Shell title="Check your email">
        <p role="status">{done}</p>
        <p className="text-ink-soft">The link works for 24 hours. If it does not arrive, look in your spam folder.</p>
        <Link href="/login" className="btn btn-primary">
          Go to log in
        </Link>
      </Shell>
    );
  return (
    <Shell title="Create an account">
      {form.error && <Notice tone="error">{form.error}</Notice>}
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          const d = data(e);
          const r = await form.run(() => api.post('/auth/register', { ...d, acceptTerms: d.acceptTerms === 'on' }));
          if (r) setDone(r.message);
        }}
      >
        <Field label="Full name" name="fullName" required autoComplete="name" error={form.fields.fullName} />
        <Field label="Email" name="email" type="email" required autoComplete="email" error={form.fields.email} />
        <Field label="Mobile number" name="phone" type="tel" required autoComplete="tel" error={form.fields.phone} />
        <Password
          label="Password"
          name="password"
          auto="new-password"
          error={form.fields.password}
          hint="At least 10 characters. A short sentence works well."
        />
        <Password
          label="Confirm password"
          name="confirmPassword"
          auto="new-password"
          error={form.fields.confirmPassword}
        />
        <div>
          <label className="flex gap-2.5">
            <input
              type="checkbox"
              name="acceptTerms"
              aria-invalid={Boolean(form.fields.acceptTerms)}
              className="mt-1 size-[1.125rem] shrink-0 accent-denim"
            />
            <span>
              I accept the{' '}
              <Link href="/terms" className="link">
                terms and conditions
              </Link>{' '}
              and{' '}
              <Link href="/privacy-policy" className="link">
                privacy policy
              </Link>
            </span>
          </label>
          {form.fields.acceptTerms && <p className="mt-1 text-sm font-medium text-danger">{form.fields.acceptTerms}</p>}
        </div>
        <button className="btn btn-primary w-full" disabled={form.busy}>
          {form.busy ? 'Creating account' : 'Create account'}
        </button>
      </form>
      <Google next="/account" />
      <p>
        Already registered?{' '}
        <Link href="/login" className="link">
          Log in
        </Link>
      </p>
    </Shell>
  );
}
export function ForgotView() {
  const form = useForm();
  const [done, setDone] = useState('');
  return (
    <Shell title="Forgot password">
      {done ? (
        <Notice tone="success" role="status">
          {done}
        </Notice>
      ) : (
        <>
          <p>Enter your email and we will send you a link to choose a new password.</p>
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              const d = data(e);
              const r = await form.run(() => api.post('/auth/forgot-password', d));
              if (r) setDone(r.message);
            }}
          >
            <Field label="Email" name="email" type="email" required autoComplete="email" error={form.fields.email} />
            <button className="btn btn-primary w-full" disabled={form.busy}>
              Send reset link
            </button>
          </form>
        </>
      )}
      <Link href="/login" className="link">
        Back to log in
      </Link>
    </Shell>
  );
}
/** Reads a one-time token, then removes it from the address bar so it is not left in history. */
function useToken() {
  const [token, setToken] = useState<string | null>();
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('token');
    setToken((old) => old ?? t);
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return token;
}
export function ResetView() {
  const token = useToken();
  const form = useForm();
  const [done, setDone] = useState('');
  return (
    <Shell title="Choose a new password">
      {done ? (
        <>
          <Notice tone="success" role="status">
            {done}
          </Notice>
          <Link href="/login" className="btn btn-primary">
            Log in
          </Link>
        </>
      ) : token === null ? (
        <>
          <Notice tone="error">This link is incomplete.</Notice>
          <Link href="/forgot-password" className="link">
            Request a new link
          </Link>
        </>
      ) : (
        <>
          {form.error && <Notice tone="error">{form.error}</Notice>}
          <form
            noValidate
            className="space-y-4"
            onSubmit={async (e) => {
              const d = data(e);
              const r = await form.run(() => api.post('/auth/reset-password', { ...d, token }));
              if (r) setDone(r.message);
            }}
          >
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
            <button className="btn btn-primary w-full" disabled={form.busy || !token}>
              Change password
            </button>
          </form>
        </>
      )}
    </Shell>
  );
}
function useOnce(token: string | null | undefined, path: string) {
  const [state, set] = useState<{ ok: boolean; text: string } | null>(null);
  const sent = useRef(false);
  useEffect(() => {
    if (token === undefined || sent.current) return;
    sent.current = true;
    if (!token) return set({ ok: false, text: 'This link is incomplete.' });
    api.post(path, { token }).then(
      (r) => set({ ok: true, text: r.message }),
      (e) => set({ ok: false, text: e.message }),
    );
  }, [token, path]);
  return state;
}
export function VerifyView() {
  const s = useOnce(useToken(), '/auth/verify-email');
  return (
    <Shell title="Confirm your email">
      {s ? (
        <>
          <Notice tone={s.ok ? 'success' : 'error'} role="status">
            {s.text}
          </Notice>
          <Link href="/login" className="btn btn-primary">
            Log in
          </Link>
        </>
      ) : (
        <Loading rows={2} />
      )}
    </Shell>
  );
}
export function UnsubscribeView() {
  const s = useOnce(useToken(), '/newsletter/unsubscribe');
  return (
    <Shell title="Newsletter">
      {s ? (
        <Notice tone={s.ok ? 'success' : 'error'} role="status">
          {s.text}
        </Notice>
      ) : (
        <Loading rows={2} />
      )}
    </Shell>
  );
}
