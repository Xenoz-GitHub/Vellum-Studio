import type { DesignTokens } from './schema';

export interface ExtraTextPreset {
  name: string;
  previewText?: string;
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  textShadow?: string;
  backgroundColor?: string;
  borderRadius?: number;
  rotation?: number;
  lineHeight?: number;
  letterSpacing?: number;
  fontStyle?: 'normal' | 'italic';
  gradientText?: string;
}

/** Additional curated type lockups available in the editor's Text panel. */
export function getExtraTextPresets(tokens: DesignTokens): ExtraTextPreset[] {
  const accent = tokens.colors.accent;
  const ink = tokens.colors.ink;
  return [
    {
      name: 'Neon Glow',
      previewText: 'NEON NIGHTS',
      content: 'NEON NIGHTS',
      fontFamily: 'Righteous',
      fontSize: 56,
      fontWeight: 400,
      color: '#F0ABFC',
      textShadow: '0 0 6px #F0ABFC, 0 0 18px #D946EF, 0 0 36px #A21CAF',
      letterSpacing: 0.06,
    },
    {
      name: 'Gradient Pop',
      previewText: 'Gradient Pop',
      content: 'Gradient Pop',
      fontFamily: 'Syne',
      fontSize: 60,
      fontWeight: 800,
      color: '#7C3AED',
      gradientText: 'linear-gradient(90deg, #F97316 0%, #EC4899 50%, #7C3AED 100%)',
      lineHeight: 1.05,
    },
    {
      name: 'Retro 3D Shadow',
      previewText: 'RETRO 3D',
      content: 'RETRO 3D',
      fontFamily: 'Titan One',
      fontSize: 58,
      fontWeight: 400,
      color: '#FDE047',
      textShadow: '3px 3px 0 #EF4444, 6px 6px 0 #1E3A8A',
      rotation: -3,
    },
    {
      name: 'Poster Condensed',
      previewText: 'BIG ANNOUNCEMENT',
      content: 'BIG ANNOUNCEMENT',
      fontFamily: 'Bebas Neue',
      fontSize: 84,
      fontWeight: 400,
      color: ink,
      lineHeight: 0.95,
      letterSpacing: 0.02,
    },
    {
      name: 'Handwritten Note',
      previewText: 'a little note…',
      content: 'a little note for you',
      fontFamily: 'Caveat',
      fontSize: 44,
      fontWeight: 700,
      color: accent,
      rotation: -2,
    },
    {
      name: 'Elegant Serif Italic',
      previewText: 'Elegant Italic',
      content: 'With love & gratitude',
      fontFamily: 'Playfair Display',
      fontSize: 46,
      fontWeight: 500,
      color: ink,
      fontStyle: 'italic',
    },
    {
      name: 'Typewriter',
      previewText: 'typewriter_',
      content: 'Breaking news: type here',
      fontFamily: 'Courier Prime',
      fontSize: 28,
      fontWeight: 700,
      color: ink,
    },
    {
      name: 'Spaced Kicker',
      previewText: 'S P A C E D',
      content: 'SECTION TITLE',
      fontFamily: 'Space Grotesk',
      fontSize: 18,
      fontWeight: 700,
      color: accent,
      letterSpacing: 0.35,
    },
    {
      name: 'Highlighter Label',
      previewText: 'Highlight me',
      content: 'Highlight me',
      fontFamily: 'Outfit',
      fontSize: 30,
      fontWeight: 800,
      color: '#111827',
      backgroundColor: '#FDE047',
      borderRadius: 4,
      rotation: -1,
    },
    {
      name: 'Big Number Stat',
      previewText: '98%',
      content: '98%',
      fontFamily: 'Anton',
      fontSize: 120,
      fontWeight: 400,
      color: accent,
      lineHeight: 1,
    },
    {
      name: 'Bubble Playful',
      previewText: 'Fun Times!',
      content: 'Fun Times!',
      fontFamily: 'Fredoka',
      fontSize: 54,
      fontWeight: 700,
      color: '#FFFFFF',
      textShadow: '0 4px 0 #7C3AED, -2px -2px 0 #7C3AED, 2px -2px 0 #7C3AED, -2px 2px 0 #7C3AED, 2px 2px 0 #7C3AED',
    },
    {
      name: 'Script Signature',
      previewText: 'Signature',
      content: 'Juan Dela Cruz',
      fontFamily: 'Pacifico',
      fontSize: 40,
      fontWeight: 400,
      color: ink,
    },
  ];
}
