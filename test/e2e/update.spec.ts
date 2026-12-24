// AC30: serve build "v1", then "v2" (same build with a changed sw.js), and check the update row appears on /more and
// nothing reloads until "Restart app" is tapped. Uses its own static server so the build can be swapped.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, appendFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { expect, test } from './fixtures';
import { completeOnboarding, waitForServiceWorkerControl } from './helpers';

const PORT = 4174;
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

let server: Server;
let workDir = '';
let current = '';

test.use({ baseURL: `http://localhost:${PORT}` });
test.describe.configure({ mode: 'serial', retries: 1 });

test.beforeAll(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'ht-update-'));
  cpSync('dist', join(workDir, 'v1'), { recursive: true });
  cpSync('dist', join(workDir, 'v2'), { recursive: true });
  appendFileSync(join(workDir, 'v2', 'sw.js'), '\n// build v2\n');
  current = join(workDir, 'v1');
  server = createServer((request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url ?? '/', 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    let file = join(current, path);
    if (!existsSync(file) && extname(path) !== '') {
      response.writeHead(404).end(); // like the real host: a missing file is never the app (cloudflare/app/worker.ts)
      return;
    }
    if (!existsSync(file) || path.endsWith('/')) file = join(current, 'index.html'); // SPA fallback
    response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(PORT, resolve));
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(workDir, { recursive: true, force: true });
});

test('a waiting update shows "An update is ready" on /more and reloads only on Restart app', async ({ page }) => {
  current = join(workDir, 'v1');
  await completeOnboarding(page);
  await waitForServiceWorkerControl(page);
  await page.goto('/more');
  await expect(page.locator('main h1')).toHaveText('More');
  await page.evaluate(() => {
    (window as unknown as { __sameDocument: boolean }).__sameDocument = true;
  });

  current = join(workDir, 'v2');
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    await registration?.update();
  });

  const row = page.getByRole('status').filter({ hasText: 'An update is ready.' });
  await expect(row).toBeVisible({ timeout: 15_000 });
  // No automatic reload: give the waiting worker time, then confirm we are still in the same document.
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument)).toBe(true);

  await Promise.all([page.waitForEvent('load'), row.getByRole('button', { name: 'Restart app' }).click()]);
  await expect(page.locator('main h1')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __sameDocument?: boolean }).__sameDocument ?? false)).toBe(false);
  await expect(page.getByText('An update is ready.')).toHaveCount(0);
});
