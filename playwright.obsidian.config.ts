import { defineConfig } from '@playwright/test';

// The plugin, tested inside the real Obsidian (e2e-obsidian/obsidian.ts says how).

// One clock for the tests and for the program they drive, wherever they run:
// one that changes in spring and autumn, which a server's clock never does.
process.env.TZ = 'Europe/London';

export default defineConfig({
  testDir: './e2e-obsidian',
  outputDir: './test-results/obsidian',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/obsidian' }]]
    : 'list',
});
