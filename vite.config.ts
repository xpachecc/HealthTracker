import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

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

export default defineConfig({
  plugins: [
    stripCspInDev(),
    react(),
    // Precache-only service worker with a prompt-based update (ARCH §13, ADR-0011): no runtime caching of any data.
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      includeManifestIcons: false, // icons are already matched by globPatterns (avoids duplicate precache entries)
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        runtimeCaching: [],
        navigateFallback: '/index.html',
      },
      manifest: {
        name: 'HealthTracker',
        short_name: 'HealthTracker',
        description: 'A private, offline health journal for recovery after surgery.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        theme_color: '#2F6F6A',
        background_color: '#F7F5F0',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  define: {
    'import.meta.env.APP_VERSION': JSON.stringify(version),
  },
});
