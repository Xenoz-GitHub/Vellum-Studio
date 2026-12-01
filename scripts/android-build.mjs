// Builds the Android APK with Gradle and publishes it to public/downloads/
// together with apk-info.json (version, size, SHA-256) for the download page.
//
// Usage:
//   npm run android:build                       # app asks for the server address on first launch
//   npm run android:build -- https://your-site  # app opens your site directly
//   npm run android:publish                     # only copy an already-built APK
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const androidDir = path.join(root, 'android');
const args = process.argv.slice(2);
const publishOnly = args.includes('--publish-only');
const appUrl = (args.find((a) => /^https?:\/\//.test(a)) || process.env.VELLUM_APP_URL || '').replace(/\/+$/, '');

function readProp(name, fallback) {
  const props = fs.readFileSync(path.join(androidDir, 'gradle.properties'), 'utf8');
  const m = props.match(new RegExp(`^${name}=(.*)$`, 'm'));
  return (m ? m[1].trim() : '') || fallback;
}

if (!publishOnly) {
  const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  const gradleArgs = ['assembleRelease', '--console=plain'];
  if (appUrl) gradleArgs.push(`-PvellumUrl=${appUrl}`);
  if (process.env.GRADLE_OFFLINE === '1') gradleArgs.push('--offline');
  console.log(`> ${gradlew} ${gradleArgs.join(' ')}`);
  execFileSync(gradlew, gradleArgs, { cwd: androidDir, stdio: 'inherit', shell: process.platform === 'win32' });
}

const apkSrc = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!fs.existsSync(apkSrc)) {
  console.error(`APK not found at ${apkSrc}. Run "npm run android:build" first.`);
  process.exit(1);
}

const outDir = path.join(root, 'public', 'downloads');
fs.mkdirSync(outDir, { recursive: true });
const fileName = 'vellum-studio.apk';
const apkOut = path.join(outDir, fileName);
fs.copyFileSync(apkSrc, apkOut);

const bytes = fs.readFileSync(apkOut);
const info = {
  fileName,
  url: `/downloads/${fileName}`,
  versionName: readProp('vellumVersionName', '1.0.0'),
  versionCode: Number(readProp('vellumVersionCode', '1')),
  sizeBytes: bytes.length,
  sha256: crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase(),
  minAndroid: '7.0',
  builtAt: new Date().toISOString(),
  appUrl,
};
fs.writeFileSync(path.join(outDir, 'apk-info.json'), `${JSON.stringify(info, null, 2)}\n`);
console.log(`Published ${path.relative(root, apkOut)} (${(bytes.length / 1024 / 1024).toFixed(2)} MB)`);
console.log(`SHA-256 ${info.sha256}`);
