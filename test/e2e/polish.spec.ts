import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, logMealViaForm, SHELL_ROUTES, STAGE_ROUTES } from './helpers';

// Spec 015: one header on every screen, one left edge, and equal option widths. Positions are measured in the browser.
test.use({ viewport: { width: 360, height: 740 } });

const WITH_TOOLS = [...SHELL_ROUTES, '/more/care-team', '/more/stages', '/more/symptoms', '/more/data', '/alerts'];
const FORMS = [
  '/log/meal/new',
  '/log/reaction/new',
  '/log/checkin/2026-10-24',
  '/more/profile',
  '/progress/stage/change',
];
const TABS = ['/today', '/journal', '/progress/stage', '/progress/foods', '/more'];

const themeButton = (page: Page) => page.getByRole('button', { name: /^Switch to (dark|light) mode$/ });
const avatar = (page: Page) => page.getByRole('button', { name: 'Profile and settings' });

async function open(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await expect(page.locator('main h1')).toBeVisible();
}

test('AC-1, AC-2: screens have the theme button and avatar; forms have Cancel or Back and a centered title', async ({
  page,
}) => {
  await completeOnboarding(page);
  for (const route of WITH_TOOLS) {
    await open(page, route);
    await expect(themeButton(page), route).toBeVisible();
    await expect(avatar(page), route).toBeVisible();
    await expect(page.locator('.c-header').getByRole('button', { name: 'Back' }), route).toHaveCount(
      TABS.includes(route) ? 0 : 1,
    );
  }
  for (const route of FORMS) {
    await open(page, route);
    await expect(themeButton(page), route).toHaveCount(0);
    await expect(avatar(page), route).toHaveCount(0);
    const lead = page.locator('.c-header').getByRole('button', { name: /^(Back|Cancel)$/ });
    await expect(lead, route).toBeVisible();
    const middle = await page.locator('main h1').evaluate((heading) => {
      const range = document.createRange();
      range.selectNodeContents(heading);
      const box = range.getBoundingClientRect();
      return box.left + box.width / 2;
    });
    expect(Math.abs(middle - 180), `${route}: title is centered`).toBeLessThanOrEqual(2);
  }
});

test('AC-1: the header stays on screen, and a field reached from the keyboard is not under it', async ({ page }) => {
  await completeOnboarding(page);
  await open(page, '/more/preferences');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect((await page.locator('.c-header').boundingBox())?.y).toBe(0);
  const units = page.getByRole('radio', { name: 'lb' });
  await units.focus();
  await expect
    .poll(async () => {
      const [field, header] = [await units.boundingBox(), await page.locator('.c-header').boundingBox()];
      return field !== null && header !== null && field.y >= header.y + header.height;
    })
    .toBe(true);
});

test('AC-3: the theme button switches the colours, and the choice survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await completeOnboarding(page);
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  await page.reload();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 245, 245)');
  await open(page, '/more/preferences');
  await expect(page.getByRole('radio', { name: 'Light' })).toBeChecked();
});

test('AC-4: the avatar menu closes with Escape and gives focus back', async ({ page }) => {
  await completeOnboarding(page);
  await avatar(page).click();
  const menu = page.getByRole('dialog', { name: 'Profile and settings' });
  await expect(menu.getByRole('link')).toHaveText(['Your profile', 'Preferences', 'Care team', 'Your data']);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(avatar(page)).toBeFocused();
  // A real tap: it fails if the bottom tabs cover the button.
  await avatar(page).click();
  await menu.getByRole('button', { name: 'Close' }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/\/today$/);
  await avatar(page).click();
  await menu.getByRole('link', { name: 'Your data' }).click();
  await expect(page.locator('main h1')).toHaveText('Your data');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('main h1')).toHaveText('Today');
});

test('the Fluids sheet sits at the bottom of the screen', async ({ page }) => {
  await completeOnboarding(page);
  await page.getByRole('button', { name: /Fluids/ }).click();
  // Polled, because the sheet slides in.
  await expect
    .poll(async () => {
      const box = await page.getByRole('dialog').boundingBox();
      return box && { left: box.x, bottom: Math.round(box.y + box.height) };
    })
    .toEqual({ left: 0, bottom: 740 });
});

test('screens opened from an entry have the right header too', async ({ page }) => {
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce']);
  await page.locator('a[href^="/log/meal/"]').first().click();
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeVisible();
  await expect(avatar(page)).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(avatar(page)).toHaveCount(0);
  await open(page, '/journal/2026-10-24');
  await expect(avatar(page)).toBeVisible();
  await open(page, '/progress/foods');
  await page.getByRole('link', { name: /Applesauce/ }).click();
  await expect(page.getByRole('link', { name: 'Foods', exact: true })).toBeVisible();
  await expect(avatar(page)).toBeVisible();
  await page.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  await expect(avatar(page)).toHaveCount(0);
});

test('AC-2: setup has a title without the avatar or theme button', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/welcome$/);
  await open(page, '/setup/surgery');
  await expect(page).toHaveURL(/\/setup\/surgery$/);
  await expect(themeButton(page)).toHaveCount(0);
  await expect(avatar(page)).toHaveCount(0);
});

test('200% text: the title and both header buttons stay inside the header', async ({ page }) => {
  await completeOnboarding(page);
  for (const route of ['/more/preferences', '/more/symptoms', '/more/about']) {
    await open(page, route);
    await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    const h1 = page.locator('main h1');
    expect(await h1.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), `${route}: title fits`).toBe(true);
    await expect(themeButton(page)).toBeInViewport({ ratio: 1 });
    await expect(avatar(page)).toBeInViewport({ ratio: 1 });
  }
});

test('system theme on a dark phone: the button offers light', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await completeOnboarding(page);
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 245, 245)');
});

/** Left edges of cards, fields, buttons with an edge, headings and option groups. */
const leftEdges = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const selector =
      'main :is(h2, h3, .c-card, .c-list, .c-field, .c-segments, .c-options, .c-scale-row, .c-stepper, .c-button-secondary, .c-button-primary)';
    for (const element of document.querySelectorAll(selector)) {
      const box = element.getBoundingClientRect();
      if (box.width <= 1 || element.closest('[role=dialog], .c-header, .c-stepper > *')) continue;
      const parent = element.parentElement;
      // The first thing in a row carries the edge; what stands beside it doesn't.
      const beside =
        parent &&
        [...parent.children].some((child) => {
          const other = child.getBoundingClientRect();
          return (
            child !== element &&
            other.width > 1 &&
            other.right <= box.left &&
            other.bottom > box.top &&
            other.top < box.bottom
          );
        });
      if (beside) continue;
      const card = parent?.closest('.c-card, .c-list, .c-note');
      const expected = card ? 32 : 16;
      if (Math.abs(box.left - expected) > 1) {
        found.push(
          `${element.className || element.tagName} "${(element.textContent ?? '').trim().slice(0, 30)}" at ${box.left}, not ${expected}`,
        );
      }
    }
    return found;
  });

/** Option groups whose options differ in width by more than 1 px. */
const unevenGroups = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main :is(.c-segments, .c-options, .c-scale-row)')]
      .map((group) => {
        const widths = [...group.querySelectorAll('.c-option')].map((option) => option.getBoundingClientRect().width);
        return Math.max(...widths) - Math.min(...widths) > 1
          ? `${group.getAttribute('aria-label')}: ${widths.join(', ')}`
          : '';
      })
      .filter(Boolean),
  );

test('AC-5, AC-6: one left edge for page content and one for card content, and equal option widths', async ({
  page,
}) => {
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce']);
  for (const route of [...WITH_TOOLS, ...FORMS, ...STAGE_ROUTES]) {
    await open(page, route);
    expect(await leftEdges(page), `${route}: left edges`).toEqual([]);
    expect(await unevenGroups(page), `${route}: option widths`).toEqual([]);
  }
  await open(page, '/log/meal/new');
  await page.getByLabel('Search or add a food').fill('zzz made-up food');
  await page.getByRole('button', { name: /as a new food/ }).click();
  await expect(page.getByRole('group', { name: 'Unit' })).toBeVisible();
  expect(await leftEdges(page), 'open food item: left edges').toEqual([]);
  expect(await unevenGroups(page), 'open food item: option widths').toEqual([]);
});
