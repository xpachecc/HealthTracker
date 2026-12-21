import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';
import {
  completeOnboarding,
  PRIVATE_URL_PATH,
  PROFILE_ROUTES,
  setFirstStage,
  SHELL_ROUTES,
  STAGE_ROUTES,
} from './helpers';

// G-AC3: URLs and titles carry only static segments, UUIDs and dates — never entered values (spec 002 routes added).
const ENTERED = [
  'Ileocecal resection',
  'Kiwi',
  'Synthetic Person',
  '555-0177',
  '2026-10-01',
  'Synthetic stage note',
  'soft',
  'pureed',
];
const TITLE = /^HealthTracker — [A-Za-z &]+$/;

async function expectPrivate(page: Page) {
  await expect(page.locator('main h1')).toBeVisible();
  await expect.poll(() => page.title()).toMatch(TITLE);
  const url = new URL(page.url());
  expect(url.pathname).toMatch(PRIVATE_URL_PATH);
  expect(url.search).toBe('');
  expect(url.hash).toBe('');
  const title = await page.title();
  expect(title).toMatch(TITLE);
  for (const value of ENTERED) {
    expect(decodeURIComponent(page.url())).not.toContain(value);
    expect(title).not.toContain(value);
  }
}

test('first-run flow with entered data keeps URLs and titles generic', async ({ page }) => {
  await page.goto('/welcome');
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Get started' }).click();

  await page.getByRole('radio', { name: 'Other' }).click();
  await page.getByLabel('Procedure name').fill('Ileocecal resection');
  await page.getByLabel('Surgery date').fill('2026-10-01');
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('Step 2 of 5')).toBeVisible();
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expect(page.getByText('Step 3 of 5')).toBeVisible();
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Skip for now' }).click();

  await expect(page.getByText('Step 4 of 5')).toBeVisible();
  await page.getByRole('button', { name: '+ Add — Allergies' }).click();
  await page.getByLabel('Add to Allergies').fill('Kiwi');
  await page.getByLabel('Add to Allergies').press('Enter');
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Next' }).click();

  await expect(page.getByText('Step 5 of 5')).toBeVisible();
  await page.getByLabel('Name').fill('Synthetic Person');
  await page.getByRole('radio', { name: 'Nurse' }).click();
  await page.getByLabel('Phone').fill('555-0177');
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Finish' }).click();

  await expect(page.getByRole('heading', { level: 1, name: "You're set up" })).toBeVisible();
  await expectPrivate(page);

  // Today card → profile (router state, not a query string), then the care team.
  await page.goto('/more/profile');
  await expectPrivate(page);
  await page.goto('/more/care-team');
  await expect(page.getByText('Synthetic Person')).toBeVisible();
  await expectPrivate(page);
  await page.goto('/more');
  await expectPrivate(page);
});

test('the Today surgery-date card opens /more/profile without putting anything in the URL', async ({ page }) => {
  await page.goto('/welcome');
  await page.getByRole('button', { name: 'Get started' }).click();
  for (let n = 1; n <= 5; n++) {
    await expect(page.getByText(`Step ${n} of 5`)).toBeVisible();
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await page.getByRole('button', { name: 'Go to Today' }).click();
  // Scope to the card: the bottom nav also has an "Add" button.
  const card = page.locator('[data-slot="today-cards"]');
  await expect(card.getByText('Add your surgery date to see day counts.')).toBeVisible();
  await card.getByRole('button', { name: 'Add' }).click();
  await expect(page).toHaveURL(/\/more\/profile$/);
  await expectPrivate(page);
  await expect(page.getByLabel('Surgery date')).toBeFocused();
});

for (const route of [...SHELL_ROUTES, ...PROFILE_ROUTES, ...STAGE_ROUTES]) {
  test(`${route} has a private URL and static title`, async ({ page }) => {
    await completeOnboarding(page);
    await page.goto(route);
    await expect(page.locator('main h1')).toBeVisible();
    await expectPrivate(page);
  });
}

test('stage change, note and entry edit keep URLs and titles generic (spec 003 routes)', async ({ page }) => {
  await completeOnboarding(page);
  await setFirstStage(page, '⑤ Soft foods', '2026-10-18');
  await expectPrivate(page);
  await page.getByRole('button', { name: 'Change stage' }).click();
  await expectPrivate(page);
  await page.getByRole('radio', { name: '④ Pureed' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Note (optional)').fill('Synthetic stage note');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await expectPrivate(page);
  await page.getByRole('region', { name: 'History' }).getByRole('link').first().click();
  await expect(page).toHaveURL(/\/progress\/stage\/entry\/[0-9a-f-]{36}$/);
  await expectPrivate(page);
  await page.goto('/more/stages');
  await expectPrivate(page);
});
