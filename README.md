# Vellum Studio - Presentation Design Platform

> A professional presentation design platform with AI-powered generation, editorial design system, and **Neon Auth** authentication.

## 🚀 Quick Start

### Step 1: Install & Configure

```bash
# Install dependencies
npm install
```

Make sure `.env.local` has your Neon credentials:
```env
DATABASE_URL=postgresql://...
NEON_AUTH_URL=https://...neonauth...
```

### Step 2: Run

```bash
# Start development server
npm run dev
```

Server runs on: **http://localhost:3000**

### Step 3: Sign In

1. Open http://localhost:3000
2. Click "**Sign In with Google**" or sign up with email
3. Authenticate via Neon Auth
4. Access the Dashboard

🎉 **You're ready to create presentations!**

## 📚 Documentation

### Getting Started
- **[QUICK_START.md](./QUICK_START.md)** - 2-step setup guide
- **[STARTUP_GUIDE.md](./STARTUP_GUIDE.md)** - Complete development guide

### Reference
- **[CHANGES_SUMMARY.md](./CHANGES_SUMMARY.md)** - What was fixed and improved
- **[ARCHITECTURE.md](./ARCHITECTURE.md)** - System architecture & auth flow
- **[README_NEON.md](./README_NEON.md)** - Neon database documentation

## ✨ What's New

### Free for everyone
Vellum Studio has **no pricing, no credits and no paywalls**. The credit system, payment
plans (GCash / PayPal) and their API routes have been removed. Every feature is available to
every user, with unlimited generations.

### Smart Generator (offline, no API key needed)
Describe what you need in one sentence and Vellum composes an editable design. The engine
(`src/core/smart-generator.ts`) reads the brief — title, dates, times, venues, prices, links,
bullet points and statistics — picks a matching palette and type pairing, and lays out every
page from native, editable elements with auto-fitted text (calibrated against real browser
font metrics, so text never overflows).

| Format | Size | Notes |
|--------|------|-------|
| Presentation (PPT) | 1280×720 | Cover, agenda, cards, charts, big numbers, comparison, timeline, process, quote, closing |
| PubMat | 1080×1350 | Event details card, CTA, decorations |
| Social post / carousel | 960×960 | Set pages > 1 for a swipeable carousel |
| Story / Reel cover | 720×1280 | |
| Poster / Flyer | A4 | |
| Certificate | A4 landscape | Recipient, seal, signature lines |
| Invitation | 5×7 | |
| Infographic | 800×2000 | Numbered sections and stats |
| Banner / cover | 1500×500 | |

7 styles (Auto, Bold, Elegant, Playful, Minimal, Corporate, Retro) × 20 palettes, and every
generation offers three variations. If `GEMINI_API_KEY` is configured it is only used to
write richer slide outlines; without it the offline outline builder is used automatically.

### More elements
71 new recolorable elements in 8 categories — Infographics, Callouts & Labels, Abstract &
Blobs, Social & UI, **Philippine Pride** (parol, jeepney, sampaguita, bahay kubo…), Food &
Drinks, Sports & Games, Events & Music — plus 12 new text style presets.

### Android app (Gradle) + installable web app
- `android/` is a Gradle project (Android Gradle Plugin 8.7, Gradle 8.11) that wraps the
  web app in a lightweight native WebView shell with file uploads and export downloads.
- The built APK is published at `/downloads/vellum-studio.apk`, with its size and SHA-256
  fingerprint shown on the **/download** page together with a caution about the
  **Google Play Protect** warning that appears for apps installed outside the Play Store.
- The site is also an installable PWA (`manifest.webmanifest`, `sw.js`, offline page).

### SEO
`/sitemap.xml` and `/robots.txt` are generated from the request host (or `SITE_URL`).
`SITE_URL=https://your-domain npm run build` also writes static copies into `dist/`.

## 🏗️ Project Structure

```
src/
├── components/
│   ├── auth/
│   │   └── AuthGuard.tsx          # Route protection
│   ├── editor/                    # Visual editor components
│   ├── layout/
│   │   └── TopNav.tsx            # Navigation bar
│   └── renderer/                  # Slide rendering
│
├── pages/
│   ├── LandingPage.tsx           # Public landing page
│   ├── DashboardPage.tsx         # Protected - user workspace
│   ├── EditorPage.tsx            # Protected - editor
│   ├── TemplatesPage.tsx         # Protected - templates
│   ├── GeneratorStudioPage.tsx   # Protected - AI generation
│   ├── ProfilePage.tsx           # Protected - user profile
│   └── AdminPage.tsx             # Protected - admin panel
│
├── state/
│   └── useAppStore.ts            # Global state & auth
│
└── lib/
    ├── neon-auth.ts              # Neon Auth client
    └── api.ts                    # API client
```

## 🔒 Protected Routes

The following pages require authentication:

- `/dashboard` - User workspace
- `/editor/:id` - Presentation editor
- `/create` - Generation studio
- `/profile` - User profile
- `/admin` - Admin console (requires admin role)

Public pages (no auth required):
- `/` - Landing page
- `/download` - Android app download & install guide
- `/templates` - Template browser
- `/share/:token` - Shared presentations

## 🛠️ Development

### Commands

```bash
# Development
npm run dev              # Start dev server

# Build
npm run build            # Production build
npm run preview          # Preview build

# Type Checking & tests
npm run lint             # TypeScript check
npm test                 # Engine + smart generator test suites

# Android app
npm run android:build                          # build APK; app asks for the server address on first launch
npm run android:build -- https://your-domain   # build APK that opens your site directly
npm run icons                                  # regenerate PWA + Android launcher icons
```

`npm run android:build` needs the Android SDK (set `sdk.dir` in `android/local.properties`)
and JDK 17. Release builds are signed with your keystore when `vellumKeystore*` properties
are set (see `android/gradle.properties`); otherwise with the local Android debug key, which
is fine for testing but should be replaced before distributing widely.

### Environment Variables

Required in `.env.local`:

```env
# Database
DATABASE_URL=postgresql://...

# Auth (optional)
NEON_AUTH_URL=https://...

# AI outlines (optional — generation works without it)
GEMINI_API_KEY=

# Public site URL used in sitemap.xml / robots.txt (optional; defaults to the request host)
SITE_URL=https://your-domain

# Admin Access (optional)
ADMIN_EMAILS=admin@example.com

# Signs guest workspaces (required in production; see .env.example)
GUEST_TOKEN_SECRET=
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| **Can't sign in** | Check NEON_AUTH_URL in `.env.local` |
| **ERR_CONNECTION_REFUSED** | Start server with `npm run dev` |
| **Can't access dashboard** | Sign in required (working as intended) |
| **Port 3000 in use** | Kill process: `netstat -ano \| findstr :3000` |
| **Favicon 404** | Fixed ✅ |
| **Auth token invalid** | Sign out and sign back in, clear localStorage |

### Still Having Issues?

1. Check [STARTUP_GUIDE.md](./STARTUP_GUIDE.md) for detailed troubleshooting
2. Verify NEON_AUTH_URL points at your Neon Auth endpoint
3. Ensure `.env.local` exists with DATABASE_URL
4. Try clearing browser cache

## 📦 Tech Stack

### Frontend
- **React 19** - UI framework
- **TypeScript** - Type safety
- **Tailwind CSS** - Styling
- **Zustand** - State management
- **Framer Motion** - Animations
- **Lucide Icons** - Icon library

### Backend
- **Express** - API server
- **Neon PostgreSQL** - Database
- **Drizzle ORM** - Database ORM
- **Neon Auth** - Managed Better Auth
- **PptxGenJS** - PowerPoint export

### Authentication
- **Neon Auth** - OAuth & email/password provider
- **Google Sign-In** - Primary OAuth method
- **Better Auth** - Underlying auth framework (managed by Neon)

## 🎓 Learning Resources

### For Users
- Landing page has interactive demo
- FAQ section explains features
- Templates show best practices

### For Developers
- [ARCHITECTURE.md](./ARCHITECTURE.md) - System design
- [CHANGES_SUMMARY.md](./CHANGES_SUMMARY.md) - Recent changes
- Code comments throughout project

## 🔐 Security

- Sign-in tokens are verified on the server: Neon Auth JWTs against the published
  signing keys (signature, expiry, issuer), and session tokens with Neon Auth itself.
- Admin rights come only from `ADMIN_EMAILS`, and only for provider-verified emails.
- Guests get their own private workspace (a server-signed token per browser), so
  guests never see each other's work.
- Design SVGs are rendered through an allowlist sanitizer; color and path values are
  validated on the server before designs are saved.
- Uploads are limited to known file types (images are checked by content), served
  with a sandboxing Content-Security-Policy, and non-images download instead of opening.
- Share links: salted password hashes, expiry and revocation enforced on every
  request, password-protected edit links require the password before saving, and
  visitors only receive the design itself.
- Production responses send a Content-Security-Policy, HSTS (over HTTPS),
  `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`.
- Per-IP rate limits on the API, password checks, generation and uploads.
- Database TLS certificates are verified. `npm audit` reports 0 vulnerabilities.
- `npm test` includes security tests (forged/expired tokens, injected design data,
  SVG sanitizing, guest tokens and share links).

## 🚢 Deployment

### Before Deploying

1. Set the environment variables below on your hosting platform (see `.env.example`).
2. Build the web app: `npm run build`
3. Start the server in production mode: `npm start` (runs `node server.ts --production`,
   Node 22.18 or newer).
4. Put it behind HTTPS (a load balancer or reverse proxy) and set `TRUST_PROXY=1`.
5. Check sign-in, a guest workspace, an upload and a PPTX export on the live site.

### Cloudflare Workers (free plan)

Live at **https://app.vellumstudio.workers.dev**. The web app is served as static files and
the API runs as the `app` Worker (`cloudflare.config.ts`); uploads are stored in Workers KV
and PowerPoint files are built in the browser.

```bash
npm run cf:build                                       # build the Worker and static files
npx vite preview --mode cloudflare                     # run that build locally in the Workers runtime
npm run cf:deploy -- --secrets-file .cloudflare-secrets.json   # build and deploy
```

`.cloudflare-secrets.json` (git-ignored) holds `DATABASE_URL` and `GUEST_TOKEN_SECRET`;
local runs read the same keys from `.dev.vars`. Add the live address to Neon Auth's allowed
domains so sign-in works there.

### Environment Variables for Production

Set these on your hosting platform:
- `DATABASE_URL` - Neon Postgres connection string
- `NEON_AUTH_URL` - Your Neon Auth endpoint
- `VITE_NEON_AUTH_URL` - Same as NEON_AUTH_URL (for the frontend build)
- `GUEST_TOKEN_SECRET` - Long random value; signs guest workspaces and share-link unlocks
- `SITE_URL` - Public URL, e.g. `https://vellum.example.com`
- `TRUST_PROXY` - Number of proxy hops in front of the server, usually `1`
- `GEMINI_API_KEY` - Optional, for AI features
- `ADMIN_EMAILS` - Optional, comma-separated
- `FRAME_ANCESTORS` - Optional, extra https origins allowed to embed the app

## 📝 License

Private project - All rights reserved

## 🤝 Support

For issues or questions:
1. Check the troubleshooting guides
2. Review documentation in this repo
3. Verify Firebase OAuth configuration

## 🎯 Next Steps

1. **Immediate**: Start the server with `npm run dev`
2. **Test**: Sign in and create a presentation
3. **Explore**: Try templates and AI generation
4. **Customize**: Adjust design tokens and themes
5. **Deploy**: Follow deployment guide above

---

**Quick Links:**
- [Quick Start](./QUICK_START.md)
- [Startup Guide](./STARTUP_GUIDE.md)
- [Architecture](./ARCHITECTURE.md)
- [Changes Log](./CHANGES_SUMMARY.md)

**Built with Neon Auth & Lakebase Postgres** 🚀

---

Made in Philippines by John Lloyd Suarez.
