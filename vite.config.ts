import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {baseSecurityHeaders, buildContentSecurityPolicy} from './src/server/security.ts';

const DEFAULT_NEON_AUTH_URL = 'https://ep-solitary-butterfly-bdmhkkvn.neonauth.c-8.us-east-2.aws.neon.tech/neondb/auth';

/** Output folder of the browser build for the environment running this hook. */
function clientOutDir(ctx: unknown): string | null {
  const env = (ctx as {environment?: {name: string; config: {build: {outDir: string}}}}).environment;
  if (env && env.name !== 'client') return null;
  return path.resolve(__dirname, env?.config.build.outDir ?? 'dist');
}

/**
 * Cloudflare Workers Static Assets: security and caching headers for the files
 * served without the Worker (the Worker sets its own on API responses).
 */
function cloudflareStaticHeaders(): Plugin {
  return {
    name: 'cloudflare-static-headers',
    apply: 'build',
    generateBundle() {
      if (!clientOutDir(this)) return;
      const csp = buildContentSecurityPolicy({connectOrigins: [process.env.VITE_NEON_AUTH_URL || DEFAULT_NEON_AUTH_URL]});
      const all = {
        ...baseSecurityHeaders({}),
        'Content-Security-Policy': `${csp}; upgrade-insecure-requests`,
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
      };
      const lines = ['/*', ...Object.entries(all).map(([k, v]) => `  ${k}: ${v}`)];
      lines.push('/assets/*', '  Cache-Control: public, max-age=31536000, immutable');
      lines.push('/src/assets/*', '  Cache-Control: public, max-age=604800');
      lines.push('/sw.js', '  Cache-Control: no-cache');
      lines.push('/downloads/*', '  Content-Disposition: attachment');
      this.emitFile({type: 'asset', fileName: '_headers', source: `${lines.join('\n')}\n`});
    },
  };
}

export default defineConfig(async ({mode}) => {
  // `npm run cf:build` builds with --mode cloudflare; every other command is the Node.js app.
  const forCloudflare = mode === 'cloudflare';
  const cloudflarePlugins: Plugin[] = [];
  if (forCloudflare) {
    const {cloudflare} = await import('@cloudflare/vite-plugin');
    cloudflarePlugins.push(...(cloudflare() as Plugin[]), cloudflareStaticHeaders());
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...cloudflarePlugins,
      // Copies src/assets into the build output so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          const outDir = clientOutDir(this);
          if (error || !outDir) {
            return;
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(outDir, 'src/assets');
          if (fs.existsSync(outDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Writes static sitemap.xml / robots.txt into the build output when SITE_URL is set
      // (e.g. SITE_URL=https://vellum.example.com npm run build) so static hosts
      // serve them too. The Express server also serves them dynamically.
      {
        name: 'static-sitemap',
        apply: 'build',
        async closeBundle(): Promise<void> {
          const siteUrl = process.env.SITE_URL;
          const outDir = clientOutDir(this);
          if (!siteUrl || !outDir || !fs.existsSync(outDir)) return;
          const {buildSitemapXml, buildRobotsTxt} = await import('./src/lib/sitemap.ts');
          fs.writeFileSync(path.join(outDir, 'sitemap.xml'), buildSitemapXml(siteUrl));
          fs.writeFileSync(path.join(outDir, 'robots.txt'), buildRobotsTxt(siteUrl));
        },
      },
    ],
    resolve: {
      alias: [
        // The Worker build uses the Cloudflare implementation of the server platform.
        ...(forCloudflare
          ? [
              {find: /^(.*\/server\/platform)\.ts$/, replacement: '$1.worker.ts'},
              // Workers forbid `new Function`, which depd (an Express dependency) uses at startup.
              {find: /^depd$/, replacement: path.resolve(__dirname, 'src/server/shims/depd.cjs')},
            ]
          : []),
        {find: '@', replacement: path.resolve(__dirname, '.')},
      ],
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
