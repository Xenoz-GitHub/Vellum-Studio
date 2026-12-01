// Renders the PWA / Android launcher icons from the SVG sources in public/icons.
// Usage: node scripts/generate-icons.mjs
import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const iconsDir = path.join(root, 'public', 'icons');

function render(svgFile, size, outFile) {
  const svg = fs.readFileSync(path.join(iconsDir, svgFile), 'utf8');
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, png);
  console.log('wrote', path.relative(root, outFile));
}

for (const size of [192, 512]) render('icon.svg', size, path.join(iconsDir, `icon-${size}.png`));
render('icon-maskable.svg', 512, path.join(iconsDir, 'icon-maskable-512.png'));
render('icon.svg', 180, path.join(iconsDir, 'apple-touch-icon.png'));

// Android launcher icons (legacy mipmaps) for the Gradle project.
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
const densities = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
if (fs.existsSync(path.join(root, 'android'))) {
  for (const [d, size] of Object.entries(densities)) {
    render('icon.svg', size, path.join(androidRes, `mipmap-${d}`, 'ic_launcher.png'));
    render('icon-maskable.svg', Math.round(size * 2.25), path.join(androidRes, `mipmap-${d}`, 'ic_launcher_foreground.png'));
  }
}
