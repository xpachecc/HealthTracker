import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../../test/utils/createTestServices';
import { renderApp } from '../../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  test = await createTestServices(); // 2026-10-24, America/Chicago
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

const rowTexts = (list: HTMLElement) =>
  within(list)
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('/progress/stage history (AC15, AC16)', () => {
  it('lists periods newest first with range, duration and quoted note; Soft → Pureed → Soft = 3 rows', async () => {
    const s = test.services.dietStages;
    await s.setInitialStage('clear_liquid', '2026-10-07');
    await s.changeStage('soft', '2026-10-12');
    await s.changeStage('pureed', '2026-10-14');
    await s.changeStage('soft', '2026-10-18', 'Dr. Rivera at follow-up');
    const { router } = renderApp(test, '/progress/stage');
    const history = await screen.findByRole('region', { name: 'History' });
    const list = within(history).getByRole('list');
    expect(rowTexts(list)).toEqual([
      '⑤ Soft foodsOct 18 – now6 d"Dr. Rivera at follow-up"',
      '④ PureedOct 14 – Oct 184 d',
      '⑤ Soft foodsOct 12 – Oct 142 d',
      '② Clear liquidOct 7 – Oct 125 d',
    ]);
    const soft = (await test.repos.dietStages.listLive()).at(-1);
    // The entry edit route arrives with 003-C5; record the navigation target.
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));
    await userEvent.click(within(list).getAllByRole('link')[0] as HTMLElement);
    await waitFor(() => expect(visited).toContain(`/progress/stage/entry/${soft?.id}`));
  });

  it('a same-day period shows "0 d"; the open entry started today shows "today"', async () => {
    const s = test.services.dietStages;
    await s.setInitialStage('soft', '2026-10-24');
    test.clock.advance(60_000);
    await s.changeStage('pureed', '2026-10-24');
    renderApp(test, '/progress/stage');
    const history = await screen.findByRole('region', { name: 'History' });
    expect(rowTexts(within(history).getByRole('list'))).toEqual([
      '④ PureedOct 24 – nowtoday',
      '⑤ Soft foodsOct 24 – Oct 240 d',
    ]);
  });
});
