import { expect, expectNoSeriousA11yViolations, test } from './fixtures';
import { completeOnboarding, logMealViaForm } from './helpers';

// Spec 012 E2E (AC1, AC3, AC4): log a meal, log a symptom linked to it, see "symptoms after 1" on /progress/foods.
// Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

const LUNCH = new Date('2026-10-24T17:40:00.000Z'); // Sat Oct 24, 12:40 PM in Chicago
const LATER = new Date('2026-10-24T18:55:00.000Z'); // 1:55 PM

test('meal → linked symptom → foods list shows "Eaten 1 · symptoms after 1" and the caveat', async ({ page }) => {
  await page.clock.setFixedTime(LUNCH);
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce']);

  await page.goto('/progress/foods');
  const row = page.getByRole('link', { name: /Applesauce/ });
  await expect(row).toContainText('Eaten 1 · symptoms after 0 · too few to see a pattern');
  await expect(page.getByText(/These are observations from your own entries/)).toHaveCount(0);

  await page.clock.setFixedTime(LATER);
  await page.goto('/today');
  await page.getByRole('button', { name: 'Actions for lunch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Log symptom after this' }).click();
  await page.getByRole('button', { name: 'Bloating' }).click();
  await page.getByRole('radio', { name: '4, moderate' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Symptom saved.')).toBeVisible();

  await page.goto('/progress/foods');
  await expect(row).toContainText('Eaten 1 · symptoms after 1 · too few to see a pattern');
  await expect(page.getByText(/These are observations from your own entries/)).toBeVisible();
  await page.getByLabel('Sort').selectOption({ label: 'Most symptoms after' });
  await expect(page.getByRole('list', { name: 'Foods' }).getByRole('link').first()).toContainText('Applesauce');
  await expectNoSeriousA11yViolations(page);
});
