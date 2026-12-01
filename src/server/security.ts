import type { NextFunction, Request, Response } from 'express';
import { isWorkersRuntime } from './platform-types.ts';

/**
 * Production security middleware for the Express server: security headers,
 * a Content-Security-Policy, and small in-memory rate limiters.
 */

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export interface SecurityHeaderOptions {
  isProduction: boolean;
  /** Extra origins the browser may call (e.g. the Neon Auth endpoint). */
  connectOrigins?: Array<string | undefined>;
  /** Origins allowed to embed the app in an iframe (default: none but itself). */
  frameAncestors?: string[];
}

/** The Content-Security-Policy for the web app (without upgrade-insecure-requests). */
export function buildContentSecurityPolicy(options: Pick<SecurityHeaderOptions, 'connectOrigins' | 'frameAncestors'>): string {
  // blob: lets the Android app read exported files the page creates.
  const connect = new Set<string>(["'self'", 'blob:']);
  for (const o of options.connectOrigins || []) {
    const origin = originOf(o);
    if (origin) connect.add(origin);
  }
  // Neon Auth endpoints live on *.neon.tech.
  connect.add('https://*.neon.tech');
  const frameAncestors = ["'self'", ...(options.frameAncestors || [])].join(' ');

  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    `connect-src ${[...connect].join(' ')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${frameAncestors}`,
  ].join('; ');
}

/** Headers sent on every response (the CSP and HSTS are added separately). */
export function baseSecurityHeaders(options: Pick<SecurityHeaderOptions, 'frameAncestors'>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Allows the Google sign-in popup to report back to the opener.
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'X-DNS-Prefetch-Control': 'off',
  };
  // X-Frame-Options can't list other origins; when extra embedders are allowed,
  // the CSP frame-ancestors directive alone governs framing.
  if (!options.frameAncestors?.length) headers['X-Frame-Options'] = 'SAMEORIGIN';
  return headers;
}

export function securityHeaders(options: SecurityHeaderOptions) {
  const csp = buildContentSecurityPolicy(options);
  // Only ask browsers to upgrade sub-requests when the page itself came over HTTPS.
  const secureCsp = `${csp}; upgrade-insecure-requests`;
  const base = baseSecurityHeaders(options);

  return (req: Request, res: Response, next: NextFunction) => {
    for (const [name, value] of Object.entries(base)) res.setHeader(name, value);
    if (options.isProduction) {
      // The dev server injects inline scripts for hot reload, so CSP is production-only.
      res.setHeader('Content-Security-Policy', req.secure ? secureCsp : csp);
      if (req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
    }
    next();
  };
}

/**
 * The visitor's IP address. On Cloudflare the edge sets CF-Connecting-IP (and
 * visitors cannot override it); elsewhere Express's req.ip honours TRUST_PROXY.
 */
export function clientIp(req: Request): string {
  if (isWorkersRuntime()) {
    const header = req.headers['cf-connecting-ip'];
    if (typeof header === 'string' && header) return header;
  }
  return req.ip || 'unknown';
}

export interface RateLimitOptions {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Requests allowed per key within one window. */
  max: number;
  /** Builds the bucket key; defaults to the client IP. */
  key?: (req: Request) => string;
  message?: string;
  /**
   * Optional shared limiter (e.g. Cloudflare's rate limiting binding) checked
   * after the in-memory one, for limits that must hold across server instances.
   */
  shared?: (key: string) => Promise<boolean>;
}

/** Fixed-window, in-memory rate limiter (per server instance / Worker isolate). */
export function rateLimit(options: RateLimitOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = 0;

  // Expired buckets are swept during requests (timers are not allowed at Worker startup).
  const sweep = (now: number) => {
    if (now < nextSweep) return;
    nextSweep = now + Math.max(10_000, options.windowMs);
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  };

  return (req: Request, res: Response, next: NextFunction) => {
    const key = (options.key ? options.key(req) : clientIp(req)) || 'unknown';
    const now = Date.now();
    sweep(now);
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    const remaining = Math.max(0, options.max - bucket.count);
    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.ceil((bucket.resetAt - now) / 1000)));
    const reject = (retryAfterSeconds: number) => {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({ error: options.message || 'Too many requests. Please wait a moment and try again.' });
    };
    if (bucket.count > options.max) {
      return reject(Math.ceil((bucket.resetAt - now) / 1000));
    }
    if (!options.shared) return next();
    options.shared(key).then(
      (allowed) => (allowed ? next() : reject(60)),
      () => next()
    );
  };
}
