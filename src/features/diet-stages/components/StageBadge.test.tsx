import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices(); // FixedClock 2026-10-24
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

describe('Today stage badge (AC5, AC6)', () => {
  it('no stage: "Set diet stage ▸" with the dashed style, opening /progress/stage', async () => {
    const { router } = renderApp(test, '/today');
    const badge = await screen.findByRole('link', { name: 'Set diet stage' });
    expect(badge).toHaveClass('border-dashed');
    expect(badge).toHaveTextContent('Set diet stage');
    await userEvent.click(badge);
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
  });

  it('open soft entry: "⑤ Soft foods ▸" on the neutral surface (no per-stage colour), opening /progress/stage', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-18');
    const { router } = renderApp(test, '/today');
    const badge = await screen.findByRole('link', { name: '⑤ Soft foods' });
    expect(badge).toHaveClass('bg-card');
    expect(badge).not.toHaveClass('border-dashed');
    expect(badge.closest('[data-slot="today-header"]')).not.toBeNull();
    await userEvent.click(badge);
    await waitFor(() => expect(router.state.location.pathname).toBe('/progress/stage'));
  });

  it('follows a stage change live', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-18');
    renderApp(test, '/today');
    const softStyle = (await screen.findByRole('link', { name: '⑤ Soft foods' })).className;
    await test.services.dietStages.changeStage('pureed', '2026-10-24');
    // Same style for every stage: no per-stage colour.
    expect((await screen.findByRole('link', { name: '④ Pureed' })).className).toBe(softStyle);
  });
});
