import { expect, test } from './fixtures';
import { completeOnboarding, SHELL_ROUTES } from './helpers';

const NAV_ITEMS = ['Today', 'Journal', 'Add', 'Progress', 'More'];
const CURRENT_TAB: Record<string, string> = {
  '/today': 'Today',
  '/journal': 'Journal',
  '/progress/stage': 'Progress',
  '/progress/foods': 'Progress',
  '/more': 'More',
  '/more/preferences': 'More',
  '/more/about': 'More',
};

test.describe('app shell', () => {
  test.beforeEach(async ({ page }) => {
    await completeOnboarding(page);
  });

  for (const route of SHELL_ROUTES) {
    test(`${route}: five labelled nav items ≥ 48 px, aria-current, focus on h1, static title (AC17, AC23)`, async ({ page }) => {
      await page.goto(route);
      const h1 = page.locator('main h1');
      await expect(h1).toBeFocused();
      await expect(page).toHaveTitle(/^HealthTracker — [A-Za-z &]+$/);

      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('listitem')).toHaveText(NAV_ITEMS);
      const navBox = await nav.boundingBox();
      expect(navBox?.height ?? 0).toBeGreaterThanOrEqual(64);

      for (const name of NAV_ITEMS) {
        const item = name === 'Add' ? nav.getByRole('button', { name }) : nav.getByRole('link', { name });
        const box = await item.boundingBox();
        expect(box?.width ?? 0, `${name} width`).toBeGreaterThanOrEqual(48);
        expect(box?.height ?? 0, `${name} height`).toBeGreaterThanOrEqual(48);
      }
      await expect(nav.locator('[aria-current="page"]')).toHaveText(CURRENT_TAB[route] ?? '');
    });
  }

  test('focus moves to the new h1 and the title changes when navigating with the nav (AC23)', async ({ page }) => {
    await page.goto('/today');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Journal' }).click();
    await expect(page).toHaveURL(/\/journal$/);
    await expect(page.locator('main h1')).toHaveText('Journal');
    await expect(page.locator('main h1')).toBeFocused();
    await expect(page).toHaveTitle('HealthTracker — Journal');
  });

  test('Add opens the Quick-add sheet without a URL change; Esc and Close return focus to Add (AC18)', async ({ page }) => {
    await page.goto('/today');
    const add = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Add' });
    await add.click();
    const sheet = page.getByRole('dialog', { name: 'Add' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Add' })).toBeFocused();
    await expect(page).toHaveURL(/\/today$/);

    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(add).toBeFocused();

    await add.click();
    await sheet.getByRole('button', { name: 'Close' }).click();
    await expect(sheet).toBeHidden();
    await expect(add).toBeFocused();
  });
});

test('the nav is hidden on /welcome (AC22)', async ({ page }) => {
  await page.goto('/today');
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page).toHaveTitle('HealthTracker — Welcome');
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
});
