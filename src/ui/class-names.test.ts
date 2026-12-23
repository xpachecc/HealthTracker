import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Spec 013: the hand-written styles are gone, so a class name from them would silently do nothing.
const OLD_NAME =
  /(?<![\w-])(?:ui|t|app|profile|settings|onboarding|today|meal|food|stage|reaction|alerts|checkin|data)-[a-z][\w-]*/g;

/** The text of every `className` value, and of constants holding class names. */
const CLASS_TEXT = /className=(?:"[^"]*"|\{(?:[^{}]|\{[^{}]*\})*\})/g;

export const oldNamesIn = (source: string): string[] =>
  (source.match(CLASS_TEXT) ?? []).flatMap((text) => text.replace(/\[[^\]]*\]/g, '').match(OLD_NAME) ?? []);

describe('old class names', () => {
  it('finds one when it is there', () => {
    expect(oldNamesIn('<p className="t-meta mb-2">')).toEqual(['t-meta']);
    expect(oldNamesIn("<a className={open ? 'meal-item meal-item--row' : 'flex'}>")).toEqual([
      'meal-item',
      'meal-item--row',
    ]);
    expect(oldNamesIn('<p className="text-foreground mt-2" data-slot="meal-item">')).toEqual([]);
  });

  it('none is left in src/', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter(
      (file) => file.endsWith('.tsx') && !file.endsWith('.test.tsx'),
    );
    expect(files.length).toBeGreaterThan(100);
    const left = files.flatMap((file) =>
      oldNamesIn(readFileSync(join('src', file), 'utf8')).map((name) => `${file}: ${name}`),
    );
    expect(left).toEqual([]);
  });
});
