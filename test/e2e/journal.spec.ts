import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, installTapCounter, logMealViaForm, resetTaps, tapCount } from './helpers';

// Spec 016 in a real browser: adding to a past day with the green + (AC-7, AC-14), the tap count (AC-15), Delete and
// Undo (AC-6), and reading on from "Show earlier days" (AC-3). Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

const NOW = new Date('2026-10-24T17:40:00.000Z'); // Sat Oct 24, 12:40 PM in Chicago

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await installTapCounter(page);
  await completeOnboarding(page);
});

const h1 = (page: Page) => page.locator('main h1');
const plus = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Add', exact: true });
const rows = (page: Page) => page.getByRole('region', { name: 'Entries' }).locator('[data-slot="entry-title"]');
async function chooseFood(page: Page, food: string) {
  await page.getByLabel('Search or add a food').fill(food);
  await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: food, exact: true }).click();
}

test('AC-14, AC-15: + on Yesterday adds a meal to it, in at most 3 more taps than today', async ({ page }) => {
  await logMealViaForm(page, ['Applesauce']);
  await page.goto('/today');
  await resetTaps(page);
  await plus(page).click();
  await expect(page.getByRole('dialog', { name: 'Add', exact: true })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Meal', exact: true }).click();
  await expect(page.getByText('Now · 12:40 PM')).toBeVisible();
  const today = await tapCount(page);

  await openYesterday(page);
  await plus(page).click();
  await page.getByRole('dialog', { name: 'Add to Fri, Oct 23' }).getByRole('button', { name: 'Meal', exact: true }).click();
  await expect(page.getByText('Yesterday 12:40 PM')).toBeVisible();
  expect((await tapCount(page)) - today).toBeLessThanOrEqual(3);

  await chooseFood(page, 'Applesauce');
  await page.getByRole('button', { name: /^Save meal/ }).click();
  await expect(page).toHaveURL(/\/journal\/2026-10-23$/);
  await expect(rows(page)).toHaveText(['12:40 PM · Lunch']);
  // Survives a restart, on that day only.
  await page.goto('/journal');
  await expect(page.getByRole('region', { name: 'Days' }).getByRole('link')).toHaveText([/^Today.*1 meal/, /^Yesterday.*1 meal/]);
});

/** From the Journal tab, by the longer way: nothing is logged on that day yet, so it isn't in the list. */
async function openYesterday(page: Page) {
  await page.goto('/today');
  await resetTaps(page);
  await page.getByRole('link', { name: 'Journal' }).click();
  await page.getByRole('region', { name: 'Days' }).getByRole('link', { name: /^Today/ }).click();
  await page.getByRole('link', { name: 'Previous day, Yesterday' }).click();
  await expect(h1(page)).toHaveText('Yesterday');
}

test('AC-7: a symptom and a check-in go on the past day and come back to it, after a reload of the form too', async ({
  page,
}) => {
  await page.goto('/journal/2026-10-21');
  await page.getByRole('button', { name: 'Add to this day' }).click();
  await page.getByRole('dialog', { name: 'Add to Wed, Oct 21' }).getByRole('button', { name: 'Symptom' }).click();
  await expect(h1(page)).toHaveText('Log symptom');
  await page.reload();
  await expect(page.getByText('Oct 21, 12:40 PM')).toBeVisible();
  await page.getByRole('button', { name: 'Gas' }).click();
  await page.getByRole('radio', { name: /^3/ }).click();
  await page.getByRole('button', { name: 'Not food-related' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(/\/journal\/2026-10-21$/);
  await expect(page.getByText('Symptom saved.')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Add to this day' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Check-in' }).click();
  await expect(h1(page)).toHaveText('Check-in · Oct 21');
  await page.getByRole('radiogroup', { name: 'Overall' }).getByRole('radio', { name: /^6,/ }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page).toHaveURL(/\/journal\/2026-10-21$/);
  await expect(page.getByRole('group', { name: 'Checked in' })).toContainText('Overall 6');
});

test('AC-6: Delete and Undo on a past day, and Back from a meal returns to it', async ({ page }) => {
  await page.goto('/journal/2026-10-22');
  await plus(page).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Drink' }).click();
  await chooseFood(page, 'Apple juice, pulp-free');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(rows(page)).toHaveText(['12:40 PM · Drink']);
  await page.getByRole('button', { name: 'Actions for drink' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(rows(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(rows(page)).toHaveCount(1);
  await page.locator('a[href^="/log/meal/"]').click();
  await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(h1(page)).toHaveText('Thu, Oct 22');
});

test('AC-3: "Show earlier days" adds days below without moving the page', async ({ page }) => {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('healthtracker');
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('dailyHealth', 'readwrite');
          for (let i = 1; i <= 45; i++) {
            const localDate = new Date(Date.UTC(2026, 9, 24 - i)).toISOString().slice(0, 10);
            const at = `${localDate}T17:00:00.000Z`;
            const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
            tx.objectStore('dailyHealth').put({ id, localDate, tz: 'UTC', createdAt: at, updatedAt: at, schemaVersion: 1, mood: 6 });
          }
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.goto('/journal');
  const days = page.getByRole('region', { name: 'Days' }).getByRole('link');
  await expect(days).toHaveCount(30);
  const more = page.getByRole('button', { name: 'Show earlier days' });
  await more.scrollIntoViewIfNeeded();
  const before = await days.nth(29).evaluate((row) => row.getBoundingClientRect().top);
  await more.click();
  await expect(days).toHaveCount(46);
  expect(Math.abs((await days.nth(29).evaluate((row) => row.getBoundingClientRect().top)) - before)).toBeLessThan(2);
});
