import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DietStageEntry } from '../../../domain/schemas/diet-stage-entry';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { STAGE_CHANGE_NOTE_DRAFT } from './ChangeStageSheet';

let test: TestServices;
let open: DietStageEntry;

beforeEach(async () => {
  test = await createTestServices(); // 2026-10-24T13:05Z, America/Chicago
  await test.services.profile.completeOnboarding();
  open = await test.services.dietStages.setInitialStage('soft', '2026-10-18');
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

async function openSheet(stage: string) {
  const view = renderApp(test, '/progress/stage/change');
  await screen.findByRole('heading', { level: 1, name: 'Change diet stage' });
  await userEvent.click(screen.getByRole('radio', { name: stage }));
  const dialog = await screen.findByRole('dialog');
  return { ...view, dialog };
}

describe('/progress/stage/change (AC8)', () => {
  it('shows "Current: ⑤ Soft foods" and the current stage is not selectable', async () => {
    renderApp(test, '/progress/stage/change');
    expect(await screen.findByText('Current: ⑤ Soft foods')).toBeInTheDocument();
    const current = screen.getByRole('radio', { name: '⑤ Soft foods current' });
    expect(current).toBeDisabled();
    await userEvent.click(current);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the confirm sheet uses identical copy for a lower and a higher stage, with no direction words', async () => {
    const down = await openSheet('④ Pureed');
    expect(within(down.dialog).getByRole('heading', { name: 'Move to ④ Pureed?' })).toBeInTheDocument();
    const downText = down.dialog.textContent?.replace('④ Pureed', '<stage>');
    await userEvent.click(within(down.dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('radio', { name: '⑦ Regular' }));
    const up = await screen.findByRole('dialog');
    expect(within(up).getByRole('heading', { name: 'Move to ⑦ Regular?' })).toBeInTheDocument();
    expect(up.textContent?.replace('⑦ Regular', '<stage>')).toBe(downText);
    expect(document.body.textContent).not.toMatch(/regress|setback|advance|direction|step back|moved up|moved down/i);
  });

  it('Starting defaults to today with max = today; the note is optional (≤ 2,000)', async () => {
    const { dialog } = await openSheet('④ Pureed');
    const starting = within(dialog).getByLabelText('Starting');
    expect(starting).toHaveValue('2026-10-24');
    expect(starting).toHaveAttribute('max', '2026-10-24');
    expect(within(dialog).getByLabelText('Note (optional)')).toHaveAttribute('maxLength', '2000');
  });
});

describe('Save, snackbar and Undo (AC9, AC11, AC12)', () => {
  it('today: saves, returns to /progress/stage with "Diet stage set to Pureed from today." and Undo restores', async () => {
    const { dialog, router } = await openSheet('④ Pureed');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Diet stage set to Pureed from today.');
    expect((await test.repos.dietStages.getOpen())?.stageCode).toBe('pureed');

    await userEvent.click(within(status).getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await test.repos.dietStages.getOpen())?.id).toBe(open.id));
    expect(await test.repos.dietStages.listLive()).toHaveLength(1);
    expect(await screen.findByText('Since Oct 18 · 6 days')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('backdated: "Diet stage set to Pureed from Oct 20." and a trimmed note is saved; the note draft is cleared', async () => {
    const { dialog } = await openSheet('④ Pureed');
    fireEvent.change(within(dialog).getByLabelText('Starting'), { target: { value: '2026-10-20' } });
    await userEvent.type(within(dialog).getByLabelText('Note (optional)'), '  advised at clinic ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Diet stage set to Pureed from Oct 20.');
    const current = await test.repos.dietStages.getOpen();
    expect(current).toMatchObject({
      stageCode: 'pureed',
      startedAt: '2026-10-20T05:00:00.000Z',
      notes: 'advised at clinic',
    });
    await waitFor(async () => expect(await test.repos.drafts.get(STAGE_CHANGE_NOTE_DRAFT)).toBeUndefined());
  });

  it('keeps a half-typed note as a draft', async () => {
    const { dialog } = await openSheet('④ Pureed');
    await userEvent.type(within(dialog).getByLabelText('Note (optional)'), 'half');
    await waitFor(
      async () => expect((await test.repos.drafts.get(STAGE_CHANGE_NOTE_DRAFT))?.data).toEqual({ note: 'half' }),
      {
        timeout: 2000,
      },
    );
  });
});

describe('before the current stage (AC13)', () => {
  it('saves nothing and shows the message with an Edit history link to the open entry', async () => {
    const { dialog } = await openSheet('④ Pureed');
    fireEvent.change(within(dialog).getByLabelText('Starting'), { target: { value: '2026-10-17' } });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent("That's before your current stage began (Oct 18). Edit history instead?");
    expect(within(alert).getByRole('link', { name: 'Edit history' })).toHaveAttribute(
      'href',
      `/progress/stage/entry/${open.id}`,
    );
    expect(await test.repos.dietStages.listLive()).toHaveLength(1);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
