// Génère les icônes PNG de la PWA à partir d'un SVG, avec le Chromium de Playwright.
// Usage : npm run icons
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Playwright est résolu via require pour profiter d'une installation globale (NODE_PATH).
const { chromium } = createRequire(import.meta.url)('playwright');

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public');
mkdirSync(out, { recursive: true });

// safe : part du canevas laissée libre autour du motif (les icônes « maskable » sont rognées en cercle).
// Fond en dégradé plein cadre (le système applique sa propre forme), motif blanc, reflet doux en haut.
const svg = (safe) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#3df0a6"/>
      <stop offset="0.38" stop-color="#2cd3e0"/>
      <stop offset="0.72" stop-color="#4f8bff"/>
      <stop offset="1" stop-color="#8b6cff"/>
    </linearGradient>
    <radialGradient id="shine" cx="0.3" cy="0.12" r="0.75">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="deep" cx="0.85" cy="1" r="0.7">
      <stop offset="0" stop-color="#3b2a9e" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#3b2a9e" stop-opacity="0"/>
    </radialGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#0b1440" flood-opacity="0.35"/>
    </filter>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <rect width="512" height="512" fill="url(#deep)"/>
  <rect width="512" height="512" fill="url(#shine)"/>
  <g transform="translate(256 256) scale(${(1 - safe) * 0.86}) translate(-256 -256)" filter="url(#sh)">
    <path d="M256 56 429 156v200L256 456 83 356V156z" fill="rgba(255,255,255,0.14)" stroke="#ffffff" stroke-width="30" stroke-linejoin="round"/>
    <path d="M256 140l30 86 86 30-86 30-30 86-30-86-86-30 86-30z" fill="#ffffff"/>
  </g>
</svg>`;

const targets = [
  { file: 'pwa-192.png', size: 192, safe: 0.08 },
  { file: 'pwa-512.png', size: 512, safe: 0.08 },
  { file: 'pwa-maskable-512.png', size: 512, safe: 0.3 },
  { file: 'apple-touch-icon.png', size: 180, safe: 0.14 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<html><body style="margin:0;background:#05070F">${svg(t.safe).replace('width="512" height="512"', `width="${t.size}" height="${t.size}"`)}</body></html>`,
  );
  await page.screenshot({ path: resolve(out, t.file), clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log('✓', t.file);
}
await browser.close();
