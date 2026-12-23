import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 005 T41 (Safety, AC27): logging a red-flag symptom works fully offline; the light care notice is non-modal and
// the rest of the screen stays usable. The auto network guard (fixtures.ts) fails on any non-origin request.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

test('log Bleeding with the network off: non-modal care notice, no requests, controls usable (T41)', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-24T18:55:00.000Z'));
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  // Load the form once online so its lazy chunk is cached by the browser as well as precached.
  await page.goto('/log/reaction/new');
  await expect(page.locator('main h1')).toHaveText('Log symptom');

  await context.setOffline(true);
  await page.goto('/log/reaction/new');
  await page.getByRole('button', { name: 'Bleeding' }).click();
  await page.getByRole('radio', { name: '2, mild' }).click();
  await page.getByRole('button', { name: 'Not food-related' }).click();
  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.locator('main h1')).toHaveText('Today');
  const notice = page.locator('[data-slot="care-notice"]');
  await expect(notice).toHaveAttribute('role', 'status');
  await expect(notice).toContainText('Noted: bleeding. Consider mentioning it to your care team.');
  await expect(notice).toContainText('Saved to Notes & prompts.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.getByText('Symptom saved.')).toHaveCount(0);

  // Not blocking: other controls work while the notice is shown.
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('dialog', { name: 'Add' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notice).toBeVisible();

  await notice.getByRole('button', { name: 'Dismiss note' }).click();
  await expect(notice).toHaveCount(0);
  await context.setOffline(false);
});
