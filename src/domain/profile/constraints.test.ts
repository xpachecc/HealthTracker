import { describe, expect, it } from 'vitest';
import { CONSTRAINT_SUGGESTIONS, CONSTRAINT_SUGGESTION_CODES } from '../reference/constraint-suggestions';
import { PROCEDURES, PROCEDURE_CODES, procedureReference } from '../reference/procedures';
import { addConstraint } from './constraints';

describe('procedure reference', () => {
  it('lists the six codes in chip order with short and name keys', () => {
    expect(PROCEDURES.map((p) => p.code)).toEqual(['lar', 'colectomy', 'apr', 'whipple', 'hysterectomy', 'other']);
    expect(PROCEDURE_CODES).toHaveLength(6);
    expect(procedureReference('lar')).toEqual({ code: 'lar', shortKey: 'procedure.lar.short', nameKey: 'procedure.lar.name' });
  });
});

describe('constraint suggestions', () => {
  it('has the nine codes in chip order, each with a list and label key', () => {
    expect(CONSTRAINT_SUGGESTION_CODES).toEqual([
      'lactose',
      'gluten',
      'spicy',
      'caffeine',
      'alcohol',
      'peanuts',
      'shellfish',
      'vegetarian',
      'vegan',
    ]);
    expect(CONSTRAINT_SUGGESTIONS.find((s) => s.code === 'peanuts')).toEqual({
      code: 'peanuts',
      list: 'allergies',
      labelKey: 'constraint.peanuts',
    });
  });
});

describe('addConstraint', () => {
  it('stores a suggestion code as the code', () => {
    expect(addConstraint([], 'lactose')).toEqual({ ok: true, list: ['lactose'] });
  });

  it('stores typed text matching a code as the code', () => {
    expect(addConstraint([], '  Vegan ')).toEqual({ ok: true, list: ['vegan'] });
  });

  it('stores other free text trimmed, keeping its case', () => {
    expect(addConstraint(['lactose'], '  Raw onion ')).toEqual({ ok: true, list: ['lactose', 'Raw onion'] });
  });

  it('does not mutate the input list', () => {
    const list = ['lactose'];
    addConstraint(list, 'Kiwi');
    expect(list).toEqual(['lactose']);
  });

  it('rejects case/diacritic-insensitive duplicates within the list', () => {
    expect(addConstraint(['lactose'], 'Lactose')).toEqual({ ok: false, error: 'duplicate' });
    expect(addConstraint(['Café'], 'cafe')).toEqual({ ok: false, error: 'duplicate' });
    expect(addConstraint(['cafe'], ' CAFÉ ')).toEqual({ ok: false, error: 'duplicate' });
  });

  it('enforces 1–60 chars after trimming', () => {
    expect(addConstraint([], '   ')).toEqual({ ok: false, error: 'length' });
    expect(addConstraint([], 'x'.repeat(61))).toEqual({ ok: false, error: 'length' });
    expect(addConstraint([], ` ${'x'.repeat(60)} `)).toEqual({ ok: true, list: ['x'.repeat(60)] });
  });

  it('accepts the 50th entry and rejects the 51st with max', () => {
    const fortyNine = Array.from({ length: 49 }, (_, i) => `food ${i + 1}`);
    const fifty = addConstraint(fortyNine, 'food 50');
    expect(fifty.ok && fifty.list.length).toBe(50);
    const full = [...fortyNine, 'food 50'];
    expect(addConstraint(full, 'food 51')).toEqual({ ok: false, error: 'max' });
  });

  it('reports a duplicate rather than max when the list is full', () => {
    const full = Array.from({ length: 50 }, (_, i) => `food ${i + 1}`);
    expect(addConstraint(full, 'FOOD 1')).toEqual({ ok: false, error: 'duplicate' });
  });
});
