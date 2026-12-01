import { forwardRef, useLayoutEffect, useRef, type CSSProperties, type HTMLAttributes } from 'react';

/**
 * Renders SVG markup built from design data without letting it execute code.
 *
 * The markup is parsed as XML (never as HTML), every element and attribute is
 * checked against an allowlist, and the cleaned nodes are inserted directly into
 * the DOM — so there is no HTML re-parsing step that could be abused.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const ALLOWED_ELEMENTS = new Set([
  'svg', 'g', 'defs', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon',
  'text', 'tspan', 'textpath', 'lineargradient', 'radialgradient', 'stop', 'clippath', 'mask',
  'pattern', 'filter', 'fegaussianblur', 'feoffset', 'feflood', 'fecomposite', 'femerge',
  'femergenode', 'fecolormatrix', 'feblend', 'fedropshadow', 'feturbulence', 'fedisplacementmap',
  'femorphology', 'fecomponenttransfer', 'fefunca', 'fefuncr', 'fefuncg', 'fefuncb', 'image',
  'use', 'symbol', 'title', 'desc', 'marker',
]);

const SAFE_IMAGE_HREF = /^(#|data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]|blob:|https:\/\/|\/(?!\/))/i;
const UNSAFE_STYLE = /javascript:|vbscript:|expression\s*\(|@import|behavior\s*:|-moz-binding/i;

function cleanAttributes(el: Element) {
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const local = attr.localName.toLowerCase();
    const value = attr.value.trim();
    if (name.startsWith('on')) {
      el.removeAttributeNode(attr);
    } else if (local === 'href') {
      const isImage = el.localName.toLowerCase() === 'image';
      const ok = value.startsWith('#') || (isImage && SAFE_IMAGE_HREF.test(value));
      if (!ok) el.removeAttributeNode(attr);
    } else if (name === 'style' && UNSAFE_STYLE.test(value)) {
      el.removeAttributeNode(attr);
    } else if (/^\s*(javascript|vbscript):/i.test(value)) {
      el.removeAttributeNode(attr);
    }
  }
}

function cleanTree(el: Element) {
  for (const child of Array.from(el.children)) {
    if (child.namespaceURI !== SVG_NS || !ALLOWED_ELEMENTS.has(child.localName.toLowerCase())) {
      child.remove();
      continue;
    }
    cleanAttributes(child);
    cleanTree(child);
  }
}

const cache = new Map<string, SVGSVGElement | null>();

/** Returns a sanitized, detached <svg> element (or null if the markup is unsafe/invalid). */
export function sanitizeSvgElement(markup: string): SVGSVGElement | null {
  if (cache.has(markup)) return cache.get(markup)!;
  let result: SVGSVGElement | null = null;
  if (typeof DOMParser !== 'undefined' && markup) {
    let source = markup.trim();
    // XML parsing needs the SVG namespace on the root element.
    const openTag = /^<svg\b[^>]*>/i.exec(source)?.[0] || '';
    if (openTag && !/\sxmlns\s*=/.test(openTag)) {
      source = source.replace(/^<svg\b/i, `<svg xmlns="${SVG_NS}"`);
    }
    if (/\bxlink:/.test(source) && !/xmlns:xlink\s*=/.test(openTag)) {
      source = source.replace(/^<svg\b/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    }
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    const root = doc.documentElement;
    const invalid = doc.getElementsByTagName('parsererror').length > 0;
    if (!invalid && root && root.namespaceURI === SVG_NS && root.localName === 'svg') {
      cleanAttributes(root);
      cleanTree(root);
      result = root as unknown as SVGSVGElement;
    }
  }
  if (cache.size > 800) cache.clear();
  cache.set(markup, result);
  return result;
}

/** Sanitizes markup and returns it as a string (for places that need a string). */
export function sanitizeSvgMarkup(markup: string): string {
  const el = sanitizeSvgElement(markup);
  return el ? new XMLSerializer().serializeToString(el) : '';
}

interface SafeSvgProps extends Omit<HTMLAttributes<HTMLDivElement>, 'dangerouslySetInnerHTML' | 'children'> {
  markup: string;
  className?: string;
  style?: CSSProperties;
}

export const SafeSvg = forwardRef<HTMLDivElement, SafeSvgProps>(function SafeSvg({ markup, ...rest }, forwarded) {
  const local = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const host = local.current;
    if (!host) return;
    const clean = sanitizeSvgElement(markup);
    if (clean) host.replaceChildren(document.importNode(clean, true));
    else host.replaceChildren();
  }, [markup]);

  return (
    <div
      {...rest}
      ref={(node) => {
        local.current = node;
        if (typeof forwarded === 'function') forwarded(node);
        else if (forwarded) forwarded.current = node;
      }}
    />
  );
});
