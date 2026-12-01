import type { CutoutItemDef } from './svg-cutout-renderer';

/**
 * Essentials element pack — 71 customizable vector elements in 8 categories:
 * Infographics, Callouts & Labels, Abstract & Blobs, Social & UI,
 * Philippine Pride, Food & Drinks, Sports & Games, Events & Music.
 *
 * Every element is recolorable (primary / secondary / accent / outline) and
 * many accept a text label, exactly like the rest of the cutout catalog.
 */

function esc(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

type Cat = CutoutItemDef['category'];

function def(
  kind: string,
  name: string,
  category: Cat,
  keywords: string[],
  w: number,
  h: number,
  colors: [string, string, string, string],
  label = ''
): CutoutItemDef {
  return {
    kind,
    name,
    category,
    keywords,
    defaultWidth: w,
    defaultHeight: h,
    defaultProps: {
      stickerKind: kind,
      label,
      primaryColor: colors[0],
      secondaryColor: colors[1],
      accentColor: colors[2],
      outlineColor: colors[3],
    },
  };
}

export const ESSENTIALS_CATALOG: CutoutItemDef[] = [
  // ==================== INFOGRAPHICS ====================
  def('info-steps-3', 'Numbered Steps (3)', 'Infographics', ['steps', 'process', 'numbered', 'flow', 'infographic', '1 2 3'], 560, 150, ['#4F46E5', '#06B6D4', '#F59E0B', '#0F172A']),
  def('info-chevron-row', 'Chevron Process Row', 'Infographics', ['chevron', 'process', 'arrow', 'steps', 'workflow', 'infographic'], 600, 130, ['#2563EB', '#7C3AED', '#DB2777', '#FFFFFF']),
  def('info-funnel', 'Sales Funnel', 'Infographics', ['funnel', 'sales', 'marketing', 'conversion', 'stages', 'infographic'], 360, 330, ['#0EA5E9', '#6366F1', '#A855F7', '#FFFFFF'], 'AWARENESS'),
  def('info-pyramid', 'Layered Pyramid', 'Infographics', ['pyramid', 'hierarchy', 'levels', 'priority', 'maslow', 'infographic'], 360, 310, ['#F97316', '#F59E0B', '#EAB308', '#FFFFFF']),
  def('info-venn-2', 'Venn Diagram', 'Infographics', ['venn', 'overlap', 'compare', 'diagram', 'intersection'], 380, 250, ['#3B82F6', '#EC4899', '#FFFFFF', '#0F172A']),
  def('info-cycle-4', 'Cycle Diagram', 'Infographics', ['cycle', 'loop', 'circular', 'process', 'lifecycle', 'pdca'], 300, 300, ['#10B981', '#3B82F6', '#F59E0B', '#EF4444'], 'CYCLE'),
  def('info-progress-ring', 'Progress Ring', 'Infographics', ['progress', 'percent', 'ring', 'donut', 'gauge', 'kpi', 'stat'], 220, 220, ['#22C55E', '#E2E8F0', '#0F172A', '#0F172A'], '75%'),
  def('info-swot', 'SWOT Grid', 'Infographics', ['swot', 'analysis', 'strengths', 'weaknesses', 'opportunities', 'threats', 'business'], 360, 360, ['#22C55E', '#EF4444', '#3B82F6', '#F59E0B']),
  def('info-target-goal', 'Target & Arrow', 'Infographics', ['target', 'goal', 'bullseye', 'aim', 'objective', 'strategy'], 240, 240, ['#EF4444', '#FFFFFF', '#F59E0B', '#0F172A']),
  def('info-mind-map', 'Mind Map', 'Infographics', ['mind map', 'brainstorm', 'ideas', 'nodes', 'diagram', 'concept'], 500, 320, ['#8B5CF6', '#06B6D4', '#F59E0B', '#0F172A'], 'IDEA'),

  // ==================== CALLOUTS & LABELS ====================
  def('callout-sale-burst', 'Sale Starburst', 'Callouts & Labels', ['sale', 'burst', 'discount', 'promo', 'off', 'deal', 'badge'], 240, 240, ['#EF4444', '#FDE047', '#FFFFFF', '#7F1D1D'], '50% OFF'),
  def('callout-price-tag', 'Price Tag', 'Callouts & Labels', ['price', 'tag', 'cost', 'peso', 'sale', 'label', 'shop'], 280, 150, ['#F59E0B', '#FFFFFF', '#0F172A', '#92400E'], '₱99'),
  def('callout-new-badge', 'NEW Seal', 'Callouts & Labels', ['new', 'badge', 'seal', 'launch', 'fresh', 'label'], 190, 190, ['#06B6D4', '#FFFFFF', '#FFFFFF', '#0E7490'], 'NEW'),
  def('callout-sticky-note', 'Sticky Note', 'Callouts & Labels', ['sticky', 'note', 'memo', 'post-it', 'reminder', 'paper'], 230, 230, ['#FDE68A', '#FCD34D', '#1F2937', '#B45309'], 'Note to self!'),
  def('callout-hand-arrow', 'Hand-drawn Arrow', 'Callouts & Labels', ['arrow', 'hand drawn', 'pointer', 'curve', 'sketch', 'look'], 250, 150, ['#0F172A', '#EF4444', '#FFFFFF', '#0F172A']),
  def('callout-circle-scribble', 'Circle Scribble', 'Callouts & Labels', ['circle', 'scribble', 'highlight', 'marker', 'emphasis', 'sketch'], 320, 170, ['#EF4444', '#F87171', '#FFFFFF', '#EF4444']),
  def('callout-underline-swoosh', 'Brush Underline', 'Callouts & Labels', ['underline', 'brush', 'swoosh', 'highlight', 'stroke', 'marker'], 380, 54, ['#F59E0B', '#FDE047', '#FFFFFF', '#F59E0B']),
  def('callout-quote-marks', 'Quote Marks', 'Callouts & Labels', ['quote', 'quotation', 'testimonial', 'marks', 'saying'], 210, 150, ['#6366F1', '#A5B4FC', '#FFFFFF', '#312E81']),
  def('callout-limited-stamp', 'Rubber Stamp', 'Callouts & Labels', ['stamp', 'limited', 'approved', 'seal', 'rubber', 'official'], 230, 230, ['#DC2626', '#FCA5A5', '#FFFFFF', '#DC2626'], 'LIMITED'),
  def('callout-coupon', 'Coupon Cutout', 'Callouts & Labels', ['coupon', 'voucher', 'discount', 'save', 'promo', 'ticket'], 340, 170, ['#10B981', '#ECFDF5', '#064E3B', '#064E3B'], 'SAVE 20%'),

  // ==================== ABSTRACT & BLOBS ====================
  def('blob-organic-1', 'Organic Blob', 'Abstract & Blobs', ['blob', 'organic', 'shape', 'abstract', 'fluid', 'background'], 300, 300, ['#A78BFA', '#F0ABFC', '#FFFFFF', '#7C3AED']),
  def('blob-organic-2', 'Gradient Blob', 'Abstract & Blobs', ['blob', 'gradient', 'shape', 'abstract', 'liquid', 'modern'], 320, 280, ['#22D3EE', '#818CF8', '#FFFFFF', '#4F46E5']),
  def('blob-duo', 'Blob Duo', 'Abstract & Blobs', ['blob', 'duo', 'pair', 'abstract', 'overlap', 'shapes'], 340, 300, ['#FB7185', '#FDBA74', '#FFFFFF', '#E11D48']),
  def('wave-divider', 'Wave Divider', 'Abstract & Blobs', ['wave', 'divider', 'section', 'footer', 'header', 'curve', 'background'], 1000, 140, ['#3B82F6', '#93C5FD', '#FFFFFF', '#1D4ED8']),
  def('gradient-orb', 'Gradient Orb', 'Abstract & Blobs', ['orb', 'sphere', 'gradient', 'glow', 'ball', '3d', 'abstract'], 260, 260, ['#F472B6', '#8B5CF6', '#FFFFFF', '#4C1D95']),
  def('dot-grid', 'Dot Grid', 'Abstract & Blobs', ['dots', 'grid', 'pattern', 'texture', 'halftone', 'decor'], 260, 200, ['#0F172A', '#94A3B8', '#FFFFFF', '#0F172A']),
  def('squiggle-line', 'Squiggle', 'Abstract & Blobs', ['squiggle', 'wavy', 'line', 'memphis', 'decor', 'fun'], 280, 80, ['#F59E0B', '#FDE047', '#FFFFFF', '#F59E0B']),
  def('half-circle-stack', 'Bauhaus Halves', 'Abstract & Blobs', ['bauhaus', 'half circle', 'geometric', 'modern', 'retro', 'shapes'], 260, 260, ['#EF4444', '#F59E0B', '#1D4ED8', '#0F172A']),
  def('arch-window', 'Arch Window', 'Abstract & Blobs', ['arch', 'window', 'boho', 'aesthetic', 'frame', 'minimal'], 220, 300, ['#E8B4A0', '#F5D0C5', '#FFFFFF', '#9A5B4A']),
  def('concentric-rings', 'Concentric Rings', 'Abstract & Blobs', ['rings', 'circles', 'concentric', 'ripple', 'target', 'decor'], 260, 260, ['#6366F1', '#A5B4FC', '#FFFFFF', '#6366F1']),
  def('memphis-shapes', 'Memphis Confetti Set', 'Abstract & Blobs', ['memphis', '80s', '90s', 'shapes', 'confetti', 'triangle', 'zigzag'], 320, 240, ['#EC4899', '#22D3EE', '#FDE047', '#0F172A']),

  // ==================== SOCIAL & UI ====================
  def('ui-like-notif', 'Like Notification', 'Social & UI', ['like', 'heart', 'notification', 'social', 'instagram', 'count', 'reacts'], 230, 90, ['#EF4444', '#FFFFFF', '#FFFFFF', '#991B1B'], '1.2K'),
  def('ui-follow-button', 'Follow Button', 'Social & UI', ['follow', 'button', 'subscribe', 'social', 'cta', 'plus'], 240, 80, ['#2563EB', '#FFFFFF', '#FFFFFF', '#1E3A8A'], 'Follow'),
  def('ui-play-button', 'Play Button', 'Social & UI', ['play', 'video', 'youtube', 'reel', 'button', 'media'], 180, 180, ['#EF4444', '#FFFFFF', '#FFFFFF', '#7F1D1D']),
  def('ui-chat-bubbles', 'Chat Bubbles', 'Social & UI', ['chat', 'message', 'bubbles', 'conversation', 'messenger', 'typing'], 280, 210, ['#3B82F6', '#E2E8F0', '#FFFFFF', '#1E293B']),
  def('ui-search-bar', 'Search Bar', 'Social & UI', ['search', 'bar', 'google', 'find', 'input', 'ui'], 420, 80, ['#FFFFFF', '#94A3B8', '#0F172A', '#CBD5E1'], 'Search…'),
  def('ui-story-ring', 'Story Avatar Ring', 'Social & UI', ['story', 'avatar', 'ring', 'profile', 'instagram', 'gradient'], 200, 200, ['#F59E0B', '#EC4899', '#8B5CF6', '#FFFFFF']),
  def('ui-swipe-arrow', 'Swipe Indicator', 'Social & UI', ['swipe', 'carousel', 'next', 'arrow', 'slide', 'more'], 260, 80, ['#0F172A', '#FFFFFF', '#FFFFFF', '#0F172A'], 'Swipe'),
  def('ui-rating-stars', 'Star Rating', 'Social & UI', ['rating', 'stars', 'review', 'feedback', '5 star', 'testimonial'], 320, 70, ['#FBBF24', '#E5E7EB', '#FFFFFF', '#B45309']),
  def('ui-browser-window', 'Browser Window', 'Social & UI', ['browser', 'window', 'website', 'web', 'mockup', 'screen'], 420, 280, ['#FFFFFF', '#E2E8F0', '#6366F1', '#94A3B8']),
  def('ui-phone-mockup', 'Phone Mockup', 'Social & UI', ['phone', 'mobile', 'smartphone', 'app', 'mockup', 'device'], 180, 340, ['#0F172A', '#6366F1', '#22D3EE', '#0F172A']),

  // ==================== PHILIPPINE PRIDE ====================
  def('ph-parol', 'Parol Star Lantern', 'Philippine Pride', ['parol', 'christmas', 'lantern', 'star', 'pasko', 'filipino', 'philippines'], 230, 300, ['#EF4444', '#FDE047', '#3B82F6', '#7F1D1D']),
  def('ph-sun-rays', 'Philippine Sun', 'Philippine Pride', ['sun', 'philippines', 'flag', 'rays', 'araw', 'independence', 'filipino'], 260, 260, ['#FCD116', '#FDE68A', '#FFFFFF', '#B7950B']),
  def('ph-flag-ribbon', 'PH Flag Ribbon', 'Philippine Pride', ['flag', 'philippines', 'ribbon', 'independence', 'national', 'kalayaan'], 340, 200, ['#0038A8', '#CE1126', '#FCD116', '#FFFFFF']),
  def('ph-jeepney', 'Jeepney', 'Philippine Pride', ['jeepney', 'jeep', 'transport', 'commute', 'filipino', 'philippines', 'travel'], 340, 200, ['#E11D48', '#FACC15', '#38BDF8', '#1E293B']),
  def('ph-sampaguita', 'Sampaguita', 'Philippine Pride', ['sampaguita', 'jasmine', 'flower', 'national flower', 'filipino', 'garland'], 240, 220, ['#FFFFFF', '#FEF3C7', '#16A34A', '#64748B']),
  def('ph-bahay-kubo', 'Bahay Kubo', 'Philippine Pride', ['bahay kubo', 'nipa hut', 'house', 'province', 'filipino', 'heritage'], 300, 260, ['#A16207', '#D6A55C', '#78350F', '#422006']),
  def('ph-salakot', 'Salakot Hat', 'Philippine Pride', ['salakot', 'hat', 'farmer', 'filipino', 'heritage', 'harvest'], 280, 140, ['#CA8A04', '#FDE68A', '#78350F', '#713F12']),
  def('ph-banig-tile', 'Banig Weave Pattern', 'Philippine Pride', ['banig', 'weave', 'mat', 'pattern', 'textile', 'filipino', 'native'], 260, 260, ['#DB2777', '#F59E0B', '#0EA5E9', '#14532D']),
  def('ph-mango', 'Philippine Mango', 'Philippine Pride', ['mango', 'fruit', 'manga', 'carabao mango', 'tropical', 'filipino', 'food'], 220, 220, ['#FACC15', '#F97316', '#16A34A', '#92400E']),
  def('ph-coconut-tree', 'Coconut Tree', 'Philippine Pride', ['coconut', 'palm', 'tree', 'beach', 'island', 'tropical', 'niyog'], 240, 320, ['#16A34A', '#86EFAC', '#92400E', '#14532D']),

  // ==================== FOOD & DRINKS ====================
  def('food-coffee-cup', 'Takeaway Coffee', 'Food & Drinks', ['coffee', 'cup', 'kape', 'cafe', 'latte', 'drink', 'takeaway'], 180, 260, ['#92400E', '#FFFFFF', '#D6A55C', '#3B1F0E'], 'KAPE'),
  def('food-milk-tea', 'Milk Tea', 'Food & Drinks', ['milk tea', 'boba', 'bubble tea', 'pearls', 'drink', 'cafe'], 170, 280, ['#D6A55C', '#F5E6D3', '#3B1F0E', '#3B1F0E']),
  def('food-burger', 'Burger', 'Food & Drinks', ['burger', 'hamburger', 'fast food', 'snack', 'food', 'meal'], 260, 220, ['#D97706', '#16A34A', '#EF4444', '#78350F']),
  def('food-pizza-slice', 'Pizza Slice', 'Food & Drinks', ['pizza', 'slice', 'cheese', 'food', 'snack', 'party'], 230, 240, ['#FBBF24', '#EF4444', '#D97706', '#7C2D12']),
  def('food-donut', 'Sprinkle Donut', 'Food & Drinks', ['donut', 'doughnut', 'sweet', 'dessert', 'bakery', 'sprinkles'], 220, 220, ['#F472B6', '#D6A55C', '#FFFFFF', '#78350F']),
  def('food-ice-cream', 'Ice Cream Cone', 'Food & Drinks', ['ice cream', 'sorbetes', 'cone', 'dessert', 'summer', 'sweet'], 170, 280, ['#F9A8D4', '#FDE68A', '#D97706', '#78350F']),
  def('food-cupcake', 'Cupcake', 'Food & Drinks', ['cupcake', 'cake', 'birthday', 'bakery', 'dessert', 'sweet'], 200, 240, ['#F472B6', '#38BDF8', '#EF4444', '#831843']),
  def('food-noodle-bowl', 'Noodle Bowl', 'Food & Drinks', ['noodles', 'ramen', 'pancit', 'bowl', 'chopsticks', 'food', 'asian'], 260, 220, ['#EF4444', '#FDE68A', '#16A34A', '#7F1D1D']),

  // ==================== SPORTS & GAMES ====================
  def('sport-basketball', 'Basketball', 'Sports & Games', ['basketball', 'ball', 'sports', 'liga', 'nba', 'court', 'game'], 220, 220, ['#F97316', '#7C2D12', '#FFFFFF', '#431407']),
  def('sport-volleyball', 'Volleyball', 'Sports & Games', ['volleyball', 'ball', 'sports', 'beach', 'game', 'team'], 220, 220, ['#FFFFFF', '#2563EB', '#FACC15', '#1E293B']),
  def('sport-trophy-star', 'Star Trophy', 'Sports & Games', ['trophy', 'cup', 'champion', 'winner', 'award', 'star', 'prize'], 220, 260, ['#FACC15', '#F59E0B', '#FFFFFF', '#92400E']),
  def('sport-medal-gold', 'Gold Medal', 'Sports & Games', ['medal', 'gold', 'first', 'winner', 'award', 'champion'], 190, 260, ['#FACC15', '#2563EB', '#EF4444', '#92400E'], '1'),
  def('game-controller', 'Game Controller', 'Sports & Games', ['game', 'controller', 'gamepad', 'gaming', 'esports', 'console'], 280, 180, ['#6366F1', '#22D3EE', '#F472B6', '#1E1B4B']),
  def('game-dice', 'Dice Pair', 'Sports & Games', ['dice', 'game', 'board game', 'luck', 'chance', 'play'], 240, 200, ['#FFFFFF', '#EF4444', '#0F172A', '#0F172A']),

  // ==================== EVENTS & MUSIC ====================
  def('event-ticket', 'Admit One Ticket', 'Events & Music', ['ticket', 'admit one', 'event', 'concert', 'movie', 'pass', 'entry'], 340, 160, ['#F59E0B', '#FFFBEB', '#78350F', '#78350F'], 'ADMIT ONE'),
  def('event-microphone', 'Retro Microphone', 'Events & Music', ['microphone', 'mic', 'karaoke', 'singing', 'podcast', 'open mic', 'speech'], 160, 280, ['#94A3B8', '#E2E8F0', '#EF4444', '#1E293B']),
  def('event-music-notes', 'Music Notes', 'Events & Music', ['music', 'notes', 'song', 'melody', 'concert', 'choir'], 240, 200, ['#8B5CF6', '#EC4899', '#FFFFFF', '#4C1D95']),
  def('event-spotlight', 'Spotlight', 'Events & Music', ['spotlight', 'stage', 'light', 'show', 'performance', 'theater'], 240, 300, ['#FDE68A', '#1E293B', '#FFFFFF', '#0F172A']),
  def('event-date-block', 'Calendar Date', 'Events & Music', ['calendar', 'date', 'save the date', 'schedule', 'day', 'event'], 180, 200, ['#EF4444', '#FFFFFF', '#0F172A', '#0F172A'], 'DEC 20'),
  def('event-party-hat', 'Party Hat', 'Events & Music', ['party', 'hat', 'birthday', 'celebration', 'cone', 'fun'], 180, 240, ['#8B5CF6', '#FDE047', '#EC4899', '#3B0764']),
];

function starPoints(cx: number, cy: number, outer: number, inner: number, n: number, rot = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((rot + (i * 180) / n) * Math.PI) / 180;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = (startDeg * Math.PI) / 180;
  const e = (endDeg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(s);
  const y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e);
  const y2 = cy + r * Math.sin(e);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

const FONT = 'Outfit, Plus Jakarta Sans, sans-serif';

export function renderEssentialsSvg(
  kind: string,
  c1: string,
  c2: string,
  acc: string,
  out: string,
  rawLabel: string,
  uid: string
): { viewBox: string; svg: string } | null {
  const label = esc(rawLabel || '');
  const svg = (vb: string, body: string, stretch = false) => ({
    viewBox: vb,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${stretch ? ' preserveAspectRatio="none"' : ''}>${body}</svg>`,
  });

  switch (kind) {
    // ---------------------------------------------------------------- Infographics
    case 'info-steps-3': {
      const colors = [c1, c2, acc];
      const nodes = [0, 1, 2]
        .map((i) => {
          const cx = 90 + i * 210;
          return `<circle cx="${cx}" cy="75" r="52" fill="${colors[i]}"/><circle cx="${cx}" cy="75" r="40" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="0.5"/><text x="${cx}" y="91" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="44" fill="#FFFFFF">${i + 1}</text>`;
        })
        .join('');
      return svg('0 0 600 150', `<line x1="90" y1="75" x2="510" y2="75" stroke="${out}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/>${nodes}`);
    }
    case 'info-chevron-row': {
      const cols = [c1, c2, acc === '#FFFFFF' ? c1 : acc, out === '#FFFFFF' ? c2 : out];
      const fills = [c1, c2, `url(#${uid}-cv)`, c1];
      const chevrons = [0, 1, 2, 3]
        .map((i) => {
          const x = 10 + i * 150;
          const fill = i === 2 ? fills[2] : i === 3 ? c2 : fills[i];
          return `<path d="M${x} 15 H${x + 130} L${x + 165} 65 L${x + 130} 115 H${x} L${x + 35} 65 Z" fill="${fill}" stroke="#FFFFFF" stroke-width="4" stroke-linejoin="round"/><text x="${x + 85}" y="80" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="40" fill="${acc}">0${i + 1}</text>`;
        })
        .join('');
      void cols;
      return svg('0 0 640 130', `<defs><linearGradient id="${uid}-cv" x1="0" x2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${c1}"/></linearGradient></defs>${chevrons}`);
    }
    case 'info-funnel': {
      const tiers = [
        { y: 10, w: 340, c: c1 },
        { y: 90, w: 270, c: c2 },
        { y: 170, w: 200, c: acc === '#FFFFFF' ? c1 : acc },
        { y: 250, w: 130, c: c2 },
      ];
      const body = tiers
        .map((t, i) => {
          const next = tiers[i + 1]?.w ?? 90;
          const x1 = 180 - t.w / 2;
          const x2 = 180 + t.w / 2;
          return `<path d="M${x1} ${t.y} H${x2} L${180 + next / 2} ${t.y + 72} H${180 - next / 2} Z" fill="${t.c}" opacity="${1 - i * 0.12}"/>`;
        })
        .join('');
      return svg('0 0 360 330', `${body}<text x="180" y="54" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="22" letter-spacing="2" fill="${out}">${label.slice(0, 14)}</text>`);
    }
    case 'info-pyramid': {
      const levels = 4;
      let body = '';
      for (let i = 0; i < levels; i++) {
        const top = 10 + i * 72;
        const bottom = top + 66;
        const hw1 = (i * 72 * 170) / 300;
        const hw2 = ((i * 72 + 66) * 170) / 300;
        const color = [c1, c2, acc === '#FFFFFF' ? c1 : acc, c2][i];
        body += `<path d="M${180 - hw1} ${top} H${180 + hw1} L${180 + hw2} ${bottom} H${180 - hw2} Z" fill="${color}" opacity="${0.75 + i * 0.08}"/>`;
        body += `<text x="180" y="${bottom - 20}" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="${i === 0 ? 18 : 24}" fill="${out}">${i + 1}</text>`;
      }
      return svg('0 0 360 310', body);
    }
    case 'info-venn-2':
      return svg(
        '0 0 380 250',
        `<circle cx="140" cy="125" r="105" fill="${c1}" opacity="0.75"/><circle cx="240" cy="125" r="105" fill="${c2}" opacity="0.75" style="mix-blend-mode:multiply"/><text x="95" y="135" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="34" fill="${acc}">A</text><text x="285" y="135" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="34" fill="${acc}">B</text><text x="190" y="133" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="20" fill="${out}">A∩B</text>`
      );
    case 'info-cycle-4': {
      const colors = [c1, c2, acc, out];
      let body = '';
      for (let i = 0; i < 4; i++) {
        const start = -90 + i * 90 + 8;
        const end = start + 74;
        body += `<path d="${arcPath(150, 150, 110, start, end)}" fill="none" stroke="${colors[i]}" stroke-width="34" stroke-linecap="round"/>`;
        const a = ((end + 4) * Math.PI) / 180;
        const tx = 150 + 110 * Math.cos(a);
        const ty = 150 + 110 * Math.sin(a);
        body += `<polygon points="${starPoints(tx, ty, 16, 16, 3, end + 90)}" fill="${colors[i]}"/>`;
      }
      body += `<text x="150" y="160" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="26" fill="${colors[3]}">${label.slice(0, 10)}</text>`;
      return svg('0 0 300 300', body);
    }
    case 'info-progress-ring': {
      const pct = Math.max(0, Math.min(100, parseFloat(String(rawLabel).replace(/[^\d.]/g, '')) || 75));
      const r = 88;
      const circ = 2 * Math.PI * r;
      return svg(
        '0 0 220 220',
        `<circle cx="110" cy="110" r="${r}" fill="none" stroke="${c2}" stroke-width="22"/><circle cx="110" cy="110" r="${r}" fill="none" stroke="${c1}" stroke-width="22" stroke-linecap="round" stroke-dasharray="${((circ * pct) / 100).toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 110 110)"/><text x="110" y="124" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="42" fill="${acc}">${label.slice(0, 6) || `${pct}%`}</text>`
      );
    }
    case 'info-swot': {
      const cells = [
        { x: 0, y: 0, c: c1, t: 'S', s: 'Strengths' },
        { x: 182, y: 0, c: c2, t: 'W', s: 'Weaknesses' },
        { x: 0, y: 182, c: acc, t: 'O', s: 'Opportunities' },
        { x: 182, y: 182, c: out, t: 'T', s: 'Threats' },
      ];
      return svg(
        '0 0 360 360',
        cells
          .map(
            (c) =>
              `<rect x="${c.x + 4}" y="${c.y + 4}" width="170" height="170" rx="20" fill="${c.c}"/><text x="${c.x + 89}" y="${c.y + 104}" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="78" fill="#FFFFFF" opacity="0.95">${c.t}</text><text x="${c.x + 89}" y="${c.y + 146}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="17" fill="#FFFFFF">${c.s}</text>`
          )
          .join('')
      );
    }
    case 'info-target-goal':
      return svg(
        '0 0 240 240',
        `<circle cx="110" cy="130" r="100" fill="${c1}"/><circle cx="110" cy="130" r="75" fill="${c2}"/><circle cx="110" cy="130" r="50" fill="${c1}"/><circle cx="110" cy="130" r="25" fill="${c2}"/><line x1="112" y1="128" x2="215" y2="25" stroke="${out}" stroke-width="7" stroke-linecap="round"/><path d="M215 25 L232 10 L230 32 L222 38 Z M215 25 L200 8 L222 4 Z" fill="${acc}" stroke="${out}" stroke-width="3" stroke-linejoin="round"/><circle cx="110" cy="130" r="7" fill="${out}"/>`
      );
    case 'info-mind-map': {
      const nodes = [
        [70, 60],
        [430, 60],
        [60, 260],
        [440, 260],
        [250, 300],
      ];
      const colors = [c2, acc, c2, acc, c2];
      const lines = nodes.map(([x, y]) => `<path d="M250 160 Q ${(250 + x) / 2} ${y < 160 ? 160 : 160} ${x} ${y}" fill="none" stroke="${out}" stroke-width="4" stroke-linecap="round" opacity="0.6"/>`).join('');
      const dots = nodes.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="30" fill="${colors[i]}" stroke="#FFFFFF" stroke-width="4"/>`).join('');
      return svg('0 0 500 330', `${lines}${dots}<ellipse cx="250" cy="160" rx="82" ry="50" fill="${c1}" stroke="#FFFFFF" stroke-width="5"/><text x="250" y="170" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="26" fill="#FFFFFF">${label.slice(0, 10)}</text>`);
    }

    // ---------------------------------------------------------------- Callouts
    case 'callout-sale-burst':
      return svg(
        '0 0 240 240',
        `<polygon points="${starPoints(120, 120, 116, 92, 18)}" fill="${c1}" stroke="${out}" stroke-width="3" stroke-linejoin="round"/><circle cx="120" cy="120" r="78" fill="none" stroke="${c2}" stroke-width="3" stroke-dasharray="4 6"/><text x="120" y="${label.length > 6 ? 132 : 138}" text-anchor="middle" font-family="Anton, ${FONT}" font-weight="800" font-size="${label.length > 6 ? 36 : 50}" fill="${acc}" transform="rotate(-8 120 120)">${label.slice(0, 10)}</text>`
      );
    case 'callout-price-tag':
      return svg(
        '0 0 280 150',
        `<path d="M70 10 H262 a8 8 0 0 1 8 8 V132 a8 8 0 0 1 -8 8 H70 L8 75 Z" fill="${c1}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><circle cx="58" cy="75" r="11" fill="${c2}" stroke="${out}" stroke-width="3"/><path d="M8 75 C -10 40 30 10 58 64" fill="none" stroke="${out}" stroke-width="3"/><text x="170" y="96" text-anchor="middle" font-family="Anton, ${FONT}" font-weight="800" font-size="58" fill="${acc}">${label.slice(0, 7)}</text>`
      );
    case 'callout-new-badge':
      return svg(
        '0 0 190 190',
        `<polygon points="${starPoints(95, 95, 90, 78, 16)}" fill="${c1}" stroke="${out}" stroke-width="3" stroke-linejoin="round"/><circle cx="95" cy="95" r="64" fill="none" stroke="${c2}" stroke-width="3"/><text x="95" y="111" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="${label.length > 4 ? 28 : 44}" fill="${acc}" letter-spacing="2">${label.slice(0, 8)}</text>`
      );
    case 'callout-sticky-note':
      return svg(
        '0 0 230 230',
        `<g transform="rotate(-3 115 115)"><path d="M18 22 H212 V170 L164 212 H18 Z" fill="${c1}" stroke="${out}" stroke-width="2" opacity="0.98"/><path d="M164 212 V170 H212 Z" fill="${c2}" stroke="${out}" stroke-width="2"/><rect x="80" y="8" width="70" height="26" fill="#FFFFFF" opacity="0.6" transform="rotate(4 115 21)"/><text x="34" y="84" font-family="Caveat, cursive" font-weight="700" font-size="34" fill="${acc}">${label.slice(0, 14)}</text><text x="34" y="124" font-family="Caveat, cursive" font-weight="700" font-size="34" fill="${acc}">${label.slice(14, 28)}</text></g>`
      );
    case 'callout-hand-arrow':
      return svg(
        '0 0 250 150',
        `<path d="M14 120 C 50 30, 140 10, 205 62" fill="none" stroke="${c1}" stroke-width="7" stroke-linecap="round"/><path d="M178 40 L210 66 L170 78" fill="none" stroke="${c1}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'callout-circle-scribble':
      return svg(
        '0 0 320 170',
        `<path d="M290 50 C 250 6, 70 6, 26 62 C -6 104, 80 160, 180 152 C 270 146, 320 96, 282 48 C 260 24, 200 16, 150 18" fill="none" stroke="${c1}" stroke-width="7" stroke-linecap="round"/>`,
        true
      );
    case 'callout-underline-swoosh':
      return svg(
        '0 0 380 54',
        `<path d="M8 38 C 90 14, 220 8, 372 22 C 300 24, 200 30, 40 48 Z" fill="${c1}"/><path d="M30 44 C 140 26, 250 24, 350 28" fill="none" stroke="${c2}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>`,
        true
      );
    case 'callout-quote-marks':
      return svg(
        '0 0 210 150',
        `<path d="M20 130 V80 C20 40 40 18 84 12 L88 30 C64 38 56 52 56 70 H92 V130 Z" fill="${c1}"/><path d="M112 130 V80 C112 40 132 18 176 12 L180 30 C156 38 148 52 148 70 H184 V130 Z" fill="${c2}"/>`
      );
    case 'callout-limited-stamp':
      return svg(
        '0 0 230 230',
        `<g transform="rotate(-14 115 115)" opacity="0.92"><circle cx="115" cy="115" r="104" fill="none" stroke="${c1}" stroke-width="8"/><circle cx="115" cy="115" r="88" fill="none" stroke="${c1}" stroke-width="3"/><rect x="18" y="90" width="194" height="50" fill="${c1}"/><text x="115" y="126" text-anchor="middle" font-family="Anton, ${FONT}" font-size="34" letter-spacing="3" fill="${acc}">${label.slice(0, 10)}</text><text x="115" y="70" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="16" letter-spacing="4" fill="${c1}">★ ★ ★</text><text x="115" y="172" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="16" letter-spacing="4" fill="${c1}">★ ★ ★</text></g>`
      );
    case 'callout-coupon':
      return svg(
        '0 0 340 170',
        `<path d="M14 10 H326 a4 4 0 0 1 4 4 V64 a21 21 0 0 0 0 42 V156 a4 4 0 0 1 -4 4 H14 a4 4 0 0 1 -4 -4 V106 a21 21 0 0 0 0 -42 V14 a4 4 0 0 1 4 -4 Z" fill="${c2}" stroke="${c1}" stroke-width="4"/><rect x="26" y="26" width="288" height="118" rx="8" fill="none" stroke="${c1}" stroke-width="3" stroke-dasharray="10 7"/><text x="170" y="98" text-anchor="middle" font-family="Anton, ${FONT}" font-size="44" fill="${acc}">${label.slice(0, 12)}</text><text x="170" y="128" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="14" letter-spacing="3" fill="${out}">COUPON</text>`
      );

    // ---------------------------------------------------------------- Abstract
    case 'blob-organic-1':
      return svg('0 0 300 300', `<path d="M226 52 C 280 96, 292 182, 246 236 C 200 290, 104 296, 56 244 C 8 192, 14 110, 62 60 C 110 10, 172 8, 226 52 Z" fill="${c1}"/>`);
    case 'blob-organic-2':
      return svg(
        '0 0 320 280',
        `<defs><linearGradient id="${uid}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><path d="M58 70 C 100 4, 214 -6, 274 52 C 330 106, 310 200, 246 244 C 182 288, 84 284, 38 228 C -8 172, 16 136, 58 70 Z" fill="url(#${uid}-bg)"/>`
      );
    case 'blob-duo':
      return svg(
        '0 0 340 300',
        `<path d="M200 30 C 270 40, 330 110, 300 180 C 270 250, 180 260, 140 210 C 100 160, 130 20, 200 30 Z" fill="${c2}" opacity="0.9"/><path d="M90 60 C 150 50, 200 110, 180 180 C 160 250, 70 280, 30 220 C -10 160, 30 70, 90 60 Z" fill="${c1}" opacity="0.9"/>`
      );
    case 'wave-divider':
      return svg(
        '0 0 1000 140',
        `<path d="M0 60 C 150 10, 300 110, 500 60 C 700 10, 850 100, 1000 50 V140 H0 Z" fill="${c2}"/><path d="M0 90 C 180 40, 330 130, 520 86 C 720 40, 860 130, 1000 84 V140 H0 Z" fill="${c1}"/>`,
        true
      );
    case 'gradient-orb':
      return svg(
        '0 0 260 260',
        `<defs><radialGradient id="${uid}-orb" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="${acc}"/><stop offset="0.35" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><circle cx="130" cy="130" r="120" fill="url(#${uid}-orb)"/><ellipse cx="96" cy="78" rx="34" ry="20" fill="#FFFFFF" opacity="0.45" transform="rotate(-30 96 78)"/>`
      );
    case 'dot-grid': {
      let dots = '';
      for (let r = 0; r < 6; r++) for (let c = 0; c < 8; c++) dots += `<circle cx="${20 + c * 31}" cy="${20 + r * 32}" r="6" fill="${(r + c) % 5 === 0 ? c2 : c1}"/>`;
      return svg('0 0 260 200', dots);
    }
    case 'squiggle-line':
      return svg('0 0 280 80', `<path d="M10 40 Q 35 5, 60 40 T 110 40 T 160 40 T 210 40 T 260 40" fill="none" stroke="${c1}" stroke-width="12" stroke-linecap="round"/>`);
    case 'half-circle-stack':
      return svg(
        '0 0 260 260',
        `<path d="M20 130 A110 110 0 0 1 240 130 Z" fill="${c1}"/><path d="M20 140 A110 110 0 0 0 240 140 Z" fill="${c2}"/><circle cx="130" cy="135" r="40" fill="${acc}"/><rect x="20" y="128" width="220" height="14" fill="${out}"/>`
      );
    case 'arch-window':
      return svg(
        '0 0 220 300',
        `<path d="M10 300 V110 A100 100 0 0 1 210 110 V300 Z" fill="${c1}"/><path d="M40 300 V120 A70 70 0 0 1 180 120 V300 Z" fill="${c2}"/><circle cx="110" cy="190" r="34" fill="${acc}" opacity="0.9"/><path d="M40 270 H180" stroke="${out}" stroke-width="3" opacity="0.5"/>`
      );
    case 'concentric-rings':
      return svg(
        '0 0 260 260',
        [120, 92, 64, 36].map((r, i) => `<circle cx="130" cy="130" r="${r}" fill="none" stroke="${i % 2 ? c2 : c1}" stroke-width="10"/>`).join('')
      );
    case 'memphis-shapes':
      return svg(
        '0 0 320 240',
        `<polygon points="40,70 90,20 110,90" fill="${c1}"/><circle cx="250" cy="60" r="34" fill="none" stroke="${c2}" stroke-width="10"/><path d="M150 200 l20 -30 l20 30 l20 -30 l20 30 l20 -30" fill="none" stroke="${out}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/><rect x="40" y="150" width="50" height="50" rx="6" fill="${acc}" transform="rotate(18 65 175)"/><circle cx="170" cy="70" r="12" fill="${out}"/><path d="M230 140 q 20 -30 40 0 t 40 0" fill="none" stroke="${c1}" stroke-width="8" stroke-linecap="round"/>`
      );

    // ---------------------------------------------------------------- Social & UI
    case 'ui-like-notif':
      return svg(
        '0 0 230 90',
        `<rect x="6" y="6" width="218" height="66" rx="33" fill="${c1}"/><path d="M110 72 L120 86 L130 72 Z" fill="${c1}"/><path d="M60 58 C 30 38, 34 18, 50 18 C 58 18, 60 24, 60 26 C 60 24, 62 18, 70 18 C 86 18, 90 38, 60 58 Z" fill="${c2}"/><text x="140" y="52" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="30" fill="${acc}">${label.slice(0, 6)}</text>`
      );
    case 'ui-follow-button':
      return svg(
        '0 0 240 80',
        `<rect x="4" y="4" width="232" height="72" rx="36" fill="${c1}" stroke="${out}" stroke-width="2"/><path d="M48 40 H76 M62 26 V54" stroke="${c2}" stroke-width="6" stroke-linecap="round"/><text x="150" y="52" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="30" fill="${acc}">${label.slice(0, 10)}</text>`
      );
    case 'ui-play-button':
      return svg('0 0 180 180', `<circle cx="90" cy="90" r="84" fill="${c1}"/><circle cx="90" cy="90" r="70" fill="none" stroke="${c2}" stroke-width="3" opacity="0.4"/><path d="M72 56 L128 90 L72 124 Z" fill="${c2}" stroke="${c2}" stroke-width="6" stroke-linejoin="round"/>`);
    case 'ui-chat-bubbles':
      return svg(
        '0 0 280 210',
        `<path d="M20 20 H190 a16 16 0 0 1 16 16 V96 a16 16 0 0 1 -16 16 H70 L40 138 V112 H20 a16 16 0 0 1 -16 -16 V36 a16 16 0 0 1 16 -16 Z" fill="${c2}"/><circle cx="62" cy="66" r="9" fill="${out}"/><circle cx="104" cy="66" r="9" fill="${out}" opacity="0.7"/><circle cx="146" cy="66" r="9" fill="${out}" opacity="0.4"/><path d="M96 110 H258 a16 16 0 0 1 16 16 V172 a16 16 0 0 1 -16 16 H246 V206 L222 188 H96 a16 16 0 0 1 -16 -16 V126 a16 16 0 0 1 16 -16 Z" fill="${c1}"/><rect x="104" y="136" width="140" height="10" rx="5" fill="${acc}" opacity="0.9"/><rect x="104" y="156" width="96" height="10" rx="5" fill="${acc}" opacity="0.6"/>`
      );
    case 'ui-search-bar':
      return svg(
        '0 0 420 80',
        `<rect x="4" y="4" width="412" height="72" rx="36" fill="${c1}" stroke="${out}" stroke-width="3"/><circle cx="46" cy="38" r="14" fill="none" stroke="${c2}" stroke-width="5"/><line x1="56" y1="48" x2="68" y2="60" stroke="${c2}" stroke-width="5" stroke-linecap="round"/><text x="86" y="50" font-family="${FONT}" font-weight="500" font-size="26" fill="${acc}">${label.slice(0, 26)}</text>`
      );
    case 'ui-story-ring':
      return svg(
        '0 0 200 200',
        `<defs><linearGradient id="${uid}-sr" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset="0.5" stop-color="${c2}"/><stop offset="1" stop-color="${acc}"/></linearGradient></defs><circle cx="100" cy="100" r="94" fill="url(#${uid}-sr)"/><circle cx="100" cy="100" r="82" fill="${out}"/><circle cx="100" cy="100" r="74" fill="#E2E8F0"/><circle cx="100" cy="84" r="26" fill="#94A3B8"/><path d="M52 150 C 60 116, 140 116, 148 150 A74 74 0 0 1 52 150 Z" fill="#94A3B8"/>`
      );
    case 'ui-swipe-arrow':
      return svg(
        '0 0 260 80',
        `<rect x="4" y="4" width="252" height="72" rx="36" fill="${c1}"/><text x="94" y="51" text-anchor="middle" font-family="${FONT}" font-weight="800" font-size="28" fill="${c2}">${label.slice(0, 10)}</text><path d="M170 40 H226 M208 22 L228 40 L208 58" fill="none" stroke="${c2}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'ui-rating-stars': {
      const stars = [0, 1, 2, 3, 4].map((i) => `<polygon points="${starPoints(34 + i * 63, 36, 30, 13, 5)}" fill="${i < 4 ? c1 : c2}" stroke="${out}" stroke-width="2" stroke-linejoin="round"/>`).join('');
      return svg('0 0 320 70', `<defs><linearGradient id="${uid}-half"><stop offset="0.5" stop-color="${c1}"/><stop offset="0.5" stop-color="${c2}"/></linearGradient></defs>${stars}`);
    }
    case 'ui-browser-window':
      return svg(
        '0 0 420 280',
        `<rect x="4" y="4" width="412" height="272" rx="16" fill="${c1}" stroke="${out}" stroke-width="3"/><path d="M4 20 a16 16 0 0 1 16 -16 H400 a16 16 0 0 1 16 16 V44 H4 Z" fill="${c2}"/><circle cx="28" cy="24" r="7" fill="#EF4444"/><circle cx="50" cy="24" r="7" fill="#F59E0B"/><circle cx="72" cy="24" r="7" fill="#22C55E"/><rect x="100" y="15" width="220" height="18" rx="9" fill="#FFFFFF" opacity="0.8"/><rect x="28" y="70" width="220" height="22" rx="6" fill="${acc}"/><rect x="28" y="106" width="300" height="12" rx="6" fill="${c2}"/><rect x="28" y="128" width="260" height="12" rx="6" fill="${c2}"/><rect x="28" y="168" width="170" height="80" rx="10" fill="${acc}" opacity="0.25"/><rect x="214" y="168" width="176" height="80" rx="10" fill="${acc}" opacity="0.45"/>`
      );
    case 'ui-phone-mockup':
      return svg(
        '0 0 180 340',
        `<defs><linearGradient id="${uid}-ph" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c2}"/><stop offset="1" stop-color="${acc}"/></linearGradient></defs><rect x="6" y="6" width="168" height="328" rx="30" fill="${c1}"/><rect x="16" y="18" width="148" height="304" rx="22" fill="url(#${uid}-ph)"/><rect x="66" y="26" width="48" height="12" rx="6" fill="${c1}"/><rect x="34" y="70" width="112" height="14" rx="7" fill="#FFFFFF" opacity="0.85"/><rect x="34" y="94" width="80" height="10" rx="5" fill="#FFFFFF" opacity="0.6"/><rect x="34" y="128" width="112" height="120" rx="14" fill="#FFFFFF" opacity="0.3"/><rect x="34" y="266" width="112" height="30" rx="15" fill="#FFFFFF" opacity="0.9"/>`
      );

    // ---------------------------------------------------------------- Philippine Pride
    case 'ph-parol': {
      const tails = [-30, -15, 0, 15, 30]
        .map((dx, i) => `<path d="M${115 + dx * 0.6} 214 Q ${115 + dx * 1.4} 250 ${115 + dx * 1.1} 292" fill="none" stroke="${[c1, c2, acc, c2, c1][i]}" stroke-width="6" stroke-linecap="round"/>`)
        .join('');
      return svg(
        '0 0 230 300',
        `${tails}<polygon points="${starPoints(115, 118, 108, 46, 5)}" fill="${c1}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><polygon points="${starPoints(115, 118, 72, 30, 5)}" fill="${c2}"/><circle cx="115" cy="118" r="30" fill="${acc}" stroke="${out}" stroke-width="3"/><circle cx="115" cy="118" r="16" fill="#FFFFFF" opacity="0.85"/>`
      );
    }
    case 'ph-sun-rays': {
      let rays = '';
      for (let i = 0; i < 8; i++) {
        const a = i * 45;
        rays += `<g transform="rotate(${a} 130 130)"><polygon points="130,8 141,58 130,52 119,58" fill="${c1}"/><polygon points="113,18 120,60 112,58" fill="${c1}" opacity="0.85"/><polygon points="147,18 140,60 148,58" fill="${c1}" opacity="0.85"/></g>`;
      }
      return svg('0 0 260 260', `${rays}<circle cx="130" cy="130" r="60" fill="${c1}" stroke="${out}" stroke-width="3"/><circle cx="130" cy="130" r="44" fill="${c2}" opacity="0.55"/>`);
    }
    case 'ph-flag-ribbon':
      return svg(
        '0 0 340 200',
        `<path d="M20 30 C 120 0, 220 60, 330 30 V100 C 220 130, 120 70, 20 100 Z" fill="${c1}"/><path d="M20 100 C 120 70, 220 130, 330 100 V170 C 220 200, 120 140, 20 170 Z" fill="${c2}"/><path d="M20 30 L130 100 L20 170 Z" fill="${acc === '#FCD116' ? '#FFFFFF' : '#FFFFFF'}"/><circle cx="58" cy="100" r="14" fill="${acc}"/><polygon points="${starPoints(32, 50, 7, 3, 5)}" fill="${acc}"/><polygon points="${starPoints(32, 150, 7, 3, 5)}" fill="${acc}"/><polygon points="${starPoints(104, 100, 7, 3, 5)}" fill="${acc}"/><line x1="18" y1="20" x2="18" y2="196" stroke="${out === '#FFFFFF' ? '#475569' : out}" stroke-width="5" stroke-linecap="round"/>`
      );
    case 'ph-jeepney':
      return svg(
        '0 0 340 200',
        `<rect x="24" y="56" width="250" height="92" rx="10" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M274 84 H318 a8 8 0 0 1 8 8 V140 H274 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><rect x="14" y="36" width="270" height="24" rx="8" fill="${c2}" stroke="${out}" stroke-width="4"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${38 + i * 46}" y="70" width="36" height="34" rx="5" fill="${acc}" stroke="${out}" stroke-width="3"/>`).join('')}<rect x="284" y="94" width="30" height="20" rx="3" fill="${acc}" stroke="${out}" stroke-width="3"/><path d="M24 120 H274" stroke="${c2}" stroke-width="8"/><path d="M24 134 H274" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="10 8"/><circle cx="80" cy="152" r="24" fill="#1E293B" stroke="${out}" stroke-width="4"/><circle cx="80" cy="152" r="10" fill="#CBD5E1"/><circle cx="262" cy="152" r="24" fill="#1E293B" stroke="${out}" stroke-width="4"/><circle cx="262" cy="152" r="10" fill="#CBD5E1"/><path d="M296 40 l8 -18 l8 18 Z" fill="${c2}" stroke="${out}" stroke-width="2"/><text x="150" y="54" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="15" letter-spacing="2" fill="${out}">BIYAHENG PINOY</text>`
      );
    case 'ph-sampaguita': {
      const flower = (cx: number, cy: number, s: number) =>
        `${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="${cx}" cy="${cy - 18 * s}" rx="${11 * s}" ry="${20 * s}" fill="${c1}" stroke="${out}" stroke-width="1.5" transform="rotate(${a} ${cx} ${cy})"/>`).join('')}<circle cx="${cx}" cy="${cy}" r="${7 * s}" fill="${c2}" stroke="${out}" stroke-width="1.5"/>`;
      return svg(
        '0 0 240 220',
        `<path d="M40 190 C 70 150, 120 140, 200 170" fill="none" stroke="${acc}" stroke-width="5"/><ellipse cx="70" cy="168" rx="26" ry="11" fill="${acc}" transform="rotate(-30 70 168)"/><ellipse cx="170" cy="168" rx="26" ry="11" fill="${acc}" transform="rotate(20 170 168)"/>${flower(80, 100, 1.2)}${flower(160, 90, 1)}${flower(124, 150, 0.85)}`
      );
    }
    case 'ph-bahay-kubo':
      return svg(
        '0 0 300 260',
        `${[60, 120, 180, 240].map((x) => `<rect x="${x - 6}" y="170" width="12" height="80" fill="${acc}"/>`).join('')}<rect x="44" y="120" width="212" height="70" fill="${c2}" stroke="${out}" stroke-width="4"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<line x1="${60 + i * 30}" y1="122" x2="${60 + i * 30}" y2="188" stroke="${c1}" stroke-width="3" opacity="0.6"/>`).join('')}<rect x="130" y="140" width="40" height="50" fill="${acc}" stroke="${out}" stroke-width="3"/><rect x="70" y="138" width="40" height="28" fill="${acc}" stroke="${out}" stroke-width="3"/><rect x="190" y="138" width="40" height="28" fill="${acc}" stroke="${out}" stroke-width="3"/><path d="M20 128 L150 18 L280 128 Z" fill="${c1}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${50 + i * 50} ${118 - i * 0} L150 ${30 + i * 2}" stroke="${out}" stroke-width="1.5" opacity="0.35"/>`).join('')}<rect x="120" y="190" width="60" height="10" fill="${acc}"/><path d="M130 200 L118 250 M170 200 L182 250 M124 220 H176 M121 236 H179" stroke="${acc}" stroke-width="5"/>`
      );
    case 'ph-salakot':
      return svg(
        '0 0 280 140',
        `<path d="M10 104 Q 140 -40 270 104 Q 140 130 10 104 Z" fill="${c1}" stroke="${out}" stroke-width="4"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${40 + i * 50} ${100 + (i === 2 ? 6 : 2)} L140 22" stroke="${c2}" stroke-width="3" opacity="0.8"/>`).join('')}<circle cx="140" cy="22" r="10" fill="${acc}" stroke="${out}" stroke-width="3"/><path d="M60 112 Q 140 140 220 112" fill="none" stroke="${acc}" stroke-width="5"/>`
      );
    case 'ph-banig-tile': {
      let cells = '';
      const cols = [c1, c2, acc];
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) {
          const color = cols[(r + c) % 3];
          const x = 10 + c * 30;
          const y = 10 + r * 30;
          cells += (r + c) % 2 === 0 ? `<rect x="${x}" y="${y}" width="30" height="30" fill="${color}"/>` : `<polygon points="${x + 15},${y} ${x + 30},${y + 15} ${x + 15},${y + 30} ${x},${y + 15}" fill="${color}"/>`;
        }
      return svg('0 0 260 260', `<rect x="6" y="6" width="248" height="248" fill="#FFFBEB" stroke="${out}" stroke-width="6"/>${cells}<rect x="6" y="6" width="248" height="248" fill="none" stroke="${out}" stroke-width="6"/>`);
    }
    case 'ph-mango':
      return svg(
        '0 0 220 220',
        `<defs><radialGradient id="${uid}-mg" cx="35%" cy="35%" r="75%"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.7"/><stop offset="0.25" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs><path d="M60 60 C 120 20, 200 70, 192 140 C 184 200, 100 214, 56 170 C 20 134, 24 84, 60 60 Z" fill="url(#${uid}-mg)" stroke="${out}" stroke-width="3"/><path d="M84 56 C 92 40, 100 30, 110 24" stroke="${out}" stroke-width="5" stroke-linecap="round"/><path d="M110 26 C 140 0, 186 8, 196 30 C 160 40, 130 40, 110 26 Z" fill="${acc}" stroke="${out}" stroke-width="2"/>`
      );
    case 'ph-coconut-tree':
      return svg(
        '0 0 240 320',
        `<path d="M118 96 C 126 170, 112 240, 128 316 H150 C 136 240, 148 170, 134 96 Z" fill="${acc}" stroke="${out}" stroke-width="3"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M124 120 L${124 + (i - 2.5) * 6} ${124 + i * 32}" stroke="${out}" stroke-width="1.5" opacity="0.4"/>`).join('')}<path d="M126 92 C 80 50, 30 70, 10 110 C 50 80, 90 86, 126 96 Z" fill="${c1}" stroke="${out}" stroke-width="2"/><path d="M126 92 C 170 50, 216 70, 234 110 C 196 82, 160 86, 126 96 Z" fill="${c1}" stroke="${out}" stroke-width="2"/><path d="M126 92 C 100 30, 60 18, 30 30 C 70 40, 100 60, 126 96 Z" fill="${c2}" stroke="${out}" stroke-width="2"/><path d="M126 92 C 150 30, 190 18, 220 34 C 180 40, 150 60, 126 96 Z" fill="${c2}" stroke="${out}" stroke-width="2"/><path d="M126 92 C 120 40, 130 14, 150 4 C 140 40, 136 64, 128 96 Z" fill="${c1}" stroke="${out}" stroke-width="2"/><circle cx="116" cy="108" r="13" fill="${acc}" stroke="${out}" stroke-width="2"/><circle cx="138" cy="110" r="13" fill="${acc}" stroke="${out}" stroke-width="2"/><circle cx="127" cy="124" r="12" fill="${acc}" stroke="${out}" stroke-width="2"/>`
      );

    // ---------------------------------------------------------------- Food & Drinks
    case 'food-coffee-cup':
      return svg(
        '0 0 180 260',
        `<path d="M30 60 L46 248 H134 L150 60 Z" fill="${c2}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><path d="M38 120 L42 180 H138 L142 120 Z" fill="${c1}" stroke="${out}" stroke-width="3"/><text x="90" y="158" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="22" letter-spacing="2" fill="${acc}">${label.slice(0, 7)}</text><rect x="20" y="40" width="140" height="22" rx="8" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M40 40 C 44 22, 136 22, 140 40 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M70 14 C 64 4, 80 0, 76 -8 M96 16 C 90 6, 106 2, 102 -6" fill="none" stroke="${out}" stroke-width="3" stroke-linecap="round" opacity="0.4"/>`
      );
    case 'food-milk-tea': {
      const pearls = [[60, 228], [84, 236], [108, 230], [72, 210], [98, 214], [120, 222], [50, 208]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${acc}"/>`).join('');
      return svg(
        '0 0 170 280',
        `<rect x="92" y="4" width="16" height="120" rx="6" fill="${acc}" transform="rotate(12 100 64)"/><path d="M26 74 L40 266 H130 L144 74 Z" fill="${c2}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><path d="M32 120 L40 262 H130 L138 120 Z" fill="${c1}"/>${pearls}<ellipse cx="85" cy="74" rx="62" ry="12" fill="#FFFFFF" stroke="${out}" stroke-width="4"/><path d="M50 150 C 70 140, 100 160, 120 148" stroke="#FFFFFF" stroke-width="3" opacity="0.4" fill="none"/>`
      );
    }
    case 'food-burger':
      return svg(
        '0 0 260 220',
        `<path d="M24 100 C 24 30, 236 30, 236 100 Z" fill="${c1}" stroke="${out}" stroke-width="4"/>${[[80, 60], [130, 48], [180, 62], [110, 78], [160, 80]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3" fill="#FFF7ED"/>`).join('')}<path d="M16 108 Q 40 92 60 110 T 110 108 T 160 110 T 210 108 T 246 108 V120 H16 Z" fill="${c2}" stroke="${out}" stroke-width="3"/><rect x="20" y="118" width="220" height="16" rx="6" fill="#FACC15" stroke="${out}" stroke-width="3"/><rect x="18" y="132" width="224" height="30" rx="14" fill="#7C2D12" stroke="${out}" stroke-width="4"/><path d="M30 162 L40 152 H220 L230 162 Z" fill="${acc}"/><path d="M24 166 H236 C 236 200, 24 200, 24 166 Z" fill="${c1}" stroke="${out}" stroke-width="4"/>`
      );
    case 'food-pizza-slice':
      return svg(
        '0 0 230 240',
        `<path d="M20 40 Q 115 0 210 40 L115 232 Z" fill="${c1}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><path d="M14 36 Q 115 -8 216 36 L208 56 Q 115 18 22 56 Z" fill="${acc}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/>${[[80, 80], [140, 84], [110, 130], [96, 180], [150, 130]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c2}" stroke="${out}" stroke-width="2"/>`).join('')}<path d="M60 110 Q 62 130 58 140" stroke="${c1}" stroke-width="10" stroke-linecap="round"/>`
      );
    case 'food-donut': {
      const sprinkles = Array.from({ length: 14 }, (_, i) => {
        const a = (i / 14) * Math.PI * 2;
        const r = 64 + (i % 3) * 8;
        const x = 110 + Math.cos(a) * r;
        const y = 110 + Math.sin(a) * r;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="12" height="4" rx="2" fill="${['#FDE047', '#38BDF8', '#FFFFFF', '#A3E635'][i % 4]}" transform="rotate(${i * 47} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
      }).join('');
      return svg(
        '0 0 220 220',
        `<circle cx="110" cy="110" r="100" fill="${c2}" stroke="${out}" stroke-width="4"/><path d="M110 20 C 170 20, 206 60, 204 108 C 200 130, 186 120, 180 140 C 172 166, 150 150, 138 172 C 120 200, 96 176, 80 186 C 52 200, 40 172, 30 160 C 10 136, 18 116, 16 100 C 16 60, 56 20, 110 20 Z" fill="${c1}" stroke="${out}" stroke-width="3"/>${sprinkles}<circle cx="110" cy="110" r="32" fill="#FFFFFF" stroke="${out}" stroke-width="4"/>`
      );
    }
    case 'food-ice-cream':
      return svg(
        '0 0 170 280',
        `<path d="M30 130 L85 274 L140 130 Z" fill="${acc}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/><path d="M42 160 L120 140 M50 190 L112 170 M60 220 L104 204 M128 160 L50 140 M120 190 L58 170" stroke="${out}" stroke-width="2.5" opacity="0.5"/><circle cx="85" cy="70" r="46" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M22 130 C 10 100, 50 90, 60 100 C 70 84, 110 84, 116 100 C 130 88, 160 106, 148 130 Z" fill="${c2}" stroke="${out}" stroke-width="4"/><circle cx="85" cy="22" r="10" fill="#EF4444" stroke="${out}" stroke-width="3"/><ellipse cx="68" cy="56" rx="8" ry="14" fill="#FFFFFF" opacity="0.5"/>`
      );
    case 'food-cupcake':
      return svg(
        '0 0 200 240',
        `<path d="M36 128 L54 232 H146 L164 128 Z" fill="${c2}" stroke="${out}" stroke-width="4" stroke-linejoin="round"/>${[0, 1, 2, 3, 4].map((i) => `<line x1="${62 + i * 19}" y1="132" x2="${68 + i * 16}" y2="228" stroke="${out}" stroke-width="2" opacity="0.4"/>`).join('')}<path d="M26 132 C 10 110, 30 86, 54 92 C 50 60, 90 50, 100 66 C 112 46, 154 56, 148 90 C 174 86, 190 112, 174 132 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><circle cx="100" cy="42" r="16" fill="${acc}" stroke="${out}" stroke-width="3"/><path d="M100 26 C 104 14, 116 10, 120 8" stroke="${out}" stroke-width="3" fill="none"/>${[[64, 108], [96, 96], [130, 106], [116, 80], [80, 84]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="10" height="4" rx="2" fill="${['#FDE047', '#FFFFFF', '#A3E635'][i % 3]}" transform="rotate(${i * 50} ${x} ${y})"/>`).join('')}`
      );
    case 'food-noodle-bowl':
      return svg(
        '0 0 260 220',
        `<line x1="150" y1="10" x2="200" y2="120" stroke="${acc}" stroke-width="8" stroke-linecap="round"/><line x1="176" y1="6" x2="214" y2="118" stroke="${acc}" stroke-width="8" stroke-linecap="round"/><ellipse cx="130" cy="110" rx="114" ry="26" fill="${c2}" stroke="${out}" stroke-width="4"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${50 + i * 28} 110 q 8 -20 16 0 t 16 0" fill="none" stroke="#FDE68A" stroke-width="4"/>`).join('')}<circle cx="96" cy="102" r="12" fill="#FFFFFF" stroke="${out}" stroke-width="2"/><circle cx="96" cy="102" r="6" fill="#FACC15"/><path d="M16 110 C 20 190, 240 190, 244 110 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M40 140 H220" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="14 10" opacity="0.8"/><rect x="96" y="186" width="68" height="14" rx="5" fill="${c1}" stroke="${out}" stroke-width="3"/>`
      );

    // ---------------------------------------------------------------- Sports & Games
    case 'sport-basketball':
      return svg(
        '0 0 220 220',
        `<circle cx="110" cy="110" r="100" fill="${c1}" stroke="${out}" stroke-width="5"/><path d="M10 110 H210 M110 10 V210" stroke="${c2}" stroke-width="5"/><path d="M40 38 C 80 80, 80 140, 40 182 M180 38 C 140 80, 140 140, 180 182" fill="none" stroke="${c2}" stroke-width="5"/><ellipse cx="76" cy="60" rx="20" ry="10" fill="#FFFFFF" opacity="0.25" transform="rotate(-30 76 60)"/>`
      );
    case 'sport-volleyball':
      return svg(
        '0 0 220 220',
        `<circle cx="110" cy="110" r="100" fill="${c1}" stroke="${out}" stroke-width="5"/><path d="M110 10 C 150 60, 150 110, 110 110 C 60 110, 30 140, 22 160" fill="${c2}" opacity="0.9" stroke="${out}" stroke-width="4"/><path d="M110 110 C 130 150, 180 170, 200 150" fill="none" stroke="${out}" stroke-width="4"/><path d="M110 110 C 160 100, 196 70, 196 60 L 208 100 C 190 120, 150 130, 110 110 Z" fill="${acc}" stroke="${out}" stroke-width="4"/>`
      );
    case 'sport-trophy-star':
      return svg(
        '0 0 220 260',
        `<path d="M50 30 H170 V90 C170 140 140 166 110 168 C 80 166 50 140 50 90 Z" fill="${c1}" stroke="${out}" stroke-width="5"/><path d="M50 50 H20 C 16 92, 40 112, 62 116 M170 50 H200 C 204 92, 180 112, 158 116" fill="none" stroke="${c1}" stroke-width="10" stroke-linecap="round"/><polygon points="${starPoints(110, 92, 30, 13, 5)}" fill="${acc}"/><rect x="96" y="166" width="28" height="36" fill="${c2}" stroke="${out}" stroke-width="4"/><rect x="62" y="200" width="96" height="22" rx="4" fill="${c2}" stroke="${out}" stroke-width="4"/><rect x="48" y="220" width="124" height="28" rx="6" fill="${c1}" stroke="${out}" stroke-width="4"/><path d="M66 40 C 62 70, 66 100, 80 124" stroke="#FFFFFF" stroke-width="6" opacity="0.45" fill="none" stroke-linecap="round"/>`
      );
    case 'sport-medal-gold':
      return svg(
        '0 0 190 260',
        `<path d="M50 6 H90 L110 100 H70 Z" fill="${c2}" stroke="${out}" stroke-width="3"/><path d="M140 6 H100 L80 100 H120 Z" fill="${acc}" stroke="${out}" stroke-width="3"/><circle cx="95" cy="170" r="76" fill="${c1}" stroke="${out}" stroke-width="5"/><circle cx="95" cy="170" r="56" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.55"/><text x="95" y="196" text-anchor="middle" font-family="Anton, ${FONT}" font-size="72" fill="${out}">${label.slice(0, 2)}</text>`
      );
    case 'game-controller':
      return svg(
        '0 0 280 180',
        `<path d="M70 30 H210 C 250 30, 274 90, 270 140 C 266 176, 226 180, 206 150 L188 124 H92 L74 150 C 54 180, 14 176, 10 140 C 6 90, 30 30, 70 30 Z" fill="${c1}" stroke="${out}" stroke-width="5"/><rect x="58" y="72" width="16" height="50" rx="4" fill="${out}"/><rect x="41" y="89" width="50" height="16" rx="4" fill="${out}"/><circle cx="200" cy="74" r="11" fill="${c2}"/><circle cx="224" cy="98" r="11" fill="${acc}"/><circle cx="176" cy="98" r="11" fill="#FACC15"/><circle cx="200" cy="122" r="11" fill="#22C55E"/><rect x="118" y="76" width="18" height="8" rx="4" fill="${out}" opacity="0.6"/><rect x="144" y="76" width="18" height="8" rx="4" fill="${out}" opacity="0.6"/>`
      );
    case 'game-dice': {
      const pip = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="9" fill="${acc}"/>`;
      return svg(
        '0 0 240 200',
        `<g transform="rotate(-12 70 110)"><rect x="12" y="52" width="110" height="110" rx="20" fill="${c1}" stroke="${out}" stroke-width="5"/>${pip(42, 82)}${pip(92, 132)}${pip(67, 107)}</g><g transform="rotate(10 170 90)"><rect x="118" y="34" width="110" height="110" rx="20" fill="${c2}" stroke="${out}" stroke-width="5"/>${[[146, 62], [200, 62], [146, 116], [200, 116]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#FFFFFF"/>`).join('')}</g>`
      );
    }

    // ---------------------------------------------------------------- Events & Music
    case 'event-ticket':
      return svg(
        '0 0 340 160',
        `<path d="M10 14 H330 V60 a20 20 0 0 0 0 40 V146 H10 V100 a20 20 0 0 0 0 -40 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><line x1="250" y1="20" x2="250" y2="140" stroke="${out}" stroke-width="3" stroke-dasharray="8 6"/><rect x="28" y="30" width="206" height="100" rx="8" fill="${c2}"/><text x="131" y="92" text-anchor="middle" font-family="Anton, ${FONT}" font-size="36" letter-spacing="2" fill="${acc}">${label.slice(0, 12)}</text><text x="290" y="88" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="22" fill="${acc}" transform="rotate(-90 290 80)">No. 001</text>`
      );
    case 'event-microphone':
      return svg(
        '0 0 160 280',
        `<rect x="48" y="10" width="64" height="104" rx="32" fill="${c1}" stroke="${out}" stroke-width="5"/>${[30, 46, 62, 78, 94].map((y) => `<line x1="54" y1="${y}" x2="106" y2="${y}" stroke="${c2}" stroke-width="3" opacity="0.8"/>`).join('')}<rect x="44" y="104" width="72" height="16" rx="6" fill="${acc}" stroke="${out}" stroke-width="4"/><path d="M28 86 C 28 150, 132 150, 132 86" fill="none" stroke="${out}" stroke-width="6" stroke-linecap="round"/><rect x="74" y="140" width="12" height="96" fill="${out}"/><ellipse cx="80" cy="250" rx="52" ry="14" fill="${out}"/>`
      );
    case 'event-music-notes':
      return svg(
        '0 0 240 200',
        `<path d="M70 150 V40 L180 18 V128" fill="none" stroke="${out}" stroke-width="8" stroke-linejoin="round"/><path d="M70 40 L180 18 V46 L70 68 Z" fill="${out}"/><ellipse cx="52" cy="152" rx="26" ry="19" fill="${c1}" stroke="${out}" stroke-width="4" transform="rotate(-18 52 152)"/><ellipse cx="162" cy="130" rx="26" ry="19" fill="${c2}" stroke="${out}" stroke-width="4" transform="rotate(-18 162 130)"/><path d="M212 64 V150" stroke="${out}" stroke-width="6"/><ellipse cx="200" cy="154" rx="16" ry="12" fill="${c1}" stroke="${out}" stroke-width="3" transform="rotate(-18 200 154)"/><path d="M212 64 C 226 76, 236 92, 226 108" fill="none" stroke="${out}" stroke-width="5"/>`
      );
    case 'event-spotlight':
      return svg(
        '0 0 240 300',
        `<defs><linearGradient id="${uid}-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}" stop-opacity="0.95"/><stop offset="1" stop-color="${c1}" stop-opacity="0.15"/></linearGradient></defs><path d="M96 70 L10 290 H230 L144 70 Z" fill="url(#${uid}-beam)"/><ellipse cx="120" cy="286" rx="110" ry="12" fill="${c1}" opacity="0.5"/><rect x="82" y="16" width="76" height="58" rx="12" fill="${c2}" stroke="${out}" stroke-width="4"/><ellipse cx="120" cy="74" rx="30" ry="8" fill="${c1}"/><path d="M98 16 L120 0 L142 16" fill="none" stroke="${out}" stroke-width="4"/>`
      );
    case 'event-date-block': {
      const parts = (rawLabel || 'DEC 20').trim().split(/\s+/);
      const month = esc((parts[0] || 'DEC').toUpperCase().slice(0, 4));
      const day = esc((parts[1] || '20').slice(0, 3));
      return svg(
        '0 0 180 200',
        `<rect x="8" y="16" width="164" height="176" rx="18" fill="${c2}" stroke="${out}" stroke-width="4"/><path d="M8 34 a18 18 0 0 1 18 -18 H154 a18 18 0 0 1 18 18 V66 H8 Z" fill="${c1}" stroke="${out}" stroke-width="4"/><rect x="44" y="4" width="12" height="28" rx="6" fill="${out}"/><rect x="124" y="4" width="12" height="28" rx="6" fill="${out}"/><text x="90" y="56" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="26" letter-spacing="3" fill="#FFFFFF">${month}</text><text x="90" y="160" text-anchor="middle" font-family="Anton, ${FONT}" font-size="84" fill="${acc}">${day}</text>`
      );
    }
    case 'event-party-hat': {
      const dots = [[90, 80], [70, 140], [112, 150], [60, 200], [130, 196], [96, 112]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${c2}"/>`).join('');
      return svg(
        '0 0 180 240',
        `<path d="M90 20 L160 220 H20 Z" fill="${c1}" stroke="${out}" stroke-width="5" stroke-linejoin="round"/><path d="M58 112 L122 112 M40 166 L140 166" stroke="${acc}" stroke-width="10"/>${dots}<path d="M18 222 Q 34 206 50 222 T 82 222 T 114 222 T 146 222 T 164 222" fill="none" stroke="${acc}" stroke-width="10" stroke-linecap="round"/><circle cx="90" cy="20" r="16" fill="${acc}" stroke="${out}" stroke-width="4"/>`
      );
    }
    default:
      return null;
  }
}
