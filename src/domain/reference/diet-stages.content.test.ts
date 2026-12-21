// Spec 003 AC3: the shipped stage content equals grill D1 character-for-character. The fixture is D1 copied verbatim.
// Documented list-punctuation normalisation (the only transformations applied to the fixture):
//   1. A stage line "<Name> — <key foods>" is split at the first " — " into name and key-food line (the line keeps its
//      final period, exactly as in D1).
//   2. The tips sentence is split at "; " into three bullets, the trailing "." is dropped and each bullet's first letter
//      is upper-cased (spec 003: rendered as "5–6 small meals/day" · "Protein at every stage" · "Fluids between …").
// Descriptions and purposes (OQ-003-4, user approval 2026-10-25) are compared with the bullet text after
// "* Description: " / "* Purpose: " in each numbered section of docs/discovery/diet-stages-reference.md, read as is.
import { describe, expect, it } from 'vitest';
import d1 from '../../test/fixtures/reference/d1-diet-stages.json';
import referenceText from '../../../docs/discovery/diet-stages-reference.md?raw';
// eslint-disable-next-line import/no-restricted-paths -- AC3 snapshot must compare the shipped strings.ts with D1; test-only import.
import { dietStageStrings } from '../../features/diet-stages/strings';
import { DIET_STAGES, POST_SURGICAL_TIP_KEYS, STAGE_CODES, dietStage, stageOrder, type StageCode } from './diet-stages';

/** Resolves a reference key (`stage.<code>.<field>` or `tip.<name>`) against the feature strings. */
function resolve(key: string): string | undefined {
  const parts = key.split('.');
  if (parts[0] === 'stage' && parts.length === 3) {
    const [, code, field] = parts as [string, StageCode, string];
    const table = (dietStageStrings.stage as Record<string, Partial<Record<StageCode, string>>>)[field];
    return table?.[code];
  }
  if (parts[0] === 'tip' && parts.length === 2) {
    return (dietStageStrings.tip as Record<string, string>)[parts[1] as string];
  }
  return undefined;
}

/** Numbered sections of the reference file with their Description / Purpose bullet text, in order. */
function referenceSections(): { description?: string; purpose?: string }[] {
  const sections: { description?: string; purpose?: string }[] = [];
  for (const line of referenceText.split(/\r?\n/)) {
    if (/^\d\. /.test(line)) sections.push({});
    else if (line.startsWith('Post-Surgical')) break;
    const current = sections.at(-1);
    if (current === undefined) continue;
    if (line.startsWith('* Description: ')) current.description = line.slice('* Description: '.length);
    if (line.startsWith('* Purpose: ')) current.purpose = line.slice('* Purpose: '.length);
  }
  return sections;
}

function splitStageLine(line: string): { name: string; keyFoods: string } {
  const at = line.indexOf(' — ');
  if (at < 0) throw new Error(`No " — " in D1 line: ${line}`);
  return { name: line.slice(0, at), keyFoods: line.slice(at + ' — '.length) };
}

function normaliseTips(sentence: string): string[] {
  return sentence
    .replace(/\.$/, '')
    .split('; ')
    .map((tip) => tip.charAt(0).toUpperCase() + tip.slice(1));
}

describe('diet-stage reference content (AC3)', () => {
  it('has seven D1 stages in the fixture', () => {
    expect(d1.stages).toHaveLength(7);
  });

  it.each(DIET_STAGES.map((stage, index) => [stage.code, stage, d1.stages[index] as string] as const))(
    '%s: name and key-food line equal D1',
    (_code, stage, line) => {
      const { name, keyFoods } = splitStageLine(line);
      expect(resolve(stage.nameKey)).toBe(name);
      expect(resolve(stage.keyFoodsKey)).toBe(keyFoods);
    },
  );

  it('tips equal D1 after the documented normalisation, in order', () => {
    expect(POST_SURGICAL_TIP_KEYS.map(resolve)).toEqual(normaliseTips(d1.tips));
  });

  it.each(DIET_STAGES.map((stage) => [stage.code, stage] as const))(
    '%s: description and purpose equal docs/discovery/diet-stages-reference.md',
    (code, stage) => {
      const section = referenceSections()[stage.order - 1];
      expect(section, `section ${stage.order} for ${code}`).toBeDefined();
      expect(resolve(stage.descriptionKey)).toBe(section?.description);
      expect(resolve(stage.purposeKey)).toBe(section?.purpose);
    },
  );

  it('short names and glyphs match UX §3.5', () => {
    expect(DIET_STAGES.map((s) => resolve(s.shortKey))).toEqual([
      'NPO',
      'Clear liquid',
      'Full liquid',
      'Pureed',
      'Soft foods',
      'Low-residue',
      'Regular',
    ]);
    expect(STAGE_CODES.map((c) => dietStageStrings.stage.glyph[c])).toEqual(['①', '②', '③', '④', '⑤', '⑥', '⑦']);
  });
});

describe('diet-stage codes and order (persistent contract, ADR-0013)', () => {
  it('codes are stable and ordered 1–7', () => {
    expect(STAGE_CODES).toEqual(['npo', 'clear_liquid', 'full_liquid', 'pureed', 'soft', 'low_residue', 'regular']);
    expect(DIET_STAGES.map((s) => [s.code, s.order])).toEqual([
      ['npo', 1],
      ['clear_liquid', 2],
      ['full_liquid', 3],
      ['pureed', 4],
      ['soft', 5],
      ['low_residue', 6],
      ['regular', 7],
    ]);
  });

  it('stageOrder and dietStage look stages up by code', () => {
    expect(stageOrder('npo')).toBe(1);
    expect(stageOrder('soft')).toBe(5);
    expect(stageOrder('regular')).toBe(7);
    expect(dietStage('pureed').shortKey).toBe('stage.pureed.short');
  });

  it('every key resolves to a string', () => {
    for (const stage of DIET_STAGES) {
      expect(resolve(stage.nameKey)).toEqual(expect.any(String));
      expect(resolve(stage.shortKey)).toEqual(expect.any(String));
      expect(resolve(stage.keyFoodsKey)).toEqual(expect.any(String));
    }
  });
});
