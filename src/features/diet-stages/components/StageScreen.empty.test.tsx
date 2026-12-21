import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

describe('/progress/stage empty state (AC5)', () => {
  it('"No diet stage set yet." + Set stage opens the picker and creates the first entry', async () => {
    renderApp(test, '/progress/stage');
    expect(await screen.findByText('No diet stage set yet.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Set stage' }));
    const dialog = await screen.findByRole('dialog', { name: 'Set diet stage' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: '③ Full liquid' }));
    expect(screen.getByLabelText('Since')).toHaveAttribute('max', '2026-10-24');
    fireEvent.change(screen.getByLabelText('Since'), { target: { value: '2026-10-20' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const live = await test.repos.dietStages.listLive();
    expect(live).toMatchObject([
      { stageCode: 'full_liquid', startedAt: '2026-10-20T05:00:00.000Z', direction: 'start' },
    ]);
    expect(await screen.findByText('Since Oct 20 · 4 days')).toBeInTheDocument();
  });
});
