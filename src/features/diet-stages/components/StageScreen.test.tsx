import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';
import { dietStageStrings as s } from '../strings';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices(); // FixedClock 2026-10-24T13:05Z, America/Chicago
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

describe('/progress/stage current card (AC7)', () => {
  it('shows stage, "Since Oct 18 · 6 days", description, About disclosure, Change stage and the footer', async () => {
    await test.services.dietStages.setInitialStage('soft', '2026-10-18');
    const { router } = renderApp(test, '/progress/stage');
    const card = await screen.findByRole('region', { name: 'Current stage' });
    expect(within(card).getByText('⑤ Soft foods')).toBeInTheDocument();
    expect(within(card).getByText('Since Oct 18 · 6 days')).toBeInTheDocument();
    expect(within(card).getByText(s.stage.description.soft)).toBeInTheDocument();
    const about = within(card).getByRole('button', { name: /About this stage/ });
    expect(about).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(about);
    expect(within(card).getByText(s.stage.keyFoods.soft)).toBeVisible();
    expect(within(card).getByText(s.stage.purpose.soft)).toBeVisible();
    expect(within(card).getAllByText(s.stage.description.soft)).toHaveLength(1);
    expect(
      screen.getByText('Stage changes are set by your care team. This app just keeps the record.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Progress' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Progress section' })).toBeInTheDocument();
    // The change route arrives with 003-C4; record the navigation target.
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));
    await userEvent.click(within(card).getByRole('button', { name: 'Change stage' }));
    await waitFor(() => expect(visited).toContain('/progress/stage/change'));
  });

  it('an open entry started today reads "Since Oct 24 · today"', async () => {
    await test.services.dietStages.setInitialStage('pureed', '2026-10-24');
    renderApp(test, '/progress/stage');
    expect(await screen.findByText('Since Oct 24 · today')).toBeInTheDocument();
  });
});
