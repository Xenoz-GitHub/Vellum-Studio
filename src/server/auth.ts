import crypto from 'node:crypto';

/**
 * Server-side identity verification.
 *
 * - JWTs issued by Neon Auth are verified cryptographically against the
 *   published JWKS (Ed25519 / RSA / ECDSA), with exp/nbf/iss checks.
 * - Opaque Better Auth session tokens are validated by asking Neon Auth's
 *   /get-session endpoint (never trusted on their own).
 * - Guest workspaces use HMAC-signed, per-visitor tokens so guests never share
 *   data with each other.
 */

const DEFAULT_NEON_AUTH_URL = 'https://ep-solitary-butterfly-bdmhkkvn.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth';

export function neonAuthBaseUrl(): string {
  return (process.env.NEON_AUTH_URL || process.env.VITE_NEON_AUTH_URL || DEFAULT_NEON_AUTH_URL).replace(/\/+$/, '');
}

export interface VerifiedIdentity {
  uid: string;
  email: string;
  name?: string;
  emailVerified: boolean;
}

// ----------------------------------------------------------------------------- JWT

interface Jwk extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
}

export type JwksResolver = (kid: string | undefined, forceRefresh: boolean) => Promise<Jwk[]>;

let jwksCache: { keys: Jwk[]; fetchedAt: number } | null = null;

const defaultJwksResolver: JwksResolver = async (_kid, forceRefresh) => {
  const fresh = jwksCache && Date.now() - jwksCache.fetchedAt < 10 * 60 * 1000;
  if (fresh && !forceRefresh) return jwksCache!.keys;
  // Avoid hammering the JWKS endpoint when an unknown kid is presented repeatedly.
  if (forceRefresh && jwksCache && Date.now() - jwksCache.fetchedAt < 30 * 1000) return jwksCache.keys;
  const res = await fetch(`${neonAuthBaseUrl()}/.well-known/jwks.json`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`JWKS fetch failed (${res.status})`);
  const body = (await res.json()) as { keys?: Jwk[] };
  jwksCache = { keys: Array.isArray(body.keys) ? body.keys : [], fetchedAt: Date.now() };
  return jwksCache.keys;
};

const B64URL = /^[A-Za-z0-9_-]+$/;

function decodeJson(segment: string): Record<string, unknown> | null {
  try {
    const value = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// WebCrypto parameters per JWT algorithm (works the same on Node.js and Cloudflare Workers).
const JWT_ALGORITHMS: Record<string, { importParams: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams; verifyParams: AlgorithmIdentifier | RsaPssParams | EcdsaParams }> = {
  EdDSA: { importParams: { name: 'Ed25519' }, verifyParams: { name: 'Ed25519' } },
  RS256: { importParams: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyParams: { name: 'RSASSA-PKCS1-v1_5' } },
  PS256: { importParams: { name: 'RSA-PSS', hash: 'SHA-256' }, verifyParams: { name: 'RSA-PSS', saltLength: 32 } },
  // JWT ES256 signatures are raw r||s, which is WebCrypto's ECDSA format.
  ES256: { importParams: { name: 'ECDSA', namedCurve: 'P-256' }, verifyParams: { name: 'ECDSA', hash: 'SHA-256' } },
};

async function verifySignature(alg: string, data: Uint8Array, signature: Uint8Array, jwk: Jwk): Promise<boolean> {
  const params = JWT_ALGORITHMS[alg];
  if (!params) return false;
  const { kty, crv, x, y, n, e } = jwk as Record<string, string | undefined>;
  const publicJwk = Object.fromEntries(Object.entries({ kty, crv, x, y, n, e }).filter(([, v]) => v !== undefined));
  const key = await globalThis.crypto.subtle.importKey('jwk', publicJwk as JsonWebKey, params.importParams, false, ['verify']);
  return globalThis.crypto.subtle.verify(params.verifyParams, key, signature as BufferSource, data as BufferSource);
}

export function looksLikeJwt(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((p) => p.length > 0 && B64URL.test(p));
}

export async function verifyJwt(token: string, resolver: JwksResolver = defaultJwksResolver): Promise<VerifiedIdentity | null> {
  if (!looksLikeJwt(token)) return null;
  const [h, p, s] = token.split('.');
  const header = decodeJson(h);
  const payload = decodeJson(p);
  if (!header || !payload) return null;
  const alg = String(header.alg || '');
  if (!Object.hasOwn(JWT_ALGORITHMS, alg)) return null; // rejects "none" and HMAC algs
  const kid = typeof header.kid === 'string' ? header.kid : undefined;

  const pickKey = (keys: Jwk[]) => keys.find((k) => (kid ? k.kid === kid : true) && (!k.alg || k.alg === alg));
  let jwk = pickKey(await resolver(kid, false));
  if (!jwk) jwk = pickKey(await resolver(kid, true));
  if (!jwk) return null;

  let valid = false;
  try {
    valid = await verifySignature(alg, new TextEncoder().encode(`${h}.${p}`), new Uint8Array(Buffer.from(s, 'base64url')), jwk);
  } catch {
    valid = false;
  }
  if (!valid) return null;

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < now - 30) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 30) return null;
  const expectedIssuer = process.env.NEON_AUTH_ISSUER;
  if (expectedIssuer) {
    if (payload.iss !== expectedIssuer) return null;
  } else if (typeof payload.iss === 'string') {
    try {
      if (new URL(payload.iss).origin !== new URL(neonAuthBaseUrl()).origin) return null;
    } catch {
      return null;
    }
  }
  const sub = typeof payload.sub === 'string' ? payload.sub : typeof payload.id === 'string' ? payload.id : '';
  if (!sub) return null;
  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    name: typeof payload.name === 'string' ? payload.name : undefined,
    emailVerified: payload.email_verified === true || payload.emailVerified === true,
  };
}

// ----------------------------------------------------------------------------- Session tokens

async function verifySessionWithNeonAuth(token: string): Promise<VerifiedIdentity | null> {
  const res = await fetch(`${neonAuthBaseUrl()}/get-session`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => null)) as {
    session?: { expiresAt?: string };
    user?: { id?: string; email?: string; name?: string; emailVerified?: boolean };
  } | null;
  const user = data?.user;
  if (!user?.id) return null;
  if (data?.session?.expiresAt && new Date(data.session.expiresAt).getTime() < Date.now()) return null;
  return { uid: user.id, email: user.email || '', name: user.name, emailVerified: user.emailVerified === true };
}

// ----------------------------------------------------------------------------- Cache + entry point

const identityCache = new Map<string, { identity: VerifiedIdentity | null; until: number }>();

function cacheKey(token: string): string {
  return crypto.createHash('sha256').update(token).digest('base64url');
}

export async function verifyAuthToken(token: string): Promise<VerifiedIdentity | null> {
  if (!token || token.length > 8192) return null;
  const key = cacheKey(token);
  const hit = identityCache.get(key);
  if (hit && hit.until > Date.now()) return hit.identity;

  let identity: VerifiedIdentity | null = null;
  try {
    identity = looksLikeJwt(token) ? await verifyJwt(token) : await verifySessionWithNeonAuth(token);
  } catch (error) {
    console.error('Auth verification failed:', (error as Error).message);
    identity = null;
  }

  if (identityCache.size > 5000) identityCache.clear();
  identityCache.set(key, { identity, until: Date.now() + (identity ? 60_000 : 10_000) });
  return identity;
}

// ----------------------------------------------------------------------------- Guest workspaces

let ephemeralGuestSecret: string | null = null;

function guestSecret(): string {
  if (process.env.GUEST_TOKEN_SECRET) return process.env.GUEST_TOKEN_SECRET;
  // Derive a stable secret from the database credentials (never sent to clients).
  const material =
    process.env.DATABASE_URL ||
    [process.env.SQL_USER, process.env.SQL_PASSWORD, process.env.SQL_HOST, process.env.SQL_DB_NAME].filter(Boolean).join('|');
  if (material) return crypto.createHash('sha256').update(`vellum-guest-v1:${material}`).digest('hex');
  if (!ephemeralGuestSecret) {
    ephemeralGuestSecret = crypto.randomBytes(32).toString('hex');
    console.warn('GUEST_TOKEN_SECRET is not set; guest workspaces will reset when the server restarts.');
  }
  return ephemeralGuestSecret;
}

function signGuest(uid: string): string {
  return crypto.createHmac('sha256', guestSecret()).update(uid).digest('base64url');
}

export function issueGuestToken(): { token: string; uid: string } {
  const uid = `guest-${crypto.randomUUID()}`;
  return { uid, token: `${uid}.${signGuest(uid)}` };
}

const GUEST_UID = /^guest-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function verifyGuestToken(token: string): string | null {
  if (!token || token.length > 200) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const uid = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!GUEST_UID.test(uid)) return null;
  const expected = Buffer.from(signGuest(uid));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  return uid;
}

// ----------------------------------------------------------------------------- Share link secrets

const SHARE_PBKDF2_ITERATIONS = 20_000;

/**
 * The password is first keyed with a server secret (so a database leak alone is
 * not enough to guess passwords offline), then stretched with salted PBKDF2.
 * The work factor stays small enough for the Workers Free CPU limit; online
 * guessing is rate limited separately.
 */
function sharePasswordKey(password: string): Buffer {
  return crypto.createHmac('sha256', `share-password:${guestSecret()}`).update(password).digest();
}

/** Share-link password hash: "pbkdf2$<iterations>$<salt>$<hash>". */
export function hashSharePassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(sharePasswordKey(password), salt, SHARE_PBKDF2_ITERATIONS, 32, 'sha256');
  return `pbkdf2$${SHARE_PBKDF2_ITERATIONS}$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}

/** Constant-time check; also accepts earlier scrypt and unsalted SHA-256 hashes. */
export function verifySharePassword(password: string, stored: string): boolean {
  let expected: Buffer;
  let actual: Buffer;
  if (stored.startsWith('pbkdf2$')) {
    const [, iterStr, saltB64, hashB64] = stored.split('$');
    const iterations = Number(iterStr);
    if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 1_000_000 || !saltB64 || !hashB64) return false;
    expected = Buffer.from(hashB64, 'base64url');
    actual = crypto.pbkdf2Sync(sharePasswordKey(password), Buffer.from(saltB64, 'base64url'), iterations, expected.length, 'sha256');
  } else if (stored.startsWith('scrypt$')) {
    const [, saltB64, hashB64] = stored.split('$');
    if (!saltB64 || !hashB64) return false;
    expected = Buffer.from(hashB64, 'base64url');
    actual = crypto.scryptSync(password, Buffer.from(saltB64, 'base64url'), expected.length);
  } else {
    expected = Buffer.from(stored, 'hex');
    actual = crypto.createHash('sha256').update(password).digest();
  }
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

/** Short-lived proof that a visitor entered a share link's password. */
export function issueShareUnlock(shareToken: string, ttlMs = 12 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const sig = crypto.createHmac('sha256', guestSecret()).update(`share:${shareToken}:${exp}`).digest('base64url');
  return `${exp}.${sig}`;
}

export function verifyShareUnlock(shareToken: string, unlock: string | undefined): boolean {
  if (!unlock) return false;
  const [expStr, sig] = unlock.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Date.now() || !sig) return false;
  const expected = Buffer.from(crypto.createHmac('sha256', guestSecret()).update(`share:${shareToken}:${exp}`).digest('base64url'));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}
