import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { completeOnboarding, installTapCounter, logMealViaForm, resetTaps, tapCount } from './helpers';

// Spec 005 E2E T8 (AC8) and T10 (AC10): symptom logging tap counts at the project viewports. Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

const LUNCH = new Date('2026-10-24T17:40:00.000Z'); // Sat Oct 24, 12:40 PM in Chicago
const LATER = new Date('2026-10-24T18:55:00.000Z'); // 1:55 PM

async function lunchLogged(page: Page) {
  await page.clock.setFixedTime(LUNCH);
  await installTapCounter(page);
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce']);
  await page.clock.setFixedTime(LATER);
  await page.goto('/today');
  await expect(page.locator('main h1')).toHaveText('Today');
}

test('T8: meal ⋯ → Log symptom after this → symptom → severity → Save is 5 taps, meal pre-selected (AC8)', async ({
  page,
}) => {
  await lunchLogged(page);
  await resetTaps(page);
  await page.getByRole('button', { name: 'Actions for lunch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Log symptom after this' }).click();
  await expect(page.locator('main h1')).toHaveText('Log symptom');
  await expect(page.getByRole('checkbox', { name: /Lunch · 12:40 PM · 1 h 15 min ago/ })).toBeChecked();
  await page.getByRole('button', { name: 'Bloating' }).click();
  await page.getByRole('radio', { name: '4, moderate' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Symptom saved.')).toBeVisible();
  expect(await tapCount(page)).toBe(5);
  await expect(page.getByRole('region', { name: 'Symptoms today' })).toContainText('Bloating · 4/10 · after Lunch');
});

test('T10: Add → Symptom → meal → chip → severity → Save is 6 taps with "Symptom saved." (AC10)', async ({ page }) => {
  await lunchLogged(page);
  await resetTaps(page);
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('dialog', { name: 'Add' }).getByRole('button', { name: 'Symptom' }).click();
  await expect(page.locator('main h1')).toHaveText('Log symptom');
  await expect(page.getByRole('checkbox', { name: /Lunch/ })).not.toBeChecked();
  await page.getByRole('checkbox', { name: /Lunch/ }).click();
  await page.getByRole('button', { name: 'Cramping' }).click();
  await page.getByRole('radio', { name: '5, moderate' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Symptom saved.')).toBeVisible();
  expect(await tapCount(page)).toBe(6);
  await expect(page.getByRole('region', { name: 'Symptoms today' })).toContainText('Cramping · 5/10 · after Lunch');
});

test('Save stays disabled until a meal or "Not food-related" is chosen; no "Not sure" (AC7, D18)', async ({ page }) => {
  await lunchLogged(page);
  await page.goto('/log/reaction/new');
  await page.getByRole('button', { name: 'Bloating' }).click();
  await page.getByRole('radio', { name: '3, mild' }).click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  await expect(page.getByText("Choose a meal or 'Not food-related'")).toBeVisible();
  await expect(page.getByText(/not sure/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Not food-related' }).click();
  await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled();
});
