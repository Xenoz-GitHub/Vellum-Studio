import { useEffect, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { useAppStore } from '../../state/useAppStore';
import { goToPublicSection } from '../../lib/public-navigation';

export function VellumMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="var(--vl-signal)" />
      <path d="M8.5 9.5 L16 23 L23.5 9.5" fill="none" stroke="var(--vl-signal-ink)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="23.5" cy="9.5" r="2.6" fill="var(--vl-sun)" />
    </svg>
  );
}

const NAV_LINKS: Array<{ label: string; section?: string; page?: 'templates' | 'download' }> = [
  { label: 'How it works', section: 'how' },
  { label: 'Formats', section: 'formats' },
  { label: 'Elements', section: 'elements' },
  { label: 'Templates', page: 'templates' },
  { label: 'Android app', page: 'download' },
  { label: 'FAQ', section: 'faq' },
];

export function PublicNav() {
  const { profile, isDemo, navigate, signInWithGoogle, enterDemoWorkspace, themeMode, toggleThemeMode } = useAppStore();
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const openStudio = () => {
    setOpen(false);
    if (profile || isDemo) {
      navigate({ page: 'dashboard' });
      return;
    }
    setOpening(true);
    enterDemoWorkspace().finally(() => setOpening(false));
  };

  const go = (link: (typeof NAV_LINKS)[number]) => {
    setOpen(false);
    if (link.page) navigate({ page: link.page });
    else if (link.section) goToPublicSection(link.section);
  };

  return (
    <header
      className={`sticky top-0 z-50 transition-colors ${scrolled || open ? 'bg-[var(--vl-paper)]/95 backdrop-blur border-b border-[var(--vl-line)]' : 'bg-transparent border-b border-transparent'}`}
    >
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setOpen(false);
            navigate({ page: 'landing' });
          }}
          className="flex items-center gap-2.5 shrink-0"
          aria-label="Vellum Studio home"
        >
          <VellumMark />
          <span className="vl-display text-[1.35rem] font-extrabold" style={{ letterSpacing: '-0.03em' }}>
            Vellum
          </span>
        </a>

        <nav aria-label="Main" className="hidden lg:flex items-center gap-7 text-[15px] text-[var(--vl-muted)]">
          {NAV_LINKS.map((l) => (
            <a
              key={l.label}
              href={l.page ? `/${l.page}` : `/#${l.section}`}
              onClick={(e) => {
                e.preventDefault();
                go(l);
              }}
              className="hover:text-[var(--vl-ink)] transition-colors"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleThemeMode}
            aria-label={themeMode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="w-10 h-10 rounded-full inline-flex items-center justify-center text-[var(--vl-muted)] hover:text-[var(--vl-ink)] hover:bg-[var(--vl-paper-2)]"
          >
            {themeMode === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
          {!profile && !isDemo && (
            <button type="button" onClick={signInWithGoogle} className="hidden sm:inline-flex h-10 px-4 items-center rounded-full text-[15px] font-medium hover:bg-[var(--vl-paper-2)]">
              Sign in
            </button>
          )}
          <button
            type="button"
            onClick={openStudio}
            disabled={opening}
            className="hidden sm:inline-flex h-10 px-5 items-center rounded-full bg-[var(--vl-ink)] text-[var(--vl-paper)] text-[15px] font-semibold hover:opacity-90 disabled:opacity-70"
          >
            {opening ? 'Opening…' : 'Open studio'}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="public-mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="lg:hidden w-10 h-10 rounded-full inline-flex items-center justify-center hover:bg-[var(--vl-paper-2)]"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="public-mobile-menu" className="lg:hidden border-t border-[var(--vl-line)] bg-[var(--vl-paper)] h-[calc(100dvh-4rem)] overflow-y-auto">
          <nav aria-label="Mobile" className="px-4 sm:px-6 py-4 flex flex-col">
            {NAV_LINKS.map((l) => (
              <a
                key={l.label}
                href={l.page ? `/${l.page}` : `/#${l.section}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(l);
                }}
                className="py-3.5 text-lg font-medium border-b border-[var(--vl-line)]"
              >
                {l.label}
              </a>
            ))}
            <div className="flex flex-col gap-3 pt-6">
              <button type="button" onClick={openStudio} disabled={opening} className="h-12 rounded-full bg-[var(--vl-ink)] text-[var(--vl-paper)] font-semibold disabled:opacity-70">
                {opening ? 'Opening…' : 'Open studio'}
              </button>
              {!profile && !isDemo && (
                <button type="button" onClick={signInWithGoogle} className="h-12 rounded-full border border-[var(--vl-line)] font-semibold">
                  Sign in with Google
                </button>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function PhilippineSun() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="inline-block align-[-3px]">
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <path key={a} d="M12 1.5 L13.2 6 L12 5.3 L10.8 6 Z" fill="#FCD116" transform={`rotate(${a} 12 12)`} />
      ))}
      <circle cx="12" cy="12" r="4.6" fill="#FCD116" />
    </svg>
  );
}

export function PublicFooter() {
  const { navigate, profile, isDemo, enterDemoWorkspace } = useAppStore();
  const openStudio = () => (profile || isDemo ? navigate({ page: 'dashboard' }) : enterDemoWorkspace());
  const year = new Date().getFullYear();

  const linkCls = 'text-[var(--vl-muted)] hover:text-[var(--vl-ink)] transition-colors';
  return (
    <footer className="border-t border-[var(--vl-line)] bg-[var(--vl-paper-2)]">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 sm:py-14">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="max-w-sm">
            <div className="flex items-center gap-2.5">
              <VellumMark size={30} />
              <span className="vl-display text-xl font-extrabold">Vellum Studio</span>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-[var(--vl-muted)]">
              A free design studio for pubmats, slide decks, certificates and posters. No credits, no watermarks, no premium tier.
            </p>
          </div>

          <div>
            <h2 className="text-sm font-semibold mb-3">Create</h2>
            <ul className="space-y-2.5 text-[15px]">
              <li><button type="button" onClick={openStudio} className={linkCls}>Open the studio</button></li>
              <li><a href="/templates" onClick={(e) => { e.preventDefault(); navigate({ page: 'templates' }); }} className={linkCls}>Browse templates</a></li>
              <li><a href="/#formats" onClick={(e) => { e.preventDefault(); goToPublicSection('formats'); }} className={linkCls}>Formats you can make</a></li>
              <li><a href="/#elements" onClick={(e) => { e.preventDefault(); goToPublicSection('elements'); }} className={linkCls}>Elements library</a></li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold mb-3">Get the app</h2>
            <ul className="space-y-2.5 text-[15px]">
              <li><a href="/download" onClick={(e) => { e.preventDefault(); navigate({ page: 'download' }); }} className={linkCls}>Android app (APK)</a></li>
              <li><a href="/download#install-web" onClick={(e) => { e.preventDefault(); navigate({ page: 'download' }); window.setTimeout(() => document.getElementById('install-web')?.scrollIntoView({ behavior: 'smooth' }), 120); }} className={linkCls}>Install from your browser</a></li>
            </ul>
          </div>

          <div>
            <h2 className="text-sm font-semibold mb-3">Help</h2>
            <ul className="space-y-2.5 text-[15px]">
              <li><a href="/#faq" onClick={(e) => { e.preventDefault(); goToPublicSection('faq'); }} className={linkCls}>FAQ</a></li>
              <li><a href="/download#play-protect" onClick={(e) => { e.preventDefault(); navigate({ page: 'download' }); window.setTimeout(() => document.getElementById('play-protect')?.scrollIntoView({ behavior: 'smooth' }), 120); }} className={linkCls}>Play Protect warning</a></li>
              <li><a href="/sitemap.xml" className={linkCls}>Sitemap</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[var(--vl-line)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between text-sm text-[var(--vl-muted)]">
          <p>© {year} Vellum Studio. Free to use.</p>
          <p className="text-[var(--vl-ink)] font-medium inline-flex items-center gap-1.5">
            <PhilippineSun />
            <span>Made in Philippines by John Lloyd Suarez</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
