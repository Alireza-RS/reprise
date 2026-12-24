import { defineConfig, devices } from '@playwright/test';

// The check that runs after publishing, against the public link itself.
// It starts no server of its own: REPRISE_LIVE_URL names the address to open.
const url = process.env.REPRISE_LIVE_URL;
if (!url) throw new Error('Set REPRISE_LIVE_URL to the address of the published app.');

// One clock for the tests and for the program they drive, wherever they run:
// one that changes in spring and autumn, which a server's clock never does.
process.env.TZ = 'Europe/London';

export default defineConfig({
  testDir: './e2e-live',
  timeout: 240_000,
  expect: { timeout: 15_000 },
  retries: 1,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: url.endsWith('/') ? url : `${url}/`,
    trace: 'retain-on-failure',
    serviceWorkers: 'allow',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { executablePath: process.env.REPRISE_CHROME || undefined },
      },
    },
  ],
});
