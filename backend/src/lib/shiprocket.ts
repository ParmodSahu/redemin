import { env, integrations } from '../config/env.js';

/** Optional courier integration. Every call returns null on failure so the shop keeps working without it. */
let token: { value: string; expires: number } | null = null;
const BASE = 'https://apiv2.shiprocket.in/v1/external';

async function request<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  if (!integrations.shiprocket) return null;
  try {
    if (!token || token.expires < Date.now()) {
      const res = await fetch(`${BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ email: env.SHIPROCKET_EMAIL, password: env.SHIPROCKET_PASSWORD }),
      });
      const data = (await res.json()) as { token?: string };
      if (!data.token) return null;
      token = { value: data.token, expires: Date.now() + 8 * 86400_000 };
    }
    const res = await fetch(BASE + path, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${token.value}` },
      signal: AbortSignal.timeout(8000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function courierServiceability(pincode: string, cod: boolean) {
  const q = new URLSearchParams({
    pickup_postcode: env.SHIPROCKET_PICKUP_PIN ?? '',
    delivery_postcode: pincode,
    cod: cod ? '1' : '0',
    weight: '1',
  });
  const data = await request<{ data?: { available_courier_companies?: { estimated_delivery_days?: string }[] } }>(
    `/courier/serviceability/?${q}`,
  );
  if (!data) return null;
  const couriers = data.data?.available_courier_companies ?? [];
  return {
    serviceable: couriers.length > 0,
    days:
      couriers
        .map((c) => Number(c.estimated_delivery_days))
        .filter(Boolean)
        .sort((a, b) => a - b)[0] ?? null,
  };
}

export interface CourierScan {
  status: string;
  location: string;
  at: string;
}
export async function courierTracking(awb: string): Promise<CourierScan[] | null> {
  const data = await request<{
    tracking_data?: { shipment_track_activities?: { activity: string; location: string; date: string }[] | null };
  }>(`/courier/track/awb/${encodeURIComponent(awb)}`);
  return (
    data?.tracking_data?.shipment_track_activities?.map((a) => ({
      status: a.activity,
      location: a.location,
      at: a.date,
    })) ?? null
  );
}
