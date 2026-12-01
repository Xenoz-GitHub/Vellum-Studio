import { env } from 'cloudflare:workers';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from '../db/schema.ts';
import { SAFE_KEY, mimeForName, type AppDatabase, type Platform, type SharedLimiter } from './platform-types.ts';

/**
 * Cloudflare Workers platform: uploads in Workers KV, bundled images read from
 * the static assets, Postgres over Neon's HTTP driver (one fetch per query, so
 * nothing is shared between requests).
 */

interface KvNamespace {
  put(key: string, value: ArrayBuffer | Uint8Array, options?: { metadata?: Record<string, string> }): Promise<void>;
  getWithMetadata<M>(key: string, type: 'arrayBuffer'): Promise<{ value: ArrayBuffer | null; metadata: M | null }>;
  delete(key: string): Promise<void>;
}

interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const bindings = env as unknown as { UPLOADS: KvNamespace; ASSETS: AssetsFetcher } & Record<SharedLimiter, RateLimiter | undefined>;

export const platform: Platform = {
  name: 'workers',

  uploads: {
    async put(key, bytes, contentType) {
      if (!SAFE_KEY.test(key)) throw new Error('Invalid upload key');
      await bindings.UPLOADS.put(key, bytes, { metadata: { contentType } });
    },
    async get(key) {
      if (!SAFE_KEY.test(key)) return null;
      const { value, metadata } = await bindings.UPLOADS.getWithMetadata<{ contentType?: string }>(key, 'arrayBuffer');
      if (!value) return null;
      return { bytes: new Uint8Array(value), contentType: metadata?.contentType || mimeForName(key) };
    },
    async delete(key) {
      if (!SAFE_KEY.test(key)) return;
      await bindings.UPLOADS.delete(key);
    },
  },

  async readBundledAsset(relativePath) {
    const clean = relativePath.split('/').filter((part) => part && part !== '.' && part !== '..').join('/');
    if (!clean) return null;
    const res = await bindings.ASSETS.fetch(new Request(`https://assets.local/src/assets/${clean}`));
    // Unknown paths fall back to the app's index.html; only accept real images.
    if (!res.ok || !(res.headers.get('content-type') || '').startsWith('image/')) return null;
    return new Uint8Array(await res.arrayBuffer());
  },

  createDatabase() {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not configured');
    return drizzle(neon(url), { schema }) as unknown as AppDatabase;
  },

  async allowRequest(limiter, key) {
    const binding = bindings[limiter];
    if (!binding) return true;
    try {
      return (await binding.limit({ key })).success;
    } catch {
      return true; // never lock people out because the limiter itself failed
    }
  },
};
