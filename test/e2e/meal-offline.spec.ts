import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 004 T39 (Safety): logging a meal works fully offline; the auto network guard fails on any non-origin request.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

test('log a meal with the network off (T39)', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-10-24T17:40:00.000Z'));
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  // Load the meal form once online so its lazy chunk is cached by the browser as well as precached.
  await page.goto('/log/meal/new');
  await expect(page.locator('main h1')).toHaveText('Log meal');

  await context.setOffline(true);
  await page.goto('/log/meal/new');
  await page.getByLabel('Search or add a food').fill('Water');
  await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: 'Water', exact: true }).click();
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(page.getByRole('region', { name: 'Today' }).getByRole('link')).toContainText('Water 8 fl oz');
  await context.setOffline(false);
});
