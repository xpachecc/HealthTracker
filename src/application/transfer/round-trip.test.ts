// Spec 007 T26 (AC27) on the combined golden file: import v1-full.json with Replace → export → wipe → Replace that
// export → export again; the two exports' tables are deep-equal (nothing ignored) — the round trip is lossless.
import { afterEach, describe, expect, it } from 'vitest';
import full from '../../test/fixtures/export/v1-full.json';
import { USER_TABLE_NAMES, type ExportEnvelopeV1 } from '../../domain/schemas/export-envelope';
import { FixedClock } from '../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';

let test: TestServices | undefined;
afterEach(async () => {
  await test?.dispose();
  test = undefined;
});

async function replaceWith(t: TestServices, content: unknown): Promise<void> {
  const preview = await t.services.import.inspect(
    new File([JSON.stringify(content, null, 2)], 'backup.json'),
    'replace',
  );
  if (preview.kind !== 'preview') throw new Error(`expected a preview, got ${JSON.stringify(preview)}`);
  const outcome = await t.services.import.commit(preview, { userBackupFirst: false });
  if (outcome.kind !== 'restored') throw new Error(outcome.kind);
  await t.reconciler.run('import.completed');
}

const sorted = (envelope: ExportEnvelopeV1) =>
  Object.fromEntries(
    USER_TABLE_NAMES.map((name) => [name, [...envelope.tables[name]].sort((a, b) => a.id.localeCompare(b.id))]),
  );

describe('round trip (T26)', () => {
  it('export → wipe → Replace → export is deep-equal for the combined golden file', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    await replaceWith(t, full);
    const first = await t.services.export.buildEnvelope();
    const text = JSON.stringify(first, null, 2);

    for (const name of USER_TABLE_NAMES) await t.db.table(name).clear();
    t.clock.advance(60_000);
    await replaceWith(t, JSON.parse(text));
    const second = await t.services.export.buildEnvelope();

    expect(sorted(second)).toEqual(sorted(first));
    expect(first.tables.meals.length).toBe(full.tables.meals.length);
  });
});
