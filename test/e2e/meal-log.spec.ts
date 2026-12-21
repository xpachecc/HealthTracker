import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { completeOnboarding, installTapCounter, logMealViaForm, resetTaps, tapCount } from './helpers';

// Spec 004 E2E (T3, T4, T5, T35; AC2–AC4, AC28, AC44; UX F3). Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

const LUNCH_NOW = new Date('2026-10-24T17:40:00.000Z'); // Sat Oct 24, 12:40 PM in Chicago

async function setUp(page: Page, at: Date = LUNCH_NOW) {
  await page.clock.setFixedTime(at);
  await installTapCounter(page);
  await completeOnboarding(page);
}

const timeline = (page: Page) => page.getByRole('region', { name: 'Today' });

test('T3: Add → Meal → recent chip → Save is 4 taps and uses the last-used values (AC2, AC28)', async ({ page }) => {
  await setUp(page);
  // First meal: Water, changed to ¾ eaten (becomes the last-used values).
  await page.goto('/log/meal/new');
  await page.getByLabel('Search or add a food').fill('Water');
  await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: 'Water', exact: true }).click();
  await page.getByRole('button', { name: /^Details for Water/ }).click();
  await page.getByRole('group', { name: 'How much did you eat?' }).getByRole('button', { name: '¾' }).click();
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(timeline(page).getByRole('link')).toHaveCount(1);

  await resetTaps(page);
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('dialog', { name: 'Add' }).getByRole('button', { name: 'Meal' }).click();
  await page.getByRole('region', { name: 'Recent' }).getByRole('button', { name: 'Water', exact: true }).click();
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(timeline(page).getByRole('link')).toHaveCount(2);
  expect(await tapCount(page)).toBe(4);

  await timeline(page).getByRole('link').first().click();
  await expect(page.getByText('As is · 8 fl oz · ¾ eaten')).toBeVisible();
});

test("T4: Quick-add Repeat yesterday's lunch → Save is 3 taps (AC3)", async ({ page }) => {
  await setUp(page, new Date('2026-10-23T17:30:00.000Z')); // Fri lunch
  await logMealViaForm(page, ['White rice', 'Chicken broth, clear']);
  await page.clock.setFixedTime(LUNCH_NOW);
  await page.goto('/today');
  await expect(timeline(page).getByText("Nothing logged yet today. Tap + when you're ready.")).toBeVisible();

  await resetTaps(page);
  await page.getByRole('button', { name: 'Add' }).click();
  await page.getByRole('dialog', { name: 'Add' }).getByRole('button', { name: "Repeat yesterday's lunch" }).click();
  await expect(page.getByText("Copied from yesterday's lunch. Adjust if needed.")).toBeVisible();
  await page.getByRole('button', { name: 'Save meal (2 items)' }).click();
  await expect(timeline(page).getByRole('link')).toHaveCount(1);
  expect(await tapCount(page)).toBe(3);
  await expect(timeline(page).getByRole('link')).toContainText('12:40 PM · Lunch');
  await expect(timeline(page).getByRole('link')).toContainText('White rice ½ cup · Chicken broth, clear 1 cup');
});

test('T5: ⋯ → Log again → Save is 3 taps (AC4)', async ({ page }) => {
  await setUp(page, new Date('2026-10-24T13:30:00.000Z')); // 8:30 AM breakfast
  await logMealViaForm(page, ['Applesauce']);
  await page.clock.setFixedTime(LUNCH_NOW);
  await page.goto('/today');

  await resetTaps(page);
  await page.getByRole('button', { name: 'Actions for breakfast' }).click();
  await page.getByRole('dialog', { name: 'Breakfast' }).getByRole('button', { name: 'Log again' }).click();
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(timeline(page).getByRole('link')).toHaveCount(2);
  expect(await tapCount(page)).toBe(3);
  await expect(timeline(page).getByRole('link').first()).toContainText('12:40 PM · Breakfast');
});

test('T35: a half-entered meal survives a reload ("Continue your meal from 12:40 PM?") (AC44)', async ({ page }) => {
  await setUp(page);
  await page.goto('/log/meal/new');
  await page.getByLabel('Search or add a food').fill('Banana');
  await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: 'Banana', exact: true }).click();
  await page.getByLabel('Notes (optional)').fill('half, slowly');
  // The draft autosaves 500 ms after the last change.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByText('Continue your meal from 12:40 PM?')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('button', { name: /^Details for Banana/ })).toBeVisible();
  await expect(page.getByLabel('Notes (optional)')).toHaveValue('half, slowly');
  await page.getByRole('button', { name: 'Save meal (1 item)' }).click();
  await expect(timeline(page).getByRole('link')).toHaveCount(1);
});
