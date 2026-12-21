import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

// Spec 002 E2E (AC20–AC23). Synthetic data only.
test.use({ timezoneId: 'America/Chicago' });

declare global {
  interface Window {
    __taps?: number;
    __persistCalls?: number;
  }
}

/** Counts trusted taps on the page and spies on navigator.storage.persist (per page load). */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    window.__taps = 0;
    document.addEventListener('click', (event) => {
      if (event.isTrusted) window.__taps = (window.__taps ?? 0) + 1;
    }, true);
    window.__persistCalls = 0;
    const storage = navigator.storage as StorageManager | undefined;
    if (storage) {
      Object.defineProperty(storage, 'persist', {
        configurable: true,
        value: async () => {
          window.__persistCalls = (window.__persistCalls ?? 0) + 1;
          return true;
        },
      });
    }
  });
}

const step = (page: Page, n: number) => expect(page.getByText(`Step ${n} of 5`)).toBeVisible();

test('skip-all path: welcome → today in 7 taps; storage.persist requested once (AC21, AC22)', async ({ page }) => {
  await instrument(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);

  await page.getByRole('button', { name: 'Get started' }).click();
  for (let n = 1; n <= 5; n++) {
    await step(page, n);
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: "You're set up" })).toBeVisible();
  await page.getByRole('button', { name: 'Go to Today' }).click();

  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  expect(await page.evaluate(() => window.__taps)).toBe(7);
  expect(await page.evaluate(() => window.__persistCalls)).toBe(1);
  // Skipped essentials surface as one gentle card (AC37).
  await expect(page.getByText('Add your surgery date to see day counts.')).toBeVisible();
});

test('typical path with dates → Today shows the day counters (AC21, AC24, AC25)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-24T15:00:00.000Z')); // 10:00 in Chicago
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Get started' }).click();

  await page.getByRole('radio', { name: 'LAR' }).click();
  await expect(page.getByText('Low anterior resection')).toBeVisible();
  await page.getByLabel('Surgery date').fill('2026-10-12');
  await page.getByLabel('Hospital discharge date').fill('2026-10-17');
  await page.getByRole('button', { name: 'Next' }).click();

  await step(page, 2);
  await page.getByRole('radio', { name: 'No' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  await step(page, 3);
  await page.getByRole('button', { name: 'Skip for now' }).click();

  await step(page, 4);
  await page.getByRole('button', { name: '+ Add — Intolerances' }).click();
  await page.getByRole('group', { name: 'Suggestions for Intolerances' }).getByRole('button', { name: 'Lactose' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  await step(page, 5);
  await page.getByLabel('Name').fill('Dr. A. Rivera');
  await page.getByRole('radio', { name: 'Surgeon' }).click();
  await page.getByLabel('Phone').fill('555-0100');
  await page.getByRole('button', { name: 'Finish' }).click();

  await expect(page.getByText('Day 12 since surgery · Day 7 at home')).toBeVisible();
  await page.getByRole('button', { name: 'Go to Today' }).click();
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByText('Day 12 since surgery · Day 7 at home')).toBeVisible();
  // Nothing missing → no setup card.
  await expect(page.getByRole('button', { name: 'Dismiss' })).toHaveCount(0);
});

test('reload after step 2 resumes at step 3 with earlier answers kept (AC20)', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('radio', { name: 'Colectomy' }).click();
  await page.getByLabel('Surgery date').fill('2026-10-01');
  await page.getByRole('button', { name: 'Next' }).click();
  await step(page, 2);
  await page.getByRole('radio', { name: 'Colostomy' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await step(page, 3);

  await page.goto('/');
  await expect(page).toHaveURL(/\/setup\/stage$/);
  await step(page, 3);

  await page.getByRole('button', { name: /Back/ }).click();
  await expect(page).toHaveURL(/\/setup\/ostomy$/);
  await expect(page.getByRole('group', { name: 'Do you have an ostomy?' }).getByRole('radio', { name: 'Colostomy' })).toBeChecked();
  await page.getByRole('button', { name: /Back/ }).click();
  await expect(page.getByRole('radio', { name: 'Colectomy' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Surgery date')).toHaveValue('2026-10-01');
});

test('unsaved in-step input survives a reload via the step draft (AC20)', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Get started' }).click();
  await page.getByRole('radio', { name: 'Whipple' }).click();
  await page.getByLabel('Surgery date').fill('2026-10-05');
  await page.waitForTimeout(800); // > 500 ms draft debounce
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Whipple' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByLabel('Surgery date')).toHaveValue('2026-10-05');
});

test('after completion /welcome and /setup/* redirect to /today (AC23)', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Get started' }).click();
  for (let n = 1; n <= 5; n++) {
    await step(page, n);
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: "You're set up" })).toBeVisible();
  for (const path of ['/welcome', '/setup/surgery', '/setup/care-team']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/today$/);
  }
});
