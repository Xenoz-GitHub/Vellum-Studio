import { bindings, defineConfig } from 'cf/config';

/**
 * Cloudflare Workers deployment (free plan friendly).
 *
 * Build and deploy:  npm run cf:deploy
 * Secrets (set once): DATABASE_URL, GUEST_TOKEN_SECRET; optional ADMIN_EMAILS, GEMINI_API_KEY.
 */
export default defineConfig({
  worker: {
    // Live at https://app.vellumstudio.workers.dev
    name: 'app',
    entrypoint: './src/worker.ts',
    compatibilityDate: '2026-11-01',
    compatibilityFlags: ['nodejs_compat'],
    assets: {
      // Page routes such as /dashboard load the single-page app.
      notFoundHandling: 'single-page-application',
      // Everything else is a static file served without running the Worker.
      runWorkerFirst: ['/api/*', '/sitemap.xml', '/robots.txt'],
    },
    env: {
      ASSETS: bindings.assets(),
      // Uploaded images and documents (the "vellum-studio-uploads" KV namespace).
      UPLOADS: bindings.kv({ id: 'a0212155433e4312b8156d9dbe7729ef' }),
      // Rate limits enforced across Cloudflare's network (per key, per minute).
      SHARE_VERIFY_LIMIT: bindings.rateLimit({ namespace: '1001', simple: { limit: 5, period: 60 } }),
      GUEST_SESSION_LIMIT: bindings.rateLimit({ namespace: '1002', simple: { limit: 10, period: 60 } }),
      UPLOAD_LIMIT: bindings.rateLimit({ namespace: '1003', simple: { limit: 10, period: 60 } }),
      NODE_ENV: bindings.text('production'),
      NEON_AUTH_URL: bindings.text('https://ep-solitary-butterfly-bdmhkkvn.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth'),
      DATABASE_URL: bindings.secret(),
      GUEST_TOKEN_SECRET: bindings.secret(),
    },
    observability: { enabled: true },
  },
});
