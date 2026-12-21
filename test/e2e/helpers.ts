import { expect, type Page } from '@playwright/test';

/** Routes added by spec 002 (first run and profile editing). */
export const SETUP_ROUTES = [
  '/setup/surgery',
  '/setup/ostomy',
  '/setup/stage',
  '/setup/constraints',
  '/setup/care-team',
] as const;
export const PROFILE_ROUTES = ['/more/profile', '/more/care-team'] as const;

/** Routes added by spec 003 that need no entry id (`/progress/stage` is a shell route above). */
export const STAGE_ROUTES = ['/more/stages', '/progress/stage/change'] as const;

/**
 * Sets a first diet stage through the Stage screen's empty state ("Set stage" sheet). `since` is a YYYY-MM-DD date.
 * Synthetic data only.
 */
export async function setFirstStage(page: Page, stage: string, since: string): Promise<void> {
  await page.goto('/progress/stage');
  await page.getByRole('button', { name: 'Set stage' }).click();
  const sheet = page.getByRole('dialog', { name: 'Set diet stage' });
  await sheet.getByRole('radio', { name: stage }).click();
  await sheet.getByLabel('Since').fill(since);
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('region', { name: 'Current stage' })).toBeVisible();
}

/** URL shape allowed by G-AC3: static segments, UUIDs and YYYY-MM-DD dates only — no query or fragment. */
export const PRIVATE_URL_PATH = /^\/[a-z/-]*(\/[0-9a-f-]{36}|\/\d{4}-\d{2}-\d{2})*$/;

/** Shell routes available in 001 (all must load, incl. offline). */
export const SHELL_ROUTES = [
  '/today',
  '/journal',
  '/progress/stage',
  '/progress/foods',
  '/more',
  '/more/preferences',
  '/more/about',
] as const;

/**
 * Marks first-run setup complete by writing a synthetic profile row (the spec 002 shape, with a care-team member and a
 * surgery date so no Today setup card shows) straight into IndexedDB, then reloads so the app reads it. Specs that test
 * the onboarding UI itself use test/e2e/onboarding.spec.ts instead.
 */
export async function completeOnboarding(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('healthtracker');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction('profile', 'readwrite');
          tx.objectStore('profile').put({
            id: 'patient-profile',
            createdAt: '2026-10-20T09:00:00.000Z',
            updatedAt: '2026-10-20T09:00:00.000Z',
            tz: 'UTC',
            schemaVersion: 1,
            surgeryDate: '2026-10-12',
            allergies: [],
            intolerances: [],
            preferences: [],
            careTeam: [
              { id: '3b241101-e2bb-4255-8caf-4136c566a962', name: 'Synthetic Contact', role: 'gp', phone: '555-0100' },
            ],
            onboardingCompletedAt: '2026-10-20T09:00:00.000Z',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
}

/** Waits until a service worker controls the page (reloading once after the first install). */
export async function waitForServiceWorkerControl(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  if (!(await page.evaluate(() => navigator.serviceWorker.controller !== null))) await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

declare global {
  interface Window {
    __taps?: number;
  }
}

/** Counts trusted clicks/taps in the page (spec 004 tap-count E2E). Call before the first navigation. */
export async function installTapCounter(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.__taps = 0;
    document.addEventListener(
      'click',
      (event) => {
        if (event.isTrusted) window.__taps = (window.__taps ?? 0) + 1;
      },
      true,
    );
  });
}

export const resetTaps = (page: Page) => page.evaluate(() => (window.__taps = 0));
export const tapCount = (page: Page) => page.evaluate(() => window.__taps ?? 0);

/** Logs a meal through the form: search each food name, pick it, Save. Synthetic data only. */
export async function logMealViaForm(page: Page, foods: string[], path = '/log/meal/new'): Promise<void> {
  await page.goto(path);
  for (const food of foods) {
    await page.getByLabel('Search or add a food').fill(food);
    await page.getByRole('list', { name: 'Matching foods' }).getByRole('button', { name: food, exact: true }).click();
  }
  await page.getByRole('button', { name: /^Save meal/ }).click();
  await expect(page.locator('main h1')).toHaveText('Today');
}
