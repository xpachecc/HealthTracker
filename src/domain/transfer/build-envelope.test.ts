import { describe, expect, it } from 'vitest';
import { USER_TABLE_NAMES } from '../schemas/export-envelope';
import { buildEnvelope } from './build-envelope';

const meta = { appVersion: '0.0.0', dbVersion: 1, exportedAt: '2026-10-24T13:05:00.000Z', exportedTz: 'UTC' };

describe('buildEnvelope', () => {
  it('includes exactly the 11 user tables, defaulting missing ones to []', () => {
    const envelope = buildEnvelope({ meals: [{ id: 'a' }] }, meta);
    expect(Object.keys(envelope.tables)).toEqual([...USER_TABLE_NAMES]);
    expect(envelope.tables.meals).toEqual([{ id: 'a' }]);
    expect(envelope.tables.goals).toEqual([]);
  });

  it('drops infrastructure tables', () => {
    const envelope = buildEnvelope({ drafts: [{}], changes: [{}], meta: [{}], secrets: [{}], backups: [{}] }, meta);
    for (const name of ['drafts', 'changes', 'meta', 'secrets', 'backups']) expect(envelope.tables).not.toHaveProperty(name);
  });

  it('sets the envelope header', () => {
    expect(buildEnvelope({}, meta)).toMatchObject({
      format: 'healthtracker-export',
      exportVersion: 1,
      includesDeleted: true,
      ...meta,
    });
  });
});
