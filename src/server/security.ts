import type { NextFunction, Request, Response } from 'express';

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

export function securityHeaders(options: SecurityHeaderOptions) {
  const connect = new Set<string>(["'self'"]);
  for (const o of options.connectOrigins || []) {
    const origin = originOf(o);
    if (origin) connect.add(origin);
  }
  // Neon Auth endpoints live on *.neon.tech.
  connect.add('https://*.neon.tech');
  const frameAncestors = ["'self'", ...(options.frameAncestors || [])].join(' ');

  const csp = [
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
  // Only ask browsers to upgrade sub-requests when the page itself came over HTTPS.
  const secureCsp = `${csp}; upgrade-insecure-requests`;

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // X-Frame-Options can't list other origins; when extra embedders are allowed,
    // the CSP frame-ancestors directive alone governs framing.
    if (!options.frameAncestors?.length) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    // Allows the Google sign-in popup to report back to the opener.
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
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

export interface RateLimitOptions {
  /** Window length in milliseconds. */
  windowMs: number;
  /** Requests allowed per key within one window. */
  max: number;
  /** Builds the bucket key; defaults to the client IP. */
  key?: (req: Request) => string;
  message?: string;
}

/** Fixed-window, in-memory rate limiter (per server instance). */
export function rateLimit(options: RateLimitOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, Math.max(10_000, options.windowMs));
  sweep.unref?.();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = (options.key ? options.key(req) : req.ip) || 'unknown';
    const now = Date.now();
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
    if (bucket.count > options.max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: options.message || 'Too many requests. Please wait a moment and try again.' });
    }
    next();
  };
}
