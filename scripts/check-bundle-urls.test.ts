// AC33: the built app contains no http(s) URL except https://api.anthropic.com (v3), loads no external fonts, scripts
// or styles, and uses the system font stack. Only executable/served assets are scanned.
import { describe, expect, it } from 'vitest';
import { listDist, readDist, skipWithoutDist } from './build-output';

/**
 * Reviewed allowlist: string literals inside bundled libraries that are never requested (E2E network guard proves no
 * request leaves the app origin). Keep each entry with its reason.
 */
const ALLOWED_URLS = new Map<string, string>([
  ['https://api.anthropic.com', 'the single permitted origin (v3 AI notes; CSP connect-src)'],
  ['http://www.w3.org/2000/svg', 'XML namespace identifier used by React DOM'],
  ['http://www.w3.org/1999/xhtml', 'XML namespace identifier used by React DOM'],
  ['http://www.w3.org/1999/xlink', 'XML namespace identifier used by React DOM'],
  ['http://www.w3.org/1998/Math/MathML', 'XML namespace identifier used by React DOM'],
  ['http://www.w3.org/XML/1998/namespace', 'XML namespace identifier used by React DOM'],
  ['https://reactjs.org/docs/error-decoder.html', 'React production error message text'],
  ['https://reactrouter.com/v6/upgrading/future', 'React Router future-flag warning text'],
  ['http://bit.ly/2kdckMn', 'Dexie error message text (PrematureCommit)'],
  ['https://tinyurl.com/y2uuvskb', 'Dexie error message text'],
  ['https://bit.ly/wb-precache', 'Workbox error message text in the service worker runtime'],
]);

const SCANNED = /\.(js|css|html|webmanifest)$/;
const URL_PATTERN = /https?:\/\/[^\s"'`)<>;,\\]+/g;

const normalise = (url: string) => url.replace(/[?#].*$/, '').replace(/[.]+$/, '');

describe.skipIf(skipWithoutDist)('bundle URLs (AC33)', () => {
  const files = () => listDist().filter((file) => SCANNED.test(file));

  it('finds files to scan', () => {
    expect(files().length).toBeGreaterThan(0);
  });

  it('contains no http(s) URL outside the reviewed allowlist', () => {
    const unexpected = files().flatMap((file) =>
      [...readDist(file).matchAll(URL_PATTERN)]
        .map((match) => normalise(match[0]))
        .filter((url) => !ALLOWED_URLS.has(url))
        .map((url) => `${file}: ${url}`),
    );
    expect(unexpected).toEqual([]);
  });

  it('links no external scripts, styles or fonts', () => {
    const html = readDist('index.html');
    expect(html).not.toMatch(/<(script|link)[^>]+(src|href)="(https?:)?\/\//);
    const css = files()
      .filter((file) => file.endsWith('.css'))
      .map(readDist)
      .join('\n');
    expect(css).not.toMatch(/@import\s+url\(\s*["']?(https?:)?\/\//);
    expect(css).not.toMatch(/@font-face/);
  });

  it('uses the system font stack (UX §3.2)', () => {
    const css = files()
      .filter((file) => file.endsWith('.css'))
      .map(readDist)
      .join('\n');
    expect(css).toMatch(/system-ui,\s*-apple-system,\s*["']?Segoe UI["']?,\s*Roboto,\s*sans-serif/);
  });
});
