import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServicesProvider } from '../../../app/providers';
import type { StagePickerProps } from '../../diet-stages';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { SetupStage } from './SetupStage';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices();
  await test.services.profile.saveSetupStep('surgery', {});
  await test.services.profile.saveSetupStep('ostomy', {});
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

/** Stand-in for spec 003's StagePicker. */
function StubPicker({ value, onChange }: StagePickerProps) {
  return (
    <div role="radiogroup" aria-label="Diet stage">
      {['clear_liquid', 'soft'].map((code) => (
        <button key={code} type="button" role="radio" aria-checked={value === code} onClick={() => onChange(code)}>
          {code}
        </button>
      ))}
    </div>
  );
}

function renderStage(setInitialStage = vi.fn(async () => undefined)) {
  const router = createMemoryRouter(
    [
      { path: '/setup/stage', element: <SetupStage Picker={StubPicker} setInitialStage={setInitialStage} /> },
      { path: '/setup/constraints', element: <h1>Constraints</h1> },
    ],
    { initialEntries: ['/setup/stage'] },
  );
  render(
    <ServicesProvider services={test}>
      <RouterProvider router={router} />
    </ServicesProvider>,
  );
  return { router, setInitialStage };
}

describe('/setup/stage (AC11) with a stub DietStageService', () => {
  it('Next calls setInitialStage with the picked stage and the Since date, records step 3, goes to /setup/constraints', async () => {
    const { router, setInitialStage } = renderStage();
    await screen.findByRole('heading', { level: 1, name: 'Your current diet stage' });
    expect(screen.getByLabelText('Since')).toHaveValue('2026-10-24');
    expect(screen.getByLabelText('Since')).toHaveAttribute('max', '2026-10-24');
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getByText('Pick a stage, or skip for now.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'soft' }));
    fireEvent.change(screen.getByLabelText('Since'), { target: { value: '2026-10-20' } });
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/constraints'));
    expect(setInitialStage).toHaveBeenCalledWith('soft', '2026-10-20');
    expect(await test.repos.meta.get('onboardingStep')).toBe(3);
  });

  it('Skip navigates without creating an entry and records step 3', async () => {
    const { router, setInitialStage } = renderStage();
    await userEvent.click(await screen.findByRole('radio', { name: 'clear_liquid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/constraints'));
    expect(setInitialStage).not.toHaveBeenCalled();
    expect(await test.repos.meta.get('onboardingStep')).toBe(3);
  });

  it('a failing setInitialStage keeps the user on the step with the save-error banner', async () => {
    const { router } = renderStage(vi.fn(async () => Promise.reject(new Error('disk'))));
    await userEvent.click(await screen.findByRole('radio', { name: 'soft' }));
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/setup/stage');
    expect(await test.repos.meta.get('onboardingStep')).toBe(2);
  });
});

describe('/setup/stage with the real StagePicker and DietStageService (spec 003-C2)', () => {
  it('picking a stage and Since date, then Next, creates the first entry and goes to /setup/constraints (AC11)', async () => {
    const { router } = renderApp(test, '/setup/stage');
    await screen.findByRole('heading', { level: 1, name: 'Your current diet stage' });
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(screen.getAllByRole('radio').filter((radio) => (radio as HTMLInputElement).checked)).toHaveLength(0);
    await userEvent.click(screen.getByRole('radio', { name: '⑤ Soft foods' }));
    fireEvent.change(screen.getByLabelText('Since'), { target: { value: '2026-10-18' } });
    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/constraints'));
    const live = await test.repos.dietStages.listLive();
    expect(live).toMatchObject([{ stageCode: 'soft', startedAt: '2026-10-18T05:00:00.000Z', direction: 'start' }]);
    expect(live[0]?.endedAt).toBeUndefined();
    expect(await test.repos.meta.get('onboardingStep')).toBe(3);
  });

  it('Skip continues without creating an entry', async () => {
    const { router } = renderApp(test, '/setup/stage');
    await userEvent.click(await screen.findByRole('radio', { name: '② Clear liquid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Skip for now' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/constraints'));
    expect(await test.repos.dietStages.listLive()).toEqual([]);
  });

  it('a stage already exists (retry or Back): shows "Current: …" and Next only records the step (user decision 2026-10-25)', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-18');
    const { router } = renderApp(test, '/setup/stage');
    expect(await screen.findByText('Current: ⑤ Soft foods')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    const next = screen.getByRole('button', { name: 'Next' });
    expect(next).toBeEnabled();
    await userEvent.click(next);
    await waitFor(() => expect(router.state.location.pathname).toBe('/setup/constraints'));
    expect(await test.repos.dietStages.listLive()).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await test.repos.meta.get('onboardingStep')).toBe(3);
  });
});
