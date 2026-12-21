import { describe, expect, it } from 'vitest';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES, type UserTableName } from '../../domain/schemas/export-envelope';
import { buildMeal } from '../../test/factories/meal';
import v1Minimal from '../../test/fixtures/export/v1-minimal.json';
import { FixedClock } from '../../test/utils/FixedClock';
import { buildExportEnvelope, type UserTableRepositories } from './envelope-builder';

const settingsRow = v1Minimal.tables.settings[0];
const deletedMeal = buildMeal({
  id: '3b241101-e2bb-4255-8caf-4136c566a962',
  createdAt: '2026-10-21T12:30:00.000Z',
  updatedAt: '2026-10-22T08:00:00.000Z',
  deletedAt: '2026-10-22T08:00:00.000Z',
  tz: 'America/Chicago',
  schemaVersion: 1,
});

function stubRepos(rows: Partial<Record<UserTableName, unknown[]>>): UserTableRepositories {
  return Object.fromEntries(
    USER_TABLE_NAMES.map((name) => [
      name,
      {
        all: async (opts: { includeDeleted: true }) => {
          expect(opts.includeDeleted).toBe(true);
          return rows[name] ?? [];
        },
      },
    ]),
  ) as UserTableRepositories;
}

describe('buildExportEnvelope (AC37)', () => {
  it('contains only the 11 user tables — never drafts, changes, meta, secrets or backups', async () => {
    const envelope = await buildExportEnvelope({
      repos: stubRepos({ settings: [settingsRow], meals: [deletedMeal] }),
      clock: new FixedClock('2026-10-24T13:05:00.000Z', 'America/Chicago'),
      appVersion: '0.0.0',
      dbVersion: 1,
    });

    expect(Object.keys(envelope.tables).sort()).toEqual([...USER_TABLE_NAMES].sort());
    for (const infra of ['drafts', 'changes', 'meta', 'secrets', 'backups']) expect(envelope.tables).not.toHaveProperty(infra);
    expect(envelope.tables.meals).toEqual([deletedMeal]);
    expect(envelope).toMatchObject({ exportedAt: '2026-10-24T13:05:00.000Z', exportedTz: 'America/Chicago', dbVersion: 1 });
  });

  it('rejects rows that fail the strict schemas', async () => {
    await expect(
      buildExportEnvelope({
        repos: stubRepos({ meals: [{ ...deletedMeal, extra: true }] }),
        clock: new FixedClock(),
        appVersion: '0.0.0',
        dbVersion: 1,
      }),
    ).rejects.toThrow();
  });
});

// The golden file predates `settings.dayCounters` (spec 002) and is kept unchanged: parsing fills the schema default,
// which is how older envelopes keep importing cleanly.
const v1MinimalParsed = {
  ...v1Minimal,
  tables: {
    ...v1Minimal.tables,
    settings: [{ ...settingsRow, dayCounters: { sinceSurgery: true, atHome: true } }],
  },
};

describe('golden export v1-minimal.json', () => {
  it('parses with ExportEnvelopeV1Schema (dayCounters filled with the default)', () => {
    expect(ExportEnvelopeV1Schema.parse(v1Minimal)).toEqual(v1MinimalParsed);
  });

  it('equals what the builder produces for a settings-only database', async () => {
    const envelope = await buildExportEnvelope({
      repos: stubRepos({ settings: [settingsRow] }),
      clock: new FixedClock(v1Minimal.exportedAt, v1Minimal.exportedTz),
      appVersion: v1Minimal.appVersion,
      dbVersion: v1Minimal.dbVersion,
    });
    expect(envelope).toEqual(v1MinimalParsed);
  });
});
