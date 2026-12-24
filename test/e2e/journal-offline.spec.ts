import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 016 AC-12 (Safety): reading a past day and adding to it work with the network off. Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

test('AC-12: add a meal to a past day with the network off, and find it in the list', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-10-24T17:40:00.000Z'));
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  await page.goto('/journal/2026-10-23');
  await page.getByRole('button', { name: 'Add to this day' }).click();
  await page.getByRole('dialog', { name: 'Add to Fri, Oct 23' }).getByRole('button', { name: 'Meal', exact: true }).click();
  await page.getByLabel('Search or add a food').fill('Water');
  await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: 'Water', exact: true }).click();
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(page).toHaveURL(/\/journal\/2026-10-23$/);
  await expect(page.getByRole('region', { name: 'Entries' }).getByRole('link')).toContainText('Water 8 fl oz');
  await page.goto('/journal');
  await expect(page.getByRole('region', { name: 'Days' }).getByRole('link', { name: /^Yesterday/ })).toContainText('1 meal');
  await context.setOffline(false);
});
