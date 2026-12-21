// Spec 007 D1: `/more/data` export section (T6 UI part, AC1/AC4/AC6/AC7/AC13 copy and "Last backup"), the More row
// "Last backup" line, and the "Undo last restore" row (T34 UI part, AC36/AC37). Queried by role and label.
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from '../../../test/fixtures/export/v1-006.json';
import type { FileSinkResult, SinkFile } from '../../../application/ports/file-sink';
import { ExportEnvelopeV1Schema } from '../../../domain/schemas/export-envelope';
import { buildMeal, buildMealItem } from '../../../test/factories';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices | undefined;

/** jsdom's File has no `.text()` (browsers do); add it for the import path. */
function jsonFile(content: unknown, name = 'healthtracker-backup-2026-10-24.json'): File {
  const text = JSON.stringify(content);
  const file = new File([text], name, { type: 'application/json' });
  Object.defineProperty(file, 'text', { value: async () => text });
  return file;
}
afterEach(async () => {
  cleanup();
  await test?.dispose();
  test = undefined;
});

async function setup(save: (file: SinkFile) => Promise<FileSinkResult>) {
  const sink = { save: vi.fn(save) };
  test = await createTestServices({ clock: new FixedClock('2026-10-26T15:00:00.000Z'), ports: { fileSink: sink } });
  await test.services.profile.saveSetupStep('surgery', {});
  await test.services.profile.completeOnboarding();
  return { t: test, sink };
}

describe('/more/data — back up', () => {
  it('shows the intro, both exports with hints and the sharing warning', async () => {
    const { t } = await setup(async () => 'downloaded');
    renderApp(t, '/more/data');
    expect(await screen.findByRole('heading', { level: 1, name: 'Your data' })).toBeInTheDocument();
    expect(
      screen.getByText('Everything is stored only on this phone. Exports are files you control.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export backup (JSON)' })).toHaveAccessibleDescription(
      'Complete copy — use to restore.',
    );
    expect(screen.getByRole('button', { name: 'Export spreadsheet (CSV)' })).toHaveAccessibleDescription(
      'For your care team or a spreadsheet.',
    );
    expect(
      screen.getByText(
        'Exported files contain your health information in readable form. Share them only with people you trust.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Last backup/)).toBeNull();
  });

  it('JSON: "Preparing your file…", then "Backup ready." and "Last backup: today"', async () => {
    let finish: (value: FileSinkResult) => void = () => undefined;
    const { t, sink } = await setup(() => new Promise((resolve) => (finish = resolve)));
    renderApp(t, '/more/data');
    await userEvent.click(await screen.findByRole('button', { name: 'Export backup (JSON)' }));
    expect(await screen.findByText('Preparing your file…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export spreadsheet (CSV)' })).toBeDisabled();
    await waitFor(() => expect(sink.save).toHaveBeenCalled());
    finish('shared');
    expect(await screen.findByText('Backup ready.')).toBeInTheDocument();
    expect(await screen.findByText('Last backup: today')).toBeInTheDocument();
    expect(screen.queryByText('Preparing your file…')).toBeNull();
  });

  it('a cancelled share sheet shows no error and leaves "Last backup" unchanged', async () => {
    const { t } = await setup(async () => 'cancelled');
    await t.repos.meta.set('lastExportAt', '2026-10-23T15:00:00.000Z');
    renderApp(t, '/more/data');
    expect(await screen.findByText('Last backup: 3 days ago')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Export backup (JSON)' }));
    await waitFor(() => expect(screen.queryByText('Preparing your file…')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('Backup ready.')).toBeNull();
    expect(screen.getByText('Last backup: 3 days ago')).toBeInTheDocument();
  });

  it('CSV export never changes "Last backup" (AC13)', async () => {
    const { t, sink } = await setup(async () => 'downloaded');
    renderApp(t, '/more/data');
    await userEvent.click(await screen.findByRole('button', { name: 'Export spreadsheet (CSV)' }));
    await waitFor(() => expect(sink.save).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export spreadsheet (CSV)' })).toBeEnabled());
    expect(screen.queryByText(/^Last backup/)).toBeNull();
    expect(sink.save.mock.calls[0]?.[0].name).toBe('healthtracker-export-2026-10-26.zip');
  });

  it('T6: a failure shows "Couldn\'t create the file. Your data is unchanged. Try again?"', async () => {
    const { t } = await setup(async () => Promise.reject(new Error('blocked')));
    renderApp(t, '/more/data');
    await userEvent.click(await screen.findByRole('button', { name: 'Export backup (JSON)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't create the file. Your data is unchanged. Try again?",
    );
  });

  it('More shows the same "Last backup" line on the "Your data" row', async () => {
    const { t } = await setup(async () => 'downloaded');
    await t.repos.meta.set('lastExportAt', '2026-10-25T15:00:00.000Z');
    renderApp(t, '/more');
    const row = await screen.findByRole('link', { name: /Your data/ });
    expect(row).toHaveAttribute('href', '/more/data');
    expect(await within(row).findByText('Last backup: yesterday')).toBeInTheDocument();
  });
});

describe('/more/data — undo last restore (T34 UI)', () => {
  it('is hidden without a pre_import backup', async () => {
    const { t } = await setup(async () => 'downloaded');
    renderApp(t, '/more/data');
    await screen.findByRole('heading', { level: 1, name: 'Your data' });
    expect(screen.queryByRole('button', { name: /Undo last restore/ })).toBeNull();
  });

  it('after a restore, shows "Undo last restore (<date>)"; confirming brings the old data back', async () => {
    const { t } = await setup(async () => 'downloaded');
    const food = ExportEnvelopeV1Schema.shape.tables.shape.foods.element.parse(golden.tables.foods[0]);
    const foodId = food.id;
    await t.db.foods.put(food);
    await t.db.meals.put(buildMeal({ id: 'aa000000-0000-4000-8000-000000000001', items: [buildMealItem({ foodId })] }));
    const preview = await t.services.import.inspect(jsonFile(golden), 'merge');
    if (preview.kind !== 'preview') throw new Error('expected a preview');
    await t.services.import.commit(preview, { userBackupFirst: false });
    expect(await t.db.meals.count()).toBe(2);

    renderApp(t, '/more/data');
    await userEvent.click(await screen.findByRole('button', { name: 'Undo last restore (Oct 26, 2026)' }));
    const dialog = screen.getByRole('dialog', { name: 'Undo last restore?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Undo restore' }));
    expect(await screen.findByText('Restore undone.')).toBeInTheDocument();
    expect(await t.db.meals.count()).toBe(1);
  });
});
