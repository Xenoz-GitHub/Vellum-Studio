import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  FileText,
  Image as ImageIcon,
  ListOrdered,
  Loader2,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAppStore } from '../state/useAppStore';
import type { PresentationDocument, SlideOutlineItem } from '../core/schema';
import {
  DESIGN_FORMATS,
  DESIGN_STYLES,
  SMART_PALETTES,
  getDesignFormat,
  type DesignFormatId,
  type DesignStyleId,
} from '../core/design-formats';
import { FitSlide } from '../components/renderer/FitSlide';

interface UploadedAssetItem {
  id: string;
  filename: string;
  mimeType: string;
  kind: string;
  publicUrl: string;
  extractedText: string;
}

interface OutlinePlan {
  title: string;
  description: string;
  audience: string;
  tone: string;
  suggestedThemeId: string;
  outline: SlideOutlineItem[];
  sourceRefs: { sourceId: string; filename: string; excerpt: string }[];
  modelUsed?: string;
}

interface Variation {
  seed: number;
  document: PresentationDocument;
}

const LAYOUT_OPTIONS: Array<{ id: string; label: string }> = [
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

const LEGACY_TO_SMART: Record<string, string> = {
  'title-hero': 'cover',
  'split-media': 'image-split',
  'editorial-columns': 'cards',
  'data-chart-split': 'chart-split',
  'comparison-two-col': 'comparison',
  'timeline-horizontal': 'timeline',
  'editorial-quote': 'quote',
};

const EXTRA_EXAMPLES: Partial<Record<DesignFormatId, string[]>> = {
  presentation: [
    'Climate change lesson for Grade 10 students: causes, effects, and what we can do',
    'Pitch deck for a food delivery app for small Filipino eateries',
  ],
  pubmat: [
    "We're hiring! Graphic designer and social media manager, apply at jobs@kapekalye.ph",
    'Christmas party of the Computer Science Society, December 18 at 5PM, CICS Lobby',
  ],
  'social-post': ['Monday motivation: small steps every day lead to big results'],
  poster: ['Blood donation drive, July 12, 8AM-3PM at Covered Court. Save a life, donate blood!'],
  certificate: ['Certificate of Participation awarded to Juan Dela Cruz for the 2027 Regional Science Fair'],
};

function FormatThumb({ width, height, active }: { width: number; height: number; active: boolean }) {
  const max = 34;
  const r = width / height;
  const w = r >= 1 ? max : Math.round(max * r);
  const h = r >= 1 ? Math.round(max / r) : max;
  return (
    <span className="w-10 h-10 flex items-center justify-center shrink-0" aria-hidden="true">
      <span
        className={`block rounded-[4px] border-2 ${active ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]'}`}
        style={{ width: w, height: h }}
      />
    </span>
  );
}

export function GeneratorStudioPage() {
  const { profile, isDemo, navigate, enterDemoWorkspace } = useAppStore();

  const [format, setFormat] = useState<DesignFormatId>(() => {
    try {
      const saved = sessionStorage.getItem('vellum_quick_format') as DesignFormatId | null;
      if (saved) sessionStorage.removeItem('vellum_quick_format');
      return saved && DESIGN_FORMATS.some((f) => f.id === saved) ? saved : 'presentation';
    } catch {
      return 'presentation';
    }
  });
  const [prompt, setPrompt] = useState(() => {
    try {
      const saved = sessionStorage.getItem('vellum_quick_prompt') || '';
      if (saved) sessionStorage.removeItem('vellum_quick_prompt');
      return saved;
    } catch {
      return '';
    }
  });
  const fmt = getDesignFormat(format);
  const [style, setStyle] = useState<DesignStyleId>('auto');
  const [paletteId, setPaletteId] = useState<string>('');
  const [pageCount, setPageCount] = useState<number>(fmt.defaultPages);
  const [category, setCategory] = useState('Business');

  const [images, setImages] = useState<UploadedAssetItem[]>([]);
  const [sources, setSources] = useState<UploadedAssetItem[]>([]);
  const [uploading, setUploading] = useState<'images' | 'sources' | null>(null);

  const [variations, setVariations] = useState<Variation[]>([]);
  const [selectedSeed, setSelectedSeed] = useState<number | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Outline-first flow for presentations
  const [mode, setMode] = useState<'design' | 'outline'>('design');
  const [buildingOutline, setBuildingOutline] = useState(false);
  const [composing, setComposing] = useState(false);
  const [jobId, setJobId] = useState<string | undefined>();
  const [plan, setPlan] = useState<OutlinePlan | null>(null);

  const previewRef = useRef<HTMLDivElement>(null);
  const previewRequest = useRef(0);

  useEffect(() => {
    setPageCount(getDesignFormat(format).defaultPages);
    setVariations([]);
    setSelectedSeed(null);
  }, [format]);

  const ensureWorkspaceSession = async () => {
    if (!profile && !isDemo) {
      await enterDemoWorkspace();
    }
  };

  const examples = useMemo(() => [fmt.examplePrompt, ...(EXTRA_EXAMPLES[format] || [])], [fmt, format]);

  const requestBody = (seed?: number) => ({
    prompt: prompt.trim(),
    format,
    style,
    paletteId: paletteId || undefined,
    pageCount: fmt.multiPage ? pageCount : 1,
    category,
    seed,
    imageAssets: images.map((a) => a.publicUrl),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'images' | 'sources') => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    setUploading(target);
    try {
      await ensureWorkspaceSession();
      for (const file of files) {
        const form = new FormData();
        form.append('file', file);
        const res = await apiFetch<{ asset: any; publicUrl: string }>('/api/uploads', { method: 'POST', body: form });
        const item: UploadedAssetItem = {
          id: res.asset.id,
          filename: res.asset.filename,
          mimeType: res.asset.mimeType,
          kind: res.asset.kind,
          publicUrl: res.publicUrl,
          extractedText: res.asset.extractedText || '',
        };
        if (target === 'images') setImages((prev) => [...prev, item]);
        else setSources((prev) => [...prev, item]);
      }
    } catch (err: any) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(null);
      e.target.value = '';
    }
  };

  const generatePreviews = async () => {
    if (prompt.trim().length < 3) {
      setError('Describe what you want to create first — e.g. an event, topic or announcement.');
      return;
    }
    setError(null);
    setPreviewing(true);
    const requestId = ++previewRequest.current;
    const base = Math.floor(Math.random() * 1_000_000_000);
    const seeds = [base, base + 7919, base + 15887];
    try {
      const results = await Promise.all(
        seeds.map((seed) =>
          apiFetch<{ document: PresentationDocument; seed: number }>('/api/generate/preview', {
            method: 'POST',
            body: JSON.stringify(requestBody(seed)),
          })
        )
      );
      if (requestId !== previewRequest.current) return;
      setVariations(results.map((r) => ({ seed: r.seed, document: r.document })));
      setSelectedSeed(results[0]?.seed ?? null);
      window.setTimeout(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    } catch (err: any) {
      setError(err.message || 'Could not generate previews.');
    } finally {
      if (requestId === previewRequest.current) setPreviewing(false);
    }
  };

  const openInEditor = async (seed?: number | null) => {
    if (prompt.trim().length < 3) {
      setError('Describe what you want to create first.');
      return;
    }
    setError(null);
    setGenerating(true);
    try {
      await ensureWorkspaceSession();
      const res = await apiFetch<{ presentation: { id: string } }>('/api/generate', {
        method: 'POST',
        body: JSON.stringify(requestBody(seed ?? undefined)),
      });
      navigate({ page: 'editor', id: res.presentation.id });
    } catch (err: any) {
      setError(err.message || 'Generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const buildOutline = async () => {
    if (prompt.trim().length < 3) {
      setError('Describe your presentation topic first.');
      return;
    }
    setError(null);
    setBuildingOutline(true);
    try {
      await ensureWorkspaceSession();
      const res = await apiFetch<{ jobId: string; plan: OutlinePlan }>('/api/ai/outline', {
        method: 'POST',
        body: JSON.stringify({
          prompt,
          slideCount: pageCount,
          category,
          sourceAssetIds: sources.map((a) => a.id),
          referenceAssetIds: [],
        }),
      });
      setJobId(res.jobId);
      setPlan({
        ...res.plan,
        outline: res.plan.outline.map((o) => ({ ...o, layoutPattern: LEGACY_TO_SMART[o.layoutPattern] || o.layoutPattern })),
      });
      if (!paletteId && res.plan.suggestedThemeId && SMART_PALETTES.some((p) => p.id === res.plan.suggestedThemeId)) {
        setPaletteId(res.plan.suggestedThemeId);
      }
      setMode('outline');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setError(err.message || 'Outline generation failed.');
    } finally {
      setBuildingOutline(false);
    }
  };

  const updateOutlineSlide = (idx: number, patch: Partial<SlideOutlineItem>) => {
    if (!plan) return;
    setPlan({ ...plan, outline: plan.outline.map((item, i) => (i === idx ? { ...item, ...patch } : item)) });
  };

  const moveOutlineSlide = (idx: number, dir: -1 | 1) => {
    if (!plan) return;
    const target = idx + dir;
    if (target < 0 || target >= plan.outline.length) return;
    const next = [...plan.outline];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    setPlan({ ...plan, outline: next.map((s, o) => ({ ...s, order: o })) });
  };

  const composeFromOutline = async () => {
    if (!plan) return;
    setComposing(true);
    setError(null);
    try {
      await ensureWorkspaceSession();
      const res = await apiFetch<{ presentation: { id: string } }>('/api/ai/compose', {
        method: 'POST',
        body: JSON.stringify({
          jobId,
          title: plan.title,
          description: plan.description,
          category,
          themeId: paletteId || 'auto',
          paletteId: paletteId || undefined,
          style,
          prompt,
          outline: plan.outline.map((o, i) => ({ ...o, order: i })),
          imageAssets: images.map((a) => a.publicUrl),
          sourceRefs: plan.sourceRefs || [],
        }),
      });
      navigate({ page: 'editor', id: res.presentation.id });
    } catch (err: any) {
      setError(err.message || 'Failed to compose presentation.');
    } finally {
      setComposing(false);
    }
  };

  const chip = (active: boolean) =>
    `inline-flex items-center gap-1.5 px-3 h-9 rounded-full border text-xs font-semibold transition-colors ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
        : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
    }`;

  // ---------------------------------------------------------------- Outline mode
  if (mode === 'outline' && plan) {
    return (
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setMode('design')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Generate
            </button>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Review your outline</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Edit titles, points and layouts. Every slide stays fully editable after it’s composed.
            </p>
          </div>
          <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
            {plan.outline.length} slides · {plan.tone}
          </div>
        </div>

        {error && <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm">{error}</div>}

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <label htmlFor="plan-title" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            Deck title
          </label>
          <input
            id="plan-title"
            type="text"
            value={plan.title}
            onChange={(e) => setPlan({ ...plan, title: e.target.value })}
            className="w-full text-lg sm:text-xl font-display font-bold bg-transparent border-b border-[var(--border-hairline)] pb-1 focus:outline-none focus:border-[var(--accent)]"
          />
        </div>

        <ol className="space-y-3">
          {plan.outline.map((sl, idx) => (
            <li key={sl.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className="text-xs font-mono-tabular font-semibold text-[var(--accent)] w-6">{String(idx + 1).padStart(2, '0')}</span>
                <input
                  type="text"
                  value={sl.title}
                  aria-label={`Slide ${idx + 1} title`}
                  onChange={(e) => updateOutlineSlide(idx, { title: e.target.value })}
                  className="flex-1 min-w-[160px] font-semibold text-sm sm:text-base bg-transparent border-b border-transparent focus:border-[var(--border-strong)] focus:outline-none"
                />
                <div className="flex items-center gap-1.5 w-full sm:w-auto">
                  <select
                    aria-label={`Slide ${idx + 1} layout`}
                    value={sl.layoutPattern}
                    onChange={(e) => updateOutlineSlide(idx, { layoutPattern: e.target.value })}
                    className="flex-1 sm:flex-none h-9 px-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                  >
                    {LAYOUT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <button type="button" aria-label={`Move slide ${idx + 1} up`} onClick={() => moveOutlineSlide(idx, -1)} disabled={idx === 0} className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[var(--border-hairline)] disabled:opacity-30">
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" aria-label={`Move slide ${idx + 1} down`} onClick={() => moveOutlineSlide(idx, 1)} disabled={idx === plan.outline.length - 1} className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[var(--border-hairline)] disabled:opacity-30">
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove slide ${idx + 1}`}
                    onClick={() => plan.outline.length > 1 && setPlan({ ...plan, outline: plan.outline.filter((_, i) => i !== idx).map((s, o) => ({ ...s, order: o })) })}
                    className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-muted)] hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <textarea
                rows={Math.min(5, Math.max(2, sl.keyPoints.length))}
                aria-label={`Slide ${idx + 1} key points`}
                value={sl.keyPoints.join('\n')}
                onChange={(e) => updateOutlineSlide(idx, { keyPoints: e.target.value.split('\n') })}
                onBlur={(e) => updateOutlineSlide(idx, { keyPoints: e.target.value.split('\n').map((s) => s.trim()).filter(Boolean) })}
                placeholder="One key point per line…"
                className="w-full p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs sm:text-sm leading-relaxed"
              />
            </li>
          ))}
        </ol>

        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
          <h2 className="font-semibold text-sm">Look &amp; feel</h2>
          <StyleAndPalettePicker style={style} setStyle={setStyle} paletteId={paletteId} setPaletteId={setPaletteId} chip={chip} />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() =>
              setPlan({
                ...plan,
                outline: [
                  ...plan.outline,
                  { id: `slide-${Date.now()}`, order: plan.outline.length, title: `New Slide ${plan.outline.length + 1}`, purpose: 'Supporting point', layoutPattern: 'cards', semanticType: 'argument', keyPoints: ['Key point'] },
                ],
              })
            }
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-[var(--border-hairline)] text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> Add slide
          </button>
          <button
            type="button"
            onClick={composeFromOutline}
            disabled={composing}
            className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-lg bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60"
          >
            {composing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
            {composing ? 'Designing your slides…' : 'Design my presentation'}
          </button>
        </div>
      </main>
    );
  }

  // ---------------------------------------------------------------- Design mode
  return (
    <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => navigate({ page: 'dashboard' })}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Workspace
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">What do you want to create?</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Describe it in plain words. Vellum designs it in seconds — free, unlimited, fully editable.
          </p>
        </div>
      </div>

      {error && <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-900 text-sm" role="alert">{error}</div>}

      {/* Format picker */}
      <section aria-labelledby="format-heading" className="space-y-3">
        <h2 id="format-heading" className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          1 · Format
        </h2>
        <div className="flex sm:grid sm:grid-cols-3 lg:grid-cols-5 gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x">
          {DESIGN_FORMATS.map((f) => {
            const active = f.id === format;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                aria-pressed={active}
                className={`snap-start shrink-0 w-[160px] sm:w-auto flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
                  active ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                }`}
              >
                <FormatThumb width={f.width} height={f.height} active={active} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold truncate">{f.shortLabel}</span>
                  <span className="block text-[11px] text-[var(--text-muted)] truncate">
                    {f.width}×{f.height}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-[var(--text-secondary)]">{fmt.description}</p>
      </section>

      <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
        {/* Brief */}
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
          <div>
            <label htmlFor="design-prompt" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
              2 · Describe it
            </label>
            <textarea
              id="design-prompt"
              rows={5}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) generatePreviews();
              }}
              placeholder={`e.g. ${fmt.examplePrompt}`}
              className="w-full p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm leading-relaxed focus:outline-none focus:border-[var(--accent)]"
            />
            <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
              Tip: include dates, times, venues, prices, links or bullet points (one per line) — they’re detected automatically.
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Try an example</div>
            <div className="flex flex-wrap gap-2">
              {examples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setPrompt(ex)}
                  className="text-left text-xs px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] max-w-full"
                >
                  <span className="line-clamp-2">{ex}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{uploading === 'images' ? 'Uploading…' : 'Add your photos'}</span>
              <input type="file" multiple accept=".png,.jpg,.jpeg,.webp" onChange={(e) => handleUpload(e, 'images')} className="sr-only" aria-label="Upload photos to include" />
            </label>
            {format === 'presentation' && (
              <label className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading === 'sources' ? 'Uploading…' : 'Use documents (PDF, DOCX, PPTX)'}</span>
                <input type="file" multiple accept=".pdf,.docx,.pptx,.txt,.md,.csv" onChange={(e) => handleUpload(e, 'sources')} className="sr-only" aria-label="Upload source documents" />
              </label>
            )}
          </div>
          {(images.length > 0 || sources.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {images.map((a) => (
                <div key={a.id} className="relative w-14 h-14 rounded-lg overflow-hidden border border-[var(--border-hairline)]">
                  <img src={a.publicUrl} alt={a.filename} className="w-full h-full object-cover" />
                  <button type="button" aria-label={`Remove ${a.filename}`} onClick={() => setImages((p) => p.filter((x) => x.id !== a.id))} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {sources.map((a) => (
                <span key={a.id} className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--border-hairline)] text-xs">
                  <FileText className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span className="max-w-[160px] truncate">{a.filename}</span>
                  <button type="button" aria-label={`Remove ${a.filename}`} onClick={() => setSources((p) => p.filter((x) => x.id !== a.id))} className="text-[var(--text-muted)] hover:text-red-600">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Options */}
        <aside className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">3 · Style</div>
          <StyleAndPalettePicker style={style} setStyle={setStyle} paletteId={paletteId} setPaletteId={setPaletteId} chip={chip} />

          {fmt.multiPage && (
            <div>
              <label htmlFor="page-count" className="flex justify-between text-xs font-semibold mb-1.5">
                <span>{format === 'presentation' ? 'Slides' : 'Pages (carousel)'}</span>
                <span className="font-mono-tabular text-[var(--accent)]">{pageCount}</span>
              </label>
              <input
                id="page-count"
                type="range"
                min={1}
                max={fmt.maxPages}
                value={pageCount}
                onChange={(e) => setPageCount(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
            </div>
          )}

          {format === 'presentation' && (
            <div>
              <label htmlFor="deck-category" className="block text-xs font-semibold mb-1.5">
                Presentation type
              </label>
              <select
                id="deck-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
              >
                {['Business', 'Pitch decks', 'Reports', 'Research', 'Education', 'Marketing', 'Portfolio', 'Editorial'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </aside>
      </div>

      {/* Actions */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-end">
        {format === 'presentation' && (
          <button
            type="button"
            onClick={buildOutline}
            disabled={buildingOutline}
            className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-semibold hover:bg-[var(--bg-subtle)] disabled:opacity-60"
          >
            {buildingOutline ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListOrdered className="w-4 h-4" />}
            {buildingOutline ? 'Writing outline…' : sources.length > 0 ? 'Build outline from my documents' : 'Edit outline first'}
          </button>
        )}
        <button
          type="button"
          onClick={generatePreviews}
          disabled={previewing}
          className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60 shadow-sm"
        >
          {previewing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          {previewing ? 'Designing 3 options…' : variations.length ? 'Regenerate options' : 'Generate designs'}
        </button>
      </div>

      {/* Variations */}
      {variations.length > 0 && (
        <section ref={previewRef} aria-labelledby="variations-heading" className="space-y-4 scroll-mt-20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="variations-heading" className="font-display text-xl font-bold">
              Pick a design
            </h2>
            <button type="button" onClick={generatePreviews} disabled={previewing} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] disabled:opacity-50">
              <Shuffle className="w-4 h-4" /> Shuffle
            </button>
          </div>
          <div className={`grid gap-4 ${fmt.width >= fmt.height ? 'sm:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3'}`}>
            {variations.map((v, i) => {
              const active = v.seed === selectedSeed;
              const first = v.document.slides[0];
              return (
                <button
                  key={v.seed}
                  type="button"
                  onClick={() => setSelectedSeed(v.seed)}
                  aria-pressed={active}
                  className={`group text-left rounded-2xl border p-2 sm:p-3 transition-all ${
                    active ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40 bg-[var(--accent-soft)]' : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="rounded-xl overflow-hidden bg-[var(--bg-canvas)]">
                    <FitSlide slide={first} tokens={v.document.tokens} width={v.document.width} height={v.document.height} maxHeight={fmt.height > fmt.width ? 520 : undefined} />
                  </div>
                  <div className="flex items-center justify-between mt-2 px-1">
                    <span className="text-xs font-semibold">
                      Option {i + 1} · <span className="text-[var(--text-secondary)] font-normal">{v.document.tokens.name}</span>
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {v.document.slides.length} {v.document.slides.length === 1 ? 'page' : format === 'presentation' ? 'slides' : 'pages'}
                    </span>
                  </div>
                  {active && v.document.slides.length > 1 && (
                    <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
                      {v.document.slides.slice(1, 8).map((s) => (
                        <div key={s.id} className="w-24 shrink-0 rounded-md overflow-hidden border border-[var(--border-hairline)]">
                          <FitSlide slide={s} tokens={v.document.tokens} width={v.document.width} height={v.document.height} />
                        </div>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
            <button
              type="button"
              onClick={generatePreviews}
              disabled={previewing}
              className="inline-flex items-center justify-center gap-2 px-5 min-h-[48px] rounded-xl border border-[var(--border-strong)] text-sm font-semibold disabled:opacity-60"
            >
              <RefreshCw className="w-4 h-4" /> More options
            </button>
            <button
              type="button"
              onClick={() => openInEditor(selectedSeed)}
              disabled={generating || selectedSeed === null}
              className="inline-flex items-center justify-center gap-2 px-6 min-h-[48px] rounded-xl bg-[var(--accent)] text-white text-sm font-semibold hover:bg-[var(--accent-hover)] disabled:opacity-60"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {generating ? 'Opening editor…' : 'Edit this design'}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function StyleAndPalettePicker({
  style,
  setStyle,
  paletteId,
  setPaletteId,
  chip,
}: {
  style: DesignStyleId;
  setStyle: (s: DesignStyleId) => void;
  paletteId: string;
  setPaletteId: (p: string) => void;
  chip: (active: boolean) => string;
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-xs font-semibold mb-2">Visual style</div>
        <div className="flex flex-wrap gap-1.5">
          {DESIGN_STYLES.map((s) => (
            <button key={s.id} type="button" onClick={() => setStyle(s.id)} aria-pressed={style === s.id} title={s.description} className={chip(style === s.id)}>
              {style === s.id && <Check className="w-3 h-3" />}
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <div className="text-xs font-semibold mb-2">Color palette</div>
        <div className="grid grid-cols-6 sm:grid-cols-7 lg:grid-cols-6 gap-1.5">
          <button
            type="button"
            onClick={() => setPaletteId('')}
            aria-pressed={paletteId === ''}
            title="Auto — matched to your topic"
            className={`h-9 rounded-lg border text-[10px] font-bold flex items-center justify-center ${paletteId === '' ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-[var(--border-hairline)]'}`}
          >
            AUTO
          </button>
          {SMART_PALETTES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPaletteId(p.id)}
              aria-pressed={paletteId === p.id}
              aria-label={`${p.name} palette`}
              title={p.name}
              className={`h-9 rounded-lg overflow-hidden border flex ${paletteId === p.id ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/40' : 'border-black/10'}`}
              style={{ background: p.background }}
            >
              <span className="flex-1" style={{ background: p.background }} />
              <span className="w-1/4" style={{ background: p.accent }} />
              <span className="w-1/4" style={{ background: p.accent2 }} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
