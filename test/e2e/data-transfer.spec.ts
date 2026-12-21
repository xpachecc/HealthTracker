import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Spec 007 E2E at mobile viewports: T1 (AC1, AC27 — restore a backup, export it, restore the exported file with
// Replace) and T36 (AC39, AC41 — delete all → /welcome, the app still opens offline, IndexedDB empty, no AI key, a new
// deviceId). The auto network guard (fixtures.ts) fails on any request to another origin.
test.use({ timezoneId: 'America/Chicago' });
// Service-worker timing can be flaky: retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

const GOLDEN = readFileSync(new URL('../../src/test/fixtures/export/v1-full.json', import.meta.url));

/** Restore through the real file chooser on /more/data, Replace, without the extra backup download. */
async function restore(page: Page, file: { name: string; buffer: Buffer }): Promise<void> {
  await page.goto('/more/data');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Restore from a backup file' }).click();
  await (await chooser).setFiles({ ...file, mimeType: 'application/json' });
  const preview = page.getByRole('dialog', { name: 'Restore from backup' });
  await expect(preview.getByText(`File: ${file.name}`)).toBeVisible();
  await expect(preview.getByRole('radio', { name: 'Replace everything on this phone' })).toBeChecked();
  await preview.getByRole('checkbox', { name: 'Save a backup of current data first' }).uncheck();
  await preview.getByRole('button', { name: 'Restore' }).click();
  await expect(page.locator('main h1')).toHaveText('Today');
  await expect(page.getByText('Restored. 1 meal, 4 symptoms, 4 check-ins.')).toBeVisible();
}

/** Row counts of IndexedDB stores and the meta deviceId, read in the page. */
function readDb(page: Page): Promise<{ counts: Record<string, number>; deviceId: unknown }> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('healthtracker');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const names = ['profile', 'meals', 'reactions', 'dailyHealth', 'secrets', 'backups', 'drafts'];
          const tx = db.transaction([...names, 'meta'], 'readonly');
          const counts: Record<string, number> = {};
          for (const name of names) {
            const count = tx.objectStore(name).count();
            count.onsuccess = () => (counts[name] = count.result);
          }
          const deviceId = tx.objectStore('meta').get('deviceId');
          tx.oncomplete = () => {
            db.close();
            resolve({ counts, deviceId: (deviceId.result as { value?: unknown } | undefined)?.value });
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

test('T1: export a backup, then restore that file with Replace (round trip)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-25T17:00:00.000Z'));
  await completeOnboarding(page);
  await restore(page, { name: 'healthtracker-backup-2026-10-24.json', buffer: GOLDEN });

  await page.goto('/more/data');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup (JSON)' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('healthtracker-backup-2026-10-25.json');
  await expect(page.getByText('Backup ready.')).toBeVisible();
  await expect(page.getByText('Last backup: today')).toBeVisible();
  const exported = readFileSync(await file.path());
  const envelope = JSON.parse(exported.toString('utf8')) as { format: string; tables: { meals: unknown[] } };
  expect(envelope.format).toBe('healthtracker-export');
  expect(envelope.tables.meals).toHaveLength(2); // the deleted meal is exported too

  await restore(page, { name: 'healthtracker-backup-2026-10-25.json', buffer: exported });
  await page.goto('/more');
  await expect(page.getByRole('link', { name: /Your data/ })).toContainText('Last backup: today');
});

test('T36: delete all → /welcome; offline reload still opens; no data, no key, a new deviceId', async ({
  page,
  context,
}) => {
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  await restore(page, { name: 'healthtracker-backup-2026-10-24.json', buffer: GOLDEN });
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('healthtracker');
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('secrets', 'readwrite');
          tx.objectStore('secrets').put({ key: 'anthropic_api_key', value: 'sk-ant-SYNTHETIC-E2E' });
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
        request.onerror = () => reject(request.error);
      }),
  );
  const before = await readDb(page);
  expect(before.counts.secrets).toBe(1);
  expect(before.counts.meals).toBeGreaterThan(0);

  await page.goto('/more/data');
  await page.getByRole('button', { name: 'Delete all my data' }).click();
  const sheet = page.getByRole('dialog', { name: 'Delete all your data?' });
  await sheet.getByLabel('Type DELETE to confirm').fill(' delete ');
  await sheet.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.locator('main h1')).toHaveText('Welcome');

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Welcome');
  const after = await readDb(page);
  expect(after.counts).toEqual({
    profile: 0,
    meals: 0,
    reactions: 0,
    dailyHealth: 0,
    secrets: 0,
    backups: 0,
    drafts: 0,
  });
  expect(after.deviceId).toEqual(expect.any(String));
  expect(after.deviceId).not.toBe(before.deviceId);
  await context.setOffline(false);
});
