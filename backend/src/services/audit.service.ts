import type { Request } from 'express';
import { prisma, type Prisma } from '../lib/prisma.js';

export async function audit(req: Request, action: string, entity: string, entityId?: string | null, details?: object) {
  await prisma.auditLog.create({
    data: { userId: req.user?.id, action, entity, entityId, details: details as Prisma.InputJsonValue, ip: req.ip },
  });
}
