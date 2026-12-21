// AC29: the generated service worker precaches only build assets and registers no runtime caching routes.
import { describe, expect, it } from 'vitest';
import { listDist, readDist, skipWithoutDist } from './build-output';

describe.skipIf(skipWithoutDist)('service worker (AC29)', () => {
  const sw = () => readDist('sw.js');
  const precacheUrls = () => [...sw().matchAll(/\{url:"([^"]+)",revision:/g)].map((match) => match[1] ?? '');

  it('precaches only JS/CSS/HTML/icons/manifest', () => {
    const urls = precacheUrls();
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.filter((url) => !/\.(js|css|html|svg|png|webmanifest)$/.test(url))).toEqual([]);
    expect(urls).toContain('index.html');
    expect(urls).toContain('manifest.webmanifest');
  });

  it('never precaches data or generated JSON (e.g. licenses.json)', () => {
    expect(precacheUrls().filter((url) => url.endsWith('.json'))).toEqual([]);
  });

  it('registers no route except the navigation fallback to /index.html', () => {
    const routes = [...sw().matchAll(/registerRoute\(([^;]*)/g)].map((match) => match[1] ?? '');
    expect(routes).toHaveLength(1);
    expect(routes[0]).toContain('NavigationRoute');
    expect(routes[0]).toContain('"/index.html"');
  });

  it('uses no runtime caching strategies', () => {
    expect(readDist('sw.js')).not.toMatch(/NetworkFirst|CacheFirst|StaleWhileRevalidate|NetworkOnly|CacheOnly|ExpirationPlugin/);
  });

  it('imports only the bundled Workbox runtime (same origin)', () => {
    // The AMD-style loader appends ".js": define(["./workbox-<hash>"], …).
    const imports = [...readDist('sw.js').matchAll(/define\(\[([^\]]*)\]/g)].flatMap((match) =>
      [...(match[1] ?? '').matchAll(/["']([^"']+)["']/g)].map((dep) => dep[1] ?? ''),
    );
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.every((path) => path.startsWith('./workbox-'))).toBe(true);
    expect(imports.every((path) => listDist().includes(`${path.slice(2)}.js`))).toBe(true);
  });
});
