import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  completeOnboarding,
  logMealViaForm,
  PROFILE_ROUTES,
  setFirstStage,
  SETUP_ROUTES,
  SHELL_ROUTES,
  STAGE_ROUTES,
} from './helpers';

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
      const clipsHeight = style.overflowY === 'hidden' || element.tagName === 'BUTTON';
      if (clipsHeight && element.scrollHeight > element.clientHeight + SLACK) {
        found.push(`text is taller than its box: ${name(element)}`);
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

    for (const route of [
      '/log/meal/new',
      '/log/reaction/new',
      '/log/checkin/2026-10-24',
      '/journal/2026-10-24',
      '/alerts',
      '/more/data',
      '/more/symptoms',
    ]) {
      test(`layout: ${route}`, async ({ page }) => {
        await completeOnboarding(page);
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await setTextSize(page, size);
        await expectGoodLayout(page);
      });
    }

    test('layout: a meal with an item, its sheets, and the saved meal', async ({ page }) => {
      await completeOnboarding(page);
      await setFirstStage(page, '③ Full liquid', '2026-10-18');
      await expectGoodLayout(page);
      await page.goto('/log/meal/new');
      await setTextSize(page, size);
      await page.getByLabel('Search or add a food').fill('apple');
      await expectGoodLayout(page);
      await page
        .getByRole('button', { name: /^Applesauce/ })
        .first()
        .click();
      await expectGoodLayout(page);
      const unit = page.getByRole('group', { name: 'Unit' });
      if (!(await unit.isVisible())) await page.getByRole('button', { name: /^Details for Applesauce/ }).click();
      await expectGoodLayout(page);
      await page.getByRole('group', { name: 'Unit' }).getByRole('button', { name: /More/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectGoodLayout(page);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: /^Save meal/ }).click();
      await expect(page).toHaveURL(/\/today$/);
      await expectGoodLayout(page);

      await page.locator('a[href^="/log/meal/"]').first().click();
      await expect(page.getByRole('link', { name: 'Edit' })).toBeVisible();
      await expectGoodLayout(page);
      await page.goto('/progress/foods');
      await setTextSize(page, size);
      await expectGoodLayout(page);
      await page.getByRole('link', { name: /Applesauce/ }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Applesauce' })).toBeVisible();
      await expectGoodLayout(page);
      await page.getByRole('link', { name: 'Edit' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Edit food' })).toBeVisible();
      await expectGoodLayout(page);
    });

    test('layout: a filled symptom form, the care notice, and the delete sheet', async ({ page }) => {
      await completeOnboarding(page);
      await page.goto('/log/reaction/new');
      await setTextSize(page, size);
      await page.getByRole('button', { name: 'Bleeding' }).click();
      await page.getByRole('radio', { name: '2, mild' }).click();
      await page.getByRole('button', { name: 'Not food-related' }).click();
      await expectGoodLayout(page);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.getByText(/Noted: bleeding/)).toBeVisible();
      await expectGoodLayout(page);

      await page.goto('/more/data');
      await setTextSize(page, size);
      await page.getByRole('button', { name: 'Delete all my data' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectGoodLayout(page);
    });

    /** Opens the sheet with `open`, checks it, and closes it. */
    const checkSheet = async (page: Page, open: () => Promise<void>) => {
      await open();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectGoodLayout(page);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    };

    test('layout: editing a meal, and the food, fluids, meal and earlier-meal sheets', async ({ page }) => {
      await completeOnboarding(page);
      await logMealViaForm(page, ['Apple juice, pulp-free']);
      await setTextSize(page, size);
      await checkSheet(page, () => page.getByRole('button', { name: /Fluids/ }).click());
      await checkSheet(page, () => page.getByRole('button', { name: /^Actions for/ }).click());
      await page.locator('a[href^="/log/meal/"]').first().click();
      await page.getByRole('link', { name: 'Edit' }).click();
      await expect(page).toHaveURL(/\/edit$/);
      await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
      await expectGoodLayout(page);

      await page.goto('/log/meal/new');
      await setTextSize(page, size);
      await checkSheet(page, () =>
        page.getByRole('button', { name: 'More options for Apple juice, pulp-free' }).click(),
      );

      await page.goto('/log/reaction/new');
      await setTextSize(page, size);
      await checkSheet(page, () => page.getByRole('button', { name: 'Earlier meal…' }).click());
      await checkSheet(page, () => page.getByRole('button', { name: '+ Add symptom' }).click());
    });

    test('layout: editing a symptom, its menu, and a care note', async ({ page }) => {
      await completeOnboarding(page);
      await page.goto('/log/reaction/new');
      await page.getByRole('button', { name: 'Bleeding' }).click();
      await page.getByRole('radio', { name: '2, mild' }).click();
      await page.getByRole('button', { name: 'Not food-related' }).click();
      await page.getByRole('button', { name: 'Save' }).click();
      await setTextSize(page, size);
      await checkSheet(page, () => page.getByRole('button', { name: /^Actions for/ }).click());
      await page.locator('a[href^="/log/reaction/"]').first().click();
      await expect(page.locator('main h1')).toHaveText('Edit symptom');
      await page.getByRole('button', { name: 'More details' }).click();
      await expect(page.getByRole('radiogroup', { name: 'How long?' })).toBeVisible();
      await expectGoodLayout(page);

      await page.goto('/alerts');
      await setTextSize(page, size);
      await page.locator('a[href^="/alerts/"]').first().waitFor();
      await expectGoodLayout(page);
      await page.locator('a[href^="/alerts/"]').first().click();
      await expect(page).toHaveURL(/\/alerts\/.+/);
      await expect(page.locator('main h1')).toBeVisible();
      await expectGoodLayout(page);
    });

    test('layout: the stage sheets and editing a stage period', async ({ page }) => {
      await completeOnboarding(page);
      await page.goto('/progress/stage');
      await setTextSize(page, size);
      await checkSheet(page, () => page.getByRole('button', { name: 'Set stage' }).click());
      await setFirstStage(page, '③ Full liquid', '2026-10-18');
      await setTextSize(page, size);
      await expectGoodLayout(page);
      await page.locator('a[href^="/progress/stage/entry/"]').first().click();
      await expect(page.locator('main h1')).toHaveText('Edit stage period');
      await expectGoodLayout(page);
      await page.goto('/progress/stage/change');
      await setTextSize(page, size);
      await checkSheet(page, () => page.getByRole('radio').nth(3).click());
    });

    test('layout: the stool type sheet, a filled check-in, and the restore sheet', async ({ page }) => {
      await completeOnboarding(page);
      await page.goto('/log/checkin/2026-10-24');
      await setTextSize(page, size);
      await page.getByRole('radiogroup', { name: 'Overall' }).getByRole('radio', { name: /^6,/ }).click();
      await page.getByRole('button', { name: 'More: Bowel movements today' }).click();
      await checkSheet(page, () => page.getByRole('button', { name: /Stool type/ }).click());
      await expectGoodLayout(page);
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.locator('main h1')).toHaveText('Today');

      await page.goto('/journal/2026-10-24');
      await setTextSize(page, size);
      await expect(page.getByRole('group', { name: 'Checked in' })).toBeVisible();
      await expectGoodLayout(page);

      await page.goto('/more/data');
      await setTextSize(page, size);
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Restore from a backup file' }).click();
      await (
        await chooser
      ).setFiles({
        name: 'healthtracker-backup-2026-10-24.json',
        mimeType: 'application/json',
        buffer: readFileSync(new URL('../../src/test/fixtures/export/v1-006.json', import.meta.url)),
      });
      const preview = page.getByRole('dialog', { name: 'Restore from backup' });
      await expect(preview.getByRole('button', { name: 'Restore' })).toBeVisible();
      await expectGoodLayout(page);
    });

    test('layout: the Journal with days, one day, and its sheets', async ({ page }) => {
      await completeOnboarding(page);
      await setFirstStage(page, '③ Full liquid', '2026-10-18');
      await logMealViaForm(page, ['Apple juice, pulp-free']);
      await page.goto('/journal');
      await setTextSize(page, size);
      await expect(page.getByRole('link', { name: /1 meal/ })).toBeVisible();
      await expectGoodLayout(page);
      await checkSheet(page, () => page.getByRole('button', { name: 'Another day' }).click());
      await page.getByRole('link', { name: /1 meal/ }).click();
      await expect(page.getByRole('button', { name: /^Actions for/ })).toBeVisible();
      await expectGoodLayout(page);
      await checkSheet(page, () => page.getByRole('button', { name: 'Add to this day' }).click());
      await page.getByRole('link', { name: /^Previous day/ }).click();
      await expect(page.getByText('No entries on this day.')).toBeVisible();
      await expectGoodLayout(page);
    });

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
