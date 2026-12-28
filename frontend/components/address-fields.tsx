import { STATES } from '@/lib/format';
import type { Address } from '@/lib/types';
import { Field } from './ui';
export function AddressFields({
  value: a,
  errors,
  prefix = '',
}: {
  value?: Partial<Address> | null;
  errors: Record<string, string>;
  prefix?: string;
}) {
  const e = (k: string) => errors[prefix + k];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="House or flat number"
        name="house"
        required
        autoComplete="address-line1"
        defaultValue={a?.house}
        error={e('house')}
      />
      <Field
        label="Street or area"
        name="street"
        required
        autoComplete="address-line2"
        defaultValue={a?.street}
        error={e('street')}
      />
      <Field label="Landmark" name="landmark" defaultValue={a?.landmark ?? ''} error={e('landmark')} />
      <Field
        label="PIN code"
        name="pincode"
        required
        inputMode="numeric"
        maxLength={6}
        autoComplete="postal-code"
        defaultValue={a?.pincode}
        error={e('pincode')}
      />
      <Field label="City" name="city" required autoComplete="address-level2" defaultValue={a?.city} error={e('city')} />
      <Field label="State" error={e('state')}>
        {(p) => (
          <select {...p} name="state" autoComplete="address-level1" className="field" defaultValue={a?.state ?? ''}>
            <option value="" disabled>
              Choose a state
            </option>
            {STATES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Country" name="country" value="India" readOnly required className="bg-linen" />
    </div>
  );
}
export const readAddress = (f: FormData) =>
  Object.fromEntries(
    ['house', 'street', 'landmark', 'pincode', 'city', 'state'].map((k) => [k, String(f.get(k) ?? '').trim()]),
  ) as Record<string, string>;
