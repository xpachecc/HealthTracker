// Spec 007 D2: restore picker and preview sheet — T19 (AC20: file, export date and format, counts, date range, default
// mode, checkbox visibility), rejections (AC15, AC16), the problem list (AC18), warnings (AC19, AC32, drafts) and
// "Nothing new to add." disabling Restore (AC34). Nothing is written before Restore (AC14).
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import { ExportEnvelopeV1Schema, USER_TABLE_NAMES } from '../../../domain/schemas/export-envelope';
import { buildMeal, buildMealItem } from '../../../test/factories';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { renderWithServices } from '../../../test/utils/renderWithServices';
import { RestorePreviewSheet } from './RestorePreviewSheet';

let test: TestServices | undefined;
afterEach(async () => {
  cleanup();
  await test?.dispose();
  test = undefined;
});

/** jsdom's File has no `.text()` (browsers do); add it for the import path. */
function jsonFile(content: unknown, name = 'healthtracker-backup-2026-10-24.json'): File {
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  const file = new File([text], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => text });
  return file;
}

async function open(picked: File | undefined, prepare?: (t: TestServices) => Promise<void>) {
  const pick = vi.fn(async () => picked);
  const t = await createTestServices({
    clock: new FixedClock('2026-10-26T15:00:00.000Z'),
    ports: { filePicker: { pick } },
  });
  test = t;
  await t.services.profile.saveSetupStep('surgery', {});
  await t.services.profile.completeOnboarding();
  await prepare?.(t);
  renderApp(t, '/more/data');
  await userEvent.click(await screen.findByRole('button', { name: 'Restore from a backup file' }));
  return { t, pick };
}

const dialog = () => screen.findByRole('dialog', { name: 'Restore from backup' });

/** Puts the golden file's rows on the device (a device that already holds this backup). */
async function holdGolden(t: TestServices) {
  const env = ExportEnvelopeV1Schema.parse(structuredClone(golden));
  // Keep the device past onboarding (the file's profile has no onboardingCompletedAt).
  env.tables.profile = env.tables.profile.map((p) => ({ ...p, onboardingCompletedAt: '2026-10-20T12:00:00.000Z' }));
  for (const name of USER_TABLE_NAMES) {
    await t.db.table(name).clear();
    await t.db.table(name).bulkPut(env.tables[name]);
  }
}

describe('restore preview (T19)', () => {
  it('opens the file picker for JSON files; dismissing it opens nothing', async () => {
    const { pick } = await open(undefined);
    expect(pick).toHaveBeenCalledWith('application/json,.json');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows file name, export date and format, counts and date range', async () => {
    await open(jsonFile(golden));
    const sheet = await dialog();
    expect(await within(sheet).findByText('File: healthtracker-backup-2026-10-24.json')).toBeInTheDocument();
    expect(within(sheet).getByText('Exported Oct 24, 2026 · format v1')).toBeInTheDocument();
    expect(
      within(sheet).getByText(
        'Contains: 1 meal · 4 symptoms · 4 check-ins · 1 stage entry · 5 foods · 4 notes & prompts · 0 exercise sessions · 0 goals',
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByText('Entries from Oct 20, 2026 to Oct 24, 2026')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Restore' })).toBeEnabled();
  });

  it('a device without user data gets Replace only: no mode choice, no backup checkbox', async () => {
    const t = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z') });
    test = t;
    const result = await t.services.import.inspect(jsonFile(golden), 'replace');
    if (result.kind !== 'preview') throw new Error('expected a preview');
    expect(result.model.hasUserRows).toBe(false);
    const onConfirm = vi.fn();
    renderWithServices(
      <RestorePreviewSheet
        state={{ status: 'done', result, mode: 'replace' }}
        onModeChange={vi.fn()}
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
      t,
    );
    const sheet = await dialog();
    expect(within(sheet).queryByRole('radio')).toBeNull();
    expect(within(sheet).queryByRole('checkbox')).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    expect(onConfirm).toHaveBeenCalledWith(result, { userBackupFirst: false });
  });

  it('on a device with data: Replace is the default, the backup checkbox is on, drafts are warned about', async () => {
    const { t } = await open(jsonFile(golden), async (dev) => {
      await dev.db.meals.put(buildMeal({ id: 'ab000000-0000-4000-8000-000000000001', items: [buildMealItem()] }));
      await dev.repos.drafts.put('meal', { notes: 'half typed' });
    });
    const sheet = await dialog();
    expect(await within(sheet).findByRole('radio', { name: 'Replace everything on this phone' })).toBeChecked();
    expect(
      within(sheet).getByRole('radio', { name: "Combine with what's here (newer version of each entry wins)" }),
    ).not.toBeChecked();
    expect(within(sheet).getByRole('checkbox', { name: 'Save a backup of current data first' })).toBeChecked();
    expect(within(sheet).getByText('Unsaved drafts will be discarded.')).toBeInTheDocument();
    expect(await t.db.meals.count()).toBe(1); // nothing written (AC14)
  });

  it('Combine of a backup the device already holds says "Nothing new to add." and disables Restore (AC34)', async () => {
    await open(jsonFile(golden), holdGolden);
    const sheet = await dialog();
    await userEvent.click(await within(sheet).findByRole('radio', { name: /Combine with what's here/ }));
    expect(await within(sheet).findByText('Nothing new to add.')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Restore' })).toBeDisabled();
    expect(within(sheet).queryByText('Unsaved drafts will be discarded.')).toBeNull();
  });

  it('warns about dangling links without blocking (AC19)', async () => {
    const file = structuredClone(golden) as unknown as { tables: { reactions: Record<string, unknown>[] } };
    file.tables.reactions = file.tables.reactions.map((r, i) =>
      i === 0 ? { ...r, mealIds: ['ab000000-0000-4000-8000-0000000000ff'] } : r,
    );
    await open(jsonFile(file));
    const sheet = await dialog();
    expect(
      await within(sheet).findByText("1 link points to entries that aren't in this backup. They are kept as they are."),
    ).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Restore' })).toBeEnabled();
  });
});

describe('restore rejections', () => {
  it.each([
    ['not a backup', jsonFile('not json'), "This file doesn't look like a HealthTracker backup. Nothing was changed."],
    [
      'a newer version',
      jsonFile({ ...golden, exportVersion: 2 }),
      'This backup is from a newer version of the app. Update the app, then try again.',
    ],
  ])('%s → its message and no Restore', async (_label, file, message) => {
    await open(file);
    const sheet = await dialog();
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(message);
    expect(within(sheet).queryByRole('button', { name: 'Restore' })).toBeNull();
  });

  it('invalid records → "N problems" with Show details listing table · row id · field path · rule, no values (AC18)', async () => {
    const file = structuredClone(golden) as unknown as { tables: { meals: Record<string, unknown>[] } };
    file.tables.meals = file.tables.meals.map((meal) => ({ ...meal, secretNote: 'private words' }));
    await open(jsonFile(file));
    const sheet = await dialog();
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      "This backup has 1 problem and can't be restored. Nothing was changed.",
    );
    expect(within(sheet).queryByRole('button', { name: 'Restore' })).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Show details' }));
    expect(
      within(sheet).getByText('meals · 0f000000-0000-4000-8000-000000000005 · secretNote · unrecognized_keys'),
    ).toBeVisible();
    expect(sheet).not.toHaveTextContent('private words');
  });
});
