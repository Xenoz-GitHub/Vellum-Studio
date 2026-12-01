import { config as dotenvConfig } from 'dotenv';
import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { desc, eq, and } from 'drizzle-orm';

import { db } from './src/db/index.ts';
import {
  users,
  presentations,
  presentationVersions,
  shareLinks,
  templates,
  customComponents,
  designTokenSets,
  fontAssets,
  uploadedAssets,
  generationJobs,
  userAchievements,
  userActivities,
  adminAuditLogs,
  aiConfigs,
  featureFlags,
} from './src/db/schema.ts';
import {
  ensureSeeded,
  listPresentationsForUser,
  getPresentationById,
  createPresentationRecord,
  savePresentationDocument,
  deletePresentationById,
  recordUserActivity,
  logAdminAudit,
  hashSharePassword,
} from './src/db/repository.ts';
import {
  requireAuthOrDemo,
  requireAdmin,
  type AuthRequest,
} from './src/middleware/neon-auth.ts';
import {
  ALLOWED_MIME_TYPES,
  UploadRejectedError,
  storeAndProcessUploadedFile,
} from './src/services/file-processor.ts';
import { securityHeaders, rateLimit, clientIp } from './src/server/security.ts';
import { platform } from './src/server/platform.ts';
import { SAFE_KEY, isWorkersRuntime, mimeForName } from './src/server/platform-types.ts';
import {
  issueGuestToken,
  issueShareUnlock,
  neonAuthBaseUrl,
  verifySharePassword,
  verifyShareUnlock,
} from './src/server/auth.ts';
import { sanitizeDocumentData } from './src/server/document-guard.ts';
import { generatePresentationOutlineWithAi, renderDocumentFromApprovedOutline } from './src/services/ai-service.ts';
import {
  SMART_ENGINE_ID,
  analyzeBrief,
  buildSmartOutline,
  buildTheme,
  composeSmartPresentation,
  generateSmartDesign,
  selectPalette,
  createRng,
} from './src/core/smart-generator.ts';
import { buildSitemapXml, buildRobotsTxt } from './src/lib/sitemap.ts';
import {
  PresentationDocumentSchema,
  SlideOutlineItemSchema,
  dimensionsForAspectRatio,
} from './src/core/schema.ts';
import { evaluatePresentationQuality, autoRepairDocument, contrastRatio } from './src/core/quality-scorer.ts';
import { exportPresentationToPptxBuffer } from './src/core/pptx-adapter.ts';
import { DESIGN_TOKEN_PRESETS } from './src/core/seed-data.ts';
import { z } from 'zod';

// On Node.js, load .env.local first, then .env. On Cloudflare Workers, variables
// and secrets come from the Worker's configuration instead.
const IS_WORKERS = isWorkersRuntime();
if (!IS_WORKERS) {
  dotenvConfig({ path: '.env.local', quiet: true });
  dotenvConfig({ path: '.env', quiet: true });
}

const IS_PRODUCTION =
  IS_WORKERS || process.env.NODE_ENV === 'production' || (process.argv || []).includes('--production');
if (IS_PRODUCTION) process.env.NODE_ENV = 'production';
const PORT = Number(process.env.PORT) || 3000;
export const app = express();
app.disable('x-powered-by');

// Behind a reverse proxy / load balancer, set TRUST_PROXY to the number of proxy
// hops (e.g. 1) so client IPs (rate limits) and HTTPS detection (HSTS) are correct.
const trustProxy = process.env.TRUST_PROXY?.trim();
if (trustProxy) {
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy === 'true' ? 1 : trustProxy);
}

app.use(
  securityHeaders({
    isProduction: IS_PRODUCTION,
    connectOrigins: [neonAuthBaseUrl()],
    frameAncestors: (process.env.FRAME_ANCESTORS || '').split(/[\s,]+/).filter((o) => /^https:\/\/[^\s;]+$/.test(o)),
  })
);

// Only routes that carry whole design documents accept large JSON bodies.
const largeJson = express.json({ limit: '15mb' });
const smallJson = express.json({ limit: '256kb' });
const LARGE_BODY_ROUTES = [/^\/api\/presentations(\/|$)/, /^\/api\/share\/[^/]+\/document$/, /^\/api\/admin\//, /^\/api\/ai\/compose$/];
app.use((req, res, next) => (LARGE_BODY_ROUTES.some((r) => r.test(req.path)) ? largeJson : smallJson)(req, res, next));

// Rate limits (per client IP, per server instance).
app.use('/api', rateLimit({ windowMs: 60_000, max: 300 }));
const guestSessionLimiter = rateLimit({
  windowMs: 60 * 60_000,
  max: 60,
  message: 'Too many new guest sessions from this network. Try again later.',
  shared: (key) => platform.allowRequest('GUEST_SESSION_LIMIT', key),
});
const shareVerifyLimiter = rateLimit({
  windowMs: 15 * 60_000,
  max: 10,
  key: (req) => `${clientIp(req)}|${req.params.token}`,
  message: 'Too many password attempts. Wait 15 minutes and try again.',
  // Holds across all Cloudflare servers, not just one instance.
  shared: (key) => platform.allowRequest('SHARE_VERIFY_LIMIT', key),
});
const previewLimiter = rateLimit({ windowMs: 60_000, max: 40 });
const generateLimiter = rateLimit({ windowMs: 60_000, max: 20, message: 'You are generating very quickly. Wait a minute and try again.' });
const uploadLimiter = rateLimit({
  windowMs: 10 * 60_000,
  max: 30,
  message: 'Too many uploads. Wait a few minutes and try again.',
  shared: (key) => platform.allowRequest('UPLOAD_LIMIT', key),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new UploadRejectedError('This file type is not supported. Upload a PDF, PPTX, DOCX, image, text or font file.'));
    }
  },
});

const BUNDLED_ASSETS_DIR = path.resolve(process.cwd(), 'src', 'assets');
const RASTER_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);

function sniffImageMime(buf: Buffer): string | null {
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length > 6 && /^GIF8[79]a$/.test(buf.toString('ascii', 0, 6))) return 'image/gif';
  return null;
}

/**
 * Loads an image referenced by a design (for PPTX export). Only raster images
 * inside the bundled assets folder or the uploads folder can ever be read.
 */
async function resolveLocalImageAsset(src: string): Promise<{ base64: string; mime: string } | null> {
  try {
    const clean = decodeURIComponent(String(src).split(/[?#]/)[0]);
    if (!RASTER_EXTENSIONS.has(path.extname(clean).toLowerCase())) return null;
    let bytes: Uint8Array | null = null;
    if (clean.startsWith('/src/assets/')) {
      // The platform keeps reads inside the bundled assets folder.
      bytes = await platform.readBundledAsset(clean.slice('/src/assets/'.length));
    } else if (clean.startsWith('/api/assets/file/')) {
      bytes = (await platform.uploads.get(path.basename(clean)))?.bytes ?? null;
    }
    if (!bytes) return null;
    const buf = Buffer.from(bytes);
    const mime = sniffImageMime(buf);
    if (!mime) return null;
    return { base64: buf.toString('base64'), mime };
  } catch {
    return null;
  }
}

/** Fields of a share link that are safe to return to its owner. */
function publicShareLink(link: typeof shareLinks.$inferSelect) {
  const { passwordHash, ...rest } = link;
  return { ...rest, hasPassword: Boolean(passwordHash) };
}

function parseDocument(input: unknown) {
  return PresentationDocumentSchema.safeParse(sanitizeDocumentData(input));
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'vellum-studio' });
});

// ==================== SEO: sitemap.xml & robots.txt ====================
function resolveSiteUrl(req: express.Request): string {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol;
  return `${proto}://${req.get('host')}`;
}

app.get('/sitemap.xml', (req, res) => {
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600').send(buildSitemapXml(resolveSiteUrl(req)));
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain').set('Cache-Control', 'public, max-age=3600').send(buildRobotsTxt(resolveSiteUrl(req)));
});

// Android APK download: served with the correct MIME type so phones offer to install it.
app.get('/downloads/:file', async (req, res, next) => {
  const safe = path.basename(req.params.file);
  if (!safe.endsWith('.apk')) return next();
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'downloads', safe),
    path.resolve(process.cwd(), 'public', 'downloads', safe),
  ];
  for (const file of candidates) {
    try {
      await fs.access(file);
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
      return res.sendFile(file);
    } catch {
      // try next location
    }
  }
  res.status(404).json({ error: 'APK not found. Build it with "npm run android:build".' });
});

// Public catalog endpoints
app.get('/api/catalog/templates', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(templates)
      .where(eq(templates.status, 'published'))
      .orderBy(desc(templates.updatedAt));
    res.json(rows);
  } catch (error) {
    console.error('GET /api/catalog/templates error:', error);
    res.status(500).json({ error: 'Failed to load templates.' });
  }
});

app.get('/api/catalog/components', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(customComponents)
      .where(eq(customComponents.enabled, true));
    res.json(rows);
  } catch (error) {
    console.error('GET /api/catalog/components error:', error);
    res.status(500).json({ error: 'Failed to load custom components.' });
  }
});

app.get('/api/catalog/tokens', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(designTokenSets)
      .where(eq(designTokenSets.isPublished, true));
    res.json(rows);
  } catch (error) {
    console.error('GET /api/catalog/tokens error:', error);
    res.status(500).json({ error: 'Failed to load design tokens.' });
  }
});

app.get('/api/catalog/fonts', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(fontAssets)
      .where(eq(fontAssets.enabled, true));
    res.json(rows);
  } catch (error) {
    console.error('GET /api/catalog/fonts error:', error);
    res.status(500).json({ error: 'Failed to load fonts.' });
  }
});

// Served inline (for <img>/@font-face); everything else is a download.
const INLINE_ASSET_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.woff2', '.ttf', '.otf']);

app.get('/api/assets/file/:filename', async (req, res) => {
  const safeName = path.basename(String(req.params.filename));
  if (!SAFE_KEY.test(safeName)) {
    return res.status(404).json({ error: 'Asset not found.' });
  }
  try {
    const file = await platform.uploads.get(safeName);
    if (!file) return res.status(404).json({ error: 'Asset not found.' });
    const data = Buffer.from(file.bytes);
    const ext = path.extname(safeName).toLowerCase();
    // The type always comes from the server-chosen extension, never from stored metadata.
    res.setHeader('Content-Type', mimeForName(safeName));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Even if a user-supplied file is opened directly, it can never run scripts on this origin.
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Cache-Control', 'private, max-age=86400');
    if (!INLINE_ASSET_EXTENSIONS.has(ext)) {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.send(data);
  } catch {
    res.status(404).json({ error: 'Asset not found.' });
  }
});

// Guest workspaces: each visitor gets their own signed, private workspace id.
app.post('/api/guest/session', guestSessionLimiter, (_req, res) => {
  const { token } = issueGuestToken();
  res.setHeader('Cache-Control', 'no-store');
  res.status(201).json({ token });
});

// Public Share Link routes
type ShareLinkRow = typeof shareLinks.$inferSelect;

async function findActiveShareLink(token: string): Promise<{ link: ShareLinkRow } | { status: number; error: string }> {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(token)) {
    return { status: 404, error: 'Share link not found or revoked.' };
  }
  const rows = await db.select().from(shareLinks).where(eq(shareLinks.token, token)).limit(1);
  const link = rows[0];
  if (!link || link.revokedAt) return { status: 404, error: 'Share link not found or revoked.' };
  if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
    return { status: 410, error: 'This share link has expired.' };
  }
  return { link };
}

/** Only what a share-link visitor needs to see — never owner data. */
function sharedPresentationView(deck: NonNullable<Awaited<ReturnType<typeof getPresentationById>>>) {
  return { id: deck.id, title: deck.title, document: deck.document, updatedAt: deck.updatedAt };
}

app.get('/api/share/:token', async (req, res) => {
  try {
    await ensureSeeded();
    const found = await findActiveShareLink(req.params.token);
    if (!('link' in found)) return res.status(found.status).json({ error: found.error });
    const { link } = found;
    res.setHeader('Cache-Control', 'no-store');
    if (link.passwordHash) {
      return res.json({ requiresPassword: true, permission: link.permission, token: link.token });
    }

    const deck = await getPresentationById(link.presentationId);
    if (!deck) {
      return res.status(404).json({ error: 'Shared presentation not found.' });
    }

    await db
      .update(shareLinks)
      .set({ accessCount: link.accessCount + 1 })
      .where(eq(shareLinks.id, link.id));

    return res.json({
      requiresPassword: false,
      permission: link.permission,
      presentation: sharedPresentationView(deck),
    });
  } catch (error) {
    console.error('GET /api/share/:token error:', error);
    res.status(500).json({ error: 'Failed to load shared presentation.' });
  }
});

app.post('/api/share/:token/verify', shareVerifyLimiter, async (req, res) => {
  try {
    const found = await findActiveShareLink(req.params.token);
    if (!('link' in found)) return res.status(found.status).json({ error: found.error });
    const { link } = found;
    const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 256) : '';
    if (link.passwordHash && !verifySharePassword(password, link.passwordHash)) {
      return res.status(403).json({ error: 'Incorrect password.' });
    }
    const deck = await getPresentationById(link.presentationId);
    if (!deck) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    await db
      .update(shareLinks)
      .set({ accessCount: link.accessCount + 1 })
      .where(eq(shareLinks.id, link.id));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      permission: link.permission,
      presentation: sharedPresentationView(deck),
      // Proof of the password for saving edits, so the password isn't resent on every save.
      unlock: link.passwordHash ? issueShareUnlock(link.token) : undefined,
    });
  } catch (error) {
    console.error('POST /api/share/:token/verify error:', error);
    res.status(500).json({ error: 'Failed to verify share link.' });
  }
});

app.put('/api/share/:token/document', async (req, res) => {
  try {
    const found = await findActiveShareLink(req.params.token);
    if (!('link' in found)) return res.status(found.status).json({ error: found.error });
    const { link } = found;
    if (link.permission !== 'edit') {
      return res.status(403).json({ error: 'This share link does not grant edit permissions.' });
    }
    if (link.passwordHash && !verifyShareUnlock(link.token, req.get('x-share-unlock'))) {
      return res.status(401).json({ error: 'Enter the share password again to save your changes.' });
    }
    const parsedDoc = parseDocument(req.body?.document);
    if (!parsedDoc.success) {
      return res.status(400).json({ error: 'Invalid presentation document format.' });
    }
    const updated = await savePresentationDocument({
      id: link.presentationId,
      actorUid: `shared:${link.id}`,
      document: parsedDoc.data,
      title: parsedDoc.data.title,
    });
    res.json({ ok: true, updatedAt: updated?.updatedAt });
  } catch (error) {
    console.error('PUT /api/share/:token/document error:', error);
    res.status(500).json({ error: 'Failed to save shared edit.' });
  }
});

// User profile & gamification
app.get('/api/me', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, req.authUser!.uid)).limit(1);
    const user = userRows[0];
    const achievements = await db
      .select()
      .from(userAchievements)
      .where(eq(userAchievements.userUid, req.authUser!.uid))
      .orderBy(desc(userAchievements.earnedAt));
    const activities = await db
      .select()
      .from(userActivities)
      .where(eq(userActivities.userUid, req.authUser!.uid))
      .orderBy(desc(userActivities.createdAt))
      .limit(20);
    const decks = await listPresentationsForUser(req.authUser!.uid);

    res.json({
      user,
      isDemo: req.authUser!.isDemo,
      achievements,
      activities,
      stats: {
        totalDecks: decks.length,
        favorites: decks.filter((d) => d.isFavorite).length,
        drafts: decks.filter((d) => d.isDraft).length,
      },
    });
  } catch (error) {
    console.error('GET /api/me error:', error);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

app.patch('/api/me', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const { displayName, username, preferences, gamificationEnabled } = req.body || {};
    const updated = await db
      .update(users)
      .set({
        ...(displayName ? { displayName: String(displayName).slice(0, 60) } : {}),
        ...(username ? { username: String(username).replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 30) } : {}),
        ...(preferences && typeof preferences === 'object' ? { preferences } : {}),
        ...(typeof gamificationEnabled === 'boolean' ? { gamificationEnabled } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, req.authUser!.uid))
      .returning();
    res.json(updated[0]);
  } catch (error) {
    console.error('PATCH /api/me error:', error);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Presentations CRUD
app.get('/api/presentations', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const rows = await listPresentationsForUser(req.authUser!.uid);
    res.json(rows);
  } catch (error) {
    console.error('GET /api/presentations error:', error);
    res.status(500).json({ error: 'Failed to fetch presentations.' });
  }
});

app.post('/api/presentations', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const { title, description, category, templateId, themeId, document: customDoc, sourceType } = req.body || {};

    let docToUse;
    let thumb = '';

    if (templateId) {
      const tplRows = await db.select().from(templates).where(eq(templates.id, String(templateId))).limit(1);
      // Draft/archived templates are only visible to administrators.
      if (!tplRows[0] || (tplRows[0].status !== 'published' && req.authUser!.role !== 'admin')) {
        return res.status(404).json({ error: 'Template not found.' });
      }
      docToUse = structuredClone(tplRows[0].document) as any;
      docToUse.title = title || tplRows[0].name;
      thumb = tplRows[0].thumbnailUrl || '';
    } else if (customDoc) {
      const parsed = parseDocument(customDoc);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid presentation document payload.' });
      }
      docToUse = parsed.data;
    } else {
      const tokens = DESIGN_TOKEN_PRESETS.find((t) => t.id === themeId) || DESIGN_TOKEN_PRESETS[0];
      const { width, height } = dimensionsForAspectRatio('16:9');
      const blankBg = '#FFFFFF';
      const blankInk = contrastRatio(tokens.colors.ink, blankBg) >= 4.5 ? tokens.colors.ink : '#191B1F';
      const blankMuted = contrastRatio(tokens.colors.muted, blankBg) >= 3.5 ? tokens.colors.muted : '#686D76';
      docToUse = {
        id: 'pending',
        title: title || 'Untitled Presentation',
        description: description || '',
        category: category || 'Business',
        aspectRatio: '16:9' as const,
        width,
        height,
        themeId: tokens.id,
        tokens,
        slides: [
          {
            id: 'slide-1',
            order: 0,
            layoutPattern: 'title-hero',
            title: title || 'Untitled Presentation',
            background: { type: 'solid' as const, color: blankBg },
            speakerNotes: '',
            transition: 'fade' as const,
            elements: [
              {
                id: 'el-kicker-1',
                name: 'Deck Index',
                type: 'text' as const,
                x: 56,
                y: 88,
                width: 420,
                height: 36,
                rotation: 0,
                zIndex: 1,
                opacity: 1,
                visible: true,
                locked: false,
                content: '01 · PRESENTATION BRIEF',
                fontFamily: tokens.typography.monoFont,
                fontSize: 13,
                fontWeight: 500,
                fontStyle: 'normal' as const,
                lineHeight: 1.3,
                letterSpacing: 0.08,
                textAlign: 'left' as const,
                color: tokens.colors.accent,
                borderRadius: 0,
                padding: 4,
                semanticRole: 'kicker' as const,
              },
              {
                id: 'el-title-1',
                name: 'Title',
                type: 'text' as const,
                x: 56,
                y: 138,
                width: 820,
                height: 150,
                rotation: 0,
                zIndex: 2,
                opacity: 1,
                visible: true,
                locked: false,
                content: title || 'Untitled Presentation',
                fontFamily: tokens.typography.displayFont,
                fontSize: 54,
                fontWeight: 700,
                fontStyle: 'normal' as const,
                lineHeight: 1.12,
                letterSpacing: -0.02,
                textAlign: 'left' as const,
                color: blankInk,
                borderRadius: 0,
                padding: 4,
                semanticRole: 'title' as const,
              },
              {
                id: 'el-sub-1',
                name: 'Subtitle',
                type: 'text' as const,
                x: 56,
                y: 300,
                width: 720,
                height: 80,
                rotation: 0,
                zIndex: 2,
                opacity: 1,
                visible: true,
                locked: false,
                content: description || 'Double-click any element to edit typography, geometry, or insert custom components.',
                fontFamily: tokens.typography.bodyFont,
                fontSize: 20,
                fontWeight: 400,
                fontStyle: 'normal' as const,
                lineHeight: 1.45,
                letterSpacing: 0,
                textAlign: 'left' as const,
                color: blankMuted,
                borderRadius: 0,
                padding: 4,
                semanticRole: 'subtitle' as const,
              },
            ],
          },
        ],
        sourceRefs: [],
        version: 1,
        updatedAt: new Date().toISOString(),
      };
    }

    const created = await createPresentationRecord({
      ownerUid: req.authUser!.uid,
      title: docToUse.title || title || 'Untitled Presentation',
      description: docToUse.description || description || '',
      category: docToUse.category || category || 'Business',
      themeId: docToUse.themeId,
      thumbnailUrl: thumb,
      sourceType: sourceType || (templateId ? 'template' : 'manual'),
      document: docToUse,
    });

    await recordUserActivity(
      req.authUser!.uid,
      'create_presentation',
      40,
      { presentationId: created.id },
      req.headers['x-client-date'] as string
    );

    res.status(201).json(created);
  } catch (error) {
    console.error('POST /api/presentations error:', error);
    res.status(500).json({ error: 'Failed to create presentation.' });
  }
});

app.get('/api/presentations/:id', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const versions = await db
      .select()
      .from(presentationVersions)
      .where(eq(presentationVersions.presentationId, deck.id))
      .orderBy(desc(presentationVersions.versionNumber))
      .limit(20);
    const links = await db
      .select()
      .from(shareLinks)
      .where(eq(shareLinks.presentationId, deck.id))
      .orderBy(desc(shareLinks.createdAt));

    res.json({ presentation: deck, versions, shareLinks: links.map(publicShareLink) });
  } catch (error) {
    console.error('GET /api/presentations/:id error:', error);
    res.status(500).json({ error: 'Failed to load presentation.' });
  }
});

app.put('/api/presentations/:id', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const { title, description, category, isFavorite, isDraft, document, createSnapshotLabel } = req.body || {};

    let validatedDoc;
    if (document) {
      const parsed = parseDocument(document);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Document validation failed.', issues: parsed.error.issues });
      }
      validatedDoc = parsed.data;
    }

    const updated = await savePresentationDocument({
      id: deck.id,
      actorUid: req.authUser!.uid,
      title,
      description,
      category,
      isFavorite,
      isDraft,
      document: validatedDoc,
      createSnapshotLabel,
    });
    res.json(updated);
  } catch (error) {
    console.error('PUT /api/presentations/:id error:', error);
    res.status(500).json({ error: 'Failed to save presentation.' });
  }
});

app.post('/api/presentations/:id/restore/:versionId', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const verRows = await db
      .select()
      .from(presentationVersions)
      .where(
        and(
          eq(presentationVersions.id, req.params.versionId),
          eq(presentationVersions.presentationId, deck.id)
        )
      )
      .limit(1);
    if (!verRows[0]) {
      return res.status(404).json({ error: 'Version snapshot not found.' });
    }
    const updated = await savePresentationDocument({
      id: deck.id,
      actorUid: req.authUser!.uid,
      document: verRows[0].document as any,
      createSnapshotLabel: `Restored v${verRows[0].versionNumber}`,
    });
    res.json(updated);
  } catch (error) {
    console.error('Restore version error:', error);
    res.status(500).json({ error: 'Failed to restore version.' });
  }
});

app.post('/api/presentations/:id/duplicate', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const copyDoc = structuredClone(deck.document) as any;
    copyDoc.title = `${deck.title} (Copy)`;
    const created = await createPresentationRecord({
      ownerUid: req.authUser!.uid,
      title: copyDoc.title,
      description: deck.description,
      category: deck.category,
      themeId: deck.themeId,
      thumbnailUrl: deck.thumbnailUrl || '',
      sourceType: deck.sourceType,
      document: copyDoc,
    });
    res.status(201).json(created);
  } catch (error) {
    console.error('Duplicate error:', error);
    res.status(500).json({ error: 'Failed to duplicate presentation.' });
  }
});

app.delete('/api/presentations/:id', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    await deletePresentationById(req.params.id, req.authUser!.uid);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete presentation.' });
  }
});

// Share links management
app.post('/api/presentations/:id/share', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const permission = req.body?.permission === 'edit' ? 'edit' : 'view';
    const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 256) : '';
    const expiresInDays = Math.min(3650, Math.max(0, Number(req.body?.expiresInDays) || 0));

    const token = crypto.randomBytes(12).toString('base64url');
    const expiresAt = expiresInDays > 0 ? new Date(Date.now() + expiresInDays * 86400000) : null;

    const inserted = await db
      .insert(shareLinks)
      .values({
        id: `shr-${crypto.randomUUID().slice(0, 10)}`,
        token,
        presentationId: deck.id,
        createdByUid: req.authUser!.uid,
        permission,
        passwordHash: password ? hashSharePassword(password) : null,
        expiresAt,
      })
      .returning();

    res.status(201).json(publicShareLink(inserted[0]));
  } catch (error) {
    console.error('Share create error:', error);
    res.status(500).json({ error: 'Failed to create share link.' });
  }
});

app.delete('/api/share-links/:id', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    await db
      .update(shareLinks)
      .set({ revokedAt: new Date() })
      .where(and(eq(shareLinks.id, req.params.id), eq(shareLinks.createdByUid, req.authUser!.uid)));
    res.json({ revoked: true });
  } catch (error) {
    console.error('Share revoke error:', error);
    res.status(500).json({ error: 'Failed to revoke share link.' });
  }
});

// Export to real editable PPTX (Node.js only; on Cloudflare Workers the browser builds the file).
app.post('/api/presentations/:id/export/pptx', requireAuthOrDemo, async (req: AuthRequest, res) => {
  if (IS_WORKERS) {
    return res.status(501).json({ error: 'PowerPoint files are built in your browser. Update the page and try again.' });
  }
  try {
    const deck = await getPresentationById(req.params.id);
    if (!deck || deck.ownerUid !== req.authUser!.uid) {
      return res.status(404).json({ error: 'Presentation not found.' });
    }
    const parsedResult = parseDocument(req.body?.document || deck.document);
    if (!parsedResult.success) {
      return res.status(400).json({ error: 'Invalid presentation document.' });
    }
    const parsed = parsedResult.data;
    const buffer = await exportPresentationToPptxBuffer(parsed, resolveLocalImageAsset);

    await recordUserActivity(
      req.authUser!.uid,
      'export_pptx',
      35,
      { presentationId: deck.id },
      req.headers['x-client-date'] as string
    );

    const safeTitle = parsed.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'presentation';
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.pptx"`);
    res.send(buffer);
  } catch (error) {
    console.error('PPTX export error:', error);
    res.status(500).json({ error: 'Failed to export PPTX file.' });
  }
});

// Quality evaluation & auto-repair
app.post('/api/presentations/:id/quality', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const parsed = parseDocument(req.body?.document);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid document payload.' });
    }
    const repair = Boolean(req.body?.repair);
    const doc = repair ? autoRepairDocument(parsed.data) : parsed.data;
    const report = evaluatePresentationQuality(doc);
    res.json({ report, repairedDocument: repair ? doc : undefined });
  } catch (error) {
    console.error('Quality check error:', error);
    res.status(500).json({ error: 'Failed to evaluate presentation quality.' });
  }
});

// File upload & extraction (PDF, PPTX, DOCX, PNG/JPG/WebP/SVG, Fonts)
app.post('/api/uploads', uploadLimiter, requireAuthOrDemo, upload.single('file'), async (req: AuthRequest, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided.' });
    }
    const processed = await storeAndProcessUploadedFile({
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      buffer: req.file.buffer,
    });

    const inserted = await db
      .insert(uploadedAssets)
      .values({
        id: processed.id,
        ownerUid: req.authUser!.uid,
        filename: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        storagePath: processed.storagePath,
        extractedText: processed.extractedText,
        analysisSummary: processed.importReport ? (processed.importReport as any) : {},
        kind: processed.kind,
      })
      .returning();

    const { storagePath: _storagePath, ...asset } = inserted[0];
    res.status(201).json({
      asset: { ...asset, publicUrl: processed.publicUrl },
      publicUrl: processed.publicUrl,
      importedDocument: processed.importedDocument,
      importReport: processed.importReport,
    });
  } catch (error: any) {
    if (error instanceof UploadRejectedError) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Upload error:', error);
    res.status(400).json({ error: 'This file could not be processed. Check that it is not damaged and try again.' });
  }
});

app.get('/api/uploads', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(uploadedAssets)
      .where(eq(uploadedAssets.ownerUid, req.authUser!.uid))
      .orderBy(desc(uploadedAssets.createdAt))
      .limit(40);
    res.json(
      rows.map(({ storagePath, ...r }) => ({
        ...r,
        publicUrl: `/api/assets/file/${path.basename(storagePath)}`,
      }))
    );
  } catch (error) {
    console.error('GET /api/uploads error:', error);
    res.status(500).json({ error: 'Failed to fetch uploaded assets.' });
  }
});

app.delete('/api/uploads/:id', requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const assetId = String(req.params.id);
    const rows = await db
      .select()
      .from(uploadedAssets)
      .where(and(eq(uploadedAssets.id, assetId), eq(uploadedAssets.ownerUid, req.authUser!.uid)))
      .limit(1);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Upload not found.' });
    }

    await db
      .delete(uploadedAssets)
      .where(and(eq(uploadedAssets.id, assetId), eq(uploadedAssets.ownerUid, req.authUser!.uid)));

    if (rows[0].storagePath) {
      // Rows store a bare key (or, for older Node.js rows, a full path ending in the key).
      await platform.uploads.delete(rows[0].storagePath.split(/[\\/]/).pop() || '').catch(() => {});
    }

    res.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/uploads/:id error:', error);
    res.status(500).json({ error: 'Failed to delete uploaded asset.' });
  }
});

// ==================== SMART GENERATION ROUTES ====================
// Everything is free: no credits, no quotas, no paywalls.

const GenerateRequestSchema = z.object({
  prompt: z.string().trim().min(3).max(4000),
  format: z
    .enum(['presentation', 'pubmat', 'social-post', 'story', 'poster', 'certificate', 'invitation', 'infographic', 'banner'])
    .default('presentation'),
  style: z.enum(['auto', 'bold', 'elegant', 'playful', 'minimal', 'corporate', 'retro']).default('auto'),
  paletteId: z.string().max(60).optional(),
  themeId: z.string().max(80).optional(),
  pageCount: z.coerce.number().int().min(1).max(20).optional(),
  slideCount: z.coerce.number().int().min(1).max(20).optional(),
  category: z.string().max(60).default('Business'),
  seed: z.coerce.number().int().min(0).max(4294967295).optional(),
  imageAssets: z.array(z.string().max(500)).max(12).default([]),
});

// Generate any design (deck, pubmat, poster, certificate, …) with the offline smart engine.
app.post('/api/generate', generateLimiter, requireAuthOrDemo, async (req: AuthRequest, res) => {
  const start = Date.now();
  const parsed = GenerateRequestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please describe what you want to create (at least 3 characters).' });
  }
  const input = parsed.data;

  try {
    const presetTokens = input.themeId ? DESIGN_TOKEN_PRESETS.find((t) => t.id === input.themeId) : undefined;
    const result = generateSmartDesign({
      prompt: input.prompt,
      format: input.format,
      style: input.style,
      paletteId: input.paletteId,
      tokens: presetTokens,
      pageCount: input.pageCount ?? input.slideCount,
      category: input.category,
      seed: input.seed,
      images: input.imageAssets,
      id: `deck-${crypto.randomUUID().slice(0, 12)}`,
    });

    const document = result.document;
    const created = await createPresentationRecord({
      id: document.id,
      ownerUid: req.authUser!.uid,
      title: document.title,
      description: document.description,
      category: document.category,
      themeId: document.themeId,
      thumbnailUrl: input.imageAssets[0] || '',
      sourceType: SMART_ENGINE_ID,
      document,
    });

    await recordUserActivity(
      req.authUser!.uid,
      'ai_generate',
      75,
      { presentationId: created.id, slideCount: document.slides.length, format: input.format },
      req.headers['x-client-date'] as string
    ).catch(() => undefined);

    res.status(201).json({
      presentation: created,
      format: result.format.id,
      seed: result.seed,
      palette: result.theme.palette.id,
      analysis: {
        title: result.brief.title,
        domain: result.brief.domain,
        intent: result.brief.intent,
        date: result.brief.date,
        time: result.brief.time,
        venue: result.brief.venue,
      },
      qualityReport: evaluatePresentationQuality(document),
      durationMs: Date.now() - start,
    });
  } catch (error: any) {
    console.error('Smart generation error:', error);
    res.status(500).json({ error: 'Generation failed. Please try again.' });
  }
});

// Instant preview without saving (used by the generator studio to show variations).
app.post('/api/generate/preview', previewLimiter, async (req, res) => {
  const parsed = GenerateRequestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Please describe what you want to create (at least 3 characters).' });
  }
  const input = parsed.data;
  try {
    const presetTokens = input.themeId ? DESIGN_TOKEN_PRESETS.find((t) => t.id === input.themeId) : undefined;
    const result = generateSmartDesign({
      prompt: input.prompt,
      format: input.format,
      style: input.style,
      paletteId: input.paletteId,
      tokens: presetTokens,
      pageCount: Math.min(input.pageCount ?? input.slideCount ?? 1, 20),
      category: input.category,
      seed: input.seed,
      images: input.imageAssets,
    });
    res.json({ document: result.document, seed: result.seed, palette: result.theme.palette.id });
  } catch (error: any) {
    console.error('Smart preview error:', error);
    res.status(500).json({ error: 'Preview failed.' });
  }
});

// ==================== OUTLINE → COMPOSE PIPELINE ====================

// Multi-stage AI Pipeline: Stage 1-4 Outline Synthesis
app.post('/api/ai/outline', generateLimiter, requireAuthOrDemo, async (req: AuthRequest, res) => {
  const start = Date.now();
  const {
    prompt,
    slideCount = 6,
    category = 'Business',
    referenceMode = 'inspiration',
    referenceNotes = '',
    sourceAssetIds = [],
    referenceAssetIds = [],
  } = req.body || {};

  if (!prompt || String(prompt).trim().length < 3) {
    return res.status(400).json({ error: 'Please provide a presentation prompt or topic.' });
  }

  const jobId = `job-${crypto.randomUUID().slice(0, 12)}`;
  try {
    const allIds = [...new Set([...sourceAssetIds, ...referenceAssetIds].map(String))];
    const assetRows =
      allIds.length > 0
        ? await db
            .select()
            .from(uploadedAssets)
            .where(eq(uploadedAssets.ownerUid, req.authUser!.uid))
        : [];
    const byId = new Map(assetRows.map((a) => [a.id, a]));

    const sources = sourceAssetIds
      .map((id: string) => byId.get(id))
      .filter(Boolean)
      .map((a: any) => ({
        id: a.id,
        filename: a.filename,
        mimeType: a.mimeType,
        storagePath: a.storagePath,
        publicUrl: `/api/assets/file/${path.basename(a.storagePath)}`,
        kind: a.kind,
        extractedText: a.extractedText || '',
      }));

    const referenceImages = referenceAssetIds
      .map((id: string) => byId.get(id))
      .filter(Boolean)
      .map((a: any) => ({
        id: a.id,
        filename: a.filename,
        mimeType: a.mimeType,
        storagePath: a.storagePath,
        publicUrl: `/api/assets/file/${path.basename(a.storagePath)}`,
        kind: a.kind,
        extractedText: a.extractedText || '',
      }));

    const configRows = await db.select().from(aiConfigs).limit(1);
    const activeModel = configRows[0]?.modelName || 'gemini-4-hydrogen';

    const targetSlides = Math.min(20, Math.max(3, Number(slideCount) || 8));
    let plan: Awaited<ReturnType<typeof generatePresentationOutlineWithAi>>;
    const geminiKey = process.env.GEMINI_API_KEY;
    const aiConfigured = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');
    try {
      if (!aiConfigured) throw new Error('AI provider not configured');
      plan = await generatePresentationOutlineWithAi({
        prompt: String(prompt),
        slideCount: targetSlides,
        category: String(category),
        referenceMode: String(referenceMode),
        referenceNotes: String(referenceNotes),
        sources,
        referenceImages,
        modelName: activeModel,
      });
    } catch (aiError: any) {
      if (aiConfigured) console.warn('AI outline failed, using the offline smart engine:', aiError?.message);
      // Offline smart engine: always available, no API key required.
      const brief = analyzeBrief(String(prompt), String(category));
      const smart = buildSmartOutline(brief, {
        slideCount: targetSlides,
        category: String(category),
        sourceTexts: sources.map((s: { extractedText: string }) => s.extractedText).filter(Boolean),
      });
      const palette = selectPalette(brief.domain, createRng(brief.raw.length + targetSlides));
      plan = {
        ...smart,
        suggestedThemeId: palette.id,
        sourceRefs: sources.map((s: { id: string; filename: string; extractedText: string }) => ({
          sourceId: s.id,
          filename: s.filename,
          excerpt: s.extractedText ? s.extractedText.slice(0, 180) : 'Uploaded visual/PDF document',
        })),
      };
    }

    await db.insert(generationJobs).values({
      id: jobId,
      ownerUid: req.authUser!.uid,
      status: 'outlined',
      prompt: String(prompt),
      modelUsed: plan.modelUsed,
      promptVersion: configRows[0]?.promptVersion || 'v1.2',
      outline: plan as any,
      durationMs: Date.now() - start,
    });

    res.json({ jobId, plan });
  } catch (error: any) {
    console.error('AI outline error:', error);
    await db
      .insert(generationJobs)
      .values({
        id: jobId,
        ownerUid: req.authUser!.uid,
        status: 'failed',
        prompt: String(prompt),
        errorMessage: error.message || 'AI outline generation failed',
        durationMs: Date.now() - start,
      })
      .catch(() => {});

    res.status(502).json({
      error: 'Outline generation failed. Please try again.',
    });
  }
});

// Multi-stage AI Pipeline: Stage 5-8 Compose & Persist Editable Deck
app.post('/api/ai/compose', generateLimiter, requireAuthOrDemo, async (req: AuthRequest, res) => {
  try {
    const schema = z.object({
      jobId: z.string().optional(),
      title: z.string().min(1),
      description: z.string().default(''),
      category: z.string().default('Business'),
      themeId: z.string().default('warm-atelier'),
      outline: z.array(SlideOutlineItemSchema).min(1),
      imageAssets: z.array(z.string()).default([]),
      sourceRefs: z
        .array(z.object({ sourceId: z.string(), filename: z.string(), excerpt: z.string() }))
        .default([]),
      allowCustomComponents: z.boolean().default(true),
      style: z.enum(['auto', 'bold', 'elegant', 'playful', 'minimal', 'corporate', 'retro']).default('auto'),
      paletteId: z.string().max(60).optional(),
      prompt: z.string().max(4000).optional(),
      seed: z.coerce.number().int().min(0).max(4294967295).optional(),
      engine: z.enum(['smart', 'classic']).default('smart'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid outline composition payload.' });
    }

    const tokenRows = parsed.data.paletteId
      ? []
      : await db
          .select()
          .from(designTokenSets)
          .where(eq(designTokenSets.id, parsed.data.themeId))
          .limit(1)
          .catch(() => []);
    const presetTokens =
      (tokenRows[0]?.tokens as any) || DESIGN_TOKEN_PRESETS.find((t) => t.id === parsed.data.themeId);

    const deckId = `deck-${crypto.randomUUID().slice(0, 12)}`;
    let document: any;
    let qualityReport: ReturnType<typeof evaluatePresentationQuality>;
    if (parsed.data.engine === 'classic' && presetTokens) {
      ({ document, qualityReport } = await renderDocumentFromApprovedOutline({
        id: deckId,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        outline: parsed.data.outline,
        tokens: presetTokens,
        imageAssets: parsed.data.imageAssets,
        sourceRefs: parsed.data.sourceRefs,
        allowCustomComponents: parsed.data.allowCustomComponents,
      }));
    } else {
      const brief = analyzeBrief(parsed.data.prompt || `${parsed.data.title}. ${parsed.data.description}`, parsed.data.category);
      brief.title = parsed.data.title;
      const seed = parsed.data.seed ?? (brief.raw.length * 2654435761) >>> 0;
      const palette = presetTokens
        ? undefined
        : selectPalette(brief.domain, createRng(seed), parsed.data.paletteId || parsed.data.themeId);
      const theme = presetTokens
        ? buildTheme(
            {
              id: presetTokens.id,
              name: presetTokens.name,
              domains: [],
              dark: contrastRatio('#FFFFFF', presetTokens.colors.background) > contrastRatio('#111111', presetTokens.colors.background),
              background: presetTokens.colors.background,
              surface: presetTokens.colors.surface,
              ink: presetTokens.colors.ink,
              muted: presetTokens.colors.muted,
              accent: presetTokens.colors.accent,
              accent2: presetTokens.colors.chartPalette[1] || presetTokens.colors.accent,
              accent3: presetTokens.colors.chartPalette[2] || presetTokens.colors.accent,
              displayFont: presetTokens.typography.displayFont,
              bodyFont: presetTokens.typography.bodyFont,
            },
            parsed.data.style,
            brief.domain
          )
        : buildTheme(palette!, parsed.data.style, brief.domain);
      document = composeSmartPresentation({
        id: deckId,
        title: parsed.data.title,
        description: parsed.data.description,
        category: parsed.data.category,
        outline: parsed.data.outline,
        theme,
        brief,
        seed,
        images: parsed.data.imageAssets,
        sourceRefs: parsed.data.sourceRefs,
      });
      qualityReport = evaluatePresentationQuality(document);
    }
    const tokens = document.tokens;

    const created = await createPresentationRecord({
      id: deckId,
      ownerUid: req.authUser!.uid,
      title: parsed.data.title,
      description: parsed.data.description,
      category: parsed.data.category,
      themeId: tokens.id,
      thumbnailUrl: parsed.data.imageAssets[0] || '',
      sourceType: parsed.data.engine === 'classic' ? 'ai' : SMART_ENGINE_ID,
      document,
    });

    if (parsed.data.jobId) {
      await db
        .update(generationJobs)
        .set({
          presentationId: created.id,
          status: 'completed',
          qualityReport: qualityReport as any,
        })
        .where(and(eq(generationJobs.id, parsed.data.jobId), eq(generationJobs.ownerUid, req.authUser!.uid)));
    }

    await recordUserActivity(
      req.authUser!.uid,
      'ai_generate',
      75,
      { presentationId: created.id, slideCount: document.slides.length },
      req.headers['x-client-date'] as string
    );

    res.status(201).json({ presentation: created, qualityReport });
  } catch (error) {
    console.error('AI compose error:', error);
    res.status(500).json({ error: 'Failed to compose presentation.' });
  }
});

// Client-reported activity: only everyday editing actions (server-side actions such as
// exports and generation are recorded by their own routes).
const TRACKABLE_ACTIONS = new Set(['edit_slide', 'insert_component', 'export_pptx']);

app.post('/api/activity/track', requireAuthOrDemo, async (req: AuthRequest, res) => {
  const action = String(req.body?.action || 'edit_slide');
  if (!TRACKABLE_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Unknown activity.' });
  }
  const rawMeta = req.body?.meta;
  const meta =
    rawMeta && typeof rawMeta === 'object' && !Array.isArray(rawMeta) && JSON.stringify(rawMeta).length <= 2000
      ? (rawMeta as Record<string, unknown>)
      : {};
  const result = await recordUserActivity(req.authUser!.uid, action, 15, meta, req.headers['x-client-date'] as string);
  res.json({ ok: true, progress: result });
});

// =========================================================================
// RESTRICTED ADMIN PANEL ENDPOINTS (Server-side RBAC enforced)
// =========================================================================

app.get('/api/admin/overview', requireAuthOrDemo, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const [
      allTemplates,
      allComponents,
      allTokens,
      allFonts,
      allConfigs,
      allFlags,
      allUsers,
      recentJobs,
      auditLogs,
    ] = await Promise.all([
      db.select().from(templates).orderBy(desc(templates.updatedAt)),
      db.select().from(customComponents).orderBy(desc(customComponents.updatedAt)),
      db.select().from(designTokenSets).orderBy(desc(designTokenSets.updatedAt)),
      db.select().from(fontAssets),
      db.select().from(aiConfigs),
      db.select().from(featureFlags),
      db.select().from(users).orderBy(desc(users.createdAt)).limit(50),
      db.select().from(generationJobs).orderBy(desc(generationJobs.createdAt)).limit(30),
      db.select().from(adminAuditLogs).orderBy(desc(adminAuditLogs.createdAt)).limit(40),
    ]);

    res.json({
      templates: allTemplates,
      components: allComponents,
      tokens: allTokens,
      fonts: allFonts,
      aiConfigs: allConfigs,
      featureFlags: allFlags,
      users: allUsers,
      generationJobs: recentJobs,
      auditLogs,
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Failed to load admin console.' });
  }
});

app.patch('/api/admin/templates/:id', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { status, name, description, category, version } = req.body || {};
    const updated = await db
      .update(templates)
      .set({
        ...(status ? { status } : {}),
        ...(name ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(category ? { category } : {}),
        ...(version ? { version } : {}),
        updatedAt: new Date(),
      })
      .where(eq(templates.id, req.params.id))
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'update_template',
      targetType: 'template',
      targetId: req.params.id,
      details: { status, version },
    });

    res.json(updated[0]);
  } catch (error) {
    console.error('Admin template update error:', error);
    res.status(500).json({ error: 'Failed to update template.' });
  }
});

app.post('/api/admin/templates/from-presentation', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { presentationId, category, name, description } = req.body || {};
    const deck = await getPresentationById(String(presentationId));
    if (!deck) {
      return res.status(404).json({ error: 'Source presentation not found.' });
    }
    const id = `tpl-${crypto.randomUUID().slice(0, 10)}`;
    const slug = `${(name || deck.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${id.slice(-4)}`;
    const inserted = await db
      .insert(templates)
      .values({
        id,
        slug,
        name: name || deck.title,
        description: description || deck.description,
        category: category || deck.category,
        aspectRatio: deck.aspectRatio,
        themeId: deck.themeId,
        slideCount: ((deck.document as any)?.slides || []).length || 1,
        thumbnailUrl: deck.thumbnailUrl || '',
        authorName: req.authUser!.displayName,
        version: '1.0.0',
        status: 'published',
        document: deck.document,
      })
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'publish_template_from_deck',
      targetType: 'template',
      targetId: id,
      details: { sourcePresentationId: presentationId },
    });

    res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('Create template error:', error);
    res.status(500).json({ error: 'Failed to publish template.' });
  }
});

app.post('/api/admin/components', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { componentKey, name, description, category, version, propertySchema, defaultProps, availability } =
      req.body || {};
    if (!componentKey || !name) {
      return res.status(400).json({ error: 'componentKey and name are required.' });
    }
    const inserted = await db
      .insert(customComponents)
      .values({
        id: String(componentKey),
        componentKey: String(componentKey),
        name: String(name),
        description: String(description || ''),
        category: String(category || 'Custom'),
        version: String(version || '1.0.0'),
        propertySchema: Array.isArray(propertySchema) ? propertySchema : [],
        defaultProps: defaultProps || {},
        layoutConstraints: { minWidth: 260, minHeight: 140, defaultWidth: 420, defaultHeight: 220 },
        availability: availability || { manual: true, template: true, ai: true, categories: [] },
        enabled: true,
      })
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'register_component',
      targetType: 'custom_component',
      targetId: inserted[0].id,
      details: { version: inserted[0].version },
    });

    res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('Register component error:', error);
    res.status(500).json({ error: 'Failed to register custom component.' });
  }
});

app.patch('/api/admin/components/:id', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { enabled, version, availability, defaultProps, name, description } = req.body || {};
    const updated = await db
      .update(customComponents)
      .set({
        ...(typeof enabled === 'boolean' ? { enabled } : {}),
        ...(version ? { version } : {}),
        ...(availability ? { availability } : {}),
        ...(defaultProps ? { defaultProps } : {}),
        ...(name ? { name } : {}),
        ...(description !== undefined ? { description } : {}),
        updatedAt: new Date(),
      })
      .where(eq(customComponents.id, req.params.id))
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'update_component',
      targetType: 'custom_component',
      targetId: req.params.id,
      details: { enabled, version },
    });

    res.json(updated[0]);
  } catch (error) {
    console.error('Update component error:', error);
    res.status(500).json({ error: 'Failed to update component.' });
  }
});

app.post('/api/admin/tokens', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { id, name, description, category, tokens } = req.body || {};
    if (!id || !name || !tokens) {
      return res.status(400).json({ error: 'id, name, and tokens are required.' });
    }
    const inserted = await db
      .insert(designTokenSets)
      .values({
        id: String(id),
        slug: String(id),
        name: String(name),
        description: String(description || ''),
        category: String(category || 'Custom'),
        version: '1.0.0',
        tokens,
        isPublished: true,
      })
      .onConflictDoUpdate({
        target: designTokenSets.id,
        set: { name: String(name), tokens, updatedAt: new Date() },
      })
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'upsert_design_tokens',
      targetType: 'design_token_set',
      targetId: String(id),
    });

    res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('Token upsert error:', error);
    res.status(500).json({ error: 'Failed to save design token set.' });
  }
});

app.post('/api/admin/fonts', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { family, displayName, role, licenseNote, fileUrl } = req.body || {};
    if (!family || !displayName) {
      return res.status(400).json({ error: 'family and displayName are required.' });
    }
    const id = `font-${family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const inserted = await db
      .insert(fontAssets)
      .values({
        id,
        family: String(family),
        displayName: String(displayName),
        role: String(role || 'display'),
        sourceType: fileUrl ? 'uploaded' : 'google',
        fileUrl: String(fileUrl || ''),
        licenseNote: String(licenseNote || 'Licensed upload'),
        enabled: true,
      })
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'register_font',
      targetType: 'font_asset',
      targetId: id,
    });

    res.status(201).json(inserted[0]);
  } catch (error) {
    console.error('Font register error:', error);
    res.status(500).json({ error: 'Failed to register font.' });
  }
});

app.patch('/api/admin/ai-config', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { modelName, promptVersion, systemPrompt, settings } = req.body || {};
    const updated = await db
      .update(aiConfigs)
      .set({
        ...(modelName ? { modelName } : {}),
        ...(promptVersion ? { promptVersion } : {}),
        ...(systemPrompt ? { systemPrompt } : {}),
        ...(settings ? { settings } : {}),
        updatedAt: new Date(),
      })
      .where(eq(aiConfigs.configKey, 'default-generation'))
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'update_ai_config',
      targetType: 'ai_config',
      targetId: 'default-generation',
      details: { modelName, promptVersion },
    });

    res.json(updated[0]);
  } catch (error) {
    console.error('AI config update error:', error);
    res.status(500).json({ error: 'Failed to update AI configuration.' });
  }
});

app.patch('/api/admin/feature-flags/:key', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const enabled = Boolean(req.body?.enabled);
    const updated = await db
      .update(featureFlags)
      .set({ enabled, updatedAt: new Date() })
      .where(eq(featureFlags.flagKey, req.params.key))
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'toggle_feature_flag',
      targetType: 'feature_flag',
      targetId: req.params.key,
      details: { enabled },
    });

    res.json(updated[0]);
  } catch (error) {
    console.error('Feature flag error:', error);
    res.status(500).json({ error: 'Failed to update feature flag.' });
  }
});

app.patch('/api/admin/users/:uid', requireAuthOrDemo, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { role, status } = req.body || {};
    const updated = await db
      .update(users)
      .set({
        ...(role === 'admin' || role === 'user' ? { role } : {}),
        ...(status === 'active' || status === 'suspended' ? { status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, req.params.uid))
      .returning();

    await logAdminAudit({
      actorUid: req.authUser!.uid,
      actorEmail: req.authUser!.email,
      action: 'update_user_access',
      targetType: 'user',
      targetId: req.params.uid,
      details: { role, status },
    });

    res.json(updated[0]);
  } catch (error) {
    console.error('User role update error:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

// Unknown API routes return JSON instead of falling through to the web app.
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Not found.' });
});

// Errors from body parsing, uploads and unexpected failures always come back as
// short JSON messages — never stack traces.
const jsonErrorHandler: express.ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof UploadRejectedError) {
    return res.status(400).json({ error: err.message });
  }
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'Files can be up to 20 MB.' : 'The upload could not be read.';
    return res.status(400).json({ error: message });
  }
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 413) return res.status(413).json({ error: 'That request is too large.' });
  if (status >= 500) console.error(`Unhandled error on ${req.method} ${req.path}:`, err);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong. Please try again.' : 'The request could not be processed.' });
};

// Mount Vite in dev or serve dist/ in production
async function startServer() {
  if (IS_PRODUCTION) {
    const distDir = path.resolve(process.cwd(), 'dist');
    // Hashed build assets can be cached forever; HTML and the service worker never.
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y', index: false, fallthrough: false })
    );
    // Sample images referenced by the built-in templates and demo designs.
    app.use(
      '/src/assets/images',
      express.static(path.join(BUNDLED_ASSETS_DIR, 'images'), { maxAge: '7d', index: false, fallthrough: false })
    );
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/\.(html|webmanifest)$|[\\/]sw\.js$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    // Variable specifier: keeps Vite out of the Cloudflare Worker bundle.
    const viteModule = 'vite';
    const { createServer: createViteServer } = (await import(/* @vite-ignore */ viteModule)) as typeof import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.use(jsonErrorHandler);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vellum Studio server listening on http://localhost:${PORT} (${IS_PRODUCTION ? 'production' : 'development'})`);
  });
}

/**
 * Cloudflare Workers entry (src/worker.ts): the web app's files are served by
 * Workers Static Assets, so only the API and error handling are mounted here.
 */
export function createWorkersApp() {
  app.use(jsonErrorHandler);
  return app;
}

if (!IS_WORKERS) startServer();
