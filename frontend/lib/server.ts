import 'server-only';
import { cache } from 'react';
import type { SiteSettings } from './types';

const API = process.env.API_URL || 'http://localhost:4000';
export const SITE_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(
  /\/$/,
  '',
);

/** Public data for server-rendered pages, cached briefly so a busy page does not hit the database every time. */
export async function get<T>(path: string, seconds = 15): Promise<T | null> {
  const res = await fetch(`${API}/api${path}`, { next: { revalidate: seconds } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`API ${res.status} for ${path}`);
  return res.json();
}
export const getSettings = cache(async () => (await get<SiteSettings>('/settings'))!);
