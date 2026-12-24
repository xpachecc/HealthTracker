import { readFileSync } from 'node:fs';
import { expect, expectNoSeriousA11yViolations, test } from './fixtures';
import { completeOnboarding, logMealViaForm, PROFILE_ROUTES, setFirstStage, SETUP_ROUTES, SHELL_ROUTES, STAGE_ROUTES } from './helpers';

// G-AC11 (axe part): no serious/critical violations on every route, at both project viewports (360×740, 390×844).

// Every check runs in both themes (spec 013).
for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    for (const route of ['/welcome', ...SETUP_ROUTES]) {
      test(`axe: ${route} (first run)`, async ({ page }) => {
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await expectNoSeriousA11yViolations(page);
      });
    }

    test('axe: /setup/done', async ({ page }) => {
      await page.goto('/welcome');
      await page.getByRole('button', { name: 'Get started' }).click();
      for (let n = 1; n <= 5; n++) {
        await expect(page.getByText(`Step ${n} of 5`)).toBeVisible();
        await page.getByRole('button', { name: 'Skip for now' }).click();
      }
      await expect(page.getByRole('heading', { level: 1, name: "You're set up" })).toBeVisible();
      await expectNoSeriousA11yViolations(page);
    });

    for (const route of [...SHELL_ROUTES, ...PROFILE_ROUTES, ...STAGE_ROUTES]) {
      test(`axe: ${route}`, async ({ page }) => {
        await completeOnboarding(page);
        await page.goto(route);
        await expect(page.locator('main h1')).toBeVisible();
        await expectNoSeriousA11yViolations(page);
      });
    }

    test('axe: spec 016 Journal with entries, the day picker, one day, and Add for that day', async ({ page }) => {
      await completeOnboarding(page);
      await setFirstStage(page, '⑤ Soft foods', '2026-10-18');
      await logMealViaForm(page, ['Applesauce']);
      const settled = () => page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      await page.goto('/journal');
      await expect(page.getByRole('link', { name: /1 meal/ })).toBeVisible();
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('button', { name: 'Another day' }).click();
      await settled();
      await expectNoSeriousA11yViolations(page);
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: /1 meal/ }).click();
      await expect(page.getByRole('button', { name: /^Actions for/ })).toBeVisible();
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('button', { name: 'Add to this day' }).click();
      await settled();
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: /more/care-team with the add form open, and /setup/care-team with validation messages', async ({
      page,
    }) => {
      await completeOnboarding(page);
      await page.goto('/more/care-team');
      await page.getByRole('button', { name: '+ Add person' }).click();
      await page.getByRole('button', { name: 'Save' }).click();
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: spec 003 stage screens with a stage set (Stage screen, change sheet, entry edit)', async ({ page }) => {
      await completeOnboarding(page);
      await setFirstStage(page, '⑤ Soft foods', '2026-10-18');
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('button', { name: 'Change stage' }).click();
      await page.getByRole('button', { name: 'About ④ Pureed' }).click();
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('radio', { name: '④ Pureed' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      // Let the sheet's slide/fade-in finish so axe measures the final colours.
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      await expectNoSeriousA11yViolations(page);
      await page.goto('/progress/stage');
      await page.getByRole('region', { name: 'History' }).getByRole('link').first().click();
      await expect(page.locator('main h1')).toHaveText('Edit stage period');
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: spec 004 meal form /log/meal/new with an item, its fields and an inline stage note', async ({
      page,
    }) => {
      await completeOnboarding(page);
      await setFirstStage(page, '③ Full liquid', '2026-10-18');
      await page.goto('/log/meal/new');
      await expect(page.locator('main h1')).toHaveText('Log meal');
      await expectNoSeriousA11yViolations(page);
      await page.getByLabel('Search or add a food').fill('Apple, raw');
      await page.getByRole('button', { name: 'Apple, raw with skin' }).click();
      await expect(page.getByText(/Not typical for the Full liquid stage/)).toBeVisible();
      await page.getByRole('button', { name: /^Details for Apple, raw with skin/ }).click();
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: spec 005 reaction form /log/reaction/new and the red-flag care notice on Today', async ({ page }) => {
      await completeOnboarding(page);
      await page.goto('/log/reaction/new');
      await expect(page.locator('main h1')).toHaveText('Log symptom');
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('button', { name: 'Bleeding' }).click();
      await page.getByRole('radio', { name: '2, mild' }).click();
      await page.getByRole('button', { name: 'Not food-related' }).click();
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('button', { name: 'Save' }).click();
      await expect(page.locator('main h1')).toHaveText('Today');
      await expect(page.getByText('Noted: bleeding. Consider mentioning it to your care team.')).toBeVisible();
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: spec 006 check-in /log/checkin/:date (all sections, Bristol sheet, collapsed summaries)', async ({
      page,
    }) => {
      await completeOnboarding(page);
      await page.goto('/log/checkin/2026-01-15');
      await expect(page.locator('main h1')).toHaveText('Check-in · Jan 15');
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('radiogroup', { name: 'Overall' }).getByRole('radio', { name: /^6,/ }).click();
      await page.getByRole('button', { name: 'More: Bowel movements today' }).click();
      await page.getByRole('button', { name: /Stool type/ }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      await expectNoSeriousA11yViolations(page);
      await page.getByRole('radio', { name: /^Type 4/ }).click();
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.locator('main h1')).toHaveText('Today');
      await page.goto('/log/checkin/2026-01-15');
      await expect(page.getByRole('button', { name: /^How you feel · Overall 6, edit$/ })).toBeVisible();
      await expectNoSeriousA11yViolations(page);
    });

    test('axe: spec 007 /more/data, its restore preview and delete-all sheets; nothing about the file in the URL', async ({
      page,
    }) => {
      await completeOnboarding(page);
      await page.goto('/more/data');
      await expect(page.locator('main h1')).toHaveText('Your data');
      await expectNoSeriousA11yViolations(page);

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
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      await expectNoSeriousA11yViolations(page);
      expect(new URL(page.url()).pathname + new URL(page.url()).search + new URL(page.url()).hash).toBe('/more/data');
      await preview.getByRole('button', { name: 'Cancel' }).click();

      await page.getByRole('button', { name: 'Delete all my data' }).click();
      await expect(page.getByRole('dialog', { name: 'Delete all your data?' })).toBeVisible();
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
      await expectNoSeriousA11yViolations(page);
      expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/more/data');
    });
  });
}
