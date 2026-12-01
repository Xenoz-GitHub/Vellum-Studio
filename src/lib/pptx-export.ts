import type { PresentationDocument } from '../core/schema';
import { exportPresentationToPptxBlob } from '../core/pptx-adapter';

/**
 * Builds the editable .pptx in the browser, so exporting costs the server
 * nothing (it runs on the Cloudflare Workers Free plan's small CPU budget).
 */

function sizedSvg(svg: string, width: number, height: number): string {
  return svg.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const cleaned = attrs.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/gi, '');
    const ns = /\sxmlns\s*=/.test(cleaned) ? '' : ' xmlns="http://www.w3.org/2000/svg"';
    return `<svg${ns}${cleaned} width="${width}" height="${height}">`;
  });
}

function svgAspectRatio(svg: string): number {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] || '';
  const viewBox = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(root);
  if (viewBox && Number(viewBox[1]) > 0) return Number(viewBox[2]) / Number(viewBox[1]);
  const w = /\swidth\s*=\s*["']([\d.]+)/i.exec(root);
  const h = /\sheight\s*=\s*["']([\d.]+)/i.exec(root);
  if (w && h && Number(w[1]) > 0) return Number(h[1]) / Number(w[1]);
  return 1;
}

async function rasterizeInBrowser(svg: string, pxWidth: number): Promise<string> {
  const width = Math.max(1, Math.round(pxWidth));
  const height = Math.max(1, Math.round(pxWidth * svgAspectRatio(svg)));
  const url = URL.createObjectURL(new Blob([sizedSvg(svg, width, height)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not draw an element of this design.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Loads images used by the design (same-site files or https images that allow it). */
async function fetchImage(src: string): Promise<{ base64: string; mime: string } | null> {
  if (!src.startsWith('/') && !src.startsWith('https://')) return null;
  try {
    const res = await fetch(src, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(blob.type)) return null;
    return { base64: await blobToBase64(blob), mime: blob.type };
  } catch {
    return null;
  }
}

export async function exportDeckToPptx(doc: PresentationDocument): Promise<Blob> {
  return exportPresentationToPptxBlob(doc, { rasterize: rasterizeInBrowser, resolveLocalAsset: fetchImage });
}
