import { expect, test } from './fixtures';

// AC34: every spec uses the fixture's route guard. This test deliberately requests another origin, so the guard must
// fail it — `test.fail()` turns that expected failure into a pass (and an unexpected pass into a failure).
// It targets api.anthropic.com because the CSP allows that origin (v3); other origins are already blocked by CSP
// before any request is made, so they would never reach the guard.
test('a request to another origin fails the test', async ({ page }) => {
  test.fail();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => fetch('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{}' }).catch(() => undefined));
});

test('normal use makes no request outside the app origin', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/more/about');
  await expect(page).toHaveURL(/\/welcome$/);
});
