import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { env, integrations, isProd } from '../config/env.js';
import { AppError, badRequest } from '../utils/errors.js';

export const uploadsDir = path.resolve(
  process.cwd(),
  process.cwd().endsWith('backend') ? 'uploads' : 'backend/uploads',
);

/**
 * Decodes and re-encodes every upload. This proves the file really is an image, strips metadata
 * (including GPS position) and discards anything hidden inside it.
 */
export async function normaliseImage(input: Buffer) {
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000, failOn: 'error' });
    const { format } = await image.metadata();
    if (!format || !['jpeg', 'png', 'webp', 'heif'].includes(format)) throw new Error('format');
    return await image
      .rotate()
      .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 86 })
      .toBuffer();
  } catch {
    throw badRequest('Upload a JPG, PNG, WebP or AVIF image.', 'INVALID_IMAGE');
  }
}

export async function storeImage(
  input: Buffer,
  folder = 'products',
): Promise<{ url: string; publicId: string | null }> {
  const image = await normaliseImage(input);
  if (integrations.cloudinary) {
    const params: Record<string, string> = {
      folder: `redenim/${folder}`,
      timestamp: String(Math.floor(Date.now() / 1000)),
    };
    const toSign =
      Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join('&') + env.CLOUDINARY_API_SECRET;
    const form = new FormData();
    for (const [k, v] of Object.entries(params)) form.append(k, v);
    form.append('api_key', env.CLOUDINARY_API_KEY!);
    form.append('signature', createHash('sha1').update(toSign).digest('hex'));
    form.append('file', new Blob([new Uint8Array(image)], { type: 'image/webp' }), 'image.webp');
    const res = await fetch(`https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30000),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { secure_url?: string; public_id?: string } | null;
    if (!res?.ok || !data?.secure_url)
      throw new AppError(
        502,
        'UPLOAD_FAILED',
        'Cloudinary did not accept the image. Check the credentials and try again.',
      );
    return { url: data.secure_url, publicId: data.public_id ?? null };
  }
  if (isProd)
    throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'Set the Cloudinary environment variables to upload images.');
  const name = `${randomUUID()}.webp`;
  await mkdir(uploadsDir, { recursive: true });
  await writeFile(path.join(uploadsDir, name), image);
  return { url: `/api/uploads/${name}`, publicId: null };
}
