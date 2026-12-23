import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, PROFILE_ROUTES, SETUP_ROUTES, SHELL_ROUTES, STAGE_ROUTES } from './helpers';

// Spec 013: on the narrowest supported phone (360 px), at normal and 200% text size, nothing scrolls sideways, no text is
// cut off, and every control is at least 48 × 48 px.
test.use({ viewport: { width: 360, height: 740 } });

const TEXT_SIZES = [100, 200] as const;

/** Changes the root text size, as the browser's own setting would. */
const setTextSize = (page: Page, percent: number) =>
  page.evaluate((size) => {
    document.documentElement.style.fontSize = `${size}%`;
  }, percent);

async function expectGoodLayout(page: Page): Promise<void> {
  const problems = await page.evaluate(() => {
    const MIN = 48;
    const SLACK = 1; // sub-pixel rounding
    const found: string[] = [];
    const name = (element: Element) =>
      `${element.tagName.toLowerCase()} "${(element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 40)}"`;
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + SLACK) {
      found.push(`page scrolls sideways: ${root.scrollWidth} px in ${root.clientWidth} px`);
    }

    const isShown = (element: Element) => {
      const box = element.getBoundingClientRect();
      // 1 px boxes are the screen-reader-only texts.
      return box.width > 1 && box.height > 1 && getComputedStyle(element).visibility !== 'hidden';
    };

    for (const element of document.querySelectorAll('#root *')) {
      if (!isShown(element)) continue;
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const hasText = [...element.childNodes].some((node) => node.nodeType === 3 && node.nodeValue?.trim());
      if (hasText && (box.left < -SLACK || box.right > root.clientWidth + SLACK)) {
        found.push(`text runs off the screen: ${name(element)}`);
      }
      const clips = style.overflowX !== 'visible' || element.tagName === 'BUTTON';
      if (clips && element.scrollWidth > element.clientWidth + SLACK && !element.matches('input, textarea, select')) {
        found.push(`text is wider than its box: ${name(element)}`);
      }
    }

    // Tab labels must stay inside their own tab, or they run into each other.
    for (const label of document.querySelectorAll('nav li span')) {
      const box = label.getBoundingClientRect();
      const tab = label.closest('li')?.getBoundingClientRect();
      if (tab && (box.left < tab.left - SLACK || box.right > tab.right + SLACK)) {
        found.push(`tab label is wider than its tab: ${name(label)}`);
      }
    }

    for (const control of document.querySelectorAll('#root :is(button, a[href], input, select, textarea)')) {
      // A radio button or checkbox is tapped through its whole-row label.
      const target = control.matches('[type=checkbox], [type=radio]') ? (control.closest('label') ?? control) : control;
      if (!isShown(target)) continue;
      // Links inside a sentence are exempt (WCAG 2.5.8).
      if (control.tagName === 'A' && getComputedStyle(control).display === 'inline') continue;
      const box = target.getBoundingClientRect();
      if (box.width < MIN - SLACK || box.height < MIN - SLACK) {
        found.push(`control is ${Math.round(box.width)} × ${Math.round(box.height)} px: ${name(target)}`);
      }
    }
    return found;
  });
  expect(problems, `Layout problems on ${new URL(page.url()).pathname}`).toEqual([]);
}

for (const size of TEXT_SIZES) {
  test.describe(`${size}% text`, () => {
    for (const route of ['/welcome', ...SETUP_ROUTES]) {
      test(`layout: ${route} (first run)`, async ({ page }) => {
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await setTextSize(page, size);
        await expectGoodLayout(page);
      });
    }

    for (const route of [...SHELL_ROUTES, ...PROFILE_ROUTES, ...STAGE_ROUTES]) {
      test(`layout: ${route}`, async ({ page }) => {
        await completeOnboarding(page);
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await setTextSize(page, size);
        await expectGoodLayout(page);
      });
    }

    test('layout: Quick-add sheet and the add-person form', async ({ page }) => {
      await completeOnboarding(page);
      await setTextSize(page, size);
      await page.getByRole('button', { name: 'Add', exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectGoodLayout(page);
      await page.keyboard.press('Escape');

      await page.goto('/more/care-team');
      await page.getByRole('button', { name: '+ Add person' }).click();
      await setTextSize(page, size);
      await expectGoodLayout(page);
    });
  });
}

test('first use can be completed at 360 px and 200% text', async ({ page }) => {
  await page.goto('/welcome');
  await setTextSize(page, 200);
  await page.getByRole('button', { name: 'Get started' }).click();
  for (let step = 1; step <= 5; step++) {
    await expect(page.getByText(`Step ${step} of 5`)).toBeVisible();
    await expectGoodLayout(page);
    await page.getByRole('button', { name: 'Skip for now' }).click();
  }
  await expect(page.getByRole('heading', { level: 1, name: "You're set up" })).toBeVisible();
  await expectGoodLayout(page);
});
