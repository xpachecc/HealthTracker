import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every E2E spec imports `test` from here. The auto `networkGuard` fixture fails the test if the page requests any
 * origin other than the app origin (health-data-privacy rule, spec 001 AC34). Off-origin requests are aborted.
 */
export const test = base.extend<{ networkGuard: void }>({
  networkGuard: [
    async ({ page, baseURL }, provide) => {
      if (!baseURL) throw new Error('baseURL must be set in playwright.config.ts');
      const appOrigin = new URL(baseURL).origin;
      const offOrigin: string[] = [];
      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (new URL(url).origin !== appOrigin) {
          offOrigin.push(url);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      await provide();
      expect(offOrigin, `Requests to origins other than ${appOrigin}`).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Runs axe-core on the current page; any serious or critical violation fails the test. */
export async function expectNoSeriousA11yViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map((violation) => `${violation.id} (${violation.impact}): ${violation.nodes.length} node(s)`);
  expect(blocking, 'Serious/critical axe violations').toEqual([]);
}
