import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, logMealViaForm } from './helpers';

// Spec 013 AC-5: the focus ring can be seen, and nothing covers or cuts off the control that has it.

/** True when no scrolling or clipping parent cuts off the ring of the focused control. */
const ringIsWhole = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return false;
    const style = getComputedStyle(element);
    const reach = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
    if (style.outlineStyle === 'none') return false;
    const box = element.getBoundingClientRect();
    for (let parent = element.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflowX === 'visible') continue;
      const edge = parent.getBoundingClientRect();
      if (box.left - reach < edge.left - 1 || box.right + reach > edge.right + 1) return false;
      if (box.top - reach < edge.top - 1 || box.bottom + reach > edge.bottom + 1) return false;
    }
    return true;
  });

test('the focus ring is not cut off in food search results', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/log/meal/new');
  const search = page.getByLabel('Search or add a food');
  await search.fill('zzz made-up food');
  await expect(page.getByRole('button', { name: /as a new food/ })).toBeVisible();
  // From the keyboard, so the browser shows the ring.
  await search.press('Tab');
  await page.getByRole('button', { name: /as a new food/ }).focus();
  expect(await ringIsWhole(page)).toBe(true);
});

test('the focus ring is not cut off in the More list', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/more');
  await page.keyboard.press('Tab');
  const rows = page.getByRole('navigation', { name: 'More' }).getByRole('link');
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all()) {
    await row.focus();
    expect(await ringIsWhole(page)).toBe(true);
  }
});

test('the focus ring is not cut off on the cards of Today', async ({ page }) => {
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce']);
  await page.keyboard.press('Tab');
  const controls = page.locator('main .c-list :is(a, button)');
  // The entry list loads after the title.
  await expect.poll(() => controls.count()).toBeGreaterThanOrEqual(5);
  for (const control of await controls.all()) {
    await control.focus();
    expect(await ringIsWhole(page), (await control.textContent()) ?? '').toBe(true);
  }
});

test('the focus ring stands out on the inverted Undo message', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await completeOnboarding(page);
  await page.goto('/log/reaction/new');
  await page.getByRole('button', { name: 'Nausea' }).click();
  await page.getByRole('radio', { name: '2, mild' }).click();
  await page.getByRole('button', { name: 'Not food-related' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
  const undo = page.getByRole('button', { name: 'Undo' });
  await page.keyboard.press('Tab');
  await undo.focus();
  await expect(undo).toHaveCSS('outline-color', 'rgb(10, 10, 10)');
  await expect(undo).toHaveCSS('outline-style', 'solid');
});

for (const size of [100, 200]) {
  test(`a refused Save shows the field to fix above the Save bar at ${size}% text`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await completeOnboarding(page);
    await page.goto('/log/meal/new');
    await page.evaluate((percent) => {
      document.documentElement.style.fontSize = `${percent}%`;
    }, size);
    await page.getByLabel('Search or add a food').fill('zzz made-up food');
    await page.getByRole('button', { name: /as a new food/ }).click();
    const save = page.getByRole('button', { name: /^Save meal/ });
    const chip = page.locator('[data-slot="meal-item"]').getByRole('button', { name: 'As is', exact: true });
    await expect(chip).toBeVisible();
    // "Other" needs a description, so Save is refused.
    await page.getByRole('button', { name: 'Other', exact: true }).click();
    // Put the chip behind the bar, where a user can leave it by scrolling.
    await chip.evaluate((element) => {
      window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight + 4);
    });
    const isAboveBar = async () => {
      const [field, bar] = [await chip.boundingBox(), await page.locator('.c-save-bar').boundingBox()];
      return field !== null && bar !== null && field.y + field.height <= bar.y;
    };
    expect(await isAboveBar()).toBe(false);
    await save.click();
    await expect(chip).toBeFocused();
    await expect.poll(isAboveBar).toBe(true);
  });
}

test('Log again opens at the top, although focus starts on Save', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 640 });
  await completeOnboarding(page);
  await logMealViaForm(page, ['Applesauce', 'Apple juice, pulp-free']);
  await page.getByRole('button', { name: /^Actions for/ }).click();
  await page.getByRole('button', { name: 'Log again' }).click();
  await expect(page.getByRole('button', { name: /^Save meal/ })).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(true);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
