// Spec 013: the restyle may not make the app slow to download. Limits are gzip totals over dist/assets, set in
// docs/plans/013-shadcn-restyle-plan.md. Before the restyle: 4.5 KB of styles and 239.1 KB of scripts.
// Spec 015 raised the script limit from 244.1 to 248 KB for the header and its menu.
// Plan 016 raised it to 251 KB for the Journal, as approved on 2026-12-24.
// Plan 014 raised it to 252 KB for the move to Cloudflare, approved the same day.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { dist, listDist, skipWithoutDist } from './build-output';

const KB = 1000;
const LIMITS = { css: 15 * KB, js: 252 * KB };

const gzipTotal = (extension: string) => {
  const files = listDist()
    .filter((file) => file.startsWith('assets/') && file.endsWith(`.${extension}`))
    .sort();
  expect(files.length).toBeGreaterThan(0);
  return gzipSync(Buffer.concat(files.map((file) => readFileSync(join(dist, file))))).length;
};

describe.skipIf(skipWithoutDist)('download size (spec 013)', () => {
  it.each(['css', 'js'] as const)('%s stays within its limit', (extension) => {
    expect(gzipTotal(extension)).toBeLessThanOrEqual(LIMITS[extension]);
  });
});
