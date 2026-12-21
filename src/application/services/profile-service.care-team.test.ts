import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZodError } from 'zod';
import { EntityNotFoundError } from '../../repositories/types';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { CareTeamFullError } from './profile-service';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices({ locale: 'en-US' });
  await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
});

afterEach(async () => {
  await test.modules.refresh();
  await test.dispose();
});

const team = async () => (await test.repos.profile.get())?.careTeam ?? [];
const names = async () => (await team()).map((m) => m.name);
const profileChanges = async () => (await test.db.changes.toArray()).filter((c) => c.entity === 'profile').length;
const person = (name: string) => ({ name, role: 'nurse', phone: '555-0100' });

async function addPeople(...list: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const name of list) ids.push(await test.services.profile.addCareMember(person(name)));
  return ids;
}

describe('addCareMember (AC14, AC15)', () => {
  it('appends with a new UUID, trimmed fields, one profile write and profile.updated', async () => {
    const before = await profileChanges();
    const handler = vi.fn();
    test.events.on('profile.updated', handler);

    const id = await test.services.profile.addCareMember({ name: ' Dr. A. Rivera ', role: 'surgeon', phone: ' 555-0100 ' });

    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await team()).toEqual([{ id, name: 'Dr. A. Rivera', role: 'surgeon', phone: '555-0100' }]);
    expect(await profileChanges()).toBe(before + 1);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('keeps the order of addition', async () => {
    await addPeople('Ann', 'Ben', 'Cy');
    expect(await names()).toEqual(['Ann', 'Ben', 'Cy']);
  });

  it('rejects an invalid member (phone with < 3 digits, free-text role over 60) and writes nothing', async () => {
    const before = await profileChanges();
    await expect(test.services.profile.addCareMember({ name: 'Ann', role: 'nurse', phone: '(1)-2' })).rejects.toBeInstanceOf(ZodError);
    await expect(test.services.profile.addCareMember({ name: 'Ann', role: 'x'.repeat(61), phone: '555' })).rejects.toBeInstanceOf(ZodError);
    expect(await team()).toEqual([]);
    expect(await profileChanges()).toBe(before);
  });

  it('allows 20 members and rejects the 21st with CareTeamFullError, writing nothing', async () => {
    await addPeople(...Array.from({ length: 20 }, (_, i) => `Person ${i + 1}`));
    const before = await profileChanges();
    await expect(test.services.profile.addCareMember(person('Person 21'))).rejects.toBeInstanceOf(CareTeamFullError);
    expect(await team()).toHaveLength(20);
    expect(await profileChanges()).toBe(before);
  });
});

describe('updateCareMember (AC14)', () => {
  it('replaces fields, keeping id and position', async () => {
    const [, ben] = await addPeople('Ann', 'Ben', 'Cy');
    await test.services.profile.updateCareMember(ben as string, { name: 'Ben Ortiz', role: 'Stoma nurse', phone: '+1 (555) 010-0199' });
    expect(await team()).toMatchObject([
      { name: 'Ann' },
      { id: ben, name: 'Ben Ortiz', role: 'Stoma nurse', phone: '+1 (555) 010-0199' },
      { name: 'Cy' },
    ]);
  });

  it('unknown id → EntityNotFoundError, nothing written', async () => {
    const before = await profileChanges();
    await expect(
      test.services.profile.updateCareMember('3b241101-e2bb-4255-8caf-4136c566a962', person('X')),
    ).rejects.toBeInstanceOf(EntityNotFoundError);
    expect(await profileChanges()).toBe(before);
  });
});

describe('moveCareMember (AC16)', () => {
  it('moves up and down and the order persists', async () => {
    const [ann, , cy] = await addPeople('Ann', 'Ben', 'Cy');
    await test.services.profile.moveCareMember(cy as string, 'up');
    expect(await names()).toEqual(['Ann', 'Cy', 'Ben']);
    await test.services.profile.moveCareMember(ann as string, 'down');
    expect(await names()).toEqual(['Cy', 'Ann', 'Ben']);
  });

  it('moving past an edge is a no-op with no write and no event', async () => {
    const [ann, , cy] = await addPeople('Ann', 'Ben', 'Cy');
    const before = await profileChanges();
    const handler = vi.fn();
    test.events.on('profile.updated', handler);
    await test.services.profile.moveCareMember(ann as string, 'up');
    await test.services.profile.moveCareMember(cy as string, 'down');
    expect(await names()).toEqual(['Ann', 'Ben', 'Cy']);
    expect(await profileChanges()).toBe(before);
    expect(handler).not.toHaveBeenCalled();
  });

  it('each move is a single profile write', async () => {
    const [, ben] = await addPeople('Ann', 'Ben');
    const before = await profileChanges();
    await test.services.profile.moveCareMember(ben as string, 'up');
    expect(await profileChanges()).toBe(before + 1);
  });
});

describe('removeCareMember (AC17)', () => {
  it('removes the member in one write; undo restores the same id at the same position', async () => {
    const [, ben] = await addPeople('Ann', 'Ben', 'Cy');
    const original = await team();
    const before = await profileChanges();

    const { undo } = await test.services.profile.removeCareMember(ben as string);
    expect(await names()).toEqual(['Ann', 'Cy']);
    expect(await profileChanges()).toBe(before + 1);

    await undo();
    expect(await team()).toEqual(original);
    expect(await profileChanges()).toBe(before + 2);
  });

  it('undo twice does not duplicate the member', async () => {
    const [ann] = await addPeople('Ann', 'Ben');
    const { undo } = await test.services.profile.removeCareMember(ann as string);
    await undo();
    await undo();
    expect(await names()).toEqual(['Ann', 'Ben']);
  });

  it('undo after the list shrank inserts at the end', async () => {
    const [, , cy] = await addPeople('Ann', 'Ben', 'Cy');
    const { undo } = await test.services.profile.removeCareMember(cy as string);
    await test.services.profile.removeCareMember((await team())[0]?.id as string);
    await undo();
    expect(await names()).toEqual(['Ben', 'Cy']);
  });

  it('unknown id → EntityNotFoundError', async () => {
    await expect(test.services.profile.removeCareMember('3b241101-e2bb-4255-8caf-4136c566a962')).rejects.toBeInstanceOf(
      EntityNotFoundError,
    );
  });
});

describe('concurrent writes (review 002 #1)', () => {
  it('two overlapping removals both apply (read happens inside the transaction)', async () => {
    const [ann, ben] = await addPeople('Ann', 'Ben', 'Cy');
    await Promise.all([test.services.profile.removeCareMember(ann as string), test.services.profile.removeCareMember(ben as string)]);
    expect(await names()).toEqual(['Cy']);
  });

  it('an edit overlapping a move keeps both changes', async () => {
    const [, ben] = await addPeople('Ann', 'Ben');
    await Promise.all([
      test.services.profile.moveCareMember(ben as string, 'up'),
      test.services.profile.updateCareMember(ben as string, { name: 'Ben Ortiz', role: 'gp', phone: '555-0101' }),
    ]);
    expect(await names()).toEqual(['Ben Ortiz', 'Ann']);
  });

  it('overlapping setup step and profile update keep both fields', async () => {
    await Promise.all([
      test.services.profile.saveSetupStep('constraints', { intolerances: ['lactose'] }),
      test.services.profile.update({ dischargeDate: '2026-10-17' }),
    ]);
    expect(await test.repos.profile.get()).toMatchObject({ intolerances: ['lactose'], dischargeDate: '2026-10-17', surgeryDate: '2026-10-12' });
  });
});
