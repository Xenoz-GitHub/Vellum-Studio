import test from 'node:test';
import assert from 'node:assert/strict';
import { PresentationDocumentSchema } from './schema';
import { evaluatePresentationQuality, contrastRatio } from './quality-scorer';
import { analyzeBrief, buildSmartOutline, generateSmartDesign } from './smart-generator';
import { DESIGN_FORMATS, DESIGN_STYLES, SMART_PALETTES } from './design-formats';
import { CUTOUT_CATALOG, renderCutoutIllustrationSvg } from './svg-cutout-renderer';
import { ESSENTIALS_CATALOG } from './essentials-catalog';
import { exportPresentationToPptxBuffer } from './pptx-adapter';
import { buildSitemapXml, buildRobotsTxt } from '../lib/sitemap';

test('brief analysis extracts title, date, time, venue, price, website and CTA', () => {
  const b = analyzeBrief('Tech Summit 2027 on March 15, 9AM at SMX Convention Center, free admission, register at techsummit.ph');
  assert.equal(b.title, 'Tech Summit 2027');
  assert.equal(b.date, 'March 15');
  assert.equal(b.time, '9AM');
  assert.equal(b.venue, 'SMX Convention Center');
  assert.equal(b.price, 'Free admission');
  assert.equal(b.website, 'techsummit.ph');
  assert.equal(b.callToAction, 'Register Now');
  assert.equal(b.domain, 'tech');
  assert.equal(b.intent, 'event');
});

test('brief analysis keeps "how to" titles whole and splits list points', () => {
  const b = analyzeBrief('How to stay safe during typhoon season: prepare a go-bag, monitor PAGASA updates, secure your home, know evacuation routes');
  assert.equal(b.title, 'How to Stay Safe During Typhoon Season');
  assert.deepEqual(b.points, ['Prepare a go-bag', 'Monitor PAGASA updates', 'Secure your home', 'Know evacuation routes']);
});

test('brief analysis does not mistake a time for a venue', () => {
  const b = analyzeBrief('Barangay tree planting activity, Saturday June 8 at 6AM, Riverside Park. Bring water and gloves!');
  assert.equal(b.venue, 'Riverside Park');
  assert.equal(b.time, '6AM');
  assert.equal(b.subtitle, 'Bring water and gloves!');
});

test('certificate briefs detect the recipient', () => {
  const b = analyzeBrief('Certificate of Appreciation awarded to Maria Santos for outstanding service as Robotics Club volunteer');
  assert.equal(b.recipient, 'Maria Santos');
});

test('smart outline uses user points, honours slide count, and starts/ends with cover/closing', () => {
  const brief = analyzeBrief('Quarterly business review: 40% revenue growth, 3 new branches, plans for 2027');
  for (const count of [1, 2, 5, 8, 12]) {
    const plan = buildSmartOutline(brief, { slideCount: count, category: 'Reports' });
    assert.equal(plan.outline.length, count);
    assert.equal(plan.outline[0].layoutPattern, 'cover');
    if (count >= 3) assert.equal(plan.outline[count - 1].layoutPattern, 'closing');
  }
  const plan = buildSmartOutline(brief, { slideCount: 8, category: 'Reports' });
  const allPoints = plan.outline.flatMap((o) => o.keyPoints);
  assert.ok(allPoints.includes('40% revenue growth'));
});

test('every format × style generates a schema-valid design with zero hard quality defects', () => {
  for (const format of DESIGN_FORMATS) {
    for (const style of DESIGN_STYLES) {
      for (const seed of [1, 2, 3]) {
        const { document } = generateSmartDesign({
          prompt: format.examplePrompt,
          format: format.id,
          style: style.id,
          seed,
          pageCount: format.multiPage ? Math.min(4, format.maxPages) : 1,
        });
        const parsed = PresentationDocumentSchema.safeParse(document);
        assert.equal(parsed.success, true, `${format.id}/${style.id}/${seed} schema`);
        assert.equal(document.width, format.width);
        assert.equal(document.height, format.height);
        const report = evaluatePresentationQuality(document);
        assert.equal(report.hardDefectCount, 0, `${format.id}/${style.id}/${seed}: ${report.issues.filter((i) => i.severity === 'hard').map((i) => i.message).join('; ')}`);
      }
    }
  }
});

test('every palette produces readable designs', () => {
  for (const palette of SMART_PALETTES) {
    assert.ok(contrastRatio(palette.ink, palette.background) >= 7, `${palette.id} ink contrast`);
    const { document } = generateSmartDesign({ prompt: 'Science fair 2027 on May 5 at the school gym', format: 'pubmat', paletteId: palette.id, seed: 5 });
    assert.equal(evaluatePresentationQuality(document).hardDefectCount, 0, palette.id);
  }
});

test('same seed is deterministic; different seeds give variations', () => {
  const a = generateSmartDesign({ prompt: 'Coffee shop grand opening this Saturday', format: 'pubmat', seed: 42 }).document;
  const b = generateSmartDesign({ prompt: 'Coffee shop grand opening this Saturday', format: 'pubmat', seed: 42 }).document;
  const strip = (d: typeof a) => JSON.stringify(d.slides);
  assert.equal(strip(a), strip(b));
  const variants = new Set([1, 2, 3, 4, 5, 6].map((seed) => strip(generateSmartDesign({ prompt: 'Coffee shop grand opening this Saturday', format: 'pubmat', seed }).document)));
  assert.ok(variants.size >= 3);
});

test('social carousel creates the requested number of pages', () => {
  const { document } = generateSmartDesign({ prompt: '5 study tips: sleep well, use active recall, take breaks, study in groups, stay hydrated', format: 'social-post', pageCount: 6, seed: 3 });
  assert.equal(document.slides.length, 6);
});

test('generated presentations export to PPTX', async () => {
  const { document } = generateSmartDesign({ prompt: 'Climate change lesson for Grade 10: causes, effects, and solutions', format: 'presentation', pageCount: 6, seed: 9, category: 'Education' });
  const buffer = await exportPresentationToPptxBuffer(document);
  assert.ok(buffer.byteLength > 10_000);
});

test('every decoration the generator references exists in the element catalog', async () => {
  const kinds = new Set(CUTOUT_CATALOG.map((c) => c.kind));
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('./smart-generator.ts', import.meta.url), 'utf8'));
  const block = src.slice(src.indexOf('const DOMAIN_CUTOUTS'), src.indexOf('const DOMAIN_ICONS'));
  const referenced = [...block.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]).filter((k) => k.includes('-'));
  for (const k of referenced) assert.ok(kinds.has(k), `missing cutout ${k}`);
});

test('essentials pack: 71 unique elements that all render valid SVG', () => {
  assert.equal(ESSENTIALS_CATALOG.length, 71);
  const kinds = new Set(ESSENTIALS_CATALOG.map((c) => c.kind));
  assert.equal(kinds.size, ESSENTIALS_CATALOG.length);
  for (const item of ESSENTIALS_CATALOG) {
    assert.ok(CUTOUT_CATALOG.some((c) => c.kind === item.kind), `${item.kind} registered`);
    const { svg } = renderCutoutIllustrationSvg(item.kind, item.defaultProps, `t-${item.kind}`);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), item.kind);
    assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), `${item.kind} has no undefined/NaN`);
    // The fallback circle means the renderer did not recognise the kind.
    assert.ok(!svg.includes('viewBox="0 0 180 180"><circle cx="90" cy="90" r="76"'), `${item.kind} uses its own artwork`);
  }
});

test('sitemap and robots use the given site URL', () => {
  const xml = buildSitemapXml('https://example.com/', new Date('2026-12-01T00:00:00Z'));
  assert.ok(xml.includes('<loc>https://example.com/</loc>'));
  assert.ok(xml.includes('<loc>https://example.com/download</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-01</lastmod>'));
  assert.ok(buildRobotsTxt('https://example.com').includes('Sitemap: https://example.com/sitemap.xml'));
});
