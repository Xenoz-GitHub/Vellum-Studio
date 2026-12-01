/**
 * Vellum Smart Generator
 * ----------------------
 * A deterministic, offline design engine that turns a plain-language brief into
 * fully editable designs: slide decks, pubmats, social carousels, stories,
 * posters, certificates, invitations, infographics and banners.
 *
 * It never calls an external API. It reads the brief (title, dates, venues,
 * prices, bullet points, statistics, mood), picks a matching palette and type
 * pairing, then composes every page from native, editable elements (text,
 * shapes, icons, charts and illustration cutouts) with auto-fitted typography
 * so text never overflows or collides.
 *
 * The same seed always produces the same design; a new seed produces a fresh
 * variation of layouts and decorations.
 */
import type {
  DesignTokens,
  PresentationDocument,
  PresentationElement,
  Slide,
  SlideOutlineItem,
} from './schema';
import { contrastRatio, autoRepairDocument } from './quality-scorer';
import {
  DESIGN_STYLES,
  SMART_PALETTES,
  getDesignFormat,
  type DesignFormatDef,
  type DesignFormatId,
  type DesignStyleId,
  type PaletteDef,
} from './design-formats';

export const SMART_ENGINE_ID = 'vellum-smart-engine';

// =============================================================================
// Utilities
// =============================================================================

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(rng: () => number, list: T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

function shuffle<T>(rng: () => number, list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function titleCase(str: string): string {
  const small = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs', 'via', 'with']);
  return str
    .split(/\s+/)
    .map((word, i) => {
      if (!word) return word;
      if (/[A-Z]/.test(word.slice(1)) || /\d/.test(word)) return word; // keep acronyms / brand casing
      const lower = word.toLowerCase();
      if (i > 0 && small.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function capitalizeFirst(str: string): string {
  const s = str.trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function truncateWords(str: string, maxChars: number): string {
  const s = str.trim();
  if (s.length <= maxChars) return s;
  const cut = s.slice(0, maxChars + 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > maxChars * 0.5 ? cut.slice(0, lastSpace) : cut.slice(0, maxChars)).replace(/[,;:.\-–—\s]+$/, '')}…`;
}

// ---------- Color helpers ----------

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c.slice(0, 6);
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return { r: 0, g: 0, b: 0 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function mixColors(a: string, b: string, t: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex(ca.r + (cb.r - ca.r) * t, ca.g + (cb.g - ca.g) * t, ca.b + (cb.b - ca.b) * t);
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Returns the first candidate that meets the contrast target on `bg`, else black/white. */
export function readableOn(bg: string, candidates: string[], min = 4.5): string {
  for (const c of candidates) {
    if (c && contrastRatio(c, bg) >= min) return c;
  }
  return contrastRatio('#111111', bg) >= contrastRatio('#FFFFFF', bg) ? '#111111' : '#FFFFFF';
}

function readableOnAll(bgs: string[], candidates: string[], min = 4.5): string {
  for (const c of candidates) {
    if (bgs.every((bg) => contrastRatio(c, bg) >= min)) return c;
  }
  const dark = bgs.every((bg) => contrastRatio('#111111', bg) >= min);
  return dark ? '#111111' : '#FFFFFF';
}

// ---------- Text measurement ----------

/**
 * Average advance width per character (in em) measured in the browser with
 * canvas.measureText over mixed-case English sample text, as
 * [mixed case, ALL CAPS] for weights ~400 / ~600 / ~800.
 */
const FONT_METRICS: Record<string, { w400: [number, number]; w600: [number, number]; w800: [number, number] }> = {
  Anton: { w400: [0.421, 0.427], w600: [0.421, 0.427], w800: [0.421, 0.427] },
  'Bebas Neue': { w400: [0.352, 0.352], w600: [0.352, 0.352], w800: [0.352, 0.352] },
  'Archivo Black': { w400: [0.578, 0.694], w600: [0.578, 0.694], w800: [0.578, 0.694] },
  'Titan One': { w400: [0.573, 0.613], w600: [0.573, 0.613], w800: [0.573, 0.613] },
  Fredoka: { w400: [0.473, 0.58], w600: [0.475, 0.568], w800: [0.475, 0.568] },
  Outfit: { w400: [0.463, 0.578], w600: [0.472, 0.587], w800: [0.487, 0.603] },
  Syne: { w400: [0.531, 0.663], w600: [0.531, 0.663], w800: [0.832, 1.049] },
  'Space Grotesk': { w400: [0.509, 0.558], w600: [0.509, 0.56], w800: [0.509, 0.56] },
  'Plus Jakarta Sans': { w400: [0.492, 0.59], w600: [0.502, 0.598], w800: [0.507, 0.602] },
  'DM Sans': { w400: [0.437, 0.521], w600: [0.46, 0.544], w800: [0.47, 0.554] },
  Fraunces: { w400: [0.401, 0.554], w600: [0.418, 0.569], w800: [0.434, 0.585] },
  'Playfair Display': { w400: [0.474, 0.588], w600: [0.482, 0.607], w800: [0.486, 0.616] },
  'Bricolage Grotesque': { w400: [0.442, 0.516], w600: [0.455, 0.525], w800: [0.478, 0.549] },
  Righteous: { w400: [0.493, 0.58], w600: [0.493, 0.58], w800: [0.493, 0.58] },
  Pacifico: { w400: [0.437, 0.709], w600: [0.437, 0.709], w800: [0.437, 0.709] },
  Caveat: { w400: [0.353, 0.465], w600: [0.356, 0.469], w800: [0.356, 0.469] },
  'Abril Fatface': { w400: [0.479, 0.59], w600: [0.479, 0.59], w800: [0.479, 0.59] },
  'JetBrains Mono': { w400: [0.6, 0.6], w600: [0.6, 0.6], w800: [0.6, 0.6] },
  'Courier Prime': { w400: [0.6, 0.6], w600: [0.6, 0.6], w800: [0.6, 0.6] },
};

/** Safety margin for kerning, rendering and wrapping differences between browsers. */
const WIDTH_SAFETY = 1.12;

function charWidthFactor(font: string, text: string, weight: number, letterSpacing: number): number {
  const m = FONT_METRICS[font];
  let pair: [number, number];
  if (!m) pair = [0.55, 0.66];
  else if (weight >= 750) pair = m.w800;
  else if (weight >= 650) pair = [(m.w600[0] + m.w800[0]) / 2, (m.w600[1] + m.w800[1]) / 2];
  else if (weight >= 550) pair = m.w600;
  else pair = m.w400;
  const letters = text.replace(/[^A-Za-z]/g, '');
  const upper = letters.length ? letters.replace(/[^A-Z]/g, '').length / letters.length : 0;
  // Mixed-case samples already contain ~8% capitals; blend toward the caps width as the share grows.
  const t = clamp((upper - 0.08) / 0.92, 0, 1);
  return (pair[0] + (pair[1] - pair[0]) * t) * WIDTH_SAFETY + letterSpacing;
}

function estimateLines(text: string, font: string, size: number, width: number, weight: number, letterSpacing = 0): number {
  const factor = charWidthFactor(font, text, weight, letterSpacing);
  const usable = Math.max(24, width - 18);
  const cpl = Math.max(3, Math.floor(usable / (size * factor)));
  return text.split('\n').reduce((acc, para) => {
    if (!para.trim()) return acc + 1;
    let lines = 1;
    let cur = 0;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const len = word.length;
      if (cur === 0) {
        cur = len;
      } else if (cur + 1 + len <= cpl) {
        cur += 1 + len;
      } else {
        lines += 1;
        cur = len;
      }
      while (cur > cpl) {
        lines += 1;
        cur -= cpl;
      }
    }
    return acc + lines;
  }, 0);
}

function blockHeight(lines: number, size: number, lineHeight: number): number {
  // Tall display faces overshoot tight line-heights; reserve room for their ink.
  const inkAllowance = lineHeight < 1.15 ? size * 0.22 : 0;
  return Math.ceil(lines * size * lineHeight + 16 + inkAllowance);
}

interface FitResult {
  size: number;
  height: number;
  text: string;
}

/** Finds the largest font size where `text` fits the box; truncates as a last resort. */
function fitText(
  text: string,
  opts: { font: string; weight: number; width: number; maxHeight: number; maxSize: number; minSize: number; lineHeight: number; letterSpacing?: number }
): FitResult {
  const ls = opts.letterSpacing ?? 0;
  const step = (s: number) => (s > 60 ? 4 : s > 30 ? 2 : 1);
  for (let s = opts.maxSize; s >= opts.minSize; s -= step(s)) {
    const h = blockHeight(estimateLines(text, opts.font, s, opts.width, opts.weight, ls), s, opts.lineHeight);
    if (h <= opts.maxHeight) return { size: s, height: h, text };
  }
  // Truncate word by word at the minimum size.
  let words = text.split(/\s+/);
  while (words.length > 3) {
    words = words.slice(0, -1);
    const candidate = `${words.join(' ').replace(/[,;:.\-–—]+$/, '')}…`;
    const h = blockHeight(estimateLines(candidate, opts.font, opts.minSize, opts.width, opts.weight, ls), opts.minSize, opts.lineHeight);
    if (h <= opts.maxHeight) return { size: opts.minSize, height: h, text: candidate };
  }
  return { size: opts.minSize, height: opts.maxHeight, text: words.join(' ') };
}

function measure(text: string, font: string, size: number, width: number, weight: number, lineHeight: number, ls = 0): number {
  return blockHeight(estimateLines(text, font, size, width, weight, ls), size, lineHeight);
}

// =============================================================================
// Brief analysis
// =============================================================================

export type Domain =
  | 'tech'
  | 'business'
  | 'education'
  | 'research'
  | 'health'
  | 'food'
  | 'celebration'
  | 'wedding'
  | 'holiday'
  | 'music'
  | 'sports'
  | 'gaming'
  | 'nature'
  | 'faith'
  | 'civic'
  | 'fashion'
  | 'travel'
  | 'general';

export type Intent = 'event' | 'promo' | 'hiring' | 'announcement' | 'tips' | 'greeting' | 'quote' | 'info';

export interface BriefAnalysis {
  raw: string;
  title: string;
  subtitle: string;
  topic: string;
  domain: Domain;
  intent: Intent;
  date?: string;
  time?: string;
  venue?: string;
  price?: string;
  contact?: string;
  website?: string;
  handle?: string;
  recipient?: string;
  organizer?: string;
  callToAction: string;
  points: string[];
  stats: Array<{ value: string; numeric: number; label: string }>;
  keywords: string[];
  isChristmas: boolean;
}

const DOMAIN_KEYWORDS: Record<Exclude<Domain, 'general'>, string[]> = {
  tech: ['tech', 'technology', 'ai', 'artificial intelligence', 'software', 'coding', 'code', 'developer', 'hackathon', 'startup', 'cyber', 'digital', 'app', 'web', 'cloud', 'robot', 'robotics', 'iot', 'blockchain', 'data science', 'programming', 'it ', 'computer', 'innovation', 'saas'],
  business: ['business', 'sales', 'revenue', 'market', 'strategy', 'quarterly', 'q1', 'q2', 'q3', 'q4', 'finance', 'investor', 'pitch', 'company', 'corporate', 'kpi', 'growth', 'budget', 'profit', 'proposal', 'brand', 'entrepreneur', 'msme', 'enterprise', 'client'],
  education: ['school', 'class', 'lesson', 'student', 'teacher', 'education', 'learning', 'university', 'college', 'seminar', 'workshop', 'training', 'enrollment', 'enroll', 'quiz', 'grade', 'subject', 'math', 'english', 'filipino', 'history', 'study', 'exam', 'review', 'campus', 'deped', 'tutorial'],
  research: ['research', 'thesis', 'study', 'survey', 'methodology', 'hypothesis', 'findings', 'literature', 'capstone', 'experiment', 'analysis', 'journal'],
  health: ['health', 'medical', 'wellness', 'fitness', 'mental', 'hospital', 'nutrition', 'vaccine', 'clinic', 'yoga', 'doctor', 'nurse', 'disease', 'dengue', 'hygiene', 'blood donation', 'checkup', 'diet'],
  food: ['food', 'cafe', 'coffee', 'restaurant', 'bake', 'bakery', 'menu', 'recipe', 'burger', 'pizza', 'milk tea', 'milktea', 'kitchen', 'cook', 'snack', 'drinks', 'dessert', 'lechon', 'kape', 'eat', 'dine', 'buffet', 'catering'],
  celebration: ['birthday', 'party', 'celebration', 'anniversary', 'debut', 'reunion', 'christening', 'baptism', 'fiesta', 'gala', 'graduation', 'congratulations', 'congrats', 'shower', 'homecoming'],
  wedding: ['wedding', 'bride', 'groom', 'engagement', 'marriage', 'nuptial', 'save the date'],
  holiday: ['christmas', 'xmas', 'new year', 'holiday', 'noche buena', 'simbang gabi', 'halloween', 'valentine', 'parol', 'yuletide', 'merry'],
  music: ['concert', 'music', 'band', 'gig', 'dj', 'acoustic', 'open mic', 'jam', 'choir', 'singing', 'album', 'playlist', 'karaoke'],
  sports: ['sports', 'basketball', 'volleyball', 'tournament', 'league', 'football', 'soccer', 'sportsfest', 'intrams', 'intramurals', 'fun run', 'marathon', 'badminton', 'athlete', 'championship', 'game day', 'liga'],
  gaming: ['gaming', 'esports', 'e-sports', 'mobile legends', 'valorant', 'gamer', 'stream', 'twitch', 'console', 'lan party'],
  nature: ['environment', 'climate', 'earth', 'green', 'nature', 'tree planting', 'sustainability', 'eco', 'clean-up', 'cleanup', 'ocean', 'recycle', 'plastic', 'forest', 'wildlife', 'garden', 'plant'],
  faith: ['church', 'worship', 'prayer', 'mass', 'ministry', 'bible', 'youth camp', 'retreat', 'fellowship', 'gospel', 'parish', 'novena', 'devotion'],
  civic: ['government', 'barangay', 'community', 'election', 'vote', 'public', 'advisory', 'outreach', 'volunteer', 'donation', 'charity', 'relief', 'municipal', 'city hall', 'citizens', 'typhoon', 'disaster', 'safety', 'ordinance', 'sk '],
  fashion: ['fashion', 'beauty', 'salon', 'makeup', 'clothing', 'boutique', 'apparel', 'ootd', 'skincare', 'style', 'collection', 'thrift'],
  travel: ['travel', 'tour', 'trip', 'beach', 'resort', 'vacation', 'island', 'hotel', 'adventure', 'staycation', 'getaway', 'flight', 'tourism'],
};

const INTENT_KEYWORDS: Record<Exclude<Intent, 'info'>, string[]> = {
  event: ['event', 'summit', 'seminar', 'webinar', 'workshop', 'concert', 'party', 'celebration', 'fair', 'festival', 'tournament', 'meeting', 'assembly', 'orientation', 'launch', 'opening', 'conference', 'expo', 'gathering', 'debut', 'wedding', 'program', 'competition', 'contest', 'audition', 'fun run', 'activity', 'drive', 'camp', 'night'],
  promo: ['sale', '% off', 'discount', 'promo', 'buy 1 take 1', 'b1t1', 'free delivery', 'offer', 'deal', 'voucher', 'coupon', 'flash sale', 'limited time', 'grand opening', 'now open', 'bundle'],
  hiring: ['hiring', "we're hiring", 'we are hiring', 'job opening', 'vacancy', 'vacancies', 'apply now', 'recruitment', 'career', 'looking for'],
  announcement: ['announcement', 'advisory', 'notice', 'reminder', 'update', 'suspended', 'suspension', 'cancelled', 'postponed', 'attention', 'important'],
  tips: ['tips', 'ways to', 'how to', 'steps', 'guide', 'things to', 'reasons', 'checklist', 'dos and don', 'hacks'],
  greeting: ['happy', 'merry', 'congratulations', 'congrats', 'greetings', 'thank you', 'welcome', 'best wishes', 'season'],
  quote: ['quote', 'quotes', 'saying', 'motivation', 'inspirational'],
};

const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WEEKDAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thurs|fri|sat|sun';

function containsKeyword(lower: string, kw: string): boolean {
  if (kw.includes(' ') || kw.includes('%') || kw.includes("'")) return lower.includes(kw);
  return new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')}s?\\b`).test(lower);
}

function detectDomain(lower: string, category?: string): Domain {
  let best: Domain = 'general';
  let bestScore = 0;
  for (const [domain, kws] of Object.entries(DOMAIN_KEYWORDS) as Array<[Exclude<Domain, 'general'>, string[]]>) {
    const score = kws.reduce((acc, kw) => acc + (containsKeyword(lower, kw.trim()) ? (kw.length > 6 ? 2 : 1) : 0), 0);
    if (score > bestScore) {
      best = domain;
      bestScore = score;
    }
  }
  if (bestScore === 0 && category) {
    const c = category.toLowerCase();
    if (c.includes('pitch') || c.includes('business') || c.includes('report') || c.includes('marketing')) return 'business';
    if (c.includes('education')) return 'education';
    if (c.includes('research')) return 'research';
    if (c.includes('portfolio') || c.includes('editorial')) return 'fashion';
  }
  return best;
}

function detectIntent(lower: string, hasEventDetails: boolean): Intent {
  const score = (kws: string[]) => kws.reduce((acc, kw) => acc + (containsKeyword(lower, kw) ? 1 : 0), 0);
  const ranked = (Object.entries(INTENT_KEYWORDS) as Array<[Exclude<Intent, 'info'>, string[]]>)
    .map(([intent, kws]) => ({ intent, score: score(kws) + (intent === 'event' && hasEventDetails ? 2 : 0) }))
    .sort((a, b) => b.score - a.score);
  if (ranked[0].score === 0) return hasEventDetails ? 'event' : 'info';
  // Promotions and hiring posts usually also mention dates — prefer the more specific intent.
  const top = ranked[0];
  const promo = ranked.find((r) => r.intent === 'promo');
  const hiring = ranked.find((r) => r.intent === 'hiring');
  if (hiring && hiring.score > 0) return 'hiring';
  if (promo && promo.score > 0 && top.intent === 'event' && promo.score >= top.score - 2) return 'promo';
  return top.intent;
}

const LEAD_IN = new RegExp(
  String.raw`^\s*(?:please\s+|kindly\s+|pls\s+)?(?:can you\s+|could you\s+|help me\s+)?(?:i\s+(?:need|want)\s+|we\s+need\s+|i'd like\s+)?(?:to\s+)?(?:make|create|design|generate|build|draft|prepare|produce|write|do)?\s*(?:me\s+|us\s+)?(?:a|an|the|some)?\s*(?:[a-z0-9-]+\s+){0,3}?(?:presentation|deck|slide ?deck|slides|ppt|powerpoint|pubmat|pub-mat|pub mat|publication material|poster|flyer|social(?: media)? post|post|carousel|ig story|story|invitation card|invitation|invite|infographic|banner|cover photo|cover|graphic|layout)\b\s*(?:(?:about|on|for|of|regarding|titled|called|entitled|that says|announcing|promoting|featuring)\b)?\s*[:\-–—]?\s*(?:(?:our|my|the|an?)\s+)?`,
  'i'
);

/** First match of a global regex whose index is at least `min`. */
function firstMatchFrom(text: string, re: RegExp, min: number): number {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  for (const m of text.matchAll(new RegExp(re.source, flags))) {
    if (m.index !== undefined && m.index >= min) return m.index;
  }
  return -1;
}

function extractTitle(prompt: string): { title: string; rest: string } {
  const quoted = prompt.match(/["“]([^"”]{3,90})["”]/);
  if (quoted) return { title: quoted[1].trim(), rest: prompt.replace(quoted[0], ' ') };

  const lines = prompt.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines[0].length <= 80 && !/^[-*•]|^\d+[.)]/.test(lines[0])) {
    const first = lines[0].replace(/[:.]+$/, '');
    const stripped = first.replace(LEAD_IN, '');
    return { title: stripped.length >= 3 ? stripped : first, rest: lines.slice(1).join('\n') };
  }

  let text = lines.join(' ').replace(LEAD_IN, '');
  if (text.length < 3) text = lines.join(' ');
  // Cut at the first detail delimiter (date, venue, punctuation) to isolate the headline.
  const cutPatterns: Array<[RegExp, number]> = [
    [new RegExp(`\\s+(?:on|this|next|happening|starting|until|from)\\s+(?:${WEEKDAYS}|${MONTHS}|\\d)`, 'i'), 3],
    [new RegExp(`\\s*[,(]\\s*(?:${WEEKDAYS}|${MONTHS})\\b`, 'i'), 3],
    [/\s+(?:at|@|venue|held at|located at)\s+[A-Z0-9]/, 3],
    [/\s*(?:[:;!?]|(?<!\b(?:Co|Inc|Corp|St|Dr|Mr|Mrs|Ms|Jr|Sr|Ave|Blvd|No|vs|Brgy|Sto|Sta))\.\s|\s[-–—]\s|,\s)/, 3],
    [/\s+(?:awarded|presented|given|conferred|happening|held)\b/i, 3],
    [/\s+(?:at|in)\s+(?:the|our)\s+/i, 4],
    [/\s+(?:tonight|today|tomorrow|this weekend)\b/i, 3],
    // Prepositions only cut once the headline has some substance ("How to stay safe…" stays whole).
    [/\s+(?:for|with|to|that|which|featuring|including)\s+/i, 16],
  ];
  let cutAt = text.length;
  for (const [re, min] of cutPatterns) {
    const idx = firstMatchFrom(text, re, min);
    if (idx >= 0 && idx < cutAt) cutAt = idx;
  }
  const title = text.slice(0, cutAt).trim().replace(/[.,;:!-]+$/, '');
  return { title: title || text.trim(), rest: text.slice(cutAt) };
}

function cleanPoint(p: string): string {
  return capitalizeFirst(
    p
      .replace(/^[-*•▪●◦]\s*/, '')
      .replace(/^\d+[.)]\s*/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/[;,]$/, '')
  );
}

export function analyzeBrief(prompt: string, category?: string): BriefAnalysis {
  const raw = String(prompt || '').trim().slice(0, 4000);
  const lower = ` ${raw.toLowerCase()} `;

  const dateMatch =
    raw.match(new RegExp(`\\b(?:(?:${WEEKDAYS}),?\\s+)?(?:${MONTHS})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:\\s*[-–]\\s*\\d{1,2})?(?:,?\\s+\\d{4})?`, 'i')) ||
    raw.match(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS})\\.?(?:,?\\s+\\d{4})?`, 'i')) ||
    raw.match(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/) ||
    raw.match(new RegExp(`\\b(?:this|next|every)\\s+(?:${WEEKDAYS})\\b`, 'i')) ||
    raw.match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i) ||
    raw.match(/\b(?:today|tomorrow|tonight)\b/i);
  const timeMatch = raw.match(/\b\d{1,2}(?::\d{2})?\s?(?:am|pm|nn|a\.m\.|p\.m\.)(?:\s?(?:-|–|to)\s?\d{1,2}(?::\d{2})?\s?(?:am|pm|nn|a\.m\.|p\.m\.)?)?/i);
  const PLACE_WORDS = 'Park|Hall|Center|Centre|Gym|Gymnasium|Court|Plaza|Hotel|Resort|Pavilion|Church|Cathedral|Chapel|Parish|School|University|College|Campus|Auditorium|Stadium|Arena|Mall|Room|Library|Cafe|Café|Restaurant|Beach|Garden|Gardens|Theater|Theatre|Grounds|Field|Building|Bldg|Tower|Clubhouse|Venue|Studio|Lounge|Bar|Coliseum|Dome|Function Hall|Covered Court|Barangay Hall|Office|Ballroom|Farm|Market';
  const isTimeLike = (s: string) => /^\d{1,2}(?::\d{2})?\s?(?:am|pm|nn)\b/i.test(s) || /^\d+$/.test(s);
  const venueCandidates = [
    raw.match(/\b(?:venue|location|where|place)\s*[:\-]\s*([^\n,.;]{3,60})/i)?.[1],
    raw.match(new RegExp(`((?:[A-Z][\\w'’.&-]*\\s+){0,4}(?:${PLACE_WORDS})\\b(?:\\s+[A-Z0-9][\\w'’.&-]*){0,2}(?:,\\s*[A-Z][\\w'’.-]+(?:\\s+City)?)?)`))?.[1],
    raw.match(/\b(?:held at|located at|happening at|live at|at the|at)\s+((?:the\s+)?[A-Z][\w'’.&-]*(?:\s+(?:of|de|del|ng|the|[A-Z0-9][\w'’.&-]*)){0,6})/)?.[1],
    // Lower-case places: "at the school gym", "in our covered court"
    raw.match(new RegExp(`\\b(?:at|in)\\s+((?:the\\s+|our\\s+)?(?:[a-z][\\w'’-]*\\s+){0,3}(?:${PLACE_WORDS}))\\b`, 'i'))?.[1],
  ];
  const venueRaw = venueCandidates.map((v) => v?.trim().replace(/[.,;]+$/, '')).find((v) => v && v.length >= 3 && !isTimeLike(v));
  const priceMatch =
    raw.match(/\b(?:free\s+(?:admission|entrance|entry|registration|for all)|free of charge|no registration fee)\b/i) ||
    raw.match(/(?:₱|PHP\s?|Php\s?|\$|USD\s?)\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:only|each|per head|\/pax|per person))?/) ||
    raw.match(/\b\d{1,3}\s?%\s?off\b/i) ||
    raw.match(/\bbuy\s?1\s?take\s?1\b|\bb1t1\b/i);
  const phoneMatch = raw.match(/(?:\+63\s?|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/);
  const emailMatch = raw.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/);
  const siteMatch = raw.match(/\b(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|ph|org|net|io|dev|app|edu|gov|co|info|site|store|shop)(?:\.ph)?(?:\/[^\s,]*)?/i);
  const handleMatch = raw.match(/(?:^|\s)(@[A-Za-z0-9_.]{3,30})\b/);
  const recipientMatch = raw.match(/\b(?:awarded to|presented to|given to|conferred (?:up)?on|recipient\s*[:\-]|in honor of|for)\s+((?:[A-Z][a-zñ.'-]+|[A-Z]\.)(?:\s+(?:dela|de|del|van|von|[A-Z][a-zñ.'-]*|[A-Z]\.)){1,4})/);
  const organizerMatch = raw.match(/\b(?:by|organized by|presented by|hosted by|from)\s+((?:the\s+)?[A-Z][\w'&.-]*(?:\s+[A-Z0-9][\w'&.-]*){0,5})/);

  const { title: rawTitle, rest } = extractTitle(raw);
  let title = rawTitle.replace(/\s+/g, ' ').trim();
  if (!title) title = 'Untitled Design';
  // Headline-case titles typed in sentence or lower case ("quarterly business review").
  if (title.slice(1) === title.slice(1).toLowerCase() && title.split(/\s+/).length <= 9) title = titleCase(title);
  title = capitalizeFirst(truncateWords(title, 72));

  // Removes detected details (date, venue, links…) so they are not repeated as copy.
  const detailStrings = [
    dateMatch?.[0],
    timeMatch?.[0],
    venueRaw,
    priceMatch?.[0],
    phoneMatch?.[0],
    emailMatch?.[0],
    siteMatch?.[0],
    handleMatch?.[1],
  ].filter((s): s is string => Boolean(s && s.length >= 2));
  const stripDetails = (s: string) => {
    let out = s;
    for (const d of detailStrings) out = out.split(d).join(' ');
    out = out
      .replace(/\b(?:register|rsvp|book now|order now|sign up|join us|apply now|enroll now|shop now|visit us|reserve now|call now|message us|dm us)\b(?:\s+(?:at|on|via|to))?/gi, ' ')
      .replace(/\b(?:on|at|this|next|from|to|until|by|via|and)\b(?=\s*(?:[,.;!]|$))/gi, ' ')
      .replace(/^(?:\W*\b(?:on|at|in|this|from|by|to|and)\b)+/i, ' ')
      .replace(/(?:\b(?:on|at|in|from|to|by|and)\b\W*)+$/i, ' ')
      .replace(/\s*([,.;!?])(?:\s*[,.;!?])+/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.;:–—-]+|[\s,;:–—-]+$/g, '')
      .trim();
    return out;
  };

  // Bullet points: explicit list lines first, otherwise sentences / comma lists after the title.
  const lines = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  let points = lines.filter((l) => /^([-*•▪●◦]|\d+[.)])\s+/.test(l)).map(cleanPoint);
  if (points.length < 2) {
    const afterColon = raw.match(/:\s*([^\n]+)/);
    const listSource = afterColon && afterColon[1].split(/,|;|\band\b/).length >= 3 ? afterColon[1] : '';
    if (listSource) {
      points = listSource
        .split(/,|;|\s+and\s+/i)
        .map(cleanPoint)
        .filter((p) => p.length >= 3 && p.length <= 140);
    }
  }
  // Leftover sentences (with dates, venues and links removed) become points or the subtitle.
  const leftoverSentences = rest
    .split(/(?<=[.!?])\s+|\n+|\s[–—]\s/)
    .map((s) => cleanPoint(stripDetails(s)))
    .filter((s) => s.length >= 8 && s.length <= 180);
  if (points.length < 2 && leftoverSentences.length >= 2) points = leftoverSentences;
  points = points
    .map((p) => cleanPoint(p))
    .filter((p) => p.length >= 3 && !(dateMatch && p === dateMatch[0]))
    .slice(0, 10);

  // Statistics like "40% revenue growth", "1,200 attendees", "₱2M raised"
  const titleIdx = raw.indexOf(rawTitle);
  const spans = [dateMatch, timeMatch, priceMatch]
    .filter((m): m is RegExpMatchArray => Boolean(m && m.index !== undefined))
    .map((m) => [m.index!, m.index! + m[0].length] as const);
  if (titleIdx >= 0) spans.push([titleIdx, titleIdx + rawTitle.length] as const);
  const stats: BriefAnalysis['stats'] = [];
  const statRe = /((?:₱|\$)?\d[\d,]*(?:\.\d+)?\s?(?:%|x|k|m|b|million|billion|thousand)?)\s+((?:[a-z][a-z'-]*\s?){1,5})/gi;
  let sm: RegExpExecArray | null;
  while ((sm = statRe.exec(raw)) && stats.length < 4) {
    const value = sm[1].trim();
    const label = sm[2].trim().replace(/\b(?:and|in|on|at|for|the|of|to|by|with)$/i, '').trim();
    const numeric = parseFloat(value.replace(/[₱$,]/g, ''));
    const start = sm.index;
    if (!label || Number.isNaN(numeric)) continue;
    if (spans.some(([a, b]) => start >= a && start < b)) continue; // part of a date, time, price or the title
    if (/^\d{4}$/.test(value) && numeric > 1900 && numeric < 2100) continue; // a year, not a stat
    if (/^(am|pm|nn|st|nd|rd|th|take)\b/i.test(label)) continue; // a time / ordinal / promo
    stats.push({ value, numeric, label: capitalizeFirst(label) });
  }

  const hasEventDetails = Boolean(dateMatch || timeMatch || venueRaw);
  const domain = detectDomain(lower, category);
  const intent = detectIntent(lower, hasEventDetails);

  const ctaPhrases = ['register now', 'register', 'rsvp', 'book now', 'order now', 'sign up', 'join us', 'join now', 'donate', 'apply now', 'enroll now', 'shop now', 'visit us', 'learn more', 'subscribe', 'follow us', 'reserve now', 'get tickets', 'buy tickets', 'call now', 'message us', 'dm us', 'save the date'];
  const explicitCta = ctaPhrases.find((p) => lower.includes(p));
  const defaultCta: Record<Intent, string> = {
    event: priceMatch && /free/i.test(priceMatch[0]) ? 'Join Us — It’s Free' : 'Register Now',
    promo: domain === 'food' ? 'Order Now' : 'Shop Now',
    hiring: 'Apply Now',
    announcement: 'Stay Informed',
    tips: 'Save & Share This',
    greeting: 'With Love & Gratitude',
    quote: 'Share the Inspiration',
    info: 'Learn More',
  };
  const ctaLabels: Record<string, string> = { register: 'Register Now', rsvp: 'RSVP Now', donate: 'Donate Now', subscribe: 'Subscribe Now' };
  const callToAction = explicitCta ? ctaLabels[explicitCta] || titleCase(explicitCta) : defaultCta[intent];

  const venue = venueRaw && venueRaw === venueRaw.toLowerCase() ? titleCase(venueRaw.replace(/^our\s+/i, '')) : venueRaw;
  const words = lower.match(/[a-z][a-z'-]{3,}/g) || [];
  const stop = new Set(['this', 'that', 'with', 'from', 'your', 'about', 'will', 'have', 'they', 'their', 'there', 'what', 'when', 'where', 'which', 'make', 'create', 'design', 'presentation', 'please', 'into', 'more', 'also', 'some', 'very', 'just', 'need', 'want', 'like', 'pubmat', 'poster']);
  const freq = new Map<string, number>();
  for (const w of words) if (!stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  const keywords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w]) => w);

  const topic = truncateWords(title.replace(/[!?.]+$/, ''), 48);
  const subtitleSource = points.length < 2 ? leftoverSentences.join(' ') : '';
  const subtitle = subtitleSource.length >= 12 ? capitalizeFirst(truncateWords(subtitleSource, 140)) : '';
  if (points.length === 1) points = [];

  return {
    raw,
    title,
    subtitle,
    topic,
    domain,
    intent,
    date: dateMatch?.[0].trim(),
    time: timeMatch?.[0].trim().toUpperCase().replace(/\s+/g, ' '),
    venue: venue && venue.length >= 3 && venue.length <= 70 && !(dateMatch && dateMatch[0].includes(venue)) ? venue : undefined,
    price: priceMatch ? capitalizeFirst(priceMatch[0].trim()) : undefined,
    contact: phoneMatch?.[0] || emailMatch?.[0],
    website: siteMatch && !(emailMatch && emailMatch[0].includes(siteMatch[0])) ? siteMatch[0] : undefined,
    handle: handleMatch?.[1],
    recipient: recipientMatch?.[1]?.trim(),
    organizer: organizerMatch?.[1]?.trim(),
    callToAction,
    points,
    stats,
    keywords,
    isChristmas: /christmas|xmas|noche buena|simbang gabi|parol|yuletide|merry/.test(lower),
  };
}

// =============================================================================
// Palette & theme
// =============================================================================

export interface SmartTheme {
  palette: PaletteDef;
  dark: boolean;
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  /** Accent color that is safe for small text (4.5:1). */
  accentText: string;
  accent2: string;
  accent3: string;
  border: string;
  accentSoft: string;
  /** Strong contrasting panel color (used for inverted slides & color blocks). */
  block: string;
  blockInk: string;
  blockMuted: string;
  blockAccent: string;
  display: string;
  body: string;
  mono: string;
  displayWeight: number;
  style: Exclude<DesignStyleId, 'auto'>;
  radius: number;
}

const DOMAIN_STYLE: Record<Domain, Exclude<DesignStyleId, 'auto'>> = {
  tech: 'minimal',
  business: 'corporate',
  education: 'playful',
  research: 'elegant',
  health: 'minimal',
  food: 'elegant',
  celebration: 'playful',
  wedding: 'elegant',
  holiday: 'elegant',
  music: 'bold',
  sports: 'bold',
  gaming: 'retro',
  nature: 'minimal',
  faith: 'elegant',
  civic: 'corporate',
  fashion: 'elegant',
  travel: 'playful',
  general: 'corporate',
};

/** Styles that suit each topic; "Auto" picks among them so variations differ. */
const DOMAIN_STYLE_OPTIONS: Record<Domain, Array<Exclude<DesignStyleId, 'auto'>>> = {
  tech: ['minimal', 'bold', 'retro'],
  business: ['corporate', 'minimal', 'elegant'],
  education: ['playful', 'corporate', 'minimal'],
  research: ['elegant', 'minimal', 'corporate'],
  health: ['minimal', 'playful', 'corporate'],
  food: ['elegant', 'playful', 'bold'],
  celebration: ['playful', 'elegant', 'retro'],
  wedding: ['elegant', 'minimal'],
  holiday: ['elegant', 'playful', 'bold'],
  music: ['bold', 'retro', 'minimal'],
  sports: ['bold', 'retro'],
  gaming: ['retro', 'bold'],
  nature: ['minimal', 'playful', 'elegant'],
  faith: ['elegant', 'minimal'],
  civic: ['corporate', 'bold', 'minimal'],
  fashion: ['elegant', 'minimal', 'bold'],
  travel: ['playful', 'minimal', 'bold'],
  general: ['corporate', 'minimal', 'playful', 'bold'],
};

export function selectPalette(domain: Domain, rng: () => number, paletteId?: string): PaletteDef {
  if (paletteId) {
    const exact = SMART_PALETTES.find((p) => p.id === paletteId);
    if (exact) return exact;
  }
  const matches = SMART_PALETTES.filter((p) => p.domains.includes(domain));
  const pool = matches.length >= 3 ? matches : [...matches, ...SMART_PALETTES.filter((p) => p.domains.includes('general') && !matches.includes(p))];
  return pick(rng, pool);
}

function paletteFromTokens(tokens: DesignTokens): PaletteDef {
  const c = tokens.colors;
  return {
    id: tokens.id,
    name: tokens.name,
    domains: [],
    dark: contrastRatio('#FFFFFF', c.background) > contrastRatio('#111111', c.background),
    background: c.background,
    surface: c.surface,
    ink: c.ink,
    muted: c.muted,
    accent: c.accent,
    accent2: c.chartPalette[1] || c.accent,
    accent3: c.chartPalette[2] || c.accent,
    displayFont: tokens.typography.displayFont,
    bodyFont: tokens.typography.bodyFont,
  };
}

export function buildTheme(palette: PaletteDef, styleId: DesignStyleId, domain: Domain): SmartTheme {
  const style: Exclude<DesignStyleId, 'auto'> = styleId === 'auto' ? DOMAIN_STYLE[domain] : styleId;
  const styleDef = DESIGN_STYLES.find((s) => s.id === styleId);
  const display = styleId !== 'auto' && styleDef?.displayFont ? styleDef.displayFont : palette.displayFont;
  const body = styleId !== 'auto' && styleDef?.bodyFont ? styleDef.bodyFont : palette.bodyFont;

  const bg = palette.background;
  const ink = readableOn(bg, [palette.ink], 7);
  const muted = readableOn(bg, [palette.muted, mixColors(palette.muted, ink, 0.4), ink], 4.5);
  const accent = readableOn(bg, [palette.accent, mixColors(palette.accent, ink, 0.3), ink], 3);

  // Color block: a saturated panel with strong text contrast.
  let block: string;
  if (palette.dark) {
    block = contrastRatio('#0B0B0B', palette.accent) >= 4.5 ? palette.accent : mixColors(palette.accent, '#FFFFFF', 0.15);
  } else if (contrastRatio('#FFFFFF', palette.accent) >= 4.5) {
    block = palette.accent;
  } else {
    block = mixColors(palette.ink, palette.accent, 0.2);
  }
  const blockInk = readableOn(block, ['#FFFFFF', palette.background, '#0B0B0B'], 4.5);
  const blockMuted = readableOn(block, [mixColors(blockInk, block, 0.22), blockInk], 4.5);
  const blockAccent = readableOn(block, [palette.accent3, palette.accent2, palette.background, blockInk], 4.5);
  const accentText = readableOn(bg, [palette.accent, mixColors(palette.accent, ink, 0.3), mixColors(palette.accent, ink, 0.55), ink], 4.5);

  return {
    palette,
    dark: palette.dark,
    bg,
    surface: palette.surface,
    ink,
    muted,
    accent,
    accentText,
    accent2: palette.accent2,
    accent3: palette.accent3,
    border: mixColors(bg, ink, palette.dark ? 0.18 : 0.12),
    accentSoft: mixColors(bg, palette.accent, palette.dark ? 0.2 : 0.12),
    block,
    blockInk,
    blockMuted,
    blockAccent,
    display,
    body,
    mono: 'JetBrains Mono',
    displayWeight: ['Anton', 'Bebas Neue', 'Archivo Black', 'Titan One', 'Righteous', 'Abril Fatface', 'Pacifico'].includes(display) ? 400 : 800,
    style,
    radius: style === 'playful' || style === 'retro' ? 24 : style === 'minimal' ? 6 : style === 'elegant' ? 4 : 14,
  };
}

export function themeToTokens(theme: SmartTheme): DesignTokens {
  return {
    id: `smart-${theme.palette.id}`,
    name: `${theme.palette.name} · ${theme.style.charAt(0).toUpperCase()}${theme.style.slice(1)}`,
    colors: {
      background: theme.bg,
      surface: theme.surface,
      ink: theme.ink,
      muted: theme.muted,
      accent: theme.accent,
      accentSoft: theme.accentSoft,
      border: theme.border,
      chartPalette: [theme.accent, theme.accent2, theme.accent3, mixColors(theme.accent, theme.bg, 0.45), mixColors(theme.accent2, theme.bg, 0.45)],
    },
    typography: {
      displayFont: theme.display,
      bodyFont: theme.body,
      monoFont: theme.mono,
      displayWeight: theme.displayWeight,
      bodyWeight: 400,
    },
    spacing: { slidePadding: 64, gridGutter: 24 },
    radius: { card: theme.radius, control: Math.min(12, theme.radius) },
  };
}

// =============================================================================
// Outline builder (for slide decks)
// =============================================================================

type DeckKind = 'pitch' | 'report' | 'research' | 'lesson' | 'marketing' | 'event' | 'portfolio' | 'general';

interface SectionBlueprint {
  title: string;
  semantic: SlideOutlineItem['semanticType'];
  layout: SmartLayout;
  points: string[];
}

export type SmartLayout =
  | 'cover'
  | 'agenda'
  | 'cards'
  | 'bullets-split'
  | 'chart-split'
  | 'kpi-trio'
  | 'comparison'
  | 'timeline'
  | 'process'
  | 'quote'
  | 'image-split'
  | 'closing';

export const SMART_LAYOUT_OPTIONS: Array<{ id: SmartLayout; label: string }> = [
  { id: 'cover', label: 'Cover / Title' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'cards', label: 'Icon Cards' },
  { id: 'bullets-split', label: 'Bullets Split' },
  { id: 'chart-split', label: 'Chart + Insights' },
  { id: 'kpi-trio', label: 'Big Numbers' },
  { id: 'comparison', label: 'Comparison' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'process', label: 'Process Steps' },
  { id: 'quote', label: 'Quote' },
  { id: 'image-split', label: 'Image + Text' },
  { id: 'closing', label: 'Closing / Thank You' },
];

const LEGACY_LAYOUT_MAP: Record<string, SmartLayout> = {
  'title-hero': 'cover',
  'split-media': 'image-split',
  'editorial-columns': 'cards',
  'data-chart-split': 'chart-split',
  'kpi-trio': 'kpi-trio',
  'comparison-two-col': 'comparison',
  'timeline-horizontal': 'timeline',
  'editorial-quote': 'quote',
};

export function normalizeLayout(layout: string | undefined, semantic?: string): SmartLayout {
  if (layout && (SMART_LAYOUT_OPTIONS as Array<{ id: string }>).some((o) => o.id === layout)) return layout as SmartLayout;
  if (layout && LEGACY_LAYOUT_MAP[layout]) return LEGACY_LAYOUT_MAP[layout];
  switch (semantic) {
    case 'title':
      return 'cover';
    case 'data':
      return 'chart-split';
    case 'comparison':
      return 'comparison';
    case 'timeline':
      return 'timeline';
    case 'process':
      return 'process';
    case 'quote':
      return 'quote';
    case 'conclusion':
      return 'closing';
    default:
      return 'cards';
  }
}

function blueprintFor(kind: DeckKind): SectionBlueprint[] {
  const T = (title: string, semantic: SectionBlueprint['semantic'], layout: SmartLayout, points: string[]): SectionBlueprint => ({ title, semantic, layout, points });
  switch (kind) {
    case 'pitch':
      return [
        T('The Problem', 'context', 'cards', ['A real pain point people face with {topic} today', 'Existing options are slow, costly or hard to use', 'The gap is growing as demand increases']),
        T('Our Solution', 'argument', 'bullets-split', ['A simpler way to handle {topic}', 'Designed around what customers actually need', 'Fast to adopt with clear, measurable value']),
        T('How It Works', 'process', 'process', ['Sign up in minutes', 'Set up your workflow', 'See results and scale']),
        T('Market Opportunity', 'data', 'chart-split', ['Growing demand in our target segment', 'Underserved customers ready to switch', 'Clear path to regional expansion']),
        T('Business Model', 'argument', 'cards', ['Subscription and service revenue', 'Partnerships that lower acquisition cost', 'Healthy margins as we scale']),
        T('Traction', 'evidence', 'kpi-trio', ['Early customers and pilots', 'Month-over-month growth', 'Strong retention signals']),
        T('Why We Win', 'comparison', 'comparison', ['Faster setup', 'Lower total cost', 'Built for local needs', 'Slow onboarding', 'Expensive licenses', 'Generic features']),
        T('Roadmap', 'timeline', 'timeline', ['Launch core product', 'Grow customer base', 'Expand to new markets', 'Scale the platform']),
        T('Our Team', 'context', 'cards', ['Founders with deep {topic} experience', 'Advisors from industry and academe', 'A culture of fast, careful execution']),
      ];
    case 'report':
      return [
        T('Executive Summary', 'context', 'bullets-split', ['Overall performance for {topic}', 'Biggest wins this period', 'Key risks and how we are addressing them']),
        T('Highlights', 'evidence', 'kpi-trio', ['Headline result', 'Efficiency gain', 'Customer impact']),
        T('Performance Overview', 'data', 'chart-split', ['Results improved steadily across the period', 'Strongest gains came from core initiatives', 'Some areas need focused attention next period']),
        T('What Worked vs. What Didn’t', 'comparison', 'comparison', ['Clear priorities', 'Strong team execution', 'Better data tracking', 'Delayed timelines', 'Budget pressure', 'Process gaps']),
        T('Key Findings', 'argument', 'cards', ['Insight one about {topic}', 'Insight two about customer behavior', 'Insight three about operations']),
        T('Recommendations', 'argument', 'bullets-split', ['Double down on what is working', 'Fix the bottlenecks we identified', 'Invest in skills and tools']),
        T('Next Steps', 'timeline', 'timeline', ['Align on priorities', 'Assign owners', 'Execute and monitor', 'Review results']),
      ];
    case 'research':
      return [
        T('Background of the Study', 'context', 'bullets-split', ['Context and significance of {topic}', 'What earlier studies have found', 'The gap this study addresses']),
        T('Research Questions', 'argument', 'cards', ['What factors influence {topic}?', 'How do these factors interact?', 'What can be done to improve outcomes?']),
        T('Methodology', 'process', 'process', ['Research design', 'Data gathering', 'Data analysis', 'Validation']),
        T('Results', 'data', 'chart-split', ['Summary of key results', 'Notable patterns in the data', 'Results compared with expectations']),
        T('Discussion', 'argument', 'bullets-split', ['What the results mean', 'How they compare to related studies', 'Implications for practice']),
        T('Limitations & Future Work', 'comparison', 'comparison', ['Sample size', 'Time constraints', 'Scope of data', 'Larger samples', 'Longer timeframe', 'New variables']),
        T('Key Insight', 'quote', 'quote', ['Understanding {topic} starts with asking the right questions — and listening to the evidence.']),
      ];
    case 'lesson':
      return [
        T('Learning Objectives', 'context', 'cards', ['Understand the key ideas behind {topic}', 'Explain how {topic} connects to daily life', 'Apply what you learn in a short activity']),
        T('Key Concepts', 'argument', 'bullets-split', ['What {topic} means', 'Important terms to remember', 'Common misconceptions to avoid']),
        T('How It Works', 'process', 'process', ['Observe', 'Understand', 'Apply', 'Reflect']),
        T('Real-World Examples', 'evidence', 'cards', ['An example at home', 'An example in school', 'An example in the community']),
        T('A Brief History', 'timeline', 'timeline', ['Early ideas', 'Key discoveries', 'Modern understanding', 'What’s next']),
        T('Compare & Contrast', 'comparison', 'comparison', ['Key feature', 'Main advantage', 'Typical use', 'Key feature', 'Main advantage', 'Typical use']),
        T('Class Activity', 'argument', 'cards', ['Form small groups', 'Discuss a real situation about {topic}', 'Share one insight with the class']),
        T('Quick Check', 'argument', 'bullets-split', ['What is {topic} in your own words?', 'Why does it matter?', 'Where have you seen it in real life?']),
      ];
    case 'marketing':
      return [
        T('Campaign Overview', 'context', 'bullets-split', ['Goal of the {topic} campaign', 'What success looks like', 'Timeline and scope']),
        T('Target Audience', 'argument', 'cards', ['Who they are', 'What they care about', 'Where to reach them']),
        T('Key Message', 'quote', 'quote', ['One clear promise that makes {topic} impossible to ignore.']),
        T('Channels', 'argument', 'cards', ['Social media', 'Community partners', 'Events and activations']),
        T('Content Plan', 'timeline', 'timeline', ['Teaser', 'Launch', 'Engagement', 'Recap']),
        T('Budget Allocation', 'data', 'chart-split', ['Most spend goes to high-reach channels', 'Reserve for experiments', 'Track cost per result weekly']),
        T('Success Metrics', 'evidence', 'kpi-trio', ['Reach', 'Engagement', 'Conversions']),
      ];
    case 'event':
      return [
        T('Event Overview', 'context', 'bullets-split', ['What {topic} is about', 'Who should attend', 'What participants will gain']),
        T('Objectives', 'argument', 'cards', ['Bring the community together', 'Share knowledge and skills', 'Create lasting connections']),
        T('Program Flow', 'timeline', 'timeline', ['Registration', 'Opening', 'Main program', 'Closing']),
        T('Logistics', 'argument', 'cards', ['Venue and setup', 'Materials and equipment', 'Food and safety']),
        T('Budget', 'data', 'chart-split', ['Venue and equipment', 'Food and materials', 'Promotions and contingency']),
        T('Committees', 'process', 'process', ['Program', 'Logistics', 'Promotions', 'Finance']),
      ];
    case 'portfolio':
      return [
        T('About Me', 'context', 'bullets-split', ['Who I am and what I do', 'What drives my work in {topic}', 'How I like to collaborate']),
        T('Skills & Tools', 'argument', 'cards', ['Core craft', 'Tools I use daily', 'Soft skills']),
        T('Featured Project', 'evidence', 'image-split', ['The challenge', 'My approach', 'The outcome']),
        T('My Process', 'process', 'process', ['Discover', 'Define', 'Design', 'Deliver']),
        T('Kind Words', 'quote', 'quote', ['Working together felt effortless — the results spoke for themselves.']),
        T('Experience', 'timeline', 'timeline', ['First role', 'Growth', 'Leadership', 'Today']),
      ];
    default:
      return [
        T('Overview', 'context', 'cards', ['What {topic} is', 'Why {topic} matters today', 'Who is affected and how']),
        T('Background', 'timeline', 'timeline', ['Origins', 'Key turning points', 'Where we are today', 'What comes next']),
        T('Key Points', 'argument', 'bullets-split', ['The most important idea about {topic}', 'A supporting fact or example', 'What this means for us']),
        T('Benefits vs. Challenges', 'comparison', 'comparison', ['Opportunity', 'Efficiency', 'Better outcomes', 'Cost', 'Adoption', 'Risks']),
        T('How It Works', 'process', 'process', ['Start', 'Build', 'Improve']),
        T('By the Numbers', 'data', 'chart-split', ['Where things stand', 'How it is changing', 'What to watch']),
        T('A Thought to Remember', 'quote', 'quote', ['Small, consistent steps on {topic} create the biggest long-term change.']),
        T('Looking Ahead', 'argument', 'cards', ['Short-term priorities', 'Long-term vision', 'How you can take part']),
      ];
  }
}

function deckKindFor(brief: BriefAnalysis, category = ''): DeckKind {
  const c = category.toLowerCase();
  const lower = brief.raw.toLowerCase();
  if (c.includes('pitch') || /\b(pitch|investor|startup|funding|seed round)\b/.test(lower)) return 'pitch';
  if (c.includes('report') || /\b(report|quarterly|annual review|q[1-4]\b|results|performance review)\b/.test(lower)) return 'report';
  if (c.includes('research') || brief.domain === 'research') return 'research';
  if (c.includes('education') || brief.domain === 'education') return 'lesson';
  if (c.includes('marketing') || /\b(campaign|marketing|launch plan|brand awareness)\b/.test(lower)) return 'marketing';
  if (c.includes('portfolio') || /\b(portfolio|my work|about me|resume)\b/.test(lower)) return 'portfolio';
  if (brief.intent === 'event' || /\b(event proposal|program proposal|activity proposal)\b/.test(lower)) return 'event';
  return 'general';
}

const CLOSING_TITLES: Record<DeckKind, string> = {
  pitch: 'Let’s Build This Together',
  report: 'Thank You',
  research: 'Conclusion',
  lesson: 'Summary & Reflection',
  marketing: 'Let’s Launch',
  event: 'Join Us',
  portfolio: 'Let’s Work Together',
  general: 'Key Takeaways',
};

export interface SmartOutlinePlan {
  title: string;
  description: string;
  audience: string;
  tone: string;
  suggestedThemeId: string;
  outline: SlideOutlineItem[];
  sourceRefs: { sourceId: string; filename: string; excerpt: string }[];
  modelUsed: string;
}

export function buildSmartOutline(
  brief: BriefAnalysis,
  opts: { slideCount: number; category?: string; sourceTexts?: string[] }
): SmartOutlinePlan {
  const count = clamp(Math.round(opts.slideCount || 8), 1, 20);
  const kind = deckKindFor(brief, opts.category);
  const topic = brief.topic;
  const fill = (s: string) => s.replace(/\{topic\}/g, topic);
  const sections = blueprintFor(kind).map((s) => ({ ...s, title: fill(s.title), points: s.points.map(fill) }));

  // Gather user-provided content (points from the brief and from uploaded sources).
  const sourcePoints = (opts.sourceTexts || [])
    .flatMap((t) => t.split(/(?<=[.!?])\s+|\n+/))
    .map(cleanPoint)
    .filter((s) => s.length >= 20 && s.length <= 160)
    .slice(0, 12);
  const userPoints = [...brief.points, ...sourcePoints];

  const middle: SectionBlueprint[] = [];
  // User bullet points become the heart of the deck.
  if (userPoints.length >= 2) {
    const chunks: string[][] = [];
    for (let i = 0; i < userPoints.length && chunks.length < 3; i += 3) chunks.push(userPoints.slice(i, i + 3));
    chunks.forEach((chunk, i) =>
      middle.push({
        title: i === 0 ? (kind === 'lesson' ? 'Key Concepts' : 'Key Points') : `Key Points (cont.)`,
        semantic: 'argument',
        layout: i % 2 === 0 ? 'cards' : 'bullets-split',
        points: chunk,
      })
    );
  }
  if (brief.stats.length >= 2) {
    middle.push({
      title: 'By the Numbers',
      semantic: 'evidence',
      layout: 'kpi-trio',
      points: brief.stats.map((s) => `${s.value} ${s.label}`),
    });
  }
  for (const s of sections) {
    if (middle.some((m) => m.title === s.title)) continue;
    // Avoid invented "big numbers" when the user gave no statistics.
    if (s.layout === 'kpi-trio' && brief.stats.length < 2) {
      middle.push({ ...s, layout: 'cards' });
    } else {
      middle.push(s);
    }
  }

  const outline: SlideOutlineItem[] = [];
  const push = (title: string, semantic: SlideOutlineItem['semanticType'], layout: string, keyPoints: string[], purpose = '') =>
    outline.push({ id: `slide-${outline.length + 1}`, order: outline.length, title, purpose, layoutPattern: layout, semanticType: semantic, keyPoints });

  const coverPoints = [brief.subtitle || `${opts.category || 'A presentation'} on ${topic}`];
  if (brief.organizer) coverPoints.push(`Presented by ${brief.organizer}`);
  if (brief.date) coverPoints.push(brief.date);

  if (count === 1) {
    push(brief.title, 'title', 'cover', coverPoints, 'Opening');
  } else if (count === 2) {
    push(brief.title, 'title', 'cover', coverPoints, 'Opening');
    push(CLOSING_TITLES[kind], 'conclusion', 'closing', userPoints.slice(0, 3).length ? userPoints.slice(0, 3) : ['Thank you for your time'], 'Closing');
  } else {
    push(brief.title, 'title', 'cover', coverPoints, 'Opening slide that frames the topic');
    let slots = count - 2;
    const includeAgenda = count >= 6;
    if (includeAgenda) slots -= 1;
    const chosen = middle.slice(0, slots);
    while (chosen.length < slots) {
      const n = chosen.length + 1;
      const p = userPoints[n - 1];
      chosen.push({
        title: p ? truncateWords(p, 48) : `Deep Dive ${n}: ${topic}`,
        semantic: 'argument',
        layout: n % 2 ? 'cards' : 'bullets-split',
        points: [`An important detail about ${topic}`, 'Why it matters to the audience', 'What to do next'],
      });
    }
    if (includeAgenda) {
      push('Agenda', 'context', 'agenda', chosen.map((c) => c.title).slice(0, 8), 'What this presentation covers');
    }
    chosen.forEach((c) => push(c.title, c.semantic, c.layout, c.points, `${c.title} — ${topic}`));
    const takeaways = chosen
      .filter((c) => c.layout !== 'quote')
      .slice(0, 3)
      .map((c) => c.title);
    const closingPoints = [...takeaways];
    const contactLine = [brief.website, brief.contact, brief.handle].filter(Boolean).join('  ·  ');
    if (contactLine) closingPoints.push(contactLine);
    push(CLOSING_TITLES[kind], 'conclusion', 'closing', closingPoints, 'Closing slide with takeaways and next steps');
  }

  const tones: Record<DeckKind, string> = {
    pitch: 'Confident and persuasive',
    report: 'Clear and analytical',
    research: 'Rigorous and objective',
    lesson: 'Friendly and engaging',
    marketing: 'Energetic and persuasive',
    event: 'Warm and organized',
    portfolio: 'Personal and polished',
    general: 'Clear and informative',
  };
  const audiences: Record<DeckKind, string> = {
    pitch: 'Investors and partners',
    report: 'Leadership and stakeholders',
    research: 'Panel, faculty and peers',
    lesson: 'Students and learners',
    marketing: 'Marketing team and stakeholders',
    event: 'Organizers and participants',
    portfolio: 'Clients and recruiters',
    general: 'General audience',
  };

  return {
    title: brief.title,
    description: brief.subtitle || `A ${count}-slide presentation about ${topic}.`,
    audience: audiences[kind],
    tone: tones[kind],
    suggestedThemeId: '',
    outline,
    sourceRefs: [],
    modelUsed: SMART_ENGINE_ID,
  };
}

// =============================================================================
// Element builder
// =============================================================================

interface TextOpts {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  content: string;
  font: string;
  size: number;
  weight?: number;
  color: string;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  role?: 'title' | 'subtitle' | 'kicker' | 'body' | 'caption' | 'quote' | 'metric';
  italic?: boolean;
  bg?: string;
  radius?: number;
  padding?: number;
  shadow?: string;
  opacity?: number;
  rotation?: number;
  anim?: boolean;
}

interface ShapeOpts {
  name: string;
  kind: 'rect' | 'rounded-rect' | 'ellipse' | 'line' | 'arrow' | 'triangle' | 'diamond' | 'star' | 'hexagon' | 'pentagon' | 'heart' | 'pill' | 'badge-burst' | 'speech-bubble' | 'ribbon-banner';
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  gradient?: string;
  stroke?: string;
  strokeWidth?: number;
  dash?: string;
  radius?: number;
  opacity?: number;
  rotation?: number;
  blur?: number;
  shadow?: 'none' | 'soft' | 'elevated' | 'glow';
}

class ElementBuilder {
  readonly elements: PresentationElement[] = [];
  private n = 0;
  private delay = 0;

  constructor(private readonly prefix: string, private readonly animate: boolean) {}

  private nextId(): string {
    this.n += 1;
    return `${this.prefix}-e${this.n}`;
  }

  private base(name: string, x: number, y: number, w: number, h: number, extra: { rotation?: number; opacity?: number } = {}) {
    return {
      id: this.nextId(),
      name,
      x: Math.round(x),
      y: Math.round(y),
      width: Math.max(2, Math.round(w)),
      height: Math.max(2, Math.round(h)),
      rotation: extra.rotation ?? 0,
      zIndex: this.elements.length + 1,
      opacity: extra.opacity ?? 1,
      visible: true,
      locked: false,
    };
  }

  private anim(on: boolean | undefined) {
    if (!this.animate || on === false) return {};
    const d = this.delay;
    this.delay = Math.min(900, this.delay + 110);
    return { animation: 'fade-up' as const, animationDelay: d };
  }

  text(o: TextOpts): void {
    this.elements.push({
      ...this.base(o.name, o.x, o.y, o.w, o.h, { rotation: o.rotation, opacity: o.opacity }),
      ...this.anim(o.anim),
      type: 'text',
      content: o.content,
      fontFamily: o.font,
      fontSize: clamp(Math.round(o.size), 8, 180),
      fontWeight: clamp(o.weight ?? 400, 300, 900),
      fontStyle: o.italic ? 'italic' : 'normal',
      lineHeight: o.lineHeight ?? 1.3,
      letterSpacing: o.letterSpacing ?? 0,
      textAlign: o.align ?? 'left',
      color: o.color,
      backgroundColor: o.bg,
      textShadow: o.shadow,
      borderRadius: o.radius ?? 0,
      padding: o.padding ?? 4,
      semanticRole: o.role,
    });
  }

  shape(o: ShapeOpts): void {
    this.elements.push({
      ...this.base(o.name, o.x, o.y, o.w, o.h, { rotation: o.rotation, opacity: o.opacity }),
      type: 'shape',
      shapeKind: o.kind,
      fill: o.fill,
      gradient: o.gradient,
      stroke: o.stroke ?? o.fill,
      strokeWidth: o.strokeWidth ?? 0,
      strokeColor: o.stroke,
      strokeDashArray: o.dash,
      borderRadius: o.radius ?? (o.kind === 'pill' ? 999 : 0),
      blur: o.blur,
      shadow: o.shadow,
    });
  }

  icon(name: string, iconName: string, x: number, y: number, size: number, color: string): void {
    this.elements.push({
      ...this.base(name, x, y, size, size),
      ...this.anim(true),
      type: 'icon',
      iconName,
      color,
      colorMode: 'mono',
      strokeWidth: 1.9,
    });
  }

  cutout(name: string, kind: string, x: number, y: number, w: number, h: number, colors: { primary: string; secondary: string; accent: string; outline: string }, label = '', extra: { rotation?: number; opacity?: number; anim?: boolean } = {}): void {
    this.elements.push({
      ...this.base(name, x, y, w, h, extra),
      ...(this.animate && extra.anim !== false ? { animation: 'pop' as const, animationDelay: Math.min(900, this.delay + 200) } : {}),
      type: 'custom',
      componentKey: 'cutout-illustration',
      componentVersion: '1.0.0',
      props: {
        stickerKind: kind,
        label,
        primaryColor: colors.primary,
        secondaryColor: colors.secondary,
        accentColor: colors.accent,
        outlineColor: colors.outline,
      },
    });
  }

  chart(o: { name: string; x: number; y: number; w: number; h: number; kind: 'bar' | 'horizontal-bar' | 'line' | 'area' | 'pie' | 'donut'; title: string; data: Array<{ label: string; value: number; color?: string }>; accent: string; text: string; surface: string; legend?: boolean }): void {
    this.elements.push({
      ...this.base(o.name, o.x, o.y, o.w, o.h),
      ...this.anim(true),
      type: 'chart',
      chartKind: o.kind,
      title: o.title,
      data: o.data,
      showValues: true,
      showLegend: Boolean(o.legend),
      accentColor: o.accent,
      textColor: o.text,
      surfaceColor: o.surface,
    });
  }

  image(name: string, src: string, x: number, y: number, w: number, h: number, radius: number, alt: string): void {
    this.elements.push({
      ...this.base(name, x, y, w, h),
      type: 'image',
      src,
      alt,
      objectFit: 'cover',
      borderRadius: radius,
    });
  }
}

// =============================================================================
// Decoration vocabulary
// =============================================================================

const DOMAIN_CUTOUTS: Record<Domain, string[]> = {
  tech: ['hud-orbital-core', 'hud-circuit-chip', 'hud-target-ring', 'hud-globe-meridian', 'hud-network-mesh'],
  business: ['char-toon-presenter', 'char-toon-rocket', 'char-toon-trophy', 'char-stick-laptop', 'info-target-goal'],
  education: ['edu-grad-cap', 'edu-book-stack', 'edu-lightbulb', 'edu-globe', 'edu-backpack', 'edu-microscope', 'edu-pencil'],
  research: ['edu-microscope', 'edu-book-stack', 'edu-lightbulb', 'hist-antique-globe'],
  health: ['glossy-heart', 'flower-daisy', 'char-toon-meditate', 'fluffy-cloud'],
  food: ['food-coffee-cup', 'food-burger', 'food-donut', 'food-milk-tea', 'food-pizza-slice', 'food-cupcake'],
  celebration: ['balloon-cluster', 'confetti-pop', 'event-party-hat', 'balloon', 'ribbon-bow', 'sparkle-cluster'],
  wedding: ['flower-rose', 'glossy-heart', 'ribbon-bow', 'vint-flourish-crest', 'ph-sampaguita'],
  holiday: ['xmas-tree', 'xmas-gift-box', 'ph-parol', 'xmas-ornaments', 'xmas-candy-cane', 'xmas-snowflake', 'xmas-wreath'],
  music: ['cd-disc', 'cassette-tape', 'event-music-notes', 'event-microphone', 'lightning-bolt'],
  sports: ['sport-basketball', 'sport-trophy-star', 'sport-medal-gold', 'sport-volleyball', 'lightning-bolt'],
  gaming: ['game-controller', 'lightning-bolt', 'hud-target-ring', 'game-dice'],
  nature: ['botanical-tree', 'flower-daisy', 'butterfly-aero', 'ph-coconut-tree', 'crayon-sun'],
  faith: ['vint-flourish-crest', 'sparkle-cluster', 'fluffy-cloud', 'vint-fleur-de-lis'],
  civic: ['ph-sun-rays', 'doodle-megaphone', 'char-toon-teamwork', 'ph-flag-ribbon'],
  fashion: ['sparkle-cluster', 'chrome-crown', 'glossy-heart', 'callout-new-badge'],
  travel: ['ph-coconut-tree', 'vint-compass-rose', 'fluffy-cloud', 'golden-fish', 'ph-jeepney'],
  general: ['sparkle-cluster', 'doodle-stars-cluster', 'blob-organic-1', 'concentric-rings'],
};

const DOMAIN_ICONS: Record<Domain, string[]> = {
  tech: ['rocket', 'zap', 'shield', 'globe', 'target', 'link'],
  business: ['trending-up', 'target', 'rocket', 'award', 'check-badge', 'compass'],
  education: ['edu-book-open-icon', 'edu-lightbulb-icon', 'edu-grad-cap-icon', 'edu-pencil-icon', 'edu-notebook-icon', 'edu-medal-icon'],
  research: ['edu-lightbulb-icon', 'target', 'edu-book-open-icon', 'compass', 'check-badge', 'trending-up'],
  health: ['heart', 'leaf', 'shield', 'sun', 'smile', 'check-badge'],
  food: ['coffee', 'heart', 'star', 'gift', 'map-pin', 'smile'],
  celebration: ['party', 'gift', 'star', 'heart', 'sparkles', 'music'],
  wedding: ['heart', 'sparkles', 'star', 'gift', 'crown', 'music'],
  holiday: ['gift', 'star', 'sparkles', 'bell', 'heart', 'moon'],
  music: ['music', 'mic', 'headphones', 'zap', 'star', 'flame'],
  sports: ['trophy', 'flame', 'zap', 'target', 'award', 'star'],
  gaming: ['zap', 'trophy', 'flame', 'target', 'star', 'crown'],
  nature: ['leaf', 'sun', 'cloud', 'globe', 'heart', 'compass'],
  faith: ['heart', 'sun', 'star', 'sparkles', 'bell', 'moon'],
  civic: ['megaphone', 'shield', 'bell', 'check-badge', 'map-pin', 'heart'],
  fashion: ['sparkles', 'crown', 'heart', 'star', 'camera', 'gift'],
  travel: ['compass', 'map-pin', 'sun', 'camera', 'globe', 'heart'],
  general: ['star', 'target', 'compass', 'zap', 'check-badge', 'sparkles'],
};

const KEYWORD_ICONS: Array<[RegExp, string]> = [
  [/\b(grow|growth|revenue|sales|increase|profit|trend)/i, 'trending-up'],
  [/\b(goal|target|objective|aim|focus)/i, 'target'],
  [/\b(launch|start|startup|rocket|scale)/i, 'rocket'],
  [/\b(secur|safe|protect|privacy|risk)/i, 'shield'],
  [/\b(team|people|community|member|volunteer|committee)/i, 'char-team-icon'],
  [/\b(idea|concept|insight|innovat|think)/i, 'edu-lightbulb-icon'],
  [/\b(learn|study|read|lesson|book|research)/i, 'edu-book-open-icon'],
  [/\b(time|schedule|deadline|hour|minute|clock)/i, 'clock'],
  [/\b(date|calendar|day|week|month)/i, 'calendar'],
  [/\b(place|location|venue|map|where)/i, 'map-pin'],
  [/\b(award|win|winner|champion|trophy|prize)/i, 'trophy'],
  [/\b(love|care|heart|health|wellness)/i, 'heart'],
  [/\b(fast|speed|quick|energy|power)/i, 'zap'],
  [/\b(world|global|international|online|web)/i, 'globe'],
  [/\b(music|song|sing|concert)/i, 'music'],
  [/\b(food|eat|coffee|drink|meal)/i, 'coffee'],
  [/\b(nature|plant|tree|green|eco|environment)/i, 'leaf'],
  [/\b(announce|promot|campaign|market|voice)/i, 'megaphone'],
  [/\b(gift|reward|bonus|free)/i, 'gift'],
  [/\b(photo|camera|visual|image)/i, 'camera'],
  [/\b(email|mail|contact|message)/i, 'mail'],
  [/\b(direction|guide|navigate|path|roadmap)/i, 'compass'],
  [/\b(check|quality|verified|done|complete)/i, 'check-badge'],
];

function iconForText(text: string, fallback: string): string {
  for (const [re, icon] of KEYWORD_ICONS) if (re.test(text)) return icon;
  return fallback;
}

function cutoutColors(theme: SmartTheme, onBlock = false) {
  return {
    primary: theme.palette.accent,
    secondary: theme.palette.accent2,
    accent: theme.palette.accent3,
    outline: onBlock ? mixColors(theme.block, '#000000', 0.5) : theme.dark ? '#0B0B0B' : mixColors(theme.ink, '#000000', 0.2),
  };
}

function splitHeading(point: string): { heading: string; body: string } {
  const m = point.match(/^(.{2,48}?)\s*(?::|\s[-–—]\s)\s*(.+)$/);
  if (m) return { heading: capitalizeFirst(m[1]), body: capitalizeFirst(m[2]) };
  return { heading: '', body: point };
}

// =============================================================================
// Presentation composer
// =============================================================================

interface SlideCtx {
  b: ElementBuilder;
  theme: SmartTheme;
  brief: BriefAnalysis;
  item: SlideOutlineItem;
  index: number;
  total: number;
  W: number;
  H: number;
  rng: () => number;
  images: string[];
  deckTitle: string;
}

interface SlideResult {
  layout: SmartLayout;
  background: Slide['background'];
}

function plainBackground(theme: SmartTheme, rng: () => number, subtle = true): Slide['background'] {
  const pattern = theme.style === 'minimal' || theme.style === 'corporate' ? 'none' : subtle ? pick(rng, ['none', 'dots', 'none', 'grid'] as const) : 'none';
  return {
    type: 'solid',
    color: theme.bg,
    pattern,
    patternOpacity: 0.08,
    patternColor: theme.accent,
  };
}

function gradientBackground(theme: SmartTheme, angle = 135): Slide['background'] {
  const end = mixColors(theme.bg, theme.palette.accent, theme.dark ? 0.16 : 0.1);
  return {
    type: 'gradient',
    color: theme.bg,
    gradient: `linear-gradient(${angle}deg, ${theme.bg} 0%, ${theme.bg} 45%, ${end} 100%)`,
  };
}

function blockBackground(theme: SmartTheme): Slide['background'] {
  const end = mixColors(theme.block, theme.palette.accent2, 0.35);
  const safe = [theme.block, end].every((c) => contrastRatio(theme.blockInk, c) >= 4.5);
  return safe
    ? { type: 'gradient', color: theme.block, gradient: `linear-gradient(135deg, ${theme.block} 0%, ${end} 100%)` }
    : { type: 'solid', color: theme.block };
}

function addAmbientBlobs(ctx: { b: ElementBuilder; theme: SmartTheme; W: number; H: number; rng: () => number }, onBlock = false) {
  const { b, theme, W, H, rng } = ctx;
  if (theme.style === 'minimal' && !onBlock) return;
  const c1 = onBlock ? mixColors(theme.block, '#FFFFFF', 0.25) : theme.palette.accent;
  const c2 = onBlock ? mixColors(theme.block, theme.palette.accent2, 0.6) : theme.palette.accent2;
  const s1 = Math.round(Math.min(W, H) * (0.5 + rng() * 0.25));
  b.shape({ name: 'Ambient Glow', kind: 'ellipse', x: W - s1 * 0.7, y: -s1 * 0.35, w: s1, h: s1, fill: c1, opacity: theme.dark || onBlock ? 0.28 : 0.16, blur: 70 });
  const s2 = Math.round(s1 * 0.7);
  b.shape({ name: 'Ambient Glow 2', kind: 'ellipse', x: -s2 * 0.35, y: H - s2 * 0.6, w: s2, h: s2, fill: c2, opacity: theme.dark || onBlock ? 0.22 : 0.12, blur: 60 });
}

function slideHeader(ctx: SlideCtx, opts: { width?: number; x?: number; color?: string; kickerColor?: string; maxTitleH?: number } = {}): number {
  const { b, theme, item, index, total } = ctx;
  const pad = 64;
  const x = opts.x ?? pad;
  const w = opts.width ?? ctx.W - pad * 2;
  const kicker = `${String(index + 1).padStart(2, '0')} — ${item.semanticType === 'argument' ? 'Insight' : capitalizeFirst(item.semanticType)}`.toUpperCase();
  b.text({ name: 'Section Kicker', x, y: 48, w: Math.min(w, 420), h: 30, content: kicker, font: theme.mono, size: 13, weight: 600, color: opts.kickerColor ?? theme.accentText, letterSpacing: 0.12, role: 'kicker', anim: true });
  const fit = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: w, maxHeight: opts.maxTitleH ?? 118, maxSize: 46, minSize: 26, lineHeight: 1.12 });
  b.text({ name: 'Slide Title', x, y: 80, w, h: fit.height, content: fit.text, font: theme.display, size: fit.size, weight: theme.displayWeight, color: opts.color ?? theme.ink, lineHeight: 1.12, letterSpacing: -0.01, role: 'title', anim: true });
  void total;
  return 80 + fit.height + 22;
}

function slideFooter(ctx: SlideCtx, onBlock = false) {
  const { b, theme, index, total, W, H, deckTitle } = ctx;
  const color = onBlock ? theme.blockMuted : theme.muted;
  b.shape({ name: 'Footer Rule', kind: 'rect', x: 64, y: H - 46, w: 28, h: 3, fill: onBlock ? theme.blockAccent : theme.accent, radius: 2 });
  b.text({ name: 'Footer Title', x: 100, y: H - 58, w: 520, h: 28, content: truncateWords(deckTitle, 60), font: theme.body, size: 13, color, role: 'caption', anim: false });
  b.text({ name: 'Page Number', x: W - 64 - 120, y: H - 58, w: 120, h: 28, content: `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, font: theme.mono, size: 13, color, align: 'right', role: 'caption', anim: false });
}

function composeCover(ctx: SlideCtx): SlideResult {
  const { b, theme, item, brief, W, H, rng, images } = ctx;
  const variant = theme.style === 'bold' || theme.style === 'retro' ? pick(rng, ['block', 'panel']) : theme.style === 'elegant' ? pick(rng, ['centered', 'panel']) : pick(rng, ['panel', 'centered', 'block']);
  const pad = 72;
  const subtitle = item.keyPoints[0] || brief.subtitle || '';
  const meta = item.keyPoints.slice(1).join('   ·   ');
  const kickerText = (brief.organizer || brief.date || (brief.domain !== 'general' ? brief.domain : 'Presentation')).toUpperCase();

  if (variant === 'centered') {
    const bg = gradientBackground(theme, 160);
    addAmbientBlobs(ctx);
    const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]).slice(0, 2);
    b.cutout('Corner Illustration', deco[0], 64, H - 64 - 150, 150, 150, cutoutColors(theme), '', { rotation: -8 });
    b.cutout('Corner Illustration 2', deco[1] || deco[0], W - 64 - 150, 56, 150, 150, cutoutColors(theme), '', { rotation: 8 });
    const w = W - 2 * 250;
    b.text({ name: 'Cover Kicker', x: (W - 360) / 2, y: 150, w: 360, h: 40, content: truncateWords(kickerText, 34), font: theme.body, size: 14, weight: 700, color: readableOn(theme.accentSoft, [theme.accent, theme.ink]), bg: theme.accentSoft, radius: 999, padding: 10, align: 'center', letterSpacing: 0.14, role: 'kicker', anim: true });
    const fit = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: w, maxHeight: 250, maxSize: 76, minSize: 34, lineHeight: 1.06 });
    b.text({ name: 'Cover Title', x: 250, y: 214, w, h: fit.height, content: fit.text, font: theme.display, size: fit.size, weight: theme.displayWeight, color: theme.ink, align: 'center', lineHeight: 1.06, letterSpacing: -0.015, role: 'title', anim: true });
    let y = 214 + fit.height + 16;
    b.shape({ name: 'Title Rule', kind: 'pill', x: W / 2 - 40, y, w: 80, h: 5, fill: theme.accent, radius: 999 });
    y += 26;
    if (subtitle) {
      const sf = fitText(subtitle, { font: theme.body, weight: 400, width: w, maxHeight: 90, maxSize: 22, minSize: 16, lineHeight: 1.45 });
      b.text({ name: 'Cover Subtitle', x: 250, y, w, h: sf.height, content: sf.text, font: theme.body, size: sf.size, color: theme.muted, align: 'center', lineHeight: 1.45, role: 'subtitle', anim: true });
      y += sf.height + 8;
    }
    if (meta) b.text({ name: 'Cover Meta', x: 250, y: Math.min(y, H - 110), w, h: 30, content: truncateWords(meta, 90), font: theme.mono, size: 14, color: theme.muted, align: 'center', role: 'caption', anim: true });
    return { layout: 'cover', background: bg };
  }

  if (variant === 'block') {
    const blockW = Math.round(W * 0.56);
    const bg = plainBackground(theme, rng, false);
    b.shape({ name: 'Color Block', kind: 'rect', x: 0, y: 0, w: blockW, h: H, fill: theme.block, gradient: `linear-gradient(160deg, ${theme.block} 0%, ${mixColors(theme.block, '#000000', 0.18)} 100%)` });
    b.shape({ name: 'Block Glow', kind: 'ellipse', x: blockW - 260, y: H - 300, w: 420, h: 420, fill: mixColors(theme.block, '#FFFFFF', 0.3), opacity: 0.25, blur: 60 });
    const textW = blockW - pad - 56;
    b.text({ name: 'Cover Kicker', x: pad, y: 96, w: textW, h: 32, content: truncateWords(kickerText, 40), font: theme.mono, size: 14, weight: 600, color: theme.blockAccent, letterSpacing: 0.16, role: 'kicker', anim: true });
    const fit = fitText(item.title.toUpperCase().length < 40 && theme.style === 'bold' ? item.title.toUpperCase() : item.title, { font: theme.display, weight: theme.displayWeight, width: textW, maxHeight: 330, maxSize: 84, minSize: 36, lineHeight: 1.02 });
    b.text({ name: 'Cover Title', x: pad, y: 140, w: textW, h: fit.height, content: fit.text, font: theme.display, size: fit.size, weight: theme.displayWeight, color: theme.blockInk, lineHeight: 1.02, letterSpacing: -0.01, role: 'title', anim: true });
    const sy = 140 + fit.height + 20;
    if (subtitle) {
      const sf = fitText(subtitle, { font: theme.body, weight: 400, width: textW, maxHeight: Math.max(60, H - sy - 120), maxSize: 22, minSize: 15, lineHeight: 1.45 });
      b.text({ name: 'Cover Subtitle', x: pad, y: sy, w: textW, h: sf.height, content: sf.text, font: theme.body, size: sf.size, color: theme.blockMuted, lineHeight: 1.45, role: 'subtitle', anim: true });
    }
    if (meta) b.text({ name: 'Cover Meta', x: pad, y: H - 92, w: textW, h: 30, content: truncateWords(meta, 70), font: theme.mono, size: 14, color: theme.blockMuted, role: 'caption', anim: true });
    // Right side visual
    const rx = blockW + 48;
    const rw = W - rx - 56;
    if (images[0]) {
      b.image('Cover Image', images[0], rx, 72, rw, H - 144, theme.radius, item.title);
    } else {
      const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
      const size = Math.min(rw, 300);
      b.shape({ name: 'Visual Disc', kind: 'ellipse', x: rx + (rw - size) / 2 - 20, y: H / 2 - size / 2 - 20, w: size + 40, h: size + 40, fill: theme.accentSoft });
      b.cutout('Hero Illustration', deco[0], rx + (rw - size) / 2, H / 2 - size / 2, size, size, cutoutColors(theme));
      b.cutout('Accent Sticker', deco[1] || 'sparkle-cluster', rx + rw - 110, 56, 110, 110, cutoutColors(theme), '', { rotation: 10 });
    }
    return { layout: 'cover', background: bg };
  }

  // panel (default): text left, gradient panel right
  const bg = plainBackground(theme, rng);
  const panelX = Math.round(W * 0.6);
  const panelW = W - panelX - 48;
  const textW = panelX - pad - 48;
  if (images[0]) {
    b.image('Cover Image', images[0], panelX, 48, panelW, H - 96, theme.radius * 1.5, item.title);
  } else {
    b.shape({ name: 'Hero Panel', kind: 'rounded-rect', x: panelX, y: 48, w: panelW, h: H - 96, fill: theme.palette.accent, gradient: `linear-gradient(150deg, ${theme.palette.accent} 0%, ${theme.palette.accent2} 100%)`, radius: theme.radius * 2 });
    b.shape({ name: 'Panel Ring', kind: 'ellipse', x: panelX + panelW / 2 - 150, y: H / 2 - 150, w: 300, h: 300, fill: 'transparent', stroke: 'rgba(255,255,255,0.45)', strokeWidth: 2, opacity: 0.9 });
    b.shape({ name: 'Panel Ring 2', kind: 'ellipse', x: panelX + panelW / 2 - 205, y: H / 2 - 205, w: 410, h: 410, fill: 'transparent', stroke: 'rgba(255,255,255,0.25)', strokeWidth: 2, dash: '6 8', opacity: 0.9 });
    const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
    b.cutout('Hero Illustration', deco[0], panelX + panelW / 2 - 120, H / 2 - 120, 240, 240, { primary: '#FFFFFF', secondary: theme.palette.accent3, accent: mixColors(theme.palette.accent, '#FFFFFF', 0.6), outline: mixColors(theme.palette.accent, '#000000', 0.55) });
  }
  b.text({ name: 'Cover Kicker', x: pad, y: 120, w: Math.min(textW, 380), h: 40, content: truncateWords(kickerText, 30), font: theme.body, size: 14, weight: 700, color: readableOn(theme.accentSoft, [theme.accent, theme.ink]), bg: theme.accentSoft, radius: 999, padding: 10, letterSpacing: 0.12, role: 'kicker', anim: true });
  const fit = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: textW, maxHeight: 290, maxSize: 72, minSize: 34, lineHeight: 1.06 });
  b.text({ name: 'Cover Title', x: pad, y: 184, w: textW, h: fit.height, content: fit.text, font: theme.display, size: fit.size, weight: theme.displayWeight, color: theme.ink, lineHeight: 1.06, letterSpacing: -0.015, role: 'title', anim: true });
  const sy = 184 + fit.height + 18;
  if (subtitle) {
    const sf = fitText(subtitle, { font: theme.body, weight: 400, width: textW, maxHeight: Math.max(56, H - sy - 130), maxSize: 22, minSize: 15, lineHeight: 1.45 });
    b.text({ name: 'Cover Subtitle', x: pad, y: sy, w: textW, h: sf.height, content: sf.text, font: theme.body, size: sf.size, color: theme.muted, lineHeight: 1.45, role: 'subtitle', anim: true });
  }
  b.shape({ name: 'Accent Rule', kind: 'pill', x: pad, y: H - 112, w: 64, h: 5, fill: theme.accent, radius: 999 });
  if (meta) b.text({ name: 'Cover Meta', x: pad, y: H - 98, w: textW, h: 30, content: truncateWords(meta, 70), font: theme.mono, size: 14, color: theme.muted, role: 'caption', anim: true });
  return { layout: 'cover', background: bg };
}

function composeAgenda(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng } = ctx;
  const bg = plainBackground(theme, rng);
  addAmbientBlobs(ctx);
  const top = slideHeader(ctx, { width: 560 });
  const entries = item.keyPoints.slice(0, 8);
  const cols = entries.length > 4 ? 2 : 1;
  const colW = cols === 2 ? (W - 128 - 40) / 2 : W - 128 - 260;
  const rows = Math.ceil(entries.length / cols);
  const avail = H - top - 90;
  const rowH = Math.min(92, avail / Math.max(1, rows));
  entries.forEach((entry, i) => {
    const col = cols === 2 ? Math.floor(i / rows) : 0;
    const row = cols === 2 ? i % rows : i;
    const x = 64 + col * (colW + 40);
    const y = top + row * rowH;
    const circle = Math.min(52, rowH - 16);
    b.shape({ name: `Agenda Badge ${i + 1}`, kind: 'ellipse', x, y: y + (rowH - circle) / 2 - 6, w: circle, h: circle, fill: theme.palette.accent });
    b.text({ name: `Agenda Number ${i + 1}`, x, y: y + (rowH - circle) / 2 - 6 + circle / 2 - 15, w: circle, h: 30, content: String(i + 1).padStart(2, '0'), font: theme.mono, size: 15, weight: 700, color: readableOn(theme.palette.accent, ['#FFFFFF', '#111111']), align: 'center', role: 'metric', anim: false });
    const tf = fitText(entry, { font: theme.body, weight: 600, width: colW - circle - 24, maxHeight: rowH - 14, maxSize: 22, minSize: 15, lineHeight: 1.25 });
    b.text({ name: `Agenda Item ${i + 1}`, x: x + circle + 20, y: y + (rowH - tf.height) / 2 - 6, w: colW - circle - 24, h: tf.height, content: tf.text, font: theme.body, size: tf.size, weight: 600, color: theme.ink, lineHeight: 1.25, role: 'body', anim: true });
    if (row < rows - 1) b.shape({ name: 'Agenda Divider', kind: 'rect', x: x + circle + 20, y: y + rowH - 4, w: colW - circle - 24, h: 1, fill: theme.border });
  });
  slideFooter(ctx);
  return { layout: 'agenda', background: bg };
}

function composeCards(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng, brief } = ctx;
  const bg = plainBackground(theme, rng);
  const top = slideHeader(ctx);
  const points = item.keyPoints.length ? item.keyPoints.slice(0, 6) : [item.purpose || item.title];
  const cols = points.length <= 3 ? points.length : points.length === 4 ? 2 : 3;
  const rows = Math.ceil(points.length / cols);
  const gap = 24;
  const availH = H - top - 84;
  const cardW = (W - 128 - gap * (cols - 1)) / cols;
  const cardH = Math.min(rows === 1 ? 330 : 190, (availH - gap * (rows - 1)) / rows);
  const icons = shuffle(rng, DOMAIN_ICONS[brief.domain]);
  const filledCards = theme.style === 'playful' || theme.style === 'retro';
  points.forEach((p, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 64 + col * (cardW + gap);
    const y = top + row * (cardH + gap);
    const fill = filledCards ? mixColors(theme.bg, [theme.palette.accent, theme.palette.accent2, theme.palette.accent3][i % 3], theme.dark ? 0.22 : 0.14) : theme.surface;
    b.shape({ name: `Card ${i + 1}`, kind: 'rounded-rect', x, y, w: cardW, h: cardH, fill, stroke: theme.border, strokeWidth: filledCards ? 0 : 1, radius: theme.radius, shadow: theme.dark || filledCards ? 'none' : 'soft' });
    const iconSize = rows === 1 ? 44 : 34;
    const ink = readableOn(fill, [theme.ink]);
    const iconColor = readableOn(fill, [theme.palette.accent, theme.accent, ink], 3);
    b.icon(`Card Icon ${i + 1}`, iconForText(p, icons[i % icons.length]), x + 24, y + 24, iconSize, iconColor);
    const { heading, body } = splitHeading(p);
    const textX = x + 24;
    const textW = cardW - 48;
    let ty = y + 24 + iconSize + 14;
    const maxBottom = y + cardH - 16;
    if (heading) {
      const hf = fitText(heading, { font: theme.display, weight: theme.displayWeight >= 700 ? 700 : 400, width: textW, maxHeight: 64, maxSize: 22, minSize: 16, lineHeight: 1.2 });
      b.text({ name: `Card Heading ${i + 1}`, x: textX, y: ty, w: textW, h: hf.height, content: hf.text, font: theme.display, size: hf.size, weight: theme.displayWeight >= 700 ? 700 : 400, color: ink, lineHeight: 1.2, role: 'subtitle', anim: true });
      ty += hf.height + 4;
    }
    const bf = fitText(body, { font: theme.body, weight: 400, width: textW, maxHeight: Math.max(30, maxBottom - ty), maxSize: rows === 1 ? 20 : 17, minSize: 13, lineHeight: 1.45 });
    b.text({ name: `Card Text ${i + 1}`, x: textX, y: ty, w: textW, h: bf.height, content: bf.text, font: theme.body, size: bf.size, color: heading ? readableOn(fill, [theme.muted, ink]) : ink, lineHeight: 1.45, role: 'body', anim: true });
  });
  slideFooter(ctx);
  return { layout: 'cards', background: bg };
}

function composeBulletsSplit(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng, brief } = ctx;
  const bg = plainBackground(theme, rng);
  const leftW = Math.round(W * 0.36);
  // Left: colored side panel with title
  b.shape({ name: 'Side Panel', kind: 'rect', x: 0, y: 0, w: leftW, h: H, fill: theme.block, gradient: `linear-gradient(180deg, ${theme.block} 0%, ${mixColors(theme.block, '#000000', 0.15)} 100%)` });
  b.text({ name: 'Section Kicker', x: 56, y: 72, w: leftW - 100, h: 30, content: `${String(ctx.index + 1).padStart(2, '0')} — ${capitalizeFirst(item.semanticType === 'argument' ? 'Insight' : item.semanticType)}`.toUpperCase(), font: theme.mono, size: 13, weight: 600, color: theme.blockAccent, letterSpacing: 0.12, role: 'kicker', anim: true });
  const tf = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: leftW - 100, maxHeight: 300, maxSize: 48, minSize: 26, lineHeight: 1.1 });
  b.text({ name: 'Slide Title', x: 56, y: 112, w: leftW - 100, h: tf.height, content: tf.text, font: theme.display, size: tf.size, weight: theme.displayWeight, color: theme.blockInk, lineHeight: 1.1, role: 'title', anim: true });
  const deco = pick(rng, DOMAIN_CUTOUTS[brief.domain]);
  b.cutout('Side Illustration', deco, 56, H - 56 - 150, 150, 150, cutoutColors(theme, true), '', { rotation: -6 });

  // Right: bullet rows
  const points = item.keyPoints.length ? item.keyPoints.slice(0, 5) : [item.purpose || item.title];
  const rx = leftW + 64;
  const rw = W - rx - 64;
  const top = 96;
  const avail = H - top - 96;
  const rowH = avail / points.length;
  points.forEach((p, i) => {
    const y = top + i * rowH;
    const badge = 40;
    b.shape({ name: `Bullet Badge ${i + 1}`, kind: theme.style === 'minimal' ? 'rounded-rect' : 'ellipse', x: rx, y: y + 4, w: badge, h: badge, fill: theme.accentSoft, radius: 10 });
    b.text({ name: `Bullet Number ${i + 1}`, x: rx, y: y + 9, w: badge, h: 30, content: String(i + 1), font: theme.mono, size: 15, weight: 700, color: readableOn(theme.accentSoft, [theme.accent, theme.ink]), align: 'center', role: 'metric', anim: false });
    const { heading, body } = splitHeading(p);
    const textW = rw - badge - 24;
    let ty = y + 4;
    if (heading) {
      b.text({ name: `Bullet Heading ${i + 1}`, x: rx + badge + 22, y: ty, w: textW, h: 32, content: truncateWords(heading, 50), font: theme.body, size: 19, weight: 700, color: theme.ink, role: 'subtitle', anim: true });
      ty += 34;
    }
    const bf = fitText(body, { font: theme.body, weight: 400, width: textW, maxHeight: Math.max(32, rowH - (ty - y) - 12), maxSize: heading ? 17 : 21, minSize: 13, lineHeight: 1.4 });
    b.text({ name: `Bullet Text ${i + 1}`, x: rx + badge + 22, y: ty, w: textW, h: bf.height, content: bf.text, font: theme.body, size: bf.size, color: heading ? theme.muted : theme.ink, lineHeight: 1.4, role: 'body', anim: true });
  });
  b.text({ name: 'Page Number', x: W - 64 - 120, y: H - 58, w: 120, h: 28, content: `${String(ctx.index + 1).padStart(2, '0')} / ${String(ctx.total).padStart(2, '0')}`, font: theme.mono, size: 13, color: theme.muted, align: 'right', role: 'caption', anim: false });
  return { layout: 'bullets-split', background: bg };
}

function parseChartData(item: SlideOutlineItem, brief: BriefAnalysis): { data: Array<{ label: string; value: number }>; illustrative: boolean } {
  const fromPoints = item.keyPoints
    .map((p) => {
      const m = p.match(/((?:₱|\$)?\d[\d,]*(?:\.\d+)?)\s?(%|k|m|b|million|billion)?\s*(.*)/i);
      if (!m) return null;
      const value = parseFloat(m[1].replace(/[₱$,]/g, ''));
      const label = (m[3] || '').trim();
      if (Number.isNaN(value) || !label) return null;
      return { label: truncateWords(capitalizeFirst(label), 18), value };
    })
    .filter(Boolean) as Array<{ label: string; value: number }>;
  if (fromPoints.length >= 2) return { data: fromPoints.slice(0, 6), illustrative: false };
  if (brief.stats.length >= 2) return { data: brief.stats.map((s) => ({ label: truncateWords(s.label, 18), value: s.numeric })), illustrative: false };
  const labels = /budget|allocation|spend/i.test(item.title)
    ? ['Venue', 'Materials', 'Promotion', 'Reserve']
    : /market|share/i.test(item.title)
      ? ['Segment A', 'Segment B', 'Segment C', 'Segment D']
      : ['Q1', 'Q2', 'Q3', 'Q4'];
  const values = /budget|allocation|share/i.test(item.title) ? [40, 25, 20, 15] : [32, 48, 61, 78];
  return { data: labels.map((label, i) => ({ label, value: values[i] })), illustrative: true };
}

function composeChartSplit(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng, brief } = ctx;
  const bg = plainBackground(theme, rng);
  const top = slideHeader(ctx, { width: Math.round(W * 0.42) });
  const leftW = Math.round(W * 0.4);
  const { data, illustrative } = parseChartData(item, brief);
  const textPoints = item.keyPoints.filter((p) => !/^\s*(?:₱|\$)?\d/.test(p)).slice(0, 3);
  const points = textPoints.length ? textPoints : ['Trends shown on the right', 'Update the chart values to match your data'];
  let y = top;
  const avail = H - top - 90;
  const each = avail / points.length;
  points.forEach((p, i) => {
    b.shape({ name: `Insight Marker ${i + 1}`, kind: 'rect', x: 64, y: y + 6, w: 4, h: Math.min(each - 22, 56), fill: [theme.palette.accent, theme.palette.accent2, theme.palette.accent3][i % 3], radius: 2 });
    const f = fitText(p, { font: theme.body, weight: 400, width: leftW - 30, maxHeight: each - 14, maxSize: 20, minSize: 14, lineHeight: 1.4 });
    b.text({ name: `Insight ${i + 1}`, x: 84, y, w: leftW - 30, h: f.height, content: f.text, font: theme.body, size: f.size, color: theme.ink, lineHeight: 1.4, role: 'body', anim: true });
    y += each;
  });
  const cx = 64 + leftW + 40;
  const cw = W - cx - 64;
  const cy = 64;
  const ch = H - 64 - 86;
  b.shape({ name: 'Chart Card', kind: 'rounded-rect', x: cx, y: cy, w: cw, h: ch, fill: theme.surface, stroke: theme.border, strokeWidth: 1, radius: theme.radius, shadow: theme.dark ? 'none' : 'soft' });
  const sumsTo100 = Math.abs(data.reduce((a, d) => a + d.value, 0) - 100) < 2 && data.length <= 6;
  const isSeries = data.every((d) => /^(q[1-4]|20\d\d|19\d\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|week|month|year)/i.test(d.label));
  const kind = sumsTo100 ? 'donut' : isSeries ? pick(rng, ['bar', 'area', 'line'] as const) : data.length > 4 ? 'horizontal-bar' : 'bar';
  const palette = [theme.palette.accent, theme.palette.accent2, theme.palette.accent3, mixColors(theme.palette.accent, theme.surface, 0.4), mixColors(theme.palette.accent2, theme.surface, 0.4), mixColors(theme.palette.accent3, theme.surface, 0.4)];
  b.chart({
    name: 'Data Chart',
    x: cx + 20,
    y: cy + 20,
    w: cw - 40,
    h: ch - (illustrative ? 70 : 40),
    kind,
    title: illustrative ? 'Illustrative data — replace with your figures' : truncateWords(item.title, 40),
    data: data.map((d, i) => ({ ...d, color: palette[i % palette.length] })),
    accent: theme.palette.accent,
    text: readableOn(theme.surface, [theme.ink]),
    surface: theme.surface,
    legend: kind === 'donut',
  });
  if (illustrative) {
    b.text({ name: 'Chart Note', x: cx + 24, y: cy + ch - 44, w: cw - 48, h: 28, content: 'Sample values — double-click the chart to edit data.', font: theme.body, size: 13, color: readableOn(theme.surface, [theme.muted, theme.ink]), role: 'caption', anim: false });
  }
  b.text({ name: 'Page Number', x: 64, y: H - 58, w: 120, h: 28, content: `${String(ctx.index + 1).padStart(2, '0')} / ${String(ctx.total).padStart(2, '0')}`, font: theme.mono, size: 13, color: theme.muted, role: 'caption', anim: false });
  return { layout: 'chart-split', background: bg };
}

function composeKpi(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, brief, rng } = ctx;
  const bg = gradientBackground(theme);
  addAmbientBlobs(ctx);
  const top = slideHeader(ctx);
  const raw = item.keyPoints.slice(0, 4);
  const stats = raw.map((p, i) => {
    const m = p.match(/^\s*((?:₱|\$)?[+-]?\d[\d,]*(?:\.\d+)?\s?(?:%|x|k|m|b|million|billion)?)\s*(.*)$/i);
    if (m) return { value: m[1].trim(), label: capitalizeFirst(m[2] || 'Result') };
    const s = brief.stats[i];
    return s ? { value: s.value, label: s.label } : { value: String(i + 1).padStart(2, '0'), label: p };
  });
  const n = stats.length || 1;
  const gap = 24;
  const cardW = (W - 128 - gap * (n - 1)) / n;
  const cardH = Math.min(300, H - top - 100);
  stats.forEach((s, i) => {
    const x = 64 + i * (cardW + gap);
    const fill = i === 0 ? theme.block : theme.surface;
    const ink = i === 0 ? theme.blockInk : readableOn(fill, [theme.ink]);
    b.shape({ name: `Metric Card ${i + 1}`, kind: 'rounded-rect', x, y: top, w: cardW, h: cardH, fill, stroke: theme.border, strokeWidth: i === 0 ? 0 : 1, radius: theme.radius, shadow: theme.dark ? 'none' : 'soft' });
    const vf = fitText(s.value, { font: theme.display, weight: theme.displayWeight, width: cardW - 48, maxHeight: 130, maxSize: 88, minSize: 36, lineHeight: 1 });
    b.text({ name: `Metric Value ${i + 1}`, x: x + 24, y: top + 32, w: cardW - 48, h: vf.height, content: vf.text, font: theme.display, size: vf.size, weight: theme.displayWeight, color: i === 0 ? theme.blockInk : readableOn(fill, [theme.palette.accent, theme.accent, ink], 3), lineHeight: 1, role: 'metric', anim: true });
    const lf = fitText(s.label, { font: theme.body, weight: 500, width: cardW - 48, maxHeight: cardH - vf.height - 64, maxSize: 19, minSize: 13, lineHeight: 1.4 });
    b.text({ name: `Metric Label ${i + 1}`, x: x + 24, y: top + 40 + vf.height, w: cardW - 48, h: lf.height, content: lf.text, font: theme.body, size: lf.size, weight: 500, color: i === 0 ? theme.blockMuted : readableOn(fill, [theme.muted, ink]), lineHeight: 1.4, role: 'body', anim: true });
  });
  void rng;
  slideFooter(ctx);
  return { layout: 'kpi-trio', background: bg };
}

function composeComparison(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng } = ctx;
  const bg = plainBackground(theme, rng);
  const top = slideHeader(ctx);
  const pts = item.keyPoints.length >= 2 ? item.keyPoints : [...item.keyPoints, 'Point to compare'];
  const mid = Math.ceil(pts.length / 2);
  const left = pts.slice(0, mid).slice(0, 4);
  const right = pts.slice(mid).slice(0, 4);
  const titleWords = item.title.split(/\s+(?:vs\.?|versus|and|&)\s+/i);
  const leftTitle = titleWords.length === 2 ? capitalizeFirst(titleWords[0].replace(/^.*\b(of|between)\s+/i, '')) : /challenge|limitation|before|didn/i.test(item.title) ? 'Before' : 'Option A';
  const rightTitle = titleWords.length === 2 ? capitalizeFirst(titleWords[1].replace(/[.?!]$/, '')) : /limitation/i.test(item.title) ? 'Next' : 'Option B';
  const gap = 56;
  const colW = (W - 128 - gap) / 2;
  const colH = H - top - 86;
  const panels: Array<{ title: string; items: string[]; fill: string; strong: boolean }> = [
    { title: /work/i.test(item.title) ? 'What Worked' : /benefit/i.test(item.title) ? 'Benefits' : leftTitle, items: left, fill: theme.surface, strong: false },
    { title: /work/i.test(item.title) ? 'What Didn’t' : /challenge/i.test(item.title) ? 'Challenges' : rightTitle, items: right.length ? right : ['Add a comparison point'], fill: theme.block, strong: true },
  ];
  panels.forEach((p, pi) => {
    const x = 64 + pi * (colW + gap);
    const ink = p.strong ? theme.blockInk : readableOn(p.fill, [theme.ink]);
    b.shape({ name: `Compare Panel ${pi + 1}`, kind: 'rounded-rect', x, y: top, w: colW, h: colH, fill: p.fill, stroke: theme.border, strokeWidth: p.strong ? 0 : 1, radius: theme.radius });
    b.text({ name: `Compare Heading ${pi + 1}`, x: x + 28, y: top + 24, w: colW - 56, h: 40, content: truncateWords(p.title, 32), font: theme.display, size: 26, weight: theme.displayWeight >= 700 ? 700 : 400, color: ink, role: 'subtitle', anim: true });
    const rowH = (colH - 96) / Math.max(1, p.items.length);
    p.items.forEach((it, ii) => {
      const y = top + 84 + ii * rowH;
      b.icon(`Compare Icon ${pi + 1}.${ii + 1}`, pi === 0 ? 'check-badge' : 'zap', x + 28, y + 2, 26, p.strong ? theme.blockAccent : readableOn(p.fill, [theme.palette.accent, theme.accent], 3));
      const f = fitText(it, { font: theme.body, weight: 400, width: colW - 100, maxHeight: rowH - 6, maxSize: 19, minSize: 13, lineHeight: 1.35 });
      b.text({ name: `Compare Point ${pi + 1}.${ii + 1}`, x: x + 66, y, w: colW - 100, h: f.height, content: f.text, font: theme.body, size: f.size, color: p.strong ? theme.blockMuted : ink, lineHeight: 1.35, role: 'body', anim: true });
    });
  });
  // VS badge
  const vs = 64;
  b.shape({ name: 'VS Badge', kind: 'ellipse', x: W / 2 - vs / 2, y: top + colH / 2 - vs / 2, w: vs, h: vs, fill: theme.palette.accent3, stroke: theme.bg, strokeWidth: 4 });
  b.text({ name: 'VS Label', x: W / 2 - vs / 2, y: top + colH / 2 - 15, w: vs, h: 30, content: 'VS', font: theme.display, size: 18, weight: 800, color: readableOn(theme.palette.accent3, ['#111111', '#FFFFFF']), align: 'center', role: 'metric', anim: false });
  slideFooter(ctx);
  return { layout: 'comparison', background: bg };
}

function composeTimeline(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng } = ctx;
  const bg = gradientBackground(theme, 180);
  const top = slideHeader(ctx);
  const steps = (item.keyPoints.length ? item.keyPoints : ['Start', 'Build', 'Launch']).slice(0, 5);
  const n = steps.length;
  const lineY = top + (H - top - 80) / 2;
  const x0 = 96;
  const x1 = W - 96;
  b.shape({ name: 'Timeline Track', kind: 'rect', x: x0, y: lineY - 2, w: x1 - x0, h: 4, fill: theme.border, radius: 2 });
  b.shape({ name: 'Timeline Progress', kind: 'rect', x: x0, y: lineY - 2, w: (x1 - x0) * 0.66, h: 4, fill: theme.palette.accent, gradient: `linear-gradient(90deg, ${theme.palette.accent}, ${theme.palette.accent2})`, radius: 2 });
  const seg = (x1 - x0) / Math.max(1, n - 1 || 1);
  const labelW = Math.min(260, n > 1 ? seg * 1.7 : 400);
  steps.forEach((s, i) => {
    const cx = n === 1 ? W / 2 : x0 + i * seg;
    const dot = 34;
    const color = [theme.palette.accent, theme.palette.accent2, theme.palette.accent3][i % 3];
    b.shape({ name: `Milestone ${i + 1}`, kind: 'ellipse', x: cx - dot / 2, y: lineY - dot / 2, w: dot, h: dot, fill: color, stroke: theme.bg, strokeWidth: 5 });
    const above = i % 2 === 0;
    const { heading, body } = splitHeading(s);
    const label = heading ? `${heading}\n${body}` : s;
    const boxX = clamp(cx - labelW / 2, 48, W - 48 - labelW);
    const avail = lineY - top - 40;
    const f = fitText(label, { font: theme.body, weight: 500, width: labelW, maxHeight: avail - 34, maxSize: 18, minSize: 13, lineHeight: 1.35 });
    const stepY = above ? lineY - 40 - f.height - 30 : lineY + 40;
    b.text({ name: `Step Label ${i + 1}`, x: boxX, y: stepY, w: labelW, h: 26, content: `STEP ${String(i + 1).padStart(2, '0')}`, font: theme.mono, size: 13, weight: 700, color: readableOn(theme.bg, [color, theme.accentText], 4.5), align: 'center', letterSpacing: 0.1, role: 'kicker', anim: true });
    b.text({ name: `Step Text ${i + 1}`, x: boxX, y: stepY + 28, w: labelW, h: f.height, content: f.text, font: theme.body, size: f.size, weight: 500, color: theme.ink, align: 'center', lineHeight: 1.35, role: 'body', anim: true });
  });
  void rng;
  slideFooter(ctx);
  return { layout: 'timeline', background: bg };
}

function composeProcess(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng, brief } = ctx;
  const bg = plainBackground(theme, rng);
  const top = slideHeader(ctx);
  const steps = (item.keyPoints.length ? item.keyPoints : ['Plan', 'Do', 'Review']).slice(0, 4);
  const n = steps.length;
  const gap = 44;
  const boxW = (W - 128 - gap * (n - 1)) / n;
  const boxH = Math.min(320, H - top - 96);
  const icons = shuffle(rng, DOMAIN_ICONS[brief.domain]);
  steps.forEach((s, i) => {
    const x = 64 + i * (boxW + gap);
    const y = top + 10;
    const color = [theme.palette.accent, theme.palette.accent2, theme.palette.accent3, theme.palette.accent][i % 4];
    const fill = mixColors(theme.bg, color, theme.dark ? 0.2 : 0.1);
    b.shape({ name: `Step Card ${i + 1}`, kind: 'rounded-rect', x, y, w: boxW, h: boxH, fill, radius: theme.radius });
    b.shape({ name: `Step Top Bar ${i + 1}`, kind: 'rect', x, y, w: boxW, h: 6, fill: color, radius: 3 });
    const ink = readableOn(fill, [theme.ink]);
    const nf = fitText(String(i + 1).padStart(2, '0'), { font: theme.display, weight: theme.displayWeight, width: Math.max(60, boxW - 100), maxHeight: 66, maxSize: 44, minSize: 24, lineHeight: 1 });
    b.text({ name: `Step Number ${i + 1}`, x: x + 22, y: y + 22, w: Math.max(60, boxW - 100), h: nf.height, content: nf.text, font: theme.display, size: nf.size, weight: theme.displayWeight, color: readableOn(fill, [color, theme.accent, ink], 3), lineHeight: 1, role: 'metric', anim: true });
    b.icon(`Step Icon ${i + 1}`, iconForText(s, icons[i % icons.length]), x + boxW - 22 - 36, y + 30, 36, readableOn(fill, [color, ink], 3));
    const { heading, body } = splitHeading(s);
    let ty = y + 98;
    if (heading) {
      b.text({ name: `Step Heading ${i + 1}`, x: x + 22, y: ty, w: boxW - 44, h: 32, content: truncateWords(heading, 28), font: theme.body, size: 19, weight: 700, color: ink, role: 'subtitle', anim: true });
      ty += 36;
    }
    const f = fitText(heading ? body : s, { font: theme.body, weight: heading ? 400 : 600, width: boxW - 44, maxHeight: y + boxH - ty - 18, maxSize: heading ? 16 : 21, minSize: 13, lineHeight: 1.4 });
    b.text({ name: `Step Text ${i + 1}`, x: x + 22, y: ty, w: boxW - 44, h: f.height, content: f.text, font: theme.body, size: f.size, weight: heading ? 400 : 600, color: heading ? readableOn(fill, [theme.muted, ink]) : ink, lineHeight: 1.4, role: 'body', anim: true });
    if (i < n - 1) {
      b.shape({ name: `Step Arrow ${i + 1}`, kind: 'arrow', x: x + boxW + 6, y: y + boxH / 2 - 14, w: gap - 12, h: 28, fill: theme.muted, stroke: theme.muted, strokeWidth: 0 });
    }
  });
  slideFooter(ctx);
  return { layout: 'process', background: bg };
}

function composeQuote(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, brief, rng } = ctx;
  const bg = blockBackground(theme);
  addAmbientBlobs(ctx, true);
  const quote = item.keyPoints[0] || item.purpose || item.title;
  const author = item.keyPoints[1] || (item.title !== quote ? item.title : brief.organizer || 'Key insight');
  b.text({ name: 'Quote Mark', x: 96, y: 40, w: 200, h: 190, content: '“', font: 'Playfair Display', size: 180, weight: 700, color: theme.blockAccent, lineHeight: 1, role: 'quote', opacity: 0.9, anim: true });
  const w = W - 96 - 160;
  const f = fitText(quote, { font: theme.display === 'Anton' || theme.display === 'Bebas Neue' ? 'Playfair Display' : theme.display, weight: 600, width: w, maxHeight: 300, maxSize: 52, minSize: 24, lineHeight: 1.2 });
  const qFont = theme.display === 'Anton' || theme.display === 'Bebas Neue' ? 'Playfair Display' : theme.display;
  b.text({ name: 'Quote Text', x: 96, y: 220, w, h: f.height, content: f.text, font: qFont, size: f.size, weight: 600, italic: theme.style === 'elegant', color: theme.blockInk, lineHeight: 1.2, role: 'quote', anim: true });
  const ay = Math.min(H - 110, 220 + f.height + 30);
  b.shape({ name: 'Attribution Rule', kind: 'rect', x: 96, y: ay + 14, w: 48, h: 3, fill: theme.blockAccent, radius: 2 });
  b.text({ name: 'Attribution', x: 160, y: ay, w: w - 64, h: 32, content: `— ${truncateWords(author, 70)}`, font: theme.body, size: 18, weight: 600, color: theme.blockMuted, role: 'caption', anim: true });
  const deco = pick(rng, DOMAIN_CUTOUTS[brief.domain]);
  b.cutout('Quote Illustration', deco, W - 96 - 170, H - 64 - 170, 170, 170, cutoutColors(theme, true), '', { rotation: 6 });
  return { layout: 'quote', background: bg };
}

function composeImageSplit(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, rng, images, brief, index } = ctx;
  const bg = plainBackground(theme, rng);
  const imgW = Math.round(W * 0.44);
  const src = images.length ? images[index % images.length] : '';
  if (src) {
    b.image('Feature Image', src, 0, 0, imgW, H, 0, item.title);
  } else {
    b.shape({ name: 'Feature Panel', kind: 'rect', x: 0, y: 0, w: imgW, h: H, fill: theme.palette.accent, gradient: `linear-gradient(160deg, ${theme.palette.accent} 0%, ${theme.palette.accent2} 100%)` });
    b.shape({ name: 'Feature Dots', kind: 'ellipse', x: imgW / 2 - 170, y: H / 2 - 170, w: 340, h: 340, fill: 'rgba(255,255,255,0.18)', opacity: 1 });
    const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
    b.cutout('Feature Illustration', deco[0], imgW / 2 - 130, H / 2 - 130, 260, 260, { primary: '#FFFFFF', secondary: theme.palette.accent3, accent: mixColors(theme.palette.accent, '#FFFFFF', 0.6), outline: mixColors(theme.palette.accent, '#000000', 0.55) });
  }
  const x = imgW + 64;
  const w = W - x - 64;
  b.text({ name: 'Section Kicker', x, y: 72, w, h: 30, content: `${String(index + 1).padStart(2, '0')} — ${capitalizeFirst(item.semanticType)}`.toUpperCase(), font: theme.mono, size: 13, weight: 600, color: theme.accentText, letterSpacing: 0.12, role: 'kicker', anim: true });
  const tf = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: w, maxHeight: 150, maxSize: 46, minSize: 26, lineHeight: 1.1 });
  b.text({ name: 'Slide Title', x, y: 106, w, h: tf.height, content: tf.text, font: theme.display, size: tf.size, weight: theme.displayWeight, color: theme.ink, lineHeight: 1.1, role: 'title', anim: true });
  let y = 106 + tf.height + 28;
  const pts = (item.keyPoints.length ? item.keyPoints : [item.purpose]).slice(0, 4);
  const each = (H - y - 80) / pts.length;
  pts.forEach((p, i) => {
    b.icon(`Point Icon ${i + 1}`, 'check-badge', x, y + 2, 24, theme.accent);
    const f = fitText(p, { font: theme.body, weight: 400, width: w - 40, maxHeight: each - 8, maxSize: 20, minSize: 13, lineHeight: 1.4 });
    b.text({ name: `Point ${i + 1}`, x: x + 38, y, w: w - 40, h: f.height, content: f.text, font: theme.body, size: f.size, color: theme.ink, lineHeight: 1.4, role: 'body', anim: true });
    y += each;
  });
  return { layout: 'image-split', background: bg };
}

function composeClosing(ctx: SlideCtx): SlideResult {
  const { b, theme, item, W, H, brief, rng } = ctx;
  const bg = blockBackground(theme);
  addAmbientBlobs(ctx, true);
  const w = W - 256;
  const tf = fitText(item.title, { font: theme.display, weight: theme.displayWeight, width: w, maxHeight: 170, maxSize: 78, minSize: 36, lineHeight: 1.05 });
  b.text({ name: 'Closing Title', x: 128, y: 120, w, h: tf.height, content: tf.text, font: theme.display, size: tf.size, weight: theme.displayWeight, color: theme.blockInk, align: 'center', lineHeight: 1.05, role: 'title', anim: true });
  let y = 120 + tf.height + 32;
  const contact = item.keyPoints.find((p) => /@|\.com|\.ph|www|\d{4}/.test(p));
  const takeaways = item.keyPoints.filter((p) => p !== contact).slice(0, 3);
  if (takeaways.length) {
    const gap = 18;
    const pillW = Math.min(340, (W - 160 - gap * (takeaways.length - 1)) / takeaways.length);
    const totalW = pillW * takeaways.length + gap * (takeaways.length - 1);
    takeaways.forEach((t, i) => {
      const x = (W - totalW) / 2 + i * (pillW + gap);
      const fill = mixColors(theme.block, '#FFFFFF', theme.dark ? 0.12 : 0.14);
      b.shape({ name: `Takeaway Card ${i + 1}`, kind: 'rounded-rect', x, y, w: pillW, h: 120, fill, radius: theme.radius });
      b.text({ name: `Takeaway Number ${i + 1}`, x: x + 20, y: y + 16, w: 60, h: 28, content: String(i + 1).padStart(2, '0'), font: theme.mono, size: 14, weight: 700, color: readableOn(fill, [theme.blockAccent, theme.blockInk], 4.5), role: 'kicker', anim: false });
      const f = fitText(t, { font: theme.body, weight: 600, width: pillW - 40, maxHeight: 64, maxSize: 18, minSize: 13, lineHeight: 1.3 });
      b.text({ name: `Takeaway ${i + 1}`, x: x + 20, y: y + 46, w: pillW - 40, h: f.height, content: f.text, font: theme.body, size: f.size, weight: 600, color: readableOn(fill, [theme.blockInk]), lineHeight: 1.3, role: 'body', anim: true });
    });
    y += 150;
  }
  const cta = contact || brief.callToAction || 'Thank you for listening';
  b.text({ name: 'Closing CTA', x: (W - 520) / 2, y: Math.min(y, H - 120), w: 520, h: 48, content: truncateWords(cta, 60), font: theme.body, size: 17, weight: 700, color: readableOn(theme.palette.accent3 && contrastRatio(theme.palette.accent3, theme.block) > 2 ? theme.palette.accent3 : theme.bg, ['#111111', '#FFFFFF']), bg: contrastRatio(theme.palette.accent3, theme.block) > 2 ? theme.palette.accent3 : theme.bg, radius: 999, padding: 12, align: 'center', role: 'caption', anim: true });
  const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
  b.cutout('Closing Illustration', deco[0], 56, H - 56 - 140, 140, 140, cutoutColors(theme, true), '', { rotation: -8 });
  b.cutout('Closing Illustration 2', deco[1] || 'sparkle-cluster', W - 56 - 120, 48, 120, 120, cutoutColors(theme, true), '', { rotation: 8 });
  return { layout: 'closing', background: bg };
}

const SLIDE_COMPOSERS: Record<SmartLayout, (ctx: SlideCtx) => SlideResult> = {
  cover: composeCover,
  agenda: composeAgenda,
  cards: composeCards,
  'bullets-split': composeBulletsSplit,
  'chart-split': composeChartSplit,
  'kpi-trio': composeKpi,
  comparison: composeComparison,
  timeline: composeTimeline,
  process: composeProcess,
  quote: composeQuote,
  'image-split': composeImageSplit,
  closing: composeClosing,
};

export function composeSmartPresentation(params: {
  id: string;
  title: string;
  description?: string;
  category?: string;
  outline: SlideOutlineItem[];
  theme: SmartTheme;
  brief: BriefAnalysis;
  seed: number;
  images?: string[];
  sourceRefs?: { sourceId: string; filename: string; excerpt: string }[];
}): PresentationDocument {
  const W = 1280;
  const H = 720;
  const rng = createRng(params.seed);
  const images = params.images || [];
  const total = params.outline.length;
  let prev: SmartLayout | '' = '';
  const alternates: SmartLayout[] = ['cards', 'bullets-split', 'process', 'chart-split'];

  const slides: Slide[] = params.outline.map((rawItem, index) => {
    const item: SlideOutlineItem = {
      ...rawItem,
      title: rawItem.title.trim() || `Slide ${index + 1}`,
      keyPoints: rawItem.keyPoints.map((p) => p.trim()).filter(Boolean),
    };
    let layout = index === 0 ? 'cover' : normalizeLayout(item.layoutPattern, item.semanticType);
    if (layout === 'image-split' && images.length === 0 && index !== 0 && rng() < 0.5) layout = 'bullets-split';
    if (layout === prev && layout !== 'cover') layout = alternates.find((l) => l !== prev) || 'cards';
    const b = new ElementBuilder(`${item.id || `s${index}`}`.replace(/[^a-zA-Z0-9_-]/g, ''), true);
    const ctx: SlideCtx = { b, theme: params.theme, brief: params.brief, item, index, total, W, H, rng, images, deckTitle: params.title };
    const result = SLIDE_COMPOSERS[layout](ctx);
    prev = result.layout;
    return {
      id: item.id || `slide-${index + 1}`,
      order: index,
      layoutPattern: result.layout,
      title: item.title,
      background: result.background,
      speakerNotes: [item.purpose, ...item.keyPoints].filter(Boolean).join('\n• '),
      transition: 'fade',
      elements: b.elements,
    };
  });

  const doc: PresentationDocument = {
    id: params.id,
    title: params.title,
    description: params.description || '',
    category: params.category || 'Business',
    aspectRatio: '16:9',
    width: W,
    height: H,
    themeId: themeToTokens(params.theme).id,
    tokens: themeToTokens(params.theme),
    slides,
    sourceRefs: (params.sourceRefs || []).map((s) => ({ ...s, slideIds: slides.map((sl) => sl.id) })),
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  return autoRepairDocument(doc);
}

// =============================================================================
// Single-page composers (pubmat, social, story, poster, banner)
// =============================================================================

interface PageCtx {
  b: ElementBuilder;
  theme: SmartTheme;
  brief: BriefAnalysis;
  W: number;
  H: number;
  rng: () => number;
  images: string[];
  format: DesignFormatDef;
}

function kickerFor(brief: BriefAnalysis): string {
  if (brief.isChristmas) return 'MERRY CHRISTMAS';
  switch (brief.intent) {
    case 'event':
      return brief.domain === 'celebration' || brief.domain === 'wedding' ? 'YOU’RE INVITED' : brief.date && !brief.venue ? 'SAVE THE DATE' : 'JOIN US';
    case 'promo':
      return /opening|now open/i.test(brief.raw) ? 'GRAND OPENING' : 'LIMITED OFFER';
    case 'hiring':
      return 'WE’RE HIRING';
    case 'announcement':
      return 'ANNOUNCEMENT';
    case 'tips':
      return 'QUICK GUIDE';
    case 'quote':
      return 'WORDS TO LIVE BY';
    default: {
      if (brief.organizer) return truncateWords(brief.organizer.toUpperCase(), 28);
      const byDomain: Record<Domain, string> = {
        tech: 'TECH TALK',
        business: 'BUSINESS UPDATE',
        education: 'LEARN WITH US',
        research: 'RESEARCH BRIEF',
        health: 'STAY HEALTHY',
        food: 'NOW SERVING',
        celebration: 'LET’S CELEBRATE',
        wedding: 'SAVE THE DATE',
        holiday: 'SEASON’S GREETINGS',
        music: 'LIVE MUSIC',
        sports: 'GAME ON',
        gaming: 'GAME ON',
        nature: 'GO GREEN',
        faith: 'ALL ARE WELCOME',
        civic: 'COMMUNITY UPDATE',
        fashion: 'NEW COLLECTION',
        travel: 'ADVENTURE AWAITS',
        general: 'DID YOU KNOW?',
      };
      return byDomain[brief.domain];
    }
  }
}

function detailRows(brief: BriefAnalysis): Array<{ icon: string; text: string }> {
  const rows: Array<{ icon: string; text: string }> = [];
  if (brief.date) rows.push({ icon: 'calendar', text: brief.date });
  if (brief.time) rows.push({ icon: 'clock', text: brief.time });
  if (brief.venue) rows.push({ icon: 'map-pin', text: brief.venue });
  if (brief.price && !/%\s?off|take\s?1|b1t1/i.test(brief.price)) rows.push({ icon: 'gift', text: brief.price });
  return rows;
}

function footerLine(brief: BriefAnalysis): string {
  return [brief.website, brief.handle, brief.contact].filter(Boolean).join('   ·   ');
}

/** Poster-style page used by pubmat, social post, story, poster and A4 flyer. */
function composePosterPage(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng, images } = ctx;
  const portrait = H / W > 1.15;
  const pad = Math.round(Math.min(W, H) * 0.075);
  const innerW = W - pad * 2;
  const style = theme.style;
  const variants = style === 'bold' || brief.domain === 'sports' || brief.domain === 'music'
    ? ['bigtype', 'block']
    : style === 'elegant'
      ? ['framed', 'stack']
      : style === 'minimal'
        ? ['stack', 'framed']
        : ['block', 'stack', 'framed'];
  const variant = pick(rng, variants);
  const rows = detailRows(brief);
  const points = rows.length >= 2 ? [] : brief.points.slice(0, portrait ? 4 : 3);
  const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
  const cc = cutoutColors(theme);
  const unit = Math.min(W, H);
  let background: Slide['background'];

  // ---- Header zone ----
  let y = pad;
  let headerInk = theme.ink;
  let headerMuted = theme.muted;
  let headerAccent = theme.accent;
  let blockBottom = 0;

  if (variant === 'block') {
    background = plainBackground(theme, rng, true);
    blockBottom = Math.round(H * (portrait ? 0.5 : 0.56));
    b.shape({ name: 'Header Block', kind: 'rect', x: 0, y: 0, w: W, h: blockBottom, fill: theme.block, gradient: `linear-gradient(150deg, ${theme.block} 0%, ${mixColors(theme.block, theme.palette.accent2, 0.4)} 100%)` });
    if ([theme.block, mixColors(theme.block, theme.palette.accent2, 0.4)].some((c) => contrastRatio(theme.blockInk, c) < 4.5)) {
      // keep the block solid when the gradient would hurt contrast
      const last = b.elements[b.elements.length - 1];
      if (last.type === 'shape') last.gradient = undefined;
    }
    b.shape({ name: 'Block Glow', kind: 'ellipse', x: W * 0.55, y: -unit * 0.2, w: unit * 0.7, h: unit * 0.7, fill: mixColors(theme.block, '#FFFFFF', 0.35), opacity: 0.3, blur: 60 });
    b.shape({ name: 'Block Edge', kind: 'ellipse', x: -W * 0.1, y: blockBottom - unit * 0.06, w: W * 1.2, h: unit * 0.12, fill: theme.bg });
    headerInk = theme.blockInk;
    headerMuted = theme.blockMuted;
    headerAccent = theme.blockAccent;
  } else if (variant === 'bigtype') {
    background = theme.dark ? { type: 'solid', color: theme.bg, pattern: 'noise-mesh', patternOpacity: 0.12, patternColor: theme.palette.accent } : gradientBackground(theme, 170);
    b.shape({ name: 'Slash Stripe', kind: 'rect', x: -W * 0.2, y: H * 0.3, w: W * 1.4, h: unit * 0.16, fill: theme.palette.accent, rotation: -8, opacity: 0.4 });
    addAmbientBlobs({ b, theme, W, H, rng });
  } else if (variant === 'framed') {
    background = gradientBackground(theme, 180);
    const inset = Math.round(pad * 0.45);
    b.shape({ name: 'Outer Frame', kind: 'rounded-rect', x: inset, y: inset, w: W - inset * 2, h: H - inset * 2, fill: 'transparent', stroke: theme.accent, strokeWidth: 3, radius: theme.radius });
    b.shape({ name: 'Inner Frame', kind: 'rounded-rect', x: inset + 12, y: inset + 12, w: W - inset * 2 - 24, h: H - inset * 2 - 24, fill: 'transparent', stroke: theme.accent, strokeWidth: 1, radius: Math.max(0, theme.radius - 6), opacity: 0.6 });
  } else {
    background = plainBackground(theme, rng, true);
    addAmbientBlobs({ b, theme, W, H, rng });
  }

  const centered = variant === 'framed';
  const align: 'left' | 'center' = centered ? 'center' : 'left';
  if (variant === 'framed') y = pad * 1.3;

  // Corner decorations (kept inside the canvas)
  const decoSize = Math.round(unit * (portrait ? 0.22 : 0.2));
  if (variant === 'framed') {
    const ornament = Math.round(decoSize * 0.62);
    b.cutout('Top Ornament', deco[0], W / 2 - ornament / 2, y - 6, ornament, ornament, cc);
    y += ornament + 4;
  } else {
    const onBlock = variant === 'block';
    b.cutout('Corner Illustration', deco[0], W - pad - decoSize, Math.max(16, pad - decoSize * 0.25), decoSize, decoSize, onBlock ? { ...cc, outline: mixColors(theme.block, '#000000', 0.5) } : cc, '', { rotation: 8 });
  }

  // Kicker
  const kicker = kickerFor(brief);
  const kickerW = Math.min(innerW - (centered ? 0 : decoSize + 12), Math.max(200, kicker.length * unit * 0.022 + 60));
  const kx = centered ? (W - kickerW) / 2 : pad;
  const kSize = Math.round(clamp(unit * 0.02, 13, 22));
  const kFill = variant === 'block' ? mixColors(theme.block, '#FFFFFF', theme.dark ? 0.12 : 0.16) : theme.accentSoft;
  b.text({ name: 'Kicker', x: kx, y, w: kickerW, h: kSize * 2.4, content: kicker, font: theme.body, size: kSize, weight: 800, color: readableOn(kFill, [variant === 'block' ? headerInk : theme.accent, theme.ink]), bg: kFill, radius: 999, padding: Math.round(kSize * 0.55), align: 'center', letterSpacing: 0.14, role: 'kicker', anim: true });
  y += kSize * 2.4 + unit * 0.03;

  // Headline
  const headlineText = variant === 'bigtype' || (style === 'bold' && brief.title.length < 34) ? brief.title.toUpperCase() : brief.title;
  const headlineW = centered ? innerW - pad * 0.6 : innerW - (variant === 'block' ? 0 : decoSize * 0.3);
  const headlineMaxH = variant === 'block' ? blockBottom - y - unit * 0.1 : H * (portrait ? (variant === 'bigtype' ? 0.36 : variant === 'framed' ? 0.23 : 0.28) : 0.34);
  const hf = fitText(headlineText, { font: theme.display, weight: theme.displayWeight, width: headlineW, maxHeight: Math.max(unit * 0.12, headlineMaxH), maxSize: Math.round(unit * (variant === 'bigtype' ? 0.17 : 0.12)), minSize: Math.round(unit * 0.045), lineHeight: variant === 'bigtype' ? 0.98 : 1.05 });
  b.text({ name: 'Headline', x: centered ? (W - headlineW) / 2 : pad, y, w: headlineW, h: hf.height, content: hf.text, font: theme.display, size: hf.size, weight: theme.displayWeight, color: headerInk, align, lineHeight: variant === 'bigtype' ? 0.98 : 1.05, letterSpacing: -0.01, role: 'title', anim: true, shadow: variant === 'bigtype' && theme.dark ? `0 6px 0 ${rgba(theme.palette.accent, 0.35)}` : undefined });
  y += hf.height + unit * 0.02;

  // Subtitle
  const sub = brief.subtitle || (points.length === 0 && rows.length === 0 ? `Everything you need to know about ${brief.topic.toLowerCase()}` : '');
  if (sub) {
    const maxSubH = variant === 'block' ? Math.max(40, blockBottom - y - unit * 0.06) : unit * 0.14;
    const sf = fitText(sub, { font: theme.body, weight: 500, width: headlineW, maxHeight: maxSubH, maxSize: Math.round(unit * 0.03), minSize: 13, lineHeight: 1.4 });
    if (sf.height <= maxSubH + 1) {
      b.text({ name: 'Subheadline', x: centered ? (W - headlineW) / 2 : pad, y, w: headlineW, h: sf.height, content: sf.text, font: theme.body, size: sf.size, weight: 500, color: headerMuted, align, lineHeight: 1.4, role: 'subtitle', anim: true });
      y += sf.height + unit * 0.02;
    }
  }
  void headerAccent;

  if (variant === 'block') y = Math.max(y, blockBottom + unit * 0.06);
  else y += unit * 0.02;

  // ---- Details / points zone ----
  const footer = footerLine(brief);
  const footerH = footer ? unit * 0.075 : 0;
  const ctaH = Math.round(clamp(unit * 0.07, 44, 84));
  const bottomReserve = pad + footerH + ctaH + unit * 0.04;
  const zoneH = H - y - bottomReserve;

  if (images[0] && zoneH > unit * 0.35 && rows.length === 0 && points.length === 0) {
    const imgH = Math.min(zoneH, unit * 0.55);
    b.image('Feature Image', images[0], pad, y, innerW, imgH, theme.radius, brief.title);
    y += imgH + unit * 0.03;
  } else if (rows.length > 0) {
    const listW = centered ? Math.min(innerW, unit * 0.8) : innerW;
    const lx = centered ? (W - listW) / 2 : pad;
    const cardPad = Math.round(unit * 0.035);
    const layoutRows = (rowSize: number, list: typeof rows) => {
      const iconSize = Math.round(rowSize * 1.5);
      const rowGap = Math.round(rowSize * 0.9);
      const measured = list.map((r) => {
        const fit = fitText(r.text, { font: theme.body, weight: 600, width: listW - cardPad * 2 - iconSize - 18, maxHeight: rowSize * 2.9, maxSize: rowSize, minSize: Math.min(rowSize, 13), lineHeight: 1.3 });
        return { ...r, fit, h: Math.max(iconSize, fit.height) };
      });
      const cardH = measured.reduce((a, r) => a + r.h, 0) + rowGap * (measured.length - 1) + cardPad * 2;
      return { iconSize, rowGap, measured, cardH };
    };
    // Shrink the type, then drop the least important rows, until the card fits its zone.
    let visibleRows = [...rows];
    let rowSize = Math.round(clamp(unit * 0.032, 15, 34));
    let laid = layoutRows(rowSize, visibleRows);
    while (laid.cardH > zoneH && (rowSize > 14 || visibleRows.length > 1)) {
      if (rowSize > 14) rowSize -= 2;
      else visibleRows = visibleRows.slice(0, -1);
      laid = layoutRows(rowSize, visibleRows);
    }
    const { iconSize, rowGap, measured, cardH } = laid;
    const cardFill = theme.surface;
    b.shape({ name: 'Details Card', kind: 'rounded-rect', x: lx, y, w: listW, h: cardH, fill: cardFill, stroke: theme.border, strokeWidth: 1, radius: theme.radius, shadow: theme.dark ? 'none' : 'elevated' });
    let ry = y + cardPad;
    const ink = readableOn(cardFill, [theme.ink]);
    const iconColor = readableOn(cardFill, [theme.palette.accent, theme.accent, ink], 3);
    measured.forEach((r, i) => {
      b.icon(`Detail Icon ${i + 1}`, r.icon, lx + cardPad, ry + (r.h - iconSize) / 2, iconSize, iconColor);
      b.text({ name: `Detail ${i + 1}`, x: lx + cardPad + iconSize + 18, y: ry + (r.h - r.fit.height) / 2, w: listW - cardPad * 2 - iconSize - 18, h: r.fit.height, content: r.fit.text, font: theme.body, size: r.fit.size, weight: 600, color: ink, lineHeight: 1.3, role: 'body', anim: true });
      ry += r.h + rowGap;
    });
    y += cardH + unit * 0.035;
  } else if (points.length > 0 && zoneH >= Math.max(44, unit * 0.06)) {
    // Show as many points as fit comfortably (at least ~6% of the page each).
    const n = Math.max(1, Math.min(points.length, Math.floor(zoneH / Math.max(44, unit * 0.06))));
    points.splice(n);
    const each = Math.min(unit * 0.13, zoneH / n);
    const numSize = Math.round(clamp(each * 0.55, 26, 64));
    const listW = centered ? Math.min(innerW, unit * 0.82) : innerW;
    const lx = centered ? (W - listW) / 2 : pad;
    points.forEach((p, i) => {
      const py = y + i * each;
      const color = [theme.palette.accent, theme.palette.accent2, theme.palette.accent3][i % 3];
      b.shape({ name: `Point Badge ${i + 1}`, kind: theme.style === 'minimal' ? 'rounded-rect' : 'ellipse', x: lx, y: py, w: numSize, h: numSize, fill: color, radius: 10 });
      b.text({ name: `Point Number ${i + 1}`, x: lx, y: py + numSize / 2 - numSize * 0.32, w: numSize, h: numSize * 0.64, content: String(i + 1), font: theme.display, size: Math.round(numSize * 0.42), weight: 700, color: readableOn(color, ['#FFFFFF', '#111111']), align: 'center', lineHeight: 1.1, role: 'metric', anim: false, padding: 0 });
      const f = fitText(p, { font: theme.body, weight: 600, width: listW - numSize - 20, maxHeight: each - 10, maxSize: Math.round(clamp(unit * 0.03, 14, 30)), minSize: 13, lineHeight: 1.3 });
      b.text({ name: `Point ${i + 1}`, x: lx + numSize + 18, y: py + Math.max(0, (numSize - f.height) / 2), w: listW - numSize - 20, h: f.height, content: f.text, font: theme.body, size: f.size, weight: 600, color: theme.ink, lineHeight: 1.3, role: 'body', anim: true });
    });
    y += n * each + unit * 0.02;
  }

  // Promo burst (percentage or buy-1-take-1)
  if (brief.intent === 'promo' && brief.price) {
    const burst = Math.round(unit * 0.24);
    const bx = W - pad - burst;
    const by = variant === 'block' ? blockBottom - burst * 0.55 : H - bottomReserve - burst * 0.9;
    b.shape({ name: 'Promo Burst', kind: 'badge-burst', x: bx, y: by, w: burst, h: burst, fill: theme.palette.accent3, stroke: theme.dark ? theme.bg : '#FFFFFF', strokeWidth: 4, rotation: -10 });
    const pf = fitText(brief.price.toUpperCase(), { font: theme.display, weight: 800, width: burst * 0.62, maxHeight: burst * 0.5, maxSize: Math.round(burst * 0.2), minSize: 13, lineHeight: 1 });
    b.text({ name: 'Promo Text', x: bx + burst * 0.19, y: by + burst / 2 - pf.height / 2, w: burst * 0.62, h: pf.height, content: pf.text, font: theme.display, size: pf.size, weight: 800, color: readableOn(theme.palette.accent3, ['#111111', '#FFFFFF']), align: 'center', lineHeight: 1, rotation: -10, role: 'metric', anim: true });
  }

  // ---- CTA ----
  const ctaY = H - pad - footerH - ctaH;
  const ctaText = brief.callToAction.toUpperCase();
  const ctaSize = Math.round(ctaH * 0.36);
  const ctaW = Math.min(innerW * 0.8, ctaText.length * ctaSize * 0.72 + ctaH * 1.2);
  const ctaX = centered ? (W - ctaW) / 2 : pad;
  const ctaFill = theme.palette.accent;
  b.text({ name: 'Call to Action', x: ctaX, y: ctaY, w: ctaW, h: ctaH, content: ctaText, font: theme.body, size: ctaSize, weight: 800, color: readableOn(ctaFill, ['#FFFFFF', '#111111']), bg: ctaFill, radius: style === 'minimal' || style === 'elegant' ? 8 : 999, padding: Math.round((ctaH - ctaSize * 1.25) / 2), align: 'center', letterSpacing: 0.06, role: 'caption', anim: true });
  if (!centered && deco[1]) {
    const s2 = Math.round(Math.min(unit * 0.2, ctaH * 2.2));
    const room = W - pad - (ctaX + ctaW) - 16;
    if (room >= s2 * 0.7) {
      const size = Math.min(s2, room);
      b.cutout('Accent Illustration', deco[1], W - pad - size, ctaY + ctaH - size, size, size, cc, '', { rotation: -6 });
    }
  }

  // ---- Footer ----
  if (footer) {
    const fSize = Math.round(clamp(unit * 0.022, 13, 22));
    b.shape({ name: 'Footer Rule', kind: 'rect', x: pad, y: H - pad - footerH + footerH * 0.3, w: innerW, h: 1, fill: theme.border });
    b.text({ name: 'Footer Contact', x: pad, y: H - pad - footerH * 0.55, w: innerW, h: fSize * 1.8, content: truncateWords(footer, 90), font: theme.body, size: fSize, weight: 600, color: theme.muted, align: centered ? 'center' : 'left', role: 'caption', anim: false });
  }
  return background!;
}

function composeCarouselPage(ctx: PageCtx, pageIndex: number, pageCount: number, point: string): Slide['background'] {
  const { b, theme, brief, W, H, rng } = ctx;
  const unit = Math.min(W, H);
  const pad = Math.round(unit * 0.08);
  const innerW = W - pad * 2;
  const background = pageIndex % 2 === 0 ? plainBackground(theme, rng, true) : gradientBackground(theme, 160);
  addAmbientBlobs({ b, theme, W, H, rng });
  // Progress dots
  const dot = Math.round(unit * 0.014);
  const dotsW = pageCount * dot * 2.2;
  for (let i = 0; i < pageCount; i++) {
    b.shape({ name: `Progress Dot ${i + 1}`, kind: 'pill', x: W / 2 - dotsW / 2 + i * dot * 2.2, y: pad * 0.6, w: i === pageIndex ? dot * 1.8 : dot, h: dot, fill: i === pageIndex ? theme.palette.accent : theme.border, radius: 999 });
  }
  const numSize = Math.round(unit * 0.26);
  b.text({ name: 'Big Number', x: pad - 6, y: pad, w: innerW, h: Math.min(180, numSize) * 1.3, content: String(pageIndex).padStart(2, '0'), font: theme.display, size: Math.min(180, numSize), weight: theme.displayWeight, color: theme.palette.accent, lineHeight: 1, role: 'metric', opacity: 0.22, anim: false });
  const { heading, body } = splitHeading(point);
  let y = pad + numSize * 0.55;
  const hf = fitText(heading || point, { font: theme.display, weight: theme.displayWeight, width: innerW, maxHeight: unit * 0.34, maxSize: Math.round(unit * 0.085), minSize: 24, lineHeight: 1.08 });
  b.text({ name: 'Tip Heading', x: pad, y, w: innerW, h: hf.height, content: hf.text, font: theme.display, size: hf.size, weight: theme.displayWeight, color: theme.ink, lineHeight: 1.08, role: 'title', anim: true });
  y += hf.height + unit * 0.03;
  if (heading && body) {
    const bf = fitText(body, { font: theme.body, weight: 400, width: innerW, maxHeight: H - y - pad * 2.5, maxSize: Math.round(unit * 0.036), minSize: 14, lineHeight: 1.45 });
    b.text({ name: 'Tip Body', x: pad, y, w: innerW, h: bf.height, content: bf.text, font: theme.body, size: bf.size, color: theme.muted, lineHeight: 1.45, role: 'body', anim: true });
  }
  const deco = pick(rng, DOMAIN_CUTOUTS[brief.domain]);
  const ds = Math.round(unit * 0.22);
  b.cutout('Page Illustration', deco, W - pad - ds, H - pad - ds - unit * 0.06, ds, ds, cutoutColors(theme), '', { rotation: 6 });
  b.text({ name: 'Swipe Hint', x: pad, y: H - pad - unit * 0.05, w: innerW * 0.6, h: unit * 0.05, content: pageIndex < pageCount - 1 ? 'Swipe for more  →' : 'Save this post  ✦', font: theme.body, size: Math.round(clamp(unit * 0.024, 13, 24)), weight: 700, color: theme.accentText, role: 'caption', anim: false });
  return background;
}

function composeCarouselEnd(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng } = ctx;
  const unit = Math.min(W, H);
  const pad = Math.round(unit * 0.09);
  const background = blockBackground(theme);
  addAmbientBlobs({ b, theme, W, H, rng }, true);
  const w = W - pad * 2;
  const hf = fitText(brief.intent === 'tips' ? 'Found this helpful?' : brief.callToAction, { font: theme.display, weight: theme.displayWeight, width: w, maxHeight: unit * 0.3, maxSize: Math.round(unit * 0.1), minSize: 26, lineHeight: 1.05 });
  const y0 = H * 0.3;
  b.text({ name: 'End Headline', x: pad, y: y0, w, h: hf.height, content: hf.text, font: theme.display, size: hf.size, weight: theme.displayWeight, color: theme.blockInk, align: 'center', lineHeight: 1.05, role: 'title', anim: true });
  const lines = ['Like  ·  Save  ·  Share', footerLine(brief)].filter(Boolean);
  let y = y0 + hf.height + unit * 0.05;
  lines.forEach((l, i) => {
    const size = Math.round(clamp(unit * (i === 0 ? 0.038 : 0.028), 14, 36));
    b.text({ name: `End Line ${i + 1}`, x: pad, y, w, h: size * 1.8, content: truncateWords(l, 70), font: theme.body, size, weight: i === 0 ? 700 : 500, color: i === 0 ? theme.blockAccent : theme.blockMuted, align: 'center', role: 'caption', anim: true });
    y += size * 2;
  });
  const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
  const ds = Math.round(unit * 0.2);
  b.cutout('End Illustration', deco[0], W / 2 - ds / 2, Math.min(H - pad - ds, y + unit * 0.04), ds, ds, cutoutColors(theme, true));
  return background;
}

// =============================================================================
// Certificate, invitation, infographic and banner composers
// =============================================================================

function composeCertificate(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng } = ctx;
  const lower = brief.raw.toLowerCase();
  const kind = ['appreciation', 'participation', 'completion', 'recognition', 'excellence', 'achievement', 'attendance', 'merit', 'commendation'].find((k) => lower.includes(k)) || 'achievement';
  const background: Slide['background'] = { type: 'gradient', color: theme.dark ? theme.bg : '#FFFFFF', gradient: theme.dark ? `radial-gradient(circle at 50% 40%, ${mixColors(theme.bg, theme.palette.accent, 0.12)} 0%, ${theme.bg} 70%)` : `radial-gradient(circle at 50% 40%, #FFFFFF 0%, ${mixColors('#FFFFFF', theme.palette.accent, 0.06)} 100%)` };
  const bgColor = background.color;
  const ink = readableOn(bgColor, [theme.ink], 7);
  const muted = readableOn(bgColor, [theme.muted, ink]);
  const gold = readableOn(bgColor, [theme.palette.accent, theme.accent], 3);
  // Frames
  b.shape({ name: 'Outer Border', kind: 'rect', x: 24, y: 24, w: W - 48, h: H - 48, fill: 'transparent', stroke: gold, strokeWidth: 10 });
  b.shape({ name: 'Inner Border', kind: 'rect', x: 46, y: 46, w: W - 92, h: H - 92, fill: 'transparent', stroke: gold, strokeWidth: 2 });
  b.cutout('Corner Ornament TL', 'border-corner-brackets', 56, 56, W - 112, H - 112, { primary: gold, secondary: theme.palette.accent2, accent: gold, outline: gold }, '', { anim: false, opacity: 0.85 });
  // Header ornament
  b.cutout('Crest', pick(rng, ['vint-flourish-crest', 'vint-fleur-de-lis', 'chrome-crown']), W / 2 - 60, 74, 120, 80, { primary: gold, secondary: theme.palette.accent2, accent: '#FFFFFF', outline: mixColors(gold, '#000000', 0.4) });
  b.text({ name: 'Certificate Title', x: 140, y: 152, w: W - 280, h: 84, content: 'CERTIFICATE', font: theme.style === 'elegant' || theme.style === 'corporate' ? 'Playfair Display' : theme.display, size: 56, weight: 700, color: ink, align: 'center', letterSpacing: 0.18, role: 'title', anim: true });
  b.text({ name: 'Certificate Type', x: 140, y: 240, w: W - 280, h: 42, content: `OF ${kind.toUpperCase()}`, font: theme.body, size: 22, weight: 600, color: gold, align: 'center', letterSpacing: 0.3, role: 'subtitle', anim: true });
  b.text({ name: 'Presented To', x: 140, y: 292, w: W - 280, h: 32, content: 'This certificate is proudly presented to', font: theme.body, size: 18, italic: true, color: muted, align: 'center', role: 'caption', anim: true });
  const name = brief.recipient || 'Recipient Name';
  const nf = fitText(name, { font: 'Pacifico', weight: 400, width: W - 320, maxHeight: 110, maxSize: 64, minSize: 32, lineHeight: 1.3 });
  b.text({ name: 'Recipient Name', x: 160, y: 330, w: W - 320, h: nf.height, content: nf.text, font: 'Pacifico', size: nf.size, color: ink, align: 'center', lineHeight: 1.3, role: 'title', anim: true });
  const lineY = 330 + nf.height + 4;
  b.shape({ name: 'Name Line', kind: 'rect', x: W / 2 - 280, y: lineY, w: 560, h: 2, fill: gold });
  const reason = (brief.raw.match(/\bfor\s+(?!the\s+(?:certificate|award))(.{8,160}?)(?:[.\n]|$)/i)?.[1] || brief.subtitle || `in recognition of outstanding ${kind === 'participation' ? 'participation' : 'dedication and excellence'}`).replace(/^(?:his|her|their)\s+/i, (m) => m);
  const rf = fitText(capitalizeFirst(reason.startsWith('in ') || reason.startsWith('for ') ? reason : `for ${reason}`), { font: theme.body, weight: 400, width: W - 360, maxHeight: 76, maxSize: 19, minSize: 14, lineHeight: 1.45 });
  b.text({ name: 'Reason', x: 180, y: lineY + 20, w: W - 360, h: rf.height, content: rf.text, font: theme.body, size: rf.size, color: muted, align: 'center', lineHeight: 1.45, role: 'body', anim: true });
  // Signatures
  const sigY = H - 150;
  const sigW = 240;
  [
    { x: 150, label: brief.organizer ? truncateWords(brief.organizer, 30) : 'Signature over Printed Name', sub: 'Organizer' },
    { x: W - 150 - sigW, label: brief.date || 'Date', sub: 'Date Given' },
  ].forEach((s, i) => {
    b.shape({ name: `Signature Line ${i + 1}`, kind: 'rect', x: s.x, y: sigY, w: sigW, h: 2, fill: ink, opacity: 0.8 });
    b.text({ name: `Signature Name ${i + 1}`, x: s.x, y: sigY + 8, w: sigW, h: 28, content: s.label, font: theme.body, size: 15, weight: 700, color: ink, align: 'center', role: 'caption', anim: false });
    b.text({ name: `Signature Role ${i + 1}`, x: s.x, y: sigY + 36, w: sigW, h: 24, content: s.sub, font: theme.body, size: 13, color: muted, align: 'center', role: 'caption', anim: false });
  });
  // Seal
  b.cutout('Award Seal', pick(rng, ['prize-ribbon', 'edu-medal', 'sport-medal-gold']), W / 2 - 62, H - 196, 124, 140, { primary: gold, secondary: theme.palette.accent2, accent: '#FFFFFF', outline: mixColors(gold, '#000000', 0.45) });
  return background;
}

function composeInvitation(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng } = ctx;
  const background = gradientBackground(theme, 180);
  const pad = 64;
  const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
  const cc = cutoutColors(theme);
  b.shape({ name: 'Card Frame', kind: 'rounded-rect', x: 28, y: 28, w: W - 56, h: H - 56, fill: 'transparent', stroke: theme.accent, strokeWidth: 2, radius: theme.radius + 8 });
  b.cutout('Top Left Florals', deco[0], 20, 20, 170, 170, cc, '', { rotation: -12 });
  b.cutout('Bottom Right Florals', deco[1] || deco[0], W - 190, H - 190, 170, 170, cc, '', { rotation: 168 });
  let y = 170;
  b.text({ name: 'Invite Line', x: pad, y, w: W - pad * 2, h: 36, content: brief.domain === 'wedding' ? 'Together with their families' : 'You are cordially invited to', font: theme.body, size: 19, italic: true, color: theme.muted, align: 'center', role: 'caption', anim: true });
  y += 52;
  const tf = fitText(brief.title, { font: theme.style === 'playful' ? theme.display : 'Playfair Display', weight: 700, width: W - pad * 2 - 40, maxHeight: 250, maxSize: 72, minSize: 32, lineHeight: 1.08 });
  b.text({ name: 'Event Title', x: pad + 20, y, w: W - pad * 2 - 40, h: tf.height, content: tf.text, font: theme.style === 'playful' ? theme.display : 'Playfair Display', size: tf.size, weight: 700, color: theme.ink, align: 'center', lineHeight: 1.08, role: 'title', anim: true });
  y += tf.height + 16;
  b.cutout('Divider', 'vint-flourish-divider-1', W / 2 - 150, y, 300, 50, { primary: theme.palette.accent, secondary: theme.palette.accent2, accent: theme.palette.accent3, outline: theme.accent });
  y += 70;
  const rows = detailRows(brief);
  const lines = rows.length ? rows.map((r) => r.text) : [brief.subtitle || 'Date · Time · Venue'];
  lines.slice(0, 4).forEach((l, i) => {
    const size = i === 0 ? 26 : 20;
    const f = fitText(l, { font: theme.body, weight: i === 0 ? 700 : 500, width: W - pad * 2, maxHeight: size * 2.8, maxSize: size, minSize: 14, lineHeight: 1.3 });
    b.text({ name: `Detail ${i + 1}`, x: pad, y, w: W - pad * 2, h: f.height, content: i === 0 ? f.text.toUpperCase() : f.text, font: theme.body, size: f.size, weight: i === 0 ? 700 : 500, color: i === 0 ? theme.accent : theme.ink, align: 'center', lineHeight: 1.3, letterSpacing: i === 0 ? 0.08 : 0, role: 'body', anim: true });
    y += f.height + 6;
  });
  const rsvp = brief.contact ? `RSVP · ${brief.contact}` : brief.callToAction;
  b.text({ name: 'RSVP', x: (W - 380) / 2, y: H - 150, w: 380, h: 50, content: rsvp, font: theme.body, size: 17, weight: 700, color: readableOn(theme.palette.accent, ['#FFFFFF', '#111111']), bg: theme.palette.accent, radius: 999, padding: 13, align: 'center', role: 'caption', anim: true });
  return background;
}

function composeInfographic(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng } = ctx;
  const background = plainBackground(theme, rng, true);
  const pad = 56;
  const innerW = W - pad * 2;
  // Header
  const headerH = 420;
  b.shape({ name: 'Header Band', kind: 'rect', x: 0, y: 0, w: W, h: headerH, fill: theme.block, gradient: `linear-gradient(160deg, ${theme.block} 0%, ${mixColors(theme.block, '#000000', 0.2)} 100%)` });
  b.text({ name: 'Kicker', x: pad, y: 64, w: 360, h: 40, content: kickerFor(brief) === 'DID YOU KNOW?' ? 'INFOGRAPHIC' : kickerFor(brief), font: theme.body, size: 15, weight: 800, color: theme.blockAccent, letterSpacing: 0.16, role: 'kicker', anim: true });
  const tf = fitText(brief.title, { font: theme.display, weight: theme.displayWeight, width: innerW - 170, maxHeight: 220, maxSize: 64, minSize: 30, lineHeight: 1.05 });
  b.text({ name: 'Title', x: pad, y: 112, w: innerW - 170, h: tf.height, content: tf.text, font: theme.display, size: tf.size, weight: theme.displayWeight, color: theme.blockInk, lineHeight: 1.05, role: 'title', anim: true });
  if (brief.subtitle) {
    const sf = fitText(brief.subtitle, { font: theme.body, weight: 400, width: innerW - 170, maxHeight: headerH - 112 - tf.height - 40, maxSize: 20, minSize: 14, lineHeight: 1.4 });
    b.text({ name: 'Subtitle', x: pad, y: 124 + tf.height, w: innerW - 170, h: sf.height, content: sf.text, font: theme.body, size: sf.size, color: theme.blockMuted, lineHeight: 1.4, role: 'subtitle', anim: true });
  }
  b.cutout('Header Illustration', pick(rng, DOMAIN_CUTOUTS[brief.domain]), W - pad - 150, 90, 150, 150, cutoutColors(theme, true));
  // Sections
  const pts = brief.points.length >= 2 ? brief.points.slice(0, 6) : [`What is ${brief.topic}?`, 'Why it matters', 'Key facts to remember', 'What you can do'];
  let y = headerH + 56;
  const statsH = brief.stats.length >= 2 ? 250 : 0;
  const footerH = 110;
  const each = (H - y - statsH - footerH - 40) / pts.length;
  const icons = shuffle(rng, DOMAIN_ICONS[brief.domain]);
  pts.forEach((p, i) => {
    const color = [theme.palette.accent, theme.palette.accent2, theme.palette.accent3][i % 3];
    const fill = mixColors(theme.bg, color, theme.dark ? 0.18 : 0.1);
    const cardH = each - 24;
    b.shape({ name: `Section Card ${i + 1}`, kind: 'rounded-rect', x: pad, y, w: innerW, h: cardH, fill, radius: theme.radius });
    const circle = Math.min(84, cardH - 40);
    b.shape({ name: `Section Number Disc ${i + 1}`, kind: 'ellipse', x: pad + 24, y: y + (cardH - circle) / 2, w: circle, h: circle, fill: color });
    b.text({ name: `Section Number ${i + 1}`, x: pad + 24, y: y + cardH / 2 - circle * 0.3, w: circle, h: circle * 0.6, content: String(i + 1).padStart(2, '0'), font: theme.display, size: Math.round(circle * 0.36), weight: 700, color: readableOn(color, ['#FFFFFF', '#111111']), align: 'center', lineHeight: 1.2, role: 'metric', padding: 0, anim: false });
    const tx = pad + 24 + circle + 24;
    const tw = innerW - (tx - pad) - 80;
    const { heading, body } = splitHeading(p);
    const ink = readableOn(fill, [theme.ink]);
    const f = fitText(heading ? `${heading}\n${body}` : p, { font: theme.body, weight: 600, width: tw, maxHeight: cardH - 24, maxSize: 24, minSize: 14, lineHeight: 1.35 });
    b.text({ name: `Section Text ${i + 1}`, x: tx, y: y + (cardH - f.height) / 2, w: tw, h: f.height, content: f.text, font: theme.body, size: f.size, weight: 600, color: ink, lineHeight: 1.35, role: 'body', anim: true });
    b.icon(`Section Icon ${i + 1}`, iconForText(p, icons[i % icons.length]), pad + innerW - 64, y + cardH / 2 - 22, 44, readableOn(fill, [color, ink], 3));
    y += each;
  });
  if (statsH) {
    y += 16;
    const stats = brief.stats.slice(0, 3);
    const gap = 20;
    const sw = (innerW - gap * (stats.length - 1)) / stats.length;
    stats.forEach((s, i) => {
      const x = pad + i * (sw + gap);
      b.shape({ name: `Stat Card ${i + 1}`, kind: 'rounded-rect', x, y, w: sw, h: statsH - 40, fill: theme.surface, stroke: theme.border, strokeWidth: 1, radius: theme.radius });
      const vf = fitText(s.value, { font: theme.display, weight: theme.displayWeight, width: sw - 32, maxHeight: 90, maxSize: 64, minSize: 28, lineHeight: 1 });
      b.text({ name: `Stat Value ${i + 1}`, x: x + 16, y: y + 24, w: sw - 32, h: vf.height, content: vf.text, font: theme.display, size: vf.size, weight: theme.displayWeight, color: readableOn(theme.surface, [theme.palette.accent, theme.accent], 3), align: 'center', lineHeight: 1, role: 'metric', anim: true });
      const lf = fitText(s.label, { font: theme.body, weight: 500, width: sw - 32, maxHeight: statsH - 80 - vf.height - 24, maxSize: 17, minSize: 13, lineHeight: 1.3 });
      b.text({ name: `Stat Label ${i + 1}`, x: x + 16, y: y + 32 + vf.height, w: sw - 32, h: lf.height, content: lf.text, font: theme.body, size: lf.size, weight: 500, color: readableOn(theme.surface, [theme.muted, theme.ink]), align: 'center', lineHeight: 1.3, role: 'body', anim: true });
    });
    y += statsH;
  }
  // Footer
  b.shape({ name: 'Footer Band', kind: 'rect', x: 0, y: H - footerH, w: W, h: footerH, fill: theme.block });
  b.text({ name: 'Footer', x: pad, y: H - footerH + 34, w: innerW, h: 40, content: truncateWords(footerLine(brief) || brief.callToAction, 80), font: theme.body, size: 18, weight: 700, color: theme.blockInk, align: 'center', role: 'caption', anim: false });
  return background;
}

function composeBanner(ctx: PageCtx): Slide['background'] {
  const { b, theme, brief, W, H, rng, images } = ctx;
  const background = gradientBackground(theme, 120);
  addAmbientBlobs({ b, theme, W, H, rng });
  const pad = 56;
  const textW = Math.round(W * 0.56);
  b.text({ name: 'Kicker', x: pad, y: 56, w: 340, h: 40, content: kickerFor(brief), font: theme.body, size: 15, weight: 800, color: readableOn(theme.accentSoft, [theme.accent, theme.ink]), bg: theme.accentSoft, radius: 999, padding: 10, align: 'center', letterSpacing: 0.14, role: 'kicker', anim: true });
  const tf = fitText(brief.title, { font: theme.display, weight: theme.displayWeight, width: textW, maxHeight: 190, maxSize: 80, minSize: 34, lineHeight: 1.04 });
  b.text({ name: 'Headline', x: pad, y: 112, w: textW, h: tf.height, content: tf.text, font: theme.display, size: tf.size, weight: theme.displayWeight, color: theme.ink, lineHeight: 1.04, role: 'title', anim: true });
  const sub = brief.subtitle || detailRows(brief).map((r) => r.text).join('  ·  ');
  let y = 112 + tf.height + 14;
  if (sub) {
    const sf = fitText(sub, { font: theme.body, weight: 500, width: textW, maxHeight: Math.max(30, H - y - 120), maxSize: 22, minSize: 14, lineHeight: 1.35 });
    b.text({ name: 'Subheadline', x: pad, y, w: textW, h: sf.height, content: sf.text, font: theme.body, size: sf.size, weight: 500, color: theme.muted, lineHeight: 1.35, role: 'subtitle', anim: true });
  }
  const cta = brief.callToAction.toUpperCase();
  b.text({ name: 'Call to Action', x: pad, y: H - 56 - 54, w: Math.min(380, cta.length * 14 + 80), h: 54, content: cta, font: theme.body, size: 18, weight: 800, color: readableOn(theme.palette.accent, ['#FFFFFF', '#111111']), bg: theme.palette.accent, radius: 999, padding: 14, align: 'center', role: 'caption', anim: true });
  const rx = textW + pad + 60;
  const rw = W - rx - pad;
  if (images[0]) {
    b.image('Banner Image', images[0], rx, 48, rw, H - 96, theme.radius * 1.5, brief.title);
  } else {
    const disc = Math.min(rw, H - 80);
    b.shape({ name: 'Visual Disc', kind: 'ellipse', x: rx + (rw - disc) / 2, y: (H - disc) / 2, w: disc, h: disc, fill: theme.palette.accent, gradient: `linear-gradient(135deg, ${theme.palette.accent} 0%, ${theme.palette.accent2} 100%)` });
    const deco = shuffle(rng, DOMAIN_CUTOUTS[brief.domain]);
    b.cutout('Banner Illustration', deco[0], rx + (rw - disc * 0.72) / 2, (H - disc * 0.72) / 2, disc * 0.72, disc * 0.72, { primary: '#FFFFFF', secondary: theme.palette.accent3, accent: mixColors(theme.palette.accent, '#FFFFFF', 0.6), outline: mixColors(theme.palette.accent, '#000000', 0.55) });
    b.cutout('Banner Sticker', deco[1] || 'sparkle-cluster', rx + rw - 110, 30, 110, 110, cutoutColors(theme), '', { rotation: 12 });
  }
  return background;
}

// =============================================================================
// Public entry point
// =============================================================================

export interface SmartDesignRequest {
  prompt: string;
  format?: DesignFormatId;
  style?: DesignStyleId;
  paletteId?: string;
  /** Optional existing design-token preset to use instead of a smart palette. */
  tokens?: DesignTokens;
  pageCount?: number;
  category?: string;
  seed?: number;
  images?: string[];
  id?: string;
  /** Pre-approved outline (from the AI or the manual outline editor). */
  outline?: SlideOutlineItem[];
  sourceTexts?: string[];
}

export interface SmartDesignResult {
  document: PresentationDocument;
  brief: BriefAnalysis;
  theme: SmartTheme;
  format: DesignFormatDef;
  seed: number;
}

export function generateSmartDesign(req: SmartDesignRequest): SmartDesignResult {
  const format = getDesignFormat(req.format);
  const brief = analyzeBrief(req.prompt, req.category);
  const seed = (req.seed ?? hashString(`${req.prompt}|${format.id}|${req.style}|${req.paletteId}`)) >>> 0;
  const rng = createRng(seed);
  const palette = req.tokens ? paletteFromTokens(req.tokens) : selectPalette(brief.domain, rng, req.paletteId);
  // "Auto" style varies between the styles that suit the topic; the topic's
  // signature style keeps the palette's own fonts.
  let style: DesignStyleId = req.style || 'auto';
  if (style === 'auto') {
    const picked = pick(rng, DOMAIN_STYLE_OPTIONS[brief.domain]);
    style = picked === DOMAIN_STYLE[brief.domain] ? 'auto' : picked;
  }
  const theme = buildTheme(palette, style, brief.domain);
  const tokens = themeToTokens(theme);
  const id = req.id || `design-${seed.toString(36)}-${Date.now().toString(36)}`;
  const images = (req.images || []).filter(Boolean);

  if (format.id === 'presentation') {
    const outline =
      req.outline && req.outline.length > 0
        ? req.outline
        : buildSmartOutline(brief, { slideCount: req.pageCount || format.defaultPages, category: req.category, sourceTexts: req.sourceTexts }).outline;
    const document = composeSmartPresentation({
      id,
      title: brief.title,
      description: brief.subtitle || `Presentation about ${brief.topic}`,
      category: req.category || 'Business',
      outline,
      theme,
      brief,
      seed,
      images,
    });
    return { document, brief, theme, format, seed };
  }

  const pageCount = format.multiPage ? clamp(Math.round(req.pageCount || 1), 1, format.maxPages) : 1;
  const W = format.width;
  const H = format.height;
  const slides: Slide[] = [];
  const makePage = (index: number, title: string, compose: (ctx: PageCtx) => Slide['background']) => {
    const b = new ElementBuilder(`p${index + 1}`, false);
    const ctx: PageCtx = { b, theme, brief, W, H, rng, images, format };
    const background = compose(ctx);
    slides.push({
      id: `page-${index + 1}`,
      order: index,
      layoutPattern: `${format.id}-${index === 0 ? 'cover' : 'page'}`,
      title,
      background,
      speakerNotes: '',
      transition: 'fade',
      elements: b.elements,
    });
  };

  if (format.id === 'certificate') {
    makePage(0, brief.title, composeCertificate);
  } else if (format.id === 'invitation') {
    makePage(0, brief.title, composeInvitation);
  } else if (format.id === 'infographic') {
    makePage(0, brief.title, composeInfographic);
  } else if (format.id === 'banner') {
    makePage(0, brief.title, composeBanner);
  } else {
    makePage(0, brief.title, composePosterPage);
    if (pageCount > 1) {
      const pts = brief.points.length
        ? brief.points
        : buildSmartOutline(brief, { slideCount: pageCount + 1, category: req.category }).outline.slice(1).map((o) => (o.keyPoints[0] ? `${o.title}: ${o.keyPoints[0]}` : o.title));
      const middle = pageCount - 1 - (pageCount >= 3 ? 1 : 0);
      for (let i = 0; i < middle; i++) {
        const point = pts[i % Math.max(1, pts.length)] || `Point ${i + 1}`;
        makePage(slides.length, truncateWords(point, 40), (ctx) => composeCarouselPage(ctx, i + 1, pageCount, point));
      }
      if (pageCount >= 3) makePage(slides.length, 'Call to action', composeCarouselEnd);
    }
  }

  const doc: PresentationDocument = {
    id,
    title: brief.title,
    description: brief.subtitle || `${format.shortLabel} — ${brief.topic}`,
    category: format.shortLabel === 'Presentation' ? req.category || 'Business' : format.shortLabel === 'PubMat' ? 'PubMat' : format.shortLabel,
    aspectRatio: format.aspectRatio,
    width: W,
    height: H,
    pageMargin: Math.round(Math.min(W, H) * 0.05),
    themeId: tokens.id,
    tokens,
    slides,
    sourceRefs: [],
    version: 1,
    updatedAt: new Date().toISOString(),
  };
  return { document: autoRepairDocument(doc), brief, theme, format, seed };
}
