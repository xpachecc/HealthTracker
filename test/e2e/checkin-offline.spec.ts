import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 006 T35 (Safety): a check-in works fully offline, including the red-flag evaluation on Done and its light,
// non-modal notice on Today. The auto network guard (fixtures.ts) fails on any non-origin request.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

test('complete a check-in with the network off: values saved, fever notice on Today, no requests (T35)', async ({
  page,
  context,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-25T01:30:00.000Z'));
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  // Load the form once online so its lazy chunk is cached by the browser as well as precached.
  await page.goto('/log/checkin/2026-10-24');
  await expect(page.locator('main h1')).toHaveText('Check-in · Oct 24');

  await context.setOffline(true);
  await page.goto('/today');
  await page.getByRole('button', { name: 'Check in' }).click();
  await expect(page.locator('main h1')).toHaveText('Check-in · Oct 24');
  await page.getByRole('radiogroup', { name: 'Overall' }).getByRole('radio', { name: /^5,/ }).click();
  // The e2e locale (en-US) defaults the temperature unit to °F (settings.units.temperature).
  await expect(
    page.getByRole('radiogroup', { name: 'Temperature unit' }).getByRole('radio', { name: '°F' }),
  ).toBeChecked();
  await page.getByRole('textbox', { name: 'Temperature' }).fill('101.0');
  await page.getByRole('textbox', { name: 'Temperature' }).blur();
  await page.getByRole('button', { name: 'Done' }).click();

  await expect(page.locator('main h1')).toHaveText('Today');
  const notice = page.locator('[data-slot="care-notice"]');
  await expect(notice).toHaveAttribute('role', 'status');
  await expect(notice).toContainText('Noted: temperature 101.0 °F. Consider mentioning it to your care team.');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Checked in' })).toContainText('Overall 5');
  await context.setOffline(false);
});
