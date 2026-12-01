import { useEffect, useState } from 'react';
import { Check, Copy, Download, ShieldAlert, Smartphone } from 'lucide-react';
import { useAppStore } from '../state/useAppStore';
import { PublicFooter, PublicNav } from '../components/layout/PublicChrome';
import { fetchApkInfo, formatBytes, usePwaInstall, type ApkInfo } from '../lib/pwa';

const STEPS: Array<{ title: string; body: string }> = [
  {
    title: 'Download the APK',
    body: 'Tap “Download APK” on this page. Your browser may ask whether to keep the file — choose Download anyway.',
  },
  {
    title: 'Open the downloaded file',
    body: 'Open it from the download notification or from the Files app, in the Downloads folder.',
  },
  {
    title: 'Allow installs from your browser',
    body: 'If Android says installs from this source are blocked, tap Settings, turn on “Allow from this source”, then go back.',
  },
  {
    title: 'Get past the Play Protect prompt',
    body: 'If Google Play Protect shows a warning, tap “More details”, then “Install anyway”. The section below explains why it appears.',
  },
  {
    title: 'Open Vellum Studio',
    body: 'Find the Vellum icon in your app drawer. Sign in with Google or start in the demo workspace.',
  },
];

export function DownloadPage() {
  const { navigate } = useAppStore();
  const [apk, setApk] = useState<ApkInfo | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const { canInstall, install, installed } = usePwaInstall();

  useEffect(() => {
    fetchApkInfo().then((info) => {
      setApk(info);
      setLoaded(true);
    });
    if (window.location.hash) {
      window.setTimeout(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 150);
    }
  }, []);

  const copyHash = async () => {
    if (!apk) return;
    try {
      await navigator.clipboard.writeText(apk.sha256);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked — the value is still selectable on screen
    }
  };

  return (
    <div className="vl min-h-screen overflow-x-clip">
      <PublicNav />
      <main id="main" className="max-w-[1000px] mx-auto px-4 sm:px-6 pt-8 sm:pt-14 pb-16 sm:pb-24">
        <h1 className="vl-display font-extrabold text-[clamp(2.4rem,6vw,4.2rem)] max-w-[14ch]">Vellum Studio for Android</h1>
        <p className="mt-4 text-lg leading-relaxed text-[var(--vl-muted)] max-w-[56ch]">
          Design pubmats, slides and certificates on your phone. The app is built with Gradle and installed directly from this website as an APK file.
        </p>

        <section aria-labelledby="dl-title" className="mt-10 rounded-3xl border border-[var(--vl-line)] bg-[var(--vl-card)] p-5 sm:p-8">
          <h2 id="dl-title" className="sr-only">
            Download
          </h2>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div>
              <div className="text-xl font-semibold">vellum-studio.apk</div>
              <p className="mt-1 text-[15px] text-[var(--vl-muted)]">
                {apk
                  ? `Version ${apk.versionName}, ${formatBytes(apk.sizeBytes)}, for Android ${apk.minAndroid} or newer`
                  : loaded
                    ? 'The APK hasn’t been published on this server yet. Install from your browser below instead.'
                    : 'Checking the latest version…'}
              </p>
            </div>
            <a
              href={apk?.url || '/downloads/vellum-studio.apk'}
              download
              aria-disabled={!apk}
              className={`h-12 px-6 rounded-full font-semibold inline-flex items-center justify-center gap-2 ${
                apk ? 'bg-[var(--vl-ink)] text-[var(--vl-paper)] hover:opacity-90' : 'bg-[var(--vl-paper-2)] text-[var(--vl-muted)] pointer-events-none'
              }`}
            >
              <Download className="w-5 h-5" aria-hidden="true" /> Download APK
            </a>
          </div>

          {apk && (
            <div className="mt-6 pt-6 border-t border-[var(--vl-line)]">
              <div className="text-sm font-semibold">SHA-256 fingerprint</div>
              <p className="mt-1 text-sm text-[var(--vl-muted)]">Compare this with the downloaded file to confirm it hasn’t been changed.</p>
              <div className="mt-2 flex items-start gap-2">
                <code className="flex-1 min-w-0 break-all text-[13px] leading-relaxed px-3 py-2 rounded-lg bg-[var(--vl-paper-2)] font-mono-tabular select-all">{apk.sha256}</code>
                <button
                  type="button"
                  onClick={copyHash}
                  aria-label="Copy SHA-256 fingerprint"
                  className="shrink-0 h-10 w-10 rounded-lg border border-[var(--vl-line)] inline-flex items-center justify-center hover:bg-[var(--vl-paper-2)]"
                >
                  {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
                </button>
              </div>
              <p className="mt-2 text-[13px] text-[var(--vl-muted)]">
                On a computer: <code className="font-mono-tabular">certutil -hashfile vellum-studio.apk SHA256</code> (Windows) or{' '}
                <code className="font-mono-tabular">shasum -a 256 vellum-studio.apk</code> (macOS/Linux).
              </p>
            </div>
          )}
        </section>

        <section id="play-protect" aria-labelledby="pp-title" className="mt-10 scroll-mt-20 rounded-3xl border-2 border-[var(--vl-warn-line)] bg-[var(--vl-warn-bg)] text-[var(--vl-warn-ink)] p-5 sm:p-8">
          <div className="flex gap-3 sm:gap-4">
            <ShieldAlert className="w-7 h-7 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="pp-title" className="text-2xl font-bold">
                Caution: about the Google Play Protect warning
              </h2>
              <div className="mt-3 space-y-3 text-[16px] leading-relaxed">
                <p>
                  Vellum Studio is distributed directly from this website, not through the Google Play Store. Because of that, Google Play Protect hasn’t scanned the app and may show a message such as <em>“App not scanned”</em>, <em>“Unsafe app blocked”</em> or <em>“This app was built for an older version of Android”</em>.
                </p>
                <p>To continue, tap <strong>More details</strong> and then <strong>Install anyway</strong>. If Play Protect offers to send the app for scanning, you can choose either option.</p>
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>Only install the APK downloaded from this website — never from a link someone sent you or a file-sharing site.</li>
                  <li>Check the SHA-256 fingerprint above if you want to be sure the file is the original.</li>
                  <li>The app only needs internet access. It does not ask for your contacts, SMS, location or camera.</li>
                  <li>If anything looks different from these instructions, don’t install it. Use the browser version instead.</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="steps-title" className="mt-14">
          <h2 id="steps-title" className="vl-display font-extrabold text-[clamp(1.8rem,4vw,2.6rem)]">
            How to install
          </h2>
          <ol className="mt-6 space-y-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="vl-display shrink-0 w-10 h-10 rounded-full bg-[var(--vl-signal)] text-[var(--vl-signal-ink)] font-extrabold text-lg flex items-center justify-center" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{s.title}</h3>
                  <p className="mt-1 text-[16px] leading-relaxed text-[var(--vl-muted)] max-w-[60ch]">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="install-web" aria-labelledby="web-title" className="mt-14 scroll-mt-20 rounded-3xl border border-[var(--vl-line)] bg-[var(--vl-card)] p-5 sm:p-8">
          <h2 id="web-title" className="text-2xl font-bold">
            Prefer not to sideload? Install from your browser
          </h2>
          <p className="mt-3 text-[16px] leading-relaxed text-[var(--vl-muted)] max-w-[62ch]">
            Vellum also works as an installable web app, with no APK and no Play Protect prompt. In Chrome on Android, open the menu (⋮) and tap <strong>Add to Home screen</strong> or <strong>Install app</strong>. On iPhone, tap Share, then <strong>Add to Home Screen</strong>.
          </p>
          {installed ? (
            <p className="mt-4 font-semibold">You’re already using the installed app.</p>
          ) : (
            canInstall && (
              <button type="button" onClick={install} className="mt-5 h-12 px-6 rounded-full bg-[var(--vl-signal)] text-[var(--vl-signal-ink)] font-semibold inline-flex items-center gap-2">
                <Smartphone className="w-5 h-5" aria-hidden="true" /> Install Vellum now
              </button>
            )
          )}
        </section>

        <p className="mt-10 text-[15px] text-[var(--vl-muted)]">
          Don’t want to install anything?{' '}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate({ page: 'landing' });
            }}
            className="font-semibold text-[var(--vl-signal)] underline"
          >
            Use Vellum in your browser
          </a>
          .
        </p>
      </main>
      <PublicFooter />
    </div>
  );
}
