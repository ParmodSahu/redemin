import type { NextConfig } from 'next';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// For local work, take the two addresses the website needs from the shared .env. Nothing else in it is read here.
const shared = path.resolve(import.meta.dirname, '../.env');
if (existsSync(shared))
  for (const [, key, value] of readFileSync(shared, 'utf8').matchAll(/^(API_URL|APP_URL)=(.*)$/gm))
    process.env[key!] ||= value!.trim();

const api = process.env.API_URL || 'http://localhost:4000';

const config: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.NEXT_DIST_DIR || '.next',
  turbopack: { root: path.resolve(import.meta.dirname, '..') },
  outputFileTracingRoot: path.resolve(import.meta.dirname, '..'),
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'res.cloudinary.com' }],
    localPatterns: [{ pathname: '/demo/**' }, { pathname: '/api/uploads/**' }],
  },
  // The browser only ever talks to this site. Requests to /api are passed to the backend, so login
  // cookies stay first-party even though the two are hosted separately.
  rewrites: async () => [{ source: '/api/:path*', destination: `${api}/api/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ...(process.env.NODE_ENV === 'production'
          ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
          : []),
      ],
    },
  ],
};
export default config;
