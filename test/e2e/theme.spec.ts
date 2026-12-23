import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding } from './helpers';

// Spec 013 FR-3: Light, Dark and System show the right colours, and the choice survives a reload.
const LIGHT = 'rgb(245, 245, 245)';
const DARK = 'rgb(10, 10, 10)';

const expectBackground = (page: Page, colour: string) =>
  expect(page.locator('body')).toHaveCSS('background-color', colour);

async function choose(page: Page, name: 'System' | 'Light' | 'Dark'): Promise<void> {
  const option = page.getByRole('radio', { name });
  await option.click();
  await expect(option).toBeChecked();
}

test('System follows the device; Light and Dark override it, also after a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await completeOnboarding(page);
  await page.goto('/more/preferences');
  await expectBackground(page, DARK);
  await page.emulateMedia({ colorScheme: 'light' });
  await expectBackground(page, LIGHT);

  await choose(page, 'Dark');
  await expectBackground(page, DARK);
  await page.reload();
  await expectBackground(page, DARK);

  await page.emulateMedia({ colorScheme: 'dark' });
  await choose(page, 'Light');
  await expectBackground(page, LIGHT);
  await page.reload();
  await expectBackground(page, LIGHT);

  await choose(page, 'System');
  await expectBackground(page, DARK);
});

// The style reset once removed this and no other test noticed: a link in a sentence must not look like plain text.
test('links inside text are underlined', async ({ page }) => {
  await completeOnboarding(page);
  await page.goto('/log/reaction/new');
  await page.getByRole('button', { name: 'Bleeding' }).click();
  await page.getByRole('radio', { name: '2, mild' }).click();
  await page.getByRole('button', { name: 'Not food-related' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('link', { name: 'Details' }).first()).toHaveCSS('text-decoration-line', 'underline');
});

// The build once cancelled this by reordering the rule, and no other test noticed.
test('digits have equal widths, so numbers line up', async ({ page }) => {
  await completeOnboarding(page);
  await expect(page.locator('body')).toHaveCSS('font-variant-numeric', 'tabular-nums');
});
