// AC32 / G-AC4: dist/index.html carries the ARCH §13 policy minus frame-ancestors as a <meta> CSP, and _headers carries
// the full policy plus Referrer-Policy: no-referrer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { architectureCsp, directives, readDist, root, skipWithoutDist } from './build-output';

const expectedMeta = () => directives(architectureCsp()).filter((directive) => !directive.startsWith('frame-ancestors'));

describe.skipIf(skipWithoutDist)('CSP in dist/index.html (AC32)', () => {
  it('has exactly one CSP meta equal to ARCH §13 minus frame-ancestors', () => {
    const html = readDist('index.html');
    const metas = [...html.matchAll(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g)];
    expect(metas).toHaveLength(1);
    expect(directives(metas[0]?.[1] ?? '')).toEqual(expectedMeta());
  });

  it('has no inline scripts or styles (they would need unsafe-inline)', () => {
    const html = readDist('index.html');
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).not.toMatch(/<style[\s>]/);
    expect(html).not.toMatch(/\sstyle="/);
  });

  it('ships _headers with the build', () => {
    expect(readDist('_headers')).toBe(readFileSync(join(root, 'public/_headers'), 'utf8'));
  });
});

describe('public/_headers (AC32)', () => {
  const headers = readFileSync(join(root, 'public/_headers'), 'utf8');

  it('contains the full ARCH §13 policy including frame-ancestors none', () => {
    const line = /^\s*Content-Security-Policy:\s*(.+)$/m.exec(headers)?.[1] ?? '';
    expect(directives(line)).toEqual(directives(architectureCsp()));
    expect(directives(line)).toContain("frame-ancestors 'none'");
  });

  it('sets Referrer-Policy: no-referrer for every path', () => {
    expect(headers).toMatch(/^\/\*$/m);
    expect(headers).toMatch(/^\s*Referrer-Policy:\s*no-referrer\s*$/m);
  });
});
