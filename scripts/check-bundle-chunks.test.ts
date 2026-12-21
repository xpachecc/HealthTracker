// Spec 007 T39 (B2): `fflate` (CSV zip) is lazily imported — it is bundled in its own chunk that neither index.html
// nor the entry chunk's static import graph loads, so it is not in the initial download.
import { describe, expect, it } from 'vitest';
import { listDist, readDist, skipWithoutDist } from './build-output';

/** Error-message strings that only fflate's zip code contains. */
const FFLATE_MARKERS = ['extra field too long', 'invalid zip data'];

const STATIC_IMPORT = /\bimport\s*(?:[\w$*{}\s,]+?\s*from\s*)?["'](\.{1,2}\/[^"']+\.js)["']/g;

function resolve(from: string, spec: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const segment of spec.split('/')) {
    if (segment === '..') parts.pop();
    else if (segment !== '.') parts.push(segment);
  }
  return parts.join('/');
}

/** Every JS file reached from `start` through static `import … from` / `import "…"` (never `import(…)`). */
function staticGraph(start: string): Set<string> {
  const seen = new Set<string>();
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.pop() as string; // loop guard: queue is non-empty
    if (seen.has(file)) continue;
    seen.add(file);
    for (const match of readDist(file).matchAll(STATIC_IMPORT)) queue.push(resolve(file, match[1] as string));
  }
  return seen;
}

describe.skipIf(skipWithoutDist)('lazy fflate chunk (T39)', () => {
  const html = () => readDist('index.html');
  const initial = () => {
    const entries = [...html().matchAll(/<(?:script|link)[^>]+(?:src|href)="\/?([^"]+\.js)"/g)].map(
      (m) => m[1] as string,
    );
    return new Set(entries.flatMap((entry) => [...staticGraph(entry)]));
  };
  const fflateChunks = () =>
    listDist().filter(
      (file) => file.endsWith('.js') && FFLATE_MARKERS.every((marker) => readDist(file).includes(marker)),
    );

  it('bundles fflate in a separate chunk', () => {
    expect(fflateChunks().length).toBeGreaterThan(0);
  });

  it('the initial chunks (index.html entries and their static imports) do not contain fflate', () => {
    const loaded = initial();
    expect(loaded.size).toBeGreaterThan(0);
    for (const chunk of fflateChunks()) expect(loaded.has(chunk)).toBe(false);
    for (const file of loaded) for (const marker of FFLATE_MARKERS) expect(readDist(file)).not.toContain(marker);
  });
});
