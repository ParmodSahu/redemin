'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApp, useForm } from './providers';
import { Field, Notice } from './ui';

interface Extra {
  name: string;
  label: string;
  options?: string[];
  hint?: string;
}
export function MessageForm({
  type,
  extras = [],
  messageLabel,
  button = 'Send message',
}: {
  type: string;
  extras?: Extra[];
  messageLabel: string;
  button?: string;
}) {
  const { user, settings } = useApp();
  const form = useForm();
  const [done, setDone] = useState('');
  if (done)
    return (
      <Notice tone="success" role="status">
        {done}
      </Notice>
    );
  return (
    <form
      noValidate
      key={user?.id ?? 'guest'}
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        const details = Object.fromEntries(extras.filter((x) => f[x.name]).map((x) => [x.label, f[x.name]!]));
        const r = await form.run(() =>
          api.post('/messages', {
            type: type === 'CONTACT' && f.kind === 'COMPLAINT' ? 'COMPLAINT' : type,
            name: f.name,
            email: f.email,
            phone: f.phone,
            subject: f.subject,
            message: f.message,
            website: f.website,
            ...(extras.length && { details }),
          }),
        );
        if (r) setDone(r.message);
      }}
    >
      {form.error && <Notice tone="error">{form.error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Name"
          name="name"
          required
          autoComplete="name"
          defaultValue={user?.fullName}
          error={form.fields.name}
        />
        <Field
          label="Email"
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={user?.email}
          error={form.fields.email}
        />
      </div>
      <Field
        label="Mobile number"
        name="phone"
        type="tel"
        autoComplete="tel"
        defaultValue={user?.phone ?? ''}
        error={form.fields.phone}
      />
      {type === 'CONTACT' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What is it about?">
            {(a) => (
              <select {...a} name="kind" className="field">
                <option value="CONTACT">A question</option>
                <option value="COMPLAINT">A problem with an order</option>
              </select>
            )}
          </Field>
          <Field label="Subject or order number" name="subject" error={form.fields.subject} />
        </div>
      )}
      {extras.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {extras.map((x) =>
            x.options ? (
              <Field key={x.name} label={x.label}>
                {(a) => (
                  <select {...a} name={x.name} className="field">
                    {x.options!.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                )}
              </Field>
            ) : (
              <Field key={x.name} label={x.label} name={x.name} hint={x.hint} maxLength={300} />
            ),
          )}
        </div>
      )}
      <Field label={messageLabel} error={form.fields.message}>
        {(a) => <textarea {...a} name="message" required className="field" maxLength={4000} />}
      </Field>
      <div className="hidden" aria-hidden>
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <button className="btn btn-primary" disabled={form.busy}>
        {form.busy ? 'Sending' : button}
      </button>
      <p className="text-sm text-ink-soft">We reply by email from {settings.brand.email}.</p>
    </form>
  );
}
