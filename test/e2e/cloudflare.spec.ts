import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

// Plan 014, phase 1: what the Cloudflare host must do. Run with E2E_HOST=cloudflare, on the local copy of its server.
test.skip(process.env.E2E_HOST !== 'cloudflare', 'only for the Cloudflare server');

for (const path of ['/', '/today', '/journal/2026-10-23']) {
  test(`${path} opens the app with every security header`, async ({ request }) => {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain('<title>Daily Health</title>');
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-robots-tag']).toBe('noindex');
  });
}

test('a missing file is a 404, never the app', async ({ request }) => {
  for (const path of ['/assets/index-gone.js', '/old.css', '/api/state']) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text(), path).not.toContain('<html');
  }
});

test('an inner screen opens again after a refresh, online and offline', async ({ page, context }) => {
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  await page.goto('/more/data');
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Your data');
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1')).toHaveText('Your data');
  await context.setOffline(false);
});
