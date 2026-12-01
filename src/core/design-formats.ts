/**
 * Client-safe metadata for the Smart Generator: output formats, visual styles,
 * and curated palettes. Kept separate from the generator itself so the UI can
 * import it without bundling the whole composition engine.
 */
import type { AspectRatio } from './schema';

export type DesignFormatId =
  | 'presentation'
  | 'pubmat'
  | 'social-post'
  | 'story'
  | 'poster'
  | 'certificate'
  | 'invitation'
  | 'infographic'
  | 'banner';

export interface DesignFormatDef {
  id: DesignFormatId;
  label: string;
  shortLabel: string;
  description: string;
  width: number;
  height: number;
  aspectRatio: AspectRatio;
  /** Whether the user can choose how many pages/slides to generate. */
  multiPage: boolean;
  defaultPages: number;
  maxPages: number;
  examplePrompt: string;
}

export const DESIGN_FORMATS: DesignFormatDef[] = [
  {
    id: 'presentation',
    label: 'Presentation (PPT)',
    shortLabel: 'Presentation',
    description: '16:9 slide deck with agenda, data, timeline and closing slides.',
    width: 1280,
    height: 720,
    aspectRatio: '16:9',
    multiPage: true,
    defaultPages: 8,
    maxPages: 20,
    examplePrompt: 'Quarterly business review for our coffee startup: 40% revenue growth, 3 new branches, plans for 2027',
  },
  {
    id: 'pubmat',
    label: 'PubMat (4:5)',
    shortLabel: 'PubMat',
    description: 'Publication material for Facebook and Instagram feeds.',
    width: 1080,
    height: 1350,
    aspectRatio: 'custom',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: 'Tech Summit 2027 on March 15, 9AM at SMX Convention Center, free admission, register at techsummit.ph',
  },
  {
    id: 'social-post',
    label: 'Social Post / Carousel (1:1)',
    shortLabel: 'Social Post',
    description: 'Square post — set more pages to get a swipeable carousel.',
    width: 960,
    height: 960,
    aspectRatio: '1:1',
    multiPage: true,
    defaultPages: 1,
    maxPages: 10,
    examplePrompt: '5 study tips for finals week: sleep well, use active recall, take breaks, study in groups, stay hydrated',
  },
  {
    id: 'story',
    label: 'Story / Reel Cover (9:16)',
    shortLabel: 'Story',
    description: 'Vertical design for Stories, Reels and TikTok covers.',
    width: 720,
    height: 1280,
    aspectRatio: '9:16',
    multiPage: true,
    defaultPages: 1,
    maxPages: 8,
    examplePrompt: 'Grand opening of Kape Kalye cafe this Saturday 8AM, buy 1 take 1 on all drinks',
  },
  {
    id: 'poster',
    label: 'Poster / Flyer (A4)',
    shortLabel: 'Poster',
    description: 'Printable A4 poster or flyer with event details.',
    width: 794,
    height: 1123,
    aspectRatio: 'a4',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: 'Barangay tree planting activity, Saturday June 8 at 6AM, Riverside Park. Bring water and gloves!',
  },
  {
    id: 'certificate',
    label: 'Certificate',
    shortLabel: 'Certificate',
    description: 'Landscape certificate with seal, recipient and signature lines.',
    width: 1123,
    height: 794,
    aspectRatio: 'custom',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: 'Certificate of Appreciation awarded to Maria Santos for outstanding service as Robotics Club volunteer',
  },
  {
    id: 'invitation',
    label: 'Invitation Card',
    shortLabel: 'Invitation',
    description: 'Elegant 5×7 invitation for birthdays, weddings and events.',
    width: 720,
    height: 1020,
    aspectRatio: 'book',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: "Bea's 18th Birthday debut, December 20 at 6PM, The Garden Pavilion, Tagaytay. RSVP 0917 123 4567",
  },
  {
    id: 'infographic',
    label: 'Infographic',
    shortLabel: 'Infographic',
    description: 'Tall, scrollable infographic with numbered sections.',
    width: 800,
    height: 2000,
    aspectRatio: 'custom',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: 'How to stay safe during typhoon season: prepare a go-bag, monitor PAGASA updates, secure your home, know evacuation routes',
  },
  {
    id: 'banner',
    label: 'Banner / Cover (3:1)',
    shortLabel: 'Banner',
    description: 'Wide web banner or Facebook cover.',
    width: 1500,
    height: 500,
    aspectRatio: 'custom',
    multiPage: false,
    defaultPages: 1,
    maxPages: 1,
    examplePrompt: 'Welcome to Lakbay Travel Co. — island hopping tours across Palawan, book now',
  },
];

export type DesignStyleId = 'auto' | 'bold' | 'elegant' | 'playful' | 'minimal' | 'corporate' | 'retro';

export interface DesignStyleDef {
  id: DesignStyleId;
  label: string;
  description: string;
  displayFont?: string;
  bodyFont?: string;
}

export const DESIGN_STYLES: DesignStyleDef[] = [
  { id: 'auto', label: 'Auto', description: 'Matches the mood of your topic' },
  { id: 'bold', label: 'Bold', description: 'Big type, strong blocks', displayFont: 'Anton', bodyFont: 'Outfit' },
  { id: 'elegant', label: 'Elegant', description: 'Serif, refined, airy', displayFont: 'Playfair Display', bodyFont: 'DM Sans' },
  { id: 'playful', label: 'Playful', description: 'Rounded, colorful, fun', displayFont: 'Fredoka', bodyFont: 'Outfit' },
  { id: 'minimal', label: 'Minimal', description: 'Clean grid, lots of space', displayFont: 'Syne', bodyFont: 'DM Sans' },
  { id: 'corporate', label: 'Corporate', description: 'Professional and clear', displayFont: 'Plus Jakarta Sans', bodyFont: 'Plus Jakarta Sans' },
  { id: 'retro', label: 'Retro Y2K', description: 'Chrome, stickers, nostalgia', displayFont: 'Righteous', bodyFont: 'Space Grotesk' },
];

export interface PaletteDef {
  id: string;
  name: string;
  /** Domains this palette suits, used for automatic matching. */
  domains: string[];
  dark: boolean;
  background: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
  accent3: string;
  displayFont: string;
  bodyFont: string;
}

export const SMART_PALETTES: PaletteDef[] = [
  { id: 'midnight-neon', name: 'Midnight Neon', domains: ['tech', 'gaming', 'music'], dark: true, background: '#0B1020', surface: '#151C36', ink: '#F1F5FF', muted: '#A5B0D0', accent: '#22D3EE', accent2: '#A855F7', accent3: '#F472B6', displayFont: 'Space Grotesk', bodyFont: 'DM Sans' },
  { id: 'electric-indigo', name: 'Electric Indigo', domains: ['tech', 'business', 'general'], dark: false, background: '#F5F7FF', surface: '#FFFFFF', ink: '#0F172A', muted: '#475569', accent: '#4F46E5', accent2: '#0891B2', accent3: '#F59E0B', displayFont: 'Syne', bodyFont: 'Plus Jakarta Sans' },
  { id: 'boardroom-navy', name: 'Boardroom Navy', domains: ['business', 'civic', 'general'], dark: false, background: '#FFFFFF', surface: '#F1F5F9', ink: '#0F1E36', muted: '#4B5A70', accent: '#1D4ED8', accent2: '#0EA5E9', accent3: '#F59E0B', displayFont: 'Bricolage Grotesque', bodyFont: 'DM Sans' },
  { id: 'emerald-ledger', name: 'Emerald Ledger', domains: ['business', 'nature', 'health'], dark: false, background: '#F6FAF7', surface: '#FFFFFF', ink: '#0B2A21', muted: '#46605A', accent: '#047857', accent2: '#0D9488', accent3: '#D97706', displayFont: 'Plus Jakarta Sans', bodyFont: 'DM Sans' },
  { id: 'classroom-sunshine', name: 'Classroom Sunshine', domains: ['education', 'celebration'], dark: false, background: '#FFFBEB', surface: '#FFFFFF', ink: '#1F2937', muted: '#57534E', accent: '#C2410C', accent2: '#2563EB', accent3: '#16A34A', displayFont: 'Fredoka', bodyFont: 'DM Sans' },
  { id: 'scholar-ivory', name: 'Scholar Ivory', domains: ['education', 'research', 'faith', 'general'], dark: false, background: '#FBF8F1', surface: '#FFFFFF', ink: '#1C1917', muted: '#57534E', accent: '#9A3412', accent2: '#1E3A8A', accent3: '#A16207', displayFont: 'Fraunces', bodyFont: 'DM Sans' },
  { id: 'fresh-mint', name: 'Fresh Mint', domains: ['health', 'nature', 'travel'], dark: false, background: '#F0FDF9', surface: '#FFFFFF', ink: '#083344', muted: '#3F6672', accent: '#0F766E', accent2: '#0284C7', accent3: '#EA580C', displayFont: 'Outfit', bodyFont: 'DM Sans' },
  { id: 'cafe-mocha', name: 'Cafe Mocha', domains: ['food', 'fashion'], dark: false, background: '#FFF7ED', surface: '#FFFFFF', ink: '#3B1F0E', muted: '#7C5A46', accent: '#C2410C', accent2: '#A16207', accent3: '#15803D', displayFont: 'Playfair Display', bodyFont: 'DM Sans' },
  { id: 'party-pop', name: 'Party Pop', domains: ['celebration', 'music', 'fashion'], dark: false, background: '#FFF1F7', surface: '#FFFFFF', ink: '#3B0A2A', muted: '#7A4A66', accent: '#DB2777', accent2: '#7C3AED', accent3: '#D97706', displayFont: 'Fredoka', bodyFont: 'Outfit' },
  { id: 'blush-gold', name: 'Blush & Gold', domains: ['celebration', 'wedding', 'fashion'], dark: false, background: '#FDF8F5', surface: '#FFFFFF', ink: '#3A2A2F', muted: '#7B666C', accent: '#A16207', accent2: '#BE185D', accent3: '#9D7BD8', displayFont: 'Playfair Display', bodyFont: 'DM Sans' },
  { id: 'noche-buena', name: 'Noche Buena', domains: ['holiday'], dark: true, background: '#0F3D2E', surface: '#145340', ink: '#FFF8E7', muted: '#D1E7DD', accent: '#F2C14E', accent2: '#EF4444', accent3: '#FFFFFF', displayFont: 'Playfair Display', bodyFont: 'Outfit' },
  { id: 'concert-night', name: 'Concert Night', domains: ['music', 'sports', 'gaming'], dark: true, background: '#0A0A0A', surface: '#1A1A1A', ink: '#FAFAFA', muted: '#A3A3A3', accent: '#FACC15', accent2: '#EF4444', accent3: '#8B5CF6', displayFont: 'Bebas Neue', bodyFont: 'Space Grotesk' },
  { id: 'arena-orange', name: 'Arena Orange', domains: ['sports', 'health'], dark: true, background: '#111827', surface: '#1F2937', ink: '#F9FAFB', muted: '#9CA3AF', accent: '#F97316', accent2: '#EF4444', accent3: '#FDE047', displayFont: 'Anton', bodyFont: 'Outfit' },
  { id: 'forest-earth', name: 'Forest Earth', domains: ['nature', 'travel', 'food'], dark: false, background: '#F3F7EE', surface: '#FFFFFF', ink: '#1A2E1A', muted: '#4D5F47', accent: '#3F7D20', accent2: '#A16207', accent3: '#0284C7', displayFont: 'Bricolage Grotesque', bodyFont: 'DM Sans' },
  { id: 'sanctuary', name: 'Sanctuary', domains: ['faith', 'wedding'], dark: false, background: '#FAF7F2', surface: '#FFFFFF', ink: '#1E1B4B', muted: '#55516E', accent: '#92400E', accent2: '#312E81', accent3: '#B91C1C', displayFont: 'Fraunces', bodyFont: 'DM Sans' },
  { id: 'bayanihan', name: 'Bayanihan', domains: ['civic', 'education', 'general'], dark: false, background: '#FFFFFF', surface: '#EFF6FF', ink: '#0B1F44', muted: '#4A5A78', accent: '#0038A8', accent2: '#CE1126', accent3: '#E0A800', displayFont: 'Archivo Black', bodyFont: 'Plus Jakarta Sans' },
  { id: 'mono-editorial', name: 'Mono Editorial', domains: ['general', 'fashion', 'research'], dark: false, background: '#FFFFFF', surface: '#F4F4F5', ink: '#09090B', muted: '#52525B', accent: '#E11D48', accent2: '#09090B', accent3: '#71717A', displayFont: 'Syne', bodyFont: 'DM Sans' },
  { id: 'retro-arcade', name: 'Retro Arcade', domains: ['gaming', 'music', 'celebration'], dark: false, background: '#FFF5D6', surface: '#FFFFFF', ink: '#1E1B4B', muted: '#5B5486', accent: '#E0157A', accent2: '#0077B6', accent3: '#D97706', displayFont: 'Righteous', bodyFont: 'Outfit' },
  { id: 'island-breeze', name: 'Island Breeze', domains: ['travel', 'food', 'nature'], dark: false, background: '#ECFEFF', surface: '#FFFFFF', ink: '#083344', muted: '#3B6470', accent: '#0E7490', accent2: '#EA580C', accent3: '#CA8A04', displayFont: 'Outfit', bodyFont: 'DM Sans' },
  { id: 'velvet-noir', name: 'Velvet Noir', domains: ['fashion', 'wedding', 'music'], dark: true, background: '#121012', surface: '#1E1A1E', ink: '#F5F0EA', muted: '#B5ADA3', accent: '#E8C4A0', accent2: '#C084FC', accent3: '#FB7185', displayFont: 'Playfair Display', bodyFont: 'DM Sans' },
];

export function getDesignFormat(id: string | undefined): DesignFormatDef {
  return DESIGN_FORMATS.find((f) => f.id === id) || DESIGN_FORMATS[0];
}
