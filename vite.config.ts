import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

// BASE_PATH vaut « /nova/ » sur GitHub Pages (voir .github/workflows/deploy.yml).
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  build: {
    // React, le routeur et Dexie forment l'essentiel du paquet ; il est mis en cache hors ligne.
    chunkSizeWarningLimit: 800,
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'modele-import.csv'],
      manifest: {
        id: base,
        name: 'Nova · Certifications ServiceNow',
        short_name: 'Nova',
        description:
          'Transforme un objectif de certification ServiceNow en petits créneaux tenus chaque semaine.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#05070F',
        theme_color: '#05070F',
        categories: ['education', 'productivity'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,csv}'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
