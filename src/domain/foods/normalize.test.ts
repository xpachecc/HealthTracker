// Spec 004 T8 (AC7): name normalization; `singular` for constraint matching (§B8).
import { describe, expect, it } from 'vitest';
import { normalizeName, singular } from './normalize';

describe('normalizeName (T8)', () => {
  it('ignores case', () => {
    expect(normalizeName('Chicken Broth')).toBe('chicken broth');
    expect(normalizeName('MILK')).toBe(normalizeName('milk'));
  });

  it('strips diacritics (precomposed and combining)', () => {
    expect(normalizeName('Crème Brûlée')).toBe('creme brulee');
    expect(normalizeName('Café')).toBe('cafe');
    expect(normalizeName('Jalapeño')).toBe('jalapeno');
  });

  it('strips punctuation and symbols', () => {
    expect(normalizeName('Chicken Broth, clear')).toBe('chicken broth clear');
    expect(normalizeName('Chicken Broth, clear')).toBe(normalizeName('chicken broth clear'));
    expect(normalizeName('Yogurt, smooth (no fruit pieces)')).toBe('yogurt smooth no fruit pieces');
    expect(normalizeName('Cream soup, smooth & strained')).toBe('cream soup smooth strained');
    expect(normalizeName('Apple juice, pulp-free')).toBe('apple juice pulpfree');
    expect(normalizeName("Ben's soup.")).toBe('bens soup');
  });

  it('collapses and trims whitespace', () => {
    expect(normalizeName('  white   rice \t ')).toBe('white rice');
    expect(normalizeName('broth , clear')).toBe('broth clear');
  });

  it('applies NFKD compatibility folding', () => {
    expect(normalizeName('ﬁsh')).toBe('fish');
    expect(normalizeName('Ｍｉｌｋ')).toBe('milk');
  });

  it('returns an empty key for empty or punctuation-only input', () => {
    expect(normalizeName('')).toBe('');
    expect(normalizeName(' ,.- ')).toBe('');
  });
});

describe('singular', () => {
  it('strips one trailing "s" only when longer than 3 characters', () => {
    expect(singular('peanuts')).toBe('peanut');
    expect(singular('nuts')).toBe('nut');
    expect(singular('eggs')).toBe('egg');
    expect(singular('gas')).toBe('gas');
    expect(singular('soy')).toBe('soy');
    expect(singular('tree nuts')).toBe('tree nut');
    expect(singular('peas')).toBe('pea');
  });

  it('strips only one "s"', () => {
    expect(singular('glass')).toBe('glas');
  });
});
