import { defaultSettings, settingsSchemas, type Settings, type SettingsKey } from '../config/settings.js';
import { integrations } from '../config/env.js';
import { prisma, upserting } from '../lib/prisma.js';

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(): Promise<Settings> {
  if (cache && Date.now() - cache.at < 5000) return cache.value;
  const rows = await prisma.websiteSetting.findMany();
  const value = structuredClone(defaultSettings) as Record<string, unknown>;
  for (const row of rows) {
    const key = row.key as SettingsKey;
    if (!(key in settingsSchemas)) continue;
    const merged = { ...defaultSettings[key], ...(row.value as object) };
    // MySQL reorders the keys inside JSON. Parsing puts them back in the order the admin forms show them.
    value[key] = settingsSchemas[key].safeParse(merged).data ?? merged;
  }
  cache = { at: Date.now(), value: value as Settings };
  return cache.value;
}

export async function saveSetting(key: SettingsKey, value: unknown) {
  const parsed = settingsSchemas[key].parse(value);
  await upserting(() =>
    prisma.websiteSetting.upsert({ where: { key }, create: { key, value: parsed }, update: { value: parsed } }),
  );
  cache = null;
  return parsed;
}

export const clearSettingsCache = () => {
  cache = null;
};

/** What the public website may see. Unverified impact figures are removed here, not in the browser. */
export async function publicSettings() {
  const s = await getSettings();
  return {
    ...s,
    sustainability: {
      ...s.sustainability,
      stats: s.sustainability.stats.filter((x) => x.verified && x.source && x.value),
    },
    features: {
      google: integrations.google,
      onlinePayments: s.payments.onlineEnabled && integrations.razorpay,
      testPayments: integrations.razorpay && !integrations.razorpayLive,
    },
  };
}
