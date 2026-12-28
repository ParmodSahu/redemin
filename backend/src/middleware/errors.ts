import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found.' } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let status = 500;
  let body: { code: string; message: string; details?: unknown; fields?: Record<string, string> } = {
    code: 'SERVER_ERROR',
    message: 'Something went wrong on our side. Please try again.',
  };
  const e = err as { type?: string; code?: string; status?: number };
  if (err instanceof ZodError) {
    status = 422;
    const fields: Record<string, string> = {};
    for (const i of err.issues) fields[i.path.join('.')] ??= i.message;
    body = {
      code: 'VALIDATION',
      message:
        err.issues.length === 1 && !err.issues[0]!.path.length
          ? err.issues[0]!.message
          : 'Please check the highlighted fields.',
      fields,
    };
  } else if (err instanceof AppError) {
    status = err.status;
    body = { code: err.code, message: err.message, details: err.details };
  } else if (err instanceof multer.MulterError) {
    status = 400;
    body = {
      code: 'UPLOAD',
      message:
        err.code === 'LIMIT_FILE_SIZE' ? 'Each image must be 5 MB or smaller.' : 'Upload up to 8 images at a time.',
    };
  } else if (e.type === 'entity.parse.failed' || e.type === 'entity.too.large') {
    status = e.status ?? 400;
    body = { code: 'BAD_REQUEST', message: 'The request could not be read.' };
  } else if (e.code === 'P2002') {
    status = 409;
    body = { code: 'DUPLICATE', message: 'That name, code, SKU or web address is already in use.' };
  } else if (e.code === 'P2025') {
    status = 404;
    body = { code: 'NOT_FOUND', message: 'Not found.' };
  } else if (e.code === 'P2003') {
    status = 409;
    body = { code: 'IN_USE', message: 'This is still used elsewhere, so it cannot be removed.' };
  }
  if (status >= 500) console.error(`[error] ${req.method} ${req.path}`, err);
  res.status(status).json({ error: body });
}
