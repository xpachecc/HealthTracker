import { expect, test } from './fixtures';

test('loads / under the network guard', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('first open creates the healthtracker database with the 16 v1 tables (AC9)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const db = await page.evaluate(
    () =>
      new Promise<{ version: number; stores: string[] }>((resolve, reject) => {
        const request = indexedDB.open('healthtracker');
        request.onsuccess = () => {
          const result = { version: request.result.version, stores: [...request.result.objectStoreNames] };
          request.result.close();
          resolve(result);
        };
        request.onerror = () => reject(request.error);
      }),
  );
  expect(db.version).toBe(10); // Dexie stores version 1 as IndexedDB version 10
  expect(db.stores.sort()).toEqual(
    [
      'alerts', 'backups', 'changes', 'customSymptoms', 'dailyHealth', 'dietStageEntries', 'drafts', 'exerciseSessions',
      'foods', 'goals', 'meals', 'meta', 'profile', 'reactions', 'secrets', 'settings',
    ].sort(),
  );
});
