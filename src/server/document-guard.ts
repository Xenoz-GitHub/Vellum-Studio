/**
 * Server-side cleanup of design documents before they are stored.
 *
 * Several renderers build SVG markup from element properties (colors, paths).
 * The browser renders those through a sanitizer, but values are also checked
 * here so stored documents never carry markup in fields that should only hold
 * a color or path data.
 */

const COLOR_KEY = /(color|colour|fill|stroke|tint|accent|background|bg|shadow|gradient)$/i;
const PATH_KEY = /^(d|path|pathd|clippathd)$/i;

// Hex, named colors, rgb()/hsl()/oklch() etc. and CSS gradients: letters, digits and a
// few punctuation marks — never quotes, angle brackets, semicolons or backslashes.
const SAFE_COLOR = /^[#a-zA-Z0-9(),.%\s/+-]*$/;
const SAFE_PATH = /^[MmLlHhVvCcSsQqTtAaZzEe0-9.,\s+-]*$/;

const MAX_DEPTH = 40;

function cleanValue(key: string, value: string): string | undefined {
  if (COLOR_KEY.test(key)) {
    if (value.length > 400 || !SAFE_COLOR.test(value) || /url\s*\(|expression/i.test(value)) return undefined;
  } else if (PATH_KEY.test(key)) {
    if (value.length > 20000 || !SAFE_PATH.test(value)) return undefined;
  }
  return value;
}

function walk(node: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(node)) return node.map((item) => walk(item, depth + 1));
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof value === 'string') {
      const cleaned = cleanValue(key, value);
      if (cleaned !== undefined) out[key] = cleaned;
    } else {
      out[key] = walk(value, depth + 1);
    }
  }
  return out;
}

/** Returns a copy of the document with unsafe color/path values removed. */
export function sanitizeDocumentData<T>(doc: T): T {
  return walk(doc, 0) as T;
}
