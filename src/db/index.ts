import { platform } from '../server/platform.ts';
import type { AppDatabase } from '../server/platform-types.ts';

/**
 * The database is created on first use, so environment variables loaded at
 * startup are always in place and nothing connects at import time.
 */
let instance: AppDatabase | null = null;

function database(): AppDatabase {
  if (!instance) instance = platform.createDatabase();
  return instance;
}

export const db: AppDatabase = new Proxy({} as AppDatabase, {
  get(_target, prop) {
    const real = database() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});
