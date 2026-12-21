import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileSink, SinkFile } from '../../application/ports/file-sink';
import type { HealthDb } from '../../db/database';
import { openDatabase } from '../../db/open';
import { readRecoveryEnvelope } from '../../db/recovery';
import { FixedClock } from '../../test/utils/FixedClock';
import { RecoveryScreen } from './RecoveryScreen';
import { buildMeal } from '../../test/factories/meal';

/** jsdom's Blob has no .text(); read it the classic way. */
const readText = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });

const clock = new FixedClock('2026-10-24T13:05:00.000Z', 'America/Chicago');
let name = '';
let db: HealthDb | undefined;

beforeEach(async () => {
  name = `test-recovery-screen-${crypto.randomUUID()}`;
  db = await openDatabase({ name, locale: 'en-US', clock, ids: { uuid: () => crypto.randomUUID() }, appVersion: '1.0.0' });
  await db.meals.add(
    buildMeal({
      id: '3b241101-e2bb-4255-8caf-4136c566a962',
      createdAt: '2026-10-21T12:30:00.000Z',
      updatedAt: '2026-10-21T12:30:00.000Z',
      tz: 'America/Chicago',
      schemaVersion: 1,
    }),
  );
  db.close();
});

afterEach(async () => {
  await db?.delete();
});

describe('RecoveryScreen (AC15 UI)', () => {
  it('says the data is safe and Export copy saves a JSON file built by db/recovery.ts', async () => {
    const saved: SinkFile[] = [];
    const fileSink: FileSink = { save: vi.fn(async (file: SinkFile) => (saved.push(file), 'downloaded' as const)) };
    render(<RecoveryScreen readEnvelope={() => readRecoveryEnvelope({ name, clock, appVersion: '1.0.0' })} fileSink={fileSink} clock={clock} />);

    expect(screen.getByText('Your data is safe. Export a copy.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Export copy' }));

    await waitFor(() => expect(saved).toHaveLength(1));
    const [file] = saved;
    expect(file?.name).toBe('healthtracker-backup-2026-10-24.json');
    expect(file?.mime).toBe('application/json');
    const envelope = JSON.parse(await readText((file as SinkFile).blob)) as { format: string; tables: Record<string, unknown[]> };
    expect(envelope.format).toBe('healthtracker-export');
    expect(envelope.tables.meals).toHaveLength(1);
    expect(envelope.tables.settings).toHaveLength(1);
    expect(envelope.tables).not.toHaveProperty('drafts');
    expect(await screen.findByText('Copy saved.')).toBeInTheDocument();
  });

  it('shows the calm failure copy when the file cannot be created', async () => {
    const fileSink: FileSink = { save: vi.fn(async () => Promise.reject(new Error('blocked'))) };
    render(<RecoveryScreen readEnvelope={() => readRecoveryEnvelope({ name, clock, appVersion: '1.0.0' })} fileSink={fileSink} clock={clock} />);
    await userEvent.click(screen.getByRole('button', { name: 'Export copy' }));
    expect(await screen.findByText("Couldn't create the file. Your data is unchanged. Try again?")).toBeInTheDocument();
  });
});
