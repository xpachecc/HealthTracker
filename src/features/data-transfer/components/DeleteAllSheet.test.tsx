// Spec 007 D4: delete-all sheet — AC38 copy and gating (T35: `delete`, ` DELETE ` enable; `DELET` does not),
// [Export backup first], the other-tabs and delete-pending messages (AC40, final review B-1).
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeletePendingError, OtherTabsOpenError } from '../../../application/data/data-service';
import { FixedClock } from '../../../test/utils/FixedClock';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { isDeleteConfirmed } from './DeleteAllSheet';

let test: TestServices | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  cleanup();
  await test?.dispose();
  test = undefined;
});

async function openSheet() {
  const save = vi.fn(async () => 'downloaded' as const);
  const t = await createTestServices({
    clock: new FixedClock('2026-10-26T15:00:00.000Z'),
    ports: { fileSink: { save } },
  });
  test = t;
  await t.services.profile.saveSetupStep('surgery', {});
  await t.services.profile.completeOnboarding();
  const deleteAll = vi.spyOn(t.services.data, 'deleteAll').mockResolvedValue(undefined);
  renderApp(t, '/more/data');
  await userEvent.click(await screen.findByRole('button', { name: 'Delete all my data' }));
  const sheet = await screen.findByRole('dialog', { name: 'Delete all your data?' });
  return { t, sheet, deleteAll, save };
}

describe('isDeleteConfirmed (T35)', () => {
  it.each([
    ['DELETE', true],
    ['delete', true],
    [' DELETE ', true],
    ['Delete', true],
    ['DELET', false],
    ['DELETE ALL', false],
    ['', false],
  ])('%j → %s', (input, expected) => {
    expect(isDeleteConfirmed(input)).toBe(expected);
  });
});

describe('DeleteAllSheet', () => {
  it('explains what is removed, mentioning the AI key, and offers an export first', async () => {
    const { sheet, save } = await openSheet();
    expect(
      within(sheet).getByText(
        "This removes every entry, your profile, settings and your AI key from this phone. It can't be undone. Consider exporting a backup first.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Export backup first' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  });

  it('T35: Delete permanently is enabled only by DELETE (trimmed, any case)', async () => {
    const { sheet, deleteAll } = await openSheet();
    const field = within(sheet).getByLabelText('Type DELETE to confirm');
    const button = within(sheet).getByRole('button', { name: 'Delete permanently' });
    expect(button).toBeDisabled();
    await userEvent.type(field, 'DELET');
    expect(button).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, ' delete ');
    expect(button).toBeEnabled();
    await userEvent.clear(field);
    await userEvent.type(field, ' DELETE ');
    expect(button).toBeEnabled();
    await userEvent.click(button);
    expect(deleteAll).toHaveBeenCalledTimes(1);
  });

  it('AC40: other open tabs → "Close other HealthTracker tabs, then try again. Nothing was deleted."', async () => {
    const { sheet, deleteAll } = await openSheet();
    deleteAll.mockRejectedValue(new OtherTabsOpenError());
    await userEvent.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete permanently' }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent(
      'Close other HealthTracker tabs, then try again. Nothing was deleted.',
    );
  });

  it('AC40: a delete blocked anyway says it will finish when the other tabs close (never "Nothing was deleted")', async () => {
    const { sheet, deleteAll } = await openSheet();
    deleteAll.mockRejectedValue(new DeletePendingError());
    await userEvent.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Delete permanently' }));
    const alert = await within(sheet).findByRole('alert');
    expect(alert).toHaveTextContent(
      'Your data will be deleted as soon as the other HealthTracker tabs are closed. Close them to finish.',
    );
    expect(alert).not.toHaveTextContent('Nothing was deleted');
    expect(within(sheet).getByRole('button', { name: 'Delete permanently' })).toBeDisabled();
    expect(within(sheet).getByRole('button', { name: 'Export backup first' })).toBeDisabled();
  });

  it('Cancel closes the sheet and clears the field', async () => {
    const { sheet } = await openSheet();
    await userEvent.type(within(sheet).getByLabelText('Type DELETE to confirm'), 'DELETE');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Delete all my data' }));
    expect(within(await screen.findByRole('dialog')).getByLabelText('Type DELETE to confirm')).toHaveValue('');
  });
});
