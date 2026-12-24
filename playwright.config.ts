import { defineConfig, type Project } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;
/** E2E_HOST=cloudflare runs the same tests on the Cloudflare server code, run locally by wrangler (plan 014). */
const onCloudflare = process.env.E2E_HOST === 'cloudflare';

const viewports = [
  { name: 'mobile-390', viewport: { width: 390, height: 844 } },
  { name: 'mobile-360', viewport: { width: 360, height: 740 } },
] as const;

// Chromium projects keep the plain names (CI runs `--project=mobile-390`); WebKit projects are prefixed.
const projects: Project[] = [
  ...viewports.map(({ name, viewport }) => ({
    name,
    use: { browserName: 'chromium' as const, viewport, isMobile: true, hasTouch: true },
  })),
  ...viewports.map(({ name, viewport }) => ({
    name: `webkit-${name}`,
    use: { browserName: 'webkit' as const, viewport, isMobile: true, hasTouch: true },
  })),
];

export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: BASE_URL },
  webServer: {
    command: onCloudflare ? 'npm run preview:cloudflare' : 'npm run preview',
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
  },
  projects,
});
