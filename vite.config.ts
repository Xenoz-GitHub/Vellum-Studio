import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Writes static sitemap.xml / robots.txt into dist/ when SITE_URL is set
      // (e.g. SITE_URL=https://vellum.example.com npm run build) so static hosts
      // serve them too. The Express server also serves them dynamically.
      {
        name: 'static-sitemap',
        apply: 'build',
        async closeBundle(): Promise<void> {
          const siteUrl = process.env.SITE_URL;
          const distDir = path.resolve(__dirname, 'dist');
          if (!siteUrl || !fs.existsSync(distDir)) return;
          const {buildSitemapXml, buildRobotsTxt} = await import('./src/lib/sitemap');
          fs.writeFileSync(path.join(distDir, 'sitemap.xml'), buildSitemapXml(siteUrl));
          fs.writeFileSync(path.join(distDir, 'robots.txt'), buildRobotsTxt(siteUrl));
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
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
