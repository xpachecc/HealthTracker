import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T05:00:00.000Z`;
let test: TestServices;
let e: { clear: DietStageEntry; full: DietStageEntry; soft: DietStageEntry };

beforeEach(async () => {
  test = await createTestServices(); // 2026-10-24T13:05Z, America/Chicago
  await test.services.profile.completeOnboarding();
  const s = test.services.dietStages;
  // Clear [Oct 7, Oct 9) → Full [Oct 9, Oct 12) → Soft [Oct 12, open).
  const clear = await s.setInitialStage('clear_liquid', '2026-10-07');
  const full = (await s.changeStage('full_liquid', '2026-10-09', 'clinic')).entry;
  const soft = (await s.changeStage('soft', '2026-10-12')).entry;
  e = { clear, full, soft };
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function openEdit(entry: DietStageEntry) {
  const view = renderApp(test, `/progress/stage/entry/${entry.id}`);
  await screen.findByRole('heading', { level: 1, name: 'Edit stage period' });
  return view;
}

describe('Edit stage period (AC18)', () => {
  it('shows the read-only stage, Start date, Note, Save and a Delete text button', async () => {
    await openEdit(e.full);
    expect(screen.getByText('③ Full liquid')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Start date')).toHaveValue('2026-10-09');
    expect(screen.getByLabelText('Start date')).toHaveAttribute('max', '2026-10-24');
    expect(screen.getByLabelText('Note (optional)')).toHaveValue('clinic');
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass('ui-button--text', 'stage-danger-button');
  });
});

describe('Save (AC19, AC20)', () => {
  it('moves the start and updates the neighbour range, then returns to the Stage screen', async () => {
    const { router } = await openEdit(e.full);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-08' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
    const live = await test.repos.dietStages.listLive();
    expect(live.map((x) => [x.stageCode, x.startedAt, x.endedAt])).toEqual([
      ['clear_liquid', day(7), day(8)],
      ['full_liquid', day(8), day(12)],
      ['soft', day(12), undefined],
    ]);
    const history = await screen.findByRole('region', { name: 'History' });
    expect(within(history).getByText('Oct 7 – Oct 8')).toBeInTheDocument();
  });

  it('middle entry out of bounds: "after <P stage> began (<date>) and before this stage ended (<date>)."', async () => {
    await openEdit(e.full);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-07' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'Start date must be after Clear liquid began (Oct 7) and before this stage ended (Oct 12).',
      ),
    ).toBeInTheDocument();
    expect((await test.repos.dietStages.get(e.full.id))?.startedAt).toBe(day(9));
  });

  it('open entry out of bounds: "…and not in the future."', async () => {
    await openEdit(e.soft);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-09' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Start date must be after Full liquid began (Oct 9) and not in the future.'),
    ).toBeInTheDocument();
  });

  it('first entry out of bounds: "before this stage ended (<date>)."', async () => {
    await openEdit(e.clear);
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-10-10' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Start date must be before this stage ended (Oct 9).')).toBeInTheDocument();
  });

  it('saves a note change and clears a note', async () => {
    await openEdit(e.full);
    await userEvent.clear(screen.getByLabelText('Note (optional)'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await test.repos.dietStages.get(e.full.id))?.notes).toBeUndefined());
  });
});

describe('Delete (AC21, AC22)', () => {
  it('deletes, shows "Stage entry deleted." with Undo, and Undo restores the prior state', async () => {
    const before = await test.repos.dietStages.listLive();
    const { router } = await openEdit(e.full);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Stage entry deleted.');
    expect((await test.repos.dietStages.listLive()).map((x) => x.stageCode)).toEqual(['clear_liquid', 'soft']);

    await userEvent.click(within(status).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await test.repos.dietStages.listLive()).toHaveLength(3));
    const pick = (rows: DietStageEntry[]) =>
      rows.map(({ id, stageCode, startedAt, endedAt, direction, notes }) => ({
        id,
        stageCode,
        startedAt,
        endedAt,
        direction,
        notes,
      }));
    expect(pick(await test.repos.dietStages.listLive())).toEqual(pick(before));
  });

  it('the only live entry offers no Delete and shows "To change your stage, use Change stage."', async () => {
    await test.services.dietStages.deleteEntry(e.soft.id);
    await test.services.dietStages.deleteEntry(e.full.id);
    await openEdit(e.clear);
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByText('To change your stage, use Change stage.')).toBeInTheDocument();
  });

  it('an unknown or deleted entry id returns to the Stage screen', async () => {
    await test.services.dietStages.deleteEntry(e.soft.id);
    const { router } = renderApp(test, `/progress/stage/entry/${e.soft.id}`);
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
  });
});
