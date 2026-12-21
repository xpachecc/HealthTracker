import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createTestServices, type TestServices } from '../../test/utils/createTestServices';
import { FixedClock } from '../../test/utils/FixedClock';
import { renderApp } from '../../test/utils/renderApp';

let test: TestServices;

beforeEach(async () => {
  // 23:59 on Saturday 2026-10-24 in America/Chicago.
  test = await createTestServices({ clock: new FixedClock('2026-10-25T04:59:00.000Z', 'America/Chicago') });
  await test.services.profile.saveSetupStep('surgery', { surgeryDate: '2026-10-12' });
  await test.services.profile.addCareMember({ name: 'Ann', role: 'gp', phone: '555-0100' });
  await test.services.profile.completeOnboarding();
});

afterEach(async () => {
  cleanup();
  await test.modules.refresh();
  await test.dispose();
});

it('the header date follows day.rolledOver together with the day counters (review 002 #3)', async () => {
  renderApp(test, '/today');
  expect(await screen.findByText('Saturday, October 24')).toBeInTheDocument();
  await screen.findByText('Day 12 since surgery');

  test.clock.advance(2 * 60_000);
  act(() => test.events.emit({ type: 'day.rolledOver', localDate: '2026-10-25' }));

  await waitFor(() => expect(screen.getByText('Sunday, October 25')).toBeInTheDocument());
  expect(screen.getByText('Day 13 since surgery')).toBeInTheDocument();
});
