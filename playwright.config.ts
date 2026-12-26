import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
// The app is served from a sub-path in tests so that anything that would
// break on GitHub Pages (absolute URLs, wrong service-worker scope) breaks here.
const BASE_PATH = '/reprise/';
const executablePath = process.env.REPRISE_CHROME || undefined;

// One clock for the tests and for the program they drive, wherever they run:
// one that changes in spring and autumn, which a server's clock never does.
process.env.TZ = 'Europe/London';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH}`,
    // (A trace of every test takes a third of the computer. One that fails is run again, and then it is kept.)
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          executablePath,
          args: [
            '--autoplay-policy=no-user-gesture-required',
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            // No test reaches a site outside, whatever the app asks for: see e2e/web.ts.
            '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
          ],
        },
      },
    },
  ],
  webServer: {
    command: `node scripts/serve-dist.mjs --port ${PORT} --base ${BASE_PATH}`,
    url: `http://localhost:${PORT}${BASE_PATH}`,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
