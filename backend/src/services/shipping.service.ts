import { prisma } from '../lib/prisma.js';
import { integrations } from '../config/env.js';
import { courierServiceability } from '../lib/shiprocket.js';
import { getSettings } from './settings.service.js';

export interface Serviceability {
  pincode: string;
  serviceable: boolean;
  codAllowed: boolean;
  surcharge: number;
  from: Date | null;
  to: Date | null;
}

const addDays = (n: number) => new Date(Date.now() + n * 86400_000);

export async function checkPincode(pincode: string): Promise<Serviceability> {
  const { shipping } = await getSettings();
  const prefixes = Array.from({ length: 6 }, (_, i) => pincode.slice(0, i + 1));
  const areas = await prisma.serviceArea.findMany({ where: { prefix: { in: prefixes } } });
  const area = areas.sort((a, b) => b.prefix.length - a.prefix.length)[0];
  let serviceable = area ? area.isActive : shipping.deliverEverywhere;
  let min = area?.minDays ?? shipping.minDays;
  let max = area?.maxDays ?? shipping.maxDays;
  if (serviceable && integrations.shiprocket) {
    const courier = await courierServiceability(pincode, false);
    if (courier) {
      serviceable = courier.serviceable;
      if (courier.days) {
        min = Math.max(min, courier.days);
        max = Math.max(max, courier.days + 2);
      }
    }
  }
  max = Math.max(min, max);
  return {
    pincode,
    serviceable,
    codAllowed: serviceable && (area?.codAllowed ?? true),
    surcharge: serviceable ? (area?.surcharge ?? 0) : 0,
    from: serviceable ? addDays(min) : null,
    to: serviceable ? addDays(max) : null,
  };
}
