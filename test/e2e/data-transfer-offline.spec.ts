import { readFileSync } from 'node:fs';
import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 007 T38 (Safety, B7 "Offline"): with the network off, a JSON backup, the CSV spreadsheet zip (lazy fflate
// chunk from the precache), a restore and "Delete all my data" all work; the auto network guard (fixtures.ts) fails on
// any request to another origin.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

const GOLDEN = readFileSync(new URL('../../src/test/fixtures/export/v1-full.json', import.meta.url));

test('T38: export JSON and CSV, restore and delete all while offline', async ({ page, context }) => {
  await page.clock.setFixedTime(new Date('2026-10-25T17:00:00.000Z'));
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  await page.goto('/more/data');
  await expect(page.locator('main h1')).toHaveText('Your data');

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Your data');

  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Restore from a backup file' }).click();
  await (
    await chooser
  ).setFiles({ name: 'healthtracker-backup-2026-10-24.json', mimeType: 'application/json', buffer: GOLDEN });
  const preview = page.getByRole('dialog', { name: 'Restore from backup' });
  await preview.getByRole('checkbox', { name: 'Save a backup of current data first' }).uncheck();
  await preview.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByText('Restored. 1 meal, 4 symptoms, 4 check-ins.')).toBeVisible();

  await page.goto('/more/data');
  let download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup (JSON)' }).click();
  expect((await download).suggestedFilename()).toBe('healthtracker-backup-2026-10-25.json');
  await expect(page.getByText('Backup ready.')).toBeVisible();

  download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export spreadsheet (CSV)' }).click();
  const zip = await download;
  expect(zip.suggestedFilename()).toBe('healthtracker-export-2026-10-25.zip');
  expect(
    readFileSync(await zip.path())
      .subarray(0, 2)
      .toString('latin1'),
  ).toBe('PK');

  await page.getByRole('button', { name: 'Delete all my data' }).click();
  const sheet = page.getByRole('dialog', { name: 'Delete all your data?' });
  await sheet.getByLabel('Type DELETE to confirm').fill('DELETE');
  await sheet.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.locator('main h1')).toHaveText('Welcome');
  await context.setOffline(false);
});
