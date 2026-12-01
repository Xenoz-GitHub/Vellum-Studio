import fs from 'node:fs/promises';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from '../db/schema.ts';
import { SAFE_KEY, mimeForName, type Platform } from './platform-types.ts';

/** Node.js platform: uploads on local disk, Postgres through a connection pool. */

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const BUNDLED_ASSETS_DIR = path.resolve(process.cwd(), 'src', 'assets');

function isInsideDir(dir: string, target: string): boolean {
  const rel = path.relative(dir, target);
  return Boolean(rel) && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function uploadPath(key: string): string {
  if (!SAFE_KEY.test(key)) throw new Error('Invalid upload key');
  return path.join(UPLOADS_DIR, key);
}

export const platform: Platform = {
  name: 'node',

  uploads: {
    async put(key, bytes) {
      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      await fs.writeFile(uploadPath(key), bytes);
    },
    async get(key) {
      if (!SAFE_KEY.test(key)) return null;
      try {
        const bytes = await fs.readFile(uploadPath(key));
        return { bytes: new Uint8Array(bytes), contentType: mimeForName(key) };
      } catch {
        return null;
      }
    },
    async delete(key) {
      if (!SAFE_KEY.test(key)) return;
      await fs.unlink(uploadPath(key)).catch(() => undefined);
    },
  },

  async readBundledAsset(relativePath) {
    const target = path.resolve(BUNDLED_ASSETS_DIR, relativePath);
    if (!isInsideDir(BUNDLED_ASSETS_DIR, target)) return null;
    try {
      return new Uint8Array(await fs.readFile(target));
    } catch {
      return null;
    }
  },

  createDatabase() {
    const connectionString =
      process.env.DATABASE_URL ||
      `postgresql://${process.env.SQL_USER}:${process.env.SQL_PASSWORD}@${process.env.SQL_HOST}/${process.env.SQL_DB_NAME}`;
    // TLS certificates are verified by default. Only set DB_SSL_REJECT_UNAUTHORIZED=false
    // for a database that uses a self-signed certificate on a trusted private network.
    const verifyTls = process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false';
    const pool = new pg.Pool({
      connectionString,
      ssl: process.env.DATABASE_URL ? { rejectUnauthorized: verifyTls } : undefined,
      max: 10,
      connectionTimeoutMillis: 15000,
    });
    pool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err.message);
    });
    return drizzle(pool, { schema });
  },

  async allowRequest() {
    return true;
  },
};
