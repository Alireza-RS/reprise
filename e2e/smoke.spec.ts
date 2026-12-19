import { expect, test } from '@playwright/test';

test('the app opens from a sub-path with no errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Reprise');
  await expect(page.getByTestId('start-session')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the web app manifest is installable', async ({ page, request, baseURL }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(new URL(href!, baseURL).toString());
  expect(res.ok()).toBeTruthy();
  const manifest = await res.json();
  expect(manifest.name).toBe('Reprise');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('./');
  expect(manifest.scope).toBe('./');
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  for (const icon of manifest.icons as { src: string }[]) {
    const iconRes = await request.get(new URL(icon.src, new URL(href!, baseURL)).toString());
    expect(iconRes.ok(), icon.src).toBeTruthy();
  }
});

test('the service worker takes control and the app reloads offline', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Reprise');
  // Wait until the worker has installed, activated and precached the files.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        });
        // A worker that activated before we listened will claim on reload instead.
        setTimeout(resolve, 3000);
      });
    }
    return reg.scope;
  });
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope.endsWith('/reprise/')).toBeTruthy();
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Reprise');
  // The whole app works offline, not only its first screen: a drill with notation and the microphone code.
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('drill')).toBeVisible();
  await expect(page.locator('.notation svg')).toBeVisible();
  await page.goto('./#/setup');
  await expect(page.getByTestId('panel-keys')).toBeVisible();
  const worklet = await page.evaluate(async () => (await fetch('./worklets/capture.js')).ok);
  expect(worklet).toBe(true);
  await context.setOffline(false);
});
