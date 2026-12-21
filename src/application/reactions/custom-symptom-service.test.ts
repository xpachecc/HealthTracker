// Spec 005 T15 (AC15) and T16 service part (AC16): custom symptom dedupe, rename, delete-if-unused.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Reaction } from '../../domain/schemas/reaction';
import { buildNotFoodRelatedReaction } from '../../test/factories/reaction';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import type { EntityInput } from '../../repositories/types';
import { DuplicateSymptomNameError, customSymptomCode } from './custom-symptom-service';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
});

afterEach(async () => {
  await test.dispose();
});

const changeCount = () => test.db.changes.count();

async function storeReaction(symptomCode: string, deleted = false): Promise<void> {
  const row: Record<string, unknown> = {
    ...buildNotFoodRelatedReaction({ id: crypto.randomUUID(), symptomCode, symptomGroup: 'lower_gi' }),
  };
  for (const key of ['createdAt', 'updatedAt', 'tz', 'schemaVersion']) delete row[key];
  const saved = await test.repos.reactions.put(row as EntityInput<Reaction>);
  if (deleted) await test.repos.reactions.softDelete(saved.id);
}

describe('CustomSymptomService.create (T14 part, T15)', () => {
  it('creates a symptom with name, normalized nameKey and group; code custom:<id>; one change row', async () => {
    const before = await changeCount();
    const result = await test.services.customSymptoms.create('  Gurgling ', 'lower_gi');
    if (result.kind !== 'created') throw new Error(result.kind);
    expect(result.customSymptom).toMatchObject({ name: 'Gurgling', nameKey: 'gurgling', group: 'lower_gi' });
    expect(result.code).toBe(`custom:${result.customSymptom.id}`);
    expect(await test.repos.customSymptoms.get(result.customSymptom.id)).toEqual(result.customSymptom);
    expect(await changeCount()).toBe(before + 1);
  });

  it('dedupes against a live custom symptom by nameKey: returns it, creates nothing', async () => {
    const first = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    if (first.kind !== 'created') throw new Error(first.kind);
    const before = await changeCount();
    const again = await test.services.customSymptoms.create('GURGLING!', 'upper_gi');
    expect(again).toEqual({ kind: 'existing_custom', code: first.code, customSymptom: first.customSymptom });
    expect(await test.repos.customSymptoms.all()).toHaveLength(1);
    expect(await changeCount()).toBe(before);
  });

  it('dedupes against built-in labels ("bloating" → lower_gi.bloating; "Reflux/heartburn")', async () => {
    expect(await test.services.customSymptoms.create('bloating', 'lower_gi')).toEqual({
      kind: 'built_in',
      code: 'lower_gi.bloating',
    });
    expect(await test.services.customSymptoms.create('reflux/HEARTBURN', 'upper_gi')).toEqual({
      kind: 'built_in',
      code: 'upper_gi.reflux',
    });
    expect(await test.repos.customSymptoms.all({ includeDeleted: true })).toEqual([]);
  });

  it('a deleted custom symptom does not block creating the name again', async () => {
    const first = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    if (first.kind !== 'created') throw new Error(first.kind);
    expect(await test.services.customSymptoms.deleteIfUnused(first.customSymptom.id)).toBe('deleted');
    const second = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    expect(second.kind).toBe('created');
  });

  it('rejects an empty or too-long name and writes nothing', async () => {
    const before = await changeCount();
    await expect(test.services.customSymptoms.create('   ', 'lower_gi')).rejects.toThrow();
    await expect(test.services.customSymptoms.create('x'.repeat(61), 'lower_gi')).rejects.toThrow();
    expect(await changeCount()).toBe(before);
  });
});

describe('CustomSymptomService.rename / deleteIfUnused (T16 service part)', () => {
  async function gurgling() {
    const result = await test.services.customSymptoms.create('Gurgling', 'lower_gi');
    if (result.kind !== 'created') throw new Error(result.kind);
    return result.customSymptom;
  }

  it('rename changes name and nameKey only; the code and group are unchanged', async () => {
    const symptom = await gurgling();
    await storeReaction(customSymptomCode(symptom.id));
    const renamed = await test.services.customSymptoms.rename(symptom.id, 'Rumbling');
    expect(renamed).toMatchObject({ id: symptom.id, name: 'Rumbling', nameKey: 'rumbling', group: 'lower_gi' });
    const [reaction] = await test.repos.reactions.all();
    expect(reaction?.symptomCode).toBe(customSymptomCode(symptom.id));
  });

  it('rename to a name taken by a built-in or another custom symptom is refused; same key is allowed', async () => {
    const symptom = await gurgling();
    const other = await test.services.customSymptoms.create('Rumbling', 'lower_gi');
    await expect(test.services.customSymptoms.rename(symptom.id, 'Gas')).rejects.toEqual(
      new DuplicateSymptomNameError('lower_gi.gas'),
    );
    await expect(test.services.customSymptoms.rename(symptom.id, 'rumbling')).rejects.toBeInstanceOf(
      DuplicateSymptomNameError,
    );
    expect(other.kind).toBe('created');
    expect((await test.services.customSymptoms.rename(symptom.id, 'GURGLING')).name).toBe('GURGLING');
  });

  it('delete is refused while a live reaction uses the symptom', async () => {
    const symptom = await gurgling();
    await storeReaction(customSymptomCode(symptom.id));
    expect(await test.services.customSymptoms.deleteIfUnused(symptom.id)).toBe('in_use');
    expect(await test.repos.customSymptoms.get(symptom.id)).toBeDefined();
  });

  it('delete is refused when only a deleted reaction uses the symptom', async () => {
    const symptom = await gurgling();
    await storeReaction(customSymptomCode(symptom.id), true);
    expect(await test.services.customSymptoms.deleteIfUnused(symptom.id)).toBe('in_use');
    expect(await test.repos.customSymptoms.get(symptom.id)).toBeDefined();
  });

  it('an unused symptom is soft-deleted (tombstone kept)', async () => {
    const symptom = await gurgling();
    await storeReaction('lower_gi.bloating');
    expect(await test.services.customSymptoms.deleteIfUnused(symptom.id)).toBe('deleted');
    expect(await test.repos.customSymptoms.get(symptom.id)).toBeUndefined();
    expect((await test.repos.customSymptoms.get(symptom.id, { includeDeleted: true }))?.deletedAt).toBeDefined();
  });
});
