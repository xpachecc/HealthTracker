// Spec 007 T27 (AC28): last-writer-wins by `updatedAt`, tie → local, tombstones participate.
import { describe, expect, it } from 'vitest';
import { buildFood } from '../../test/factories';
import { incomingWins, lww } from './lww';

const local = buildFood({ updatedAt: '2026-10-24T13:05:00.000Z', name: 'Local' });

describe('lww (T27)', () => {
  it('incoming wins when its updatedAt is later', () => {
    const incoming = buildFood({ updatedAt: '2026-10-24T13:05:00.001Z', name: 'Incoming' });
    expect(lww(local, incoming)).toBe(incoming);
  });

  it('local wins when incoming is older', () => {
    const incoming = buildFood({ updatedAt: '2026-10-24T13:04:59.999Z', name: 'Incoming' });
    expect(lww(local, incoming)).toBe(local);
  });

  it('a tie keeps the local row', () => {
    const incoming = buildFood({ updatedAt: local.updatedAt, name: 'Incoming' });
    expect(lww(local, incoming)).toBe(local);
    expect(incomingWins(local, incoming)).toBe(false);
    expect(incomingWins(local, local)).toBe(false);
  });

  it('a newer incoming tombstone wins (soft-deletes locally)', () => {
    const incoming = buildFood({ updatedAt: '2026-10-25T00:00:00.000Z', deletedAt: '2026-10-25T00:00:00.000Z' });
    expect(lww(local, incoming)).toBe(incoming);
  });

  it('a newer local tombstone beats an older live incoming row', () => {
    const tomb = buildFood({ updatedAt: '2026-10-26T00:00:00.000Z', deletedAt: '2026-10-26T00:00:00.000Z' });
    expect(lww(tomb, buildFood({ updatedAt: '2026-10-25T00:00:00.000Z' }))).toBe(tomb);
  });

  it('a newer incoming live row restores a local tombstone', () => {
    const tomb = buildFood({ updatedAt: '2026-10-25T00:00:00.000Z', deletedAt: '2026-10-25T00:00:00.000Z' });
    const incoming = buildFood({ updatedAt: '2026-10-26T00:00:00.000Z' });
    expect(lww(tomb, incoming)).toBe(incoming);
  });
});
