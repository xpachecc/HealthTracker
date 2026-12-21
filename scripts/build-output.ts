// Shared helpers for the build-artifact checks (check-*.test.ts). These suites need `npm run build` first: they are
// skipped when dist/ is absent (so `npm test` can run before a build), unless REQUIRE_DIST=1 (CI runs them after the
// build with REQUIRE_DIST=1, so a missing dist fails instead of skipping).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

export const root = resolve(__dirname, '..');
export const dist = join(root, 'dist');
export const hasDist = existsSync(join(dist, 'index.html'));
export const skipWithoutDist = !hasDist && process.env.REQUIRE_DIST !== '1';

export function readDist(path: string): string {
  return readFileSync(join(dist, path), 'utf8');
}

export function listDist(dir = dist): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listDist(path) : [relative(dist, path)];
  });
}

/** The CSP string from docs/platform/ARCHITECTURE.md §13 (the single source of truth). */
export function architectureCsp(): string {
  const doc = readFileSync(join(root, 'docs/platform/ARCHITECTURE.md'), 'utf8');
  const match = /`Content-Security-Policy: ([^`]+)`/.exec(doc);
  if (!match?.[1]) throw new Error('CSP not found in ARCHITECTURE.md §13');
  return match[1].replace(/\s+/g, ' ').trim();
}

export const directives = (policy: string): string[] =>
  policy
    .split(';')
    .map((directive) => directive.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
