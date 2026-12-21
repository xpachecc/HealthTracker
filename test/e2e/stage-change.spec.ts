import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import { completeOnboarding, setFirstStage } from './helpers';

// Spec 003 E2E (AC9, AC11, AC12, AC21; UX F2). Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-10-24T15:00:00.000Z')); // Sat Oct 24, 10:00 in Chicago
  await page.addInitScript(() => {
    window.__taps = 0;
    document.addEventListener(
      'click',
      (event) => {
        if (event.isTrusted) window.__taps = (window.__taps ?? 0) + 1;
      },
      true,
    );
  });
  await completeOnboarding(page);
  await setFirstStage(page, '⑤ Soft foods', '2026-10-18');
}

const history = (page: Page) => page.getByRole('region', { name: 'History' });

test('from Today: badge → Change stage → row → Save is 4 taps; snackbar Undo reverts the badge (AC9, AC11)', async ({
  page,
}) => {
  await setUp(page);
  await page.goto('/today');
  const badge = page.getByRole('link', { name: '⑤ Soft foods' });
  await expect(badge).toBeVisible();
  await page.evaluate(() => (window.__taps = 0));

  await badge.click();
  await page.getByRole('button', { name: 'Change stage' }).click();
  await page.getByRole('radio', { name: '④ Pureed' }).click();
  await page.getByRole('dialog', { name: 'Move to ④ Pureed?' }).getByRole('button', { name: 'Save' }).click();

  const snackbar = page.getByRole('status').filter({ hasText: 'Diet stage set to Pureed from today.' });
  await expect(snackbar).toBeVisible();
  expect(await page.evaluate(() => window.__taps)).toBe(4);
  await expect(page.getByRole('region', { name: 'Current stage' }).getByText('④ Pureed')).toBeVisible();

  await snackbar.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('region', { name: 'Current stage' }).getByText('⑤ Soft foods')).toBeVisible();
  await page.getByRole('link', { name: 'Today' }).click();
  await expect(page.getByRole('link', { name: '⑤ Soft foods' })).toBeVisible();
});

test('backdating to a past date updates the history and the snackbar (AC12)', async ({ page }) => {
  await setUp(page);
  await page.goto('/progress/stage/change');
  await page.getByRole('radio', { name: '④ Pureed' }).click();
  const sheet = page.getByRole('dialog', { name: 'Move to ④ Pureed?' });
  await sheet.getByLabel('Starting').fill('2026-10-20');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Diet stage set to Pureed from Oct 20.' })).toBeVisible();
  const rows = history(page).getByRole('link');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('④ PureedOct 20 – now4 d');
  await expect(rows.nth(1)).toContainText('⑤ Soft foodsOct 18 – Oct 202 d');
});

test('edit a start date, then delete an entry with Undo (AC19, AC21)', async ({ page }) => {
  await setUp(page);
  await page.goto('/progress/stage/change');
  await page.getByRole('radio', { name: '④ Pureed' }).click();
  const sheet = page.getByRole('dialog', { name: 'Move to ④ Pureed?' });
  await sheet.getByLabel('Starting').fill('2026-10-20');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(history(page).getByRole('link')).toHaveCount(2);

  // Edit the Soft period's start date.
  await history(page).getByRole('link').nth(1).click();
  await expect(page).toHaveURL(/\/progress\/stage\/entry\/[0-9a-f-]{36}$/);
  await page.getByLabel('Start date').fill('2026-10-17');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(history(page).getByRole('link').nth(1)).toContainText('Oct 17 – Oct 20');

  // Delete the open Pureed entry; Soft becomes current; Undo restores it.
  await history(page).getByRole('link').nth(0).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  const snackbar = page.getByRole('status').filter({ hasText: 'Stage entry deleted.' });
  await expect(snackbar).toBeVisible();
  await expect(history(page).getByRole('link')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Current stage' }).getByText('⑤ Soft foods')).toBeVisible();
  await snackbar.getByRole('button', { name: 'Undo' }).click();
  await expect(history(page).getByRole('link')).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Current stage' }).getByText('④ Pureed')).toBeVisible();
});
