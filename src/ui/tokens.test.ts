// Spec 013 AC-5: calculates WCAG contrast from the real token values, so a colour change that makes text or controls
// hard to see fails here. Text needs 4.5:1; control borders and the focus ring need 3:1.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type Tokens = Record<string, string>;

const css = readFileSync(resolve(process.cwd(), 'src/ui/tokens.css'), 'utf8');

function block(start: string): Tokens {
  const from = css.indexOf(`${start} {`);
  if (from < 0) throw new Error(`tokens.css has no block for ${start}`);
  const body = css.slice(css.indexOf('{', from) + 1, css.indexOf('}', from));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1] ?? '', m[2]?.trim() ?? '']));
}

const light = block(':root');
const darkSystem = block(":root:not([data-theme='light'])");
const darkChosen = block(":root[data-theme='dark']");

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Expected a #rrggbb colour, got ${hex}`);
  const channel = (at: number) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

const SURFACES = ['bg', 'surface', 'surface-2'];
/** [foreground, backgrounds it is used on, minimum ratio] */
const PAIRS: [string, string[], number][] = [
  ['text', [...SURFACES, 'primary-soft'], 4.5],
  ['text-muted', SURFACES, 4.5],
  ['neutral-status', SURFACES, 4.5],
  ['primary', SURFACES, 4.5],
  ['met', SURFACES, 4.5],
  ['danger', SURFACES, 4.5],
  ['on-primary', ['primary'], 4.5],
  ['on-danger', ['danger'], 4.5],
  ['info-fg', ['info-bg', 'surface'], 4.5],
  ['care-fg', ['care-bg', 'surface'], 4.5],
  ['border-strong', SURFACES, 3],
  ['focus', [...SURFACES, 'info-bg', 'care-bg'], 3],
  // Focus ring on the inverted Undo message
  ['bg', ['text'], 3],
  ['care-border', [...SURFACES, 'care-bg'], 3],
];

describe.each([
  ['light', light],
  ['dark', darkChosen],
])('token contrast, %s theme (AC-5)', (_name, tokens) => {
  const cases = PAIRS.flatMap(([fg, bgs, min]) => bgs.map((bg) => [fg, bg, min] as const));

  it.each(cases)('--%s on --%s is at least %s:1', (fg, bg, min) => {
    expect(contrast(tokens[fg] ?? '', tokens[bg] ?? '')).toBeGreaterThanOrEqual(min);
  });
});

it('the system-dark and chosen-dark blocks are identical', () => {
  expect(Object.keys(darkChosen).length).toBeGreaterThan(15);
  expect(darkSystem).toEqual(darkChosen);
});

it('health colours are not red: red is only for deleting (AC-6)', () => {
  for (const tokens of [light, darkChosen]) {
    for (const name of ['met', 'neutral-status', 'info-fg', 'care-fg', 'care-border']) {
      expect(tokens[name]).not.toBe(tokens['danger']);
    }
  }
});
