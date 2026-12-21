import { expect, test } from './fixtures';
import { completeOnboarding, SHELL_ROUTES, waitForServiceWorkerControl } from './helpers';

// Service-worker timing can be flaky (notably on WebKit): retry once (plan 001 Risks).
test.describe.configure({ retries: 1 });

test('after one online visit, the shell and every route load offline from the precache (AC28)', async ({ page, context }) => {
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  for (const route of [...SHELL_ROUTES, '/journal/2026-10-23']) {
    await page.goto(route);
    await expect(page.locator('main h1'), route).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  }
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await context.setOffline(false);
});
