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

test('only parts that exist are offered, parts still to come say so, and no link leads nowhere', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto('./#/explore');
  await expect(page.getByTestId('explore')).toBeVisible();
  const tiles = await page.locator('[data-testid^="place-"]').evaluateAll((els) =>
    els.map((el) => ({
      id: el.getAttribute('data-testid')!.slice('place-'.length),
      built: el.getAttribute('data-built') === 'yes',
      link: el.tagName === 'A',
    })),
  );
  expect(tiles.length).toBeGreaterThan(10);
  // A part is a link exactly when it has been built.
  for (const tile of tiles) expect(tile.link, tile.id).toBe(tile.built);
  const unbuilt = tiles.filter((t) => !t.built);
  if (unbuilt.length > 0) {
    await expect(page.getByTestId('being-built')).toContainText(
      `${tiles.length - unbuilt.length} of its ${tiles.length} parts are here`,
    );
    // Its own address says that it is planned, not that nothing is there.
    await page.goto(`./#/${unbuilt[0]!.id}`);
    await expect(page.getByTestId('missing')).toHaveAttribute('data-planned', 'yes');
    await expect(page.getByTestId('missing')).toContainText('not built yet');
    await page.goto('./#/about');
    await expect(page.getByTestId('about-building')).toContainText('still being built');
    await page.goto('./');
    await expect(page.getByTestId('building-line')).toBeVisible();
  } else {
    await expect(page.getByTestId('being-built')).toHaveCount(0);
  }
  await page.goto('./#/nowhere-at-all');
  await expect(page.getByTestId('missing')).toHaveAttribute('data-planned', 'no');

  // Follow every link inside the app, two steps out from the main pages: none may end on the "missing" page.
  const seen = new Set<string>();
  let frontier = ['', 'explore', 'songs', 'song/stepping-stones', 'about', 'settings', 'setup'];
  for (let depth = 0; depth < 3; depth += 1) {
    const next: string[] = [];
    for (const path of frontier) {
      if (seen.has(path)) continue;
      seen.add(path);
      await page.goto(`./#/${path}`);
      // The opening screen has no test id; every real screen has one, and so has every dead end.
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      expect(await page.locator('main[data-testid^="missing"]').count(), `#/${path}`).toBe(0);
      const links = await page
        .locator('a[href*="#/"]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href')!.split('#/')[1] ?? ''));
      next.push(...links);
    }
    frontier = [...new Set(next)].filter((p) => !seen.has(p));
  }
  expect(seen.size).toBeGreaterThan(20);
});
