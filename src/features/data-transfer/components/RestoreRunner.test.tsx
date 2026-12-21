// Spec 007 D3: restore outcome — "Restoring…", each outcome message (AC22 cancelled, AC25 failed, B5 no space), success
// routing to /today with "Restored. …" or to /setup/surgery for a file without a profile (AC26; spec 002 AC2, decision
// 2026-11-09), and the /welcome entry: Replace only, no mode choice, no backup checkbox.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import minimal from '../../../test/fixtures/export/v1-minimal.json';
import type { FileSinkResult } from '../../../application/ports/file-sink';
import { buildMeal, buildMealItem } from '../../../test/factories';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { SnapshotSpaceError } from '../../../repositories/types';
import { restoredFlash } from '../restored-flash';

let test: TestServices | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  restoredFlash.set(undefined);
  cleanup();
  await test?.dispose();
  test = undefined;
});

/** jsdom's File has no `.text()` (browsers do); add it for the import path. */
function jsonFile(content: unknown, name = 'healthtracker-backup-2026-10-24.json'): File {
  const text = JSON.stringify(content);
  const file = new File([text], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => text });
  return file;
}

async function services(file: File, sinkResult: FileSinkResult = 'downloaded') {
  const t = await createTestServices({
    clock: new FixedClock('2026-10-26T15:00:00.000Z'),
    ports: { filePicker: { pick: async () => file }, fileSink: { save: async () => sinkResult } },
  });
  test = t;
  return t;
}

/** An onboarded device with one meal of its own, on /more/data with the preview open. */
async function fromDataScreen(file: File, sinkResult?: FileSinkResult) {
  const t = await services(file, sinkResult);
  await t.services.profile.saveSetupStep('surgery', {});
  await t.services.profile.completeOnboarding();
  await t.db.meals.put(
    buildMeal({
      id: 'ac000000-0000-4000-8000-000000000001',
      items: [buildMealItem({ foodId: '0b0f4228-8861-45a1-b2fb-277c93639f7b' })],
    }),
  );
  const view = renderApp(t, '/more/data');
  await userEvent.click(await screen.findByRole('button', { name: 'Restore from a backup file' }));
  const sheet = await screen.findByRole('dialog', { name: 'Restore from backup' });
  await within(sheet).findByRole('button', { name: 'Restore' });
  return { t, sheet, router: view.router };
}

describe('RestoreRunner outcomes', () => {
  it('success: lands on /today with "Restored. 1 meal, 4 symptoms, 4 check-ins."', async () => {
    const { sheet, router } = await fromDataScreen(jsonFile(golden));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Save a backup of current data first' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(await screen.findByText('Restored. 1 meal, 4 symptoms, 4 check-ins.')).toBeInTheDocument();
  });

  it('a cancelled "Save a backup first" → "Restore cancelled. Nothing was changed." (AC22)', async () => {
    const { t, sheet } = await fromDataScreen(jsonFile(golden), 'cancelled');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Restore cancelled. Nothing was changed.')).toBeInTheDocument();
    expect(await t.db.meals.count()).toBe(1);
  });

  it('a failed restore → the "Couldn\'t restore" message (AC25)', async () => {
    const { t, sheet } = await fromDataScreen(jsonFile(golden));
    vi.spyOn(t.repos.reactions, 'bulkUpsert').mockRejectedValue(new Error('disk error'));
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Save a backup of current data first' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText("Couldn't restore. Your data is unchanged.")).toBeInTheDocument();
    expect(await t.db.meals.count()).toBe(1);
  });

  it('no room for the safety copy → the space message (B5)', async () => {
    const { t, sheet } = await fromDataScreen(jsonFile(golden));
    vi.spyOn(t.repos.backups, 'write').mockRejectedValue(new SnapshotSpaceError());
    await userEvent.click(within(sheet).getByRole('checkbox', { name: 'Save a backup of current data first' }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    expect(
      await screen.findByText(
        'Not enough space to make a safety copy. Free some space or export a backup, then try again. Nothing was changed.',
      ),
    ).toBeInTheDocument();
  });
});

describe('/welcome restore entry', () => {
  it('offers Replace only with no backup checkbox, and lands on /today', async () => {
    const t = await services(jsonFile(golden));
    const { router } = renderApp(t, '/welcome');
    await userEvent.click(await screen.findByRole('button', { name: 'Restore from a backup' }));
    const sheet = await screen.findByRole('dialog', { name: 'Restore from backup' });
    await within(sheet).findByRole('button', { name: 'Restore' });
    expect(within(sheet).queryByRole('radio')).toBeNull();
    expect(within(sheet).queryByRole('checkbox')).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/today'));
    expect(await screen.findByText('Restored. 1 meal, 4 symptoms, 4 check-ins.')).toBeInTheDocument();
  });

  it('a file without a profile lands on /setup/surgery', async () => {
    const t = await services(jsonFile(minimal));
    const { router } = renderApp(t, '/welcome');
    await userEvent.click(await screen.findByRole('button', { name: 'Restore from a backup' }));
    const sheet = await screen.findByRole('dialog', { name: 'Restore from backup' });
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/surgery'));
  });
});
