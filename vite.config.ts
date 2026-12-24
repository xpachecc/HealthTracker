import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Public path the app is served from. '/' for local dev, tests and root hosting; the GitHub Pages workflow sets
 * BASE_PATH=/HealthTracker/ because Pages serves project sites from a sub-folder. Must start and end with '/'.
 */
const base = process.env.BASE_PATH ?? '/';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/**
 * The dev server injects inline <style> and the React refresh preamble, which the production CSP (style-src/script-src
 * 'self') would block; drop the CSP <meta> only while serving in development. Builds keep it.
 */
const stripCspInDev = (): Plugin => ({
  name: 'healthtracker:strip-csp-in-dev',
  apply: 'serve',
  transformIndexHtml: (html) => html.replace(/\s*<!-- CSP[^]*?-->\s*<meta\s+http-equiv="Content-Security-Policy"[^>]*\/>/, ''),
});

/** Tailwind's licence banner contains its web address; the built app may hold no outside URLs (AC33). Keep the rest. */
const stripTailwindUrl = (): Plugin => ({
  name: 'healthtracker:strip-tailwind-url',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type === 'asset' && file.fileName.endsWith('.css') && typeof file.source === 'string') {
        file.source = file.source.replace(' | https://tailwindcss.com */', ' */');
      }
    }
  },
});

/** The build for the old address keeps the old name, so a phone with both apps shows which is which (plan 014). */
const name = process.env.MOVED_TO ? 'HealthTracker' : 'Daily Health';

export default defineConfig({
  base,
  plugins: [
    stripCspInDev(),
    react(),
    tailwindcss(),
    stripTailwindUrl(),
    // Precache-only service worker with a prompt-based update (ARCH §13, ADR-0011): no runtime caching of any data.
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeManifestIcons: false, // icons are already matched by globPatterns (avoids duplicate precache entries)
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        runtimeCaching: [],
        navigateFallback: `${base}index.html`,
      },
      manifest: {
        name,
        short_name: name,
        description: 'A private, offline health journal for recovery after surgery.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        theme_color: '#007A55',
        background_color: '#F5F5F5',
        icons: [
          { src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/maskable-192.png`, sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: `${base}icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(version),
    // Set only by the GitHub Pages workflow, for the note that the app has moved (plan 014).
    'import.meta.env.MOVED_TO': JSON.stringify(process.env.MOVED_TO ?? ''),
  },
});
