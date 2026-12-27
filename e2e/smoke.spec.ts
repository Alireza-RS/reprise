import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { installWeb } from './web';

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
  // The page of parts is called the roadmap, and Home's link to it says so.
  await page.goto('./');
  await expect(page.getByTestId('link-roadmap')).toHaveText('Roadmap');
  await page.getByTestId('link-roadmap').click();
  await expect(page.getByTestId('roadmap')).toBeVisible();
  await expect(page.getByTestId('roadmap').locator('h1')).toHaveText('Roadmap');
  expect(new URL(page.url()).hash).toBe('#/roadmap');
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
  await installWeb(page);
  let frontier = [
    ...['', 'roadmap', 'songs', 'song/stepping-stones', 'about', 'settings', 'setup'],
    ...['add', 'write', 'edit/stepping-stones'],
  ];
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

test('the address the roadmap had before still arrives, and the address bar then shows the new one', async ({
  page,
}) => {
  // Opened cold on the old address, as from a bookmark.
  await page.goto('./#/explore');
  await expect(page.getByTestId('roadmap')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/roadmap');
  // Reached while the app is already open, as from a link written before the move.
  await page.goto('./#/settings');
  await expect(page.getByTestId('settings')).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#/explore';
  });
  await expect(page.getByTestId('roadmap')).toBeVisible();
  expect(new URL(page.url()).hash).toBe('#/roadmap');
  // Back leads to where the learner was, not into a loop between the two addresses.
  await page.goBack();
  await expect(page.getByTestId('settings')).toBeVisible();
});

test('the app says whose copy it is, where its code is kept, and whose work it is built on', async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto('./');
  // Someone who has not practised here is told that this is a personal copy, and how to have their own.
  await expect(page.getByTestId('own-copy-line')).toContainText('personal copy');
  await page.getByTestId('own-copy-line').getByRole('link').click();
  await expect(page.getByTestId('about-copy')).toContainText('Your own copy');
  await expect(page.getByTestId('source-link')).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/,
  );
  // Search engines are asked to leave a personal copy out.
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');

  // The list of other people's work: every package the app is built from, each with a licence that lets it be.
  const made = page.getByTestId('about-made-of');
  const links = await made
    .locator('a')
    .evaluateAll((list) => list.map((a) => a.getAttribute('href')!));
  expect(links).toEqual([
    './licences/third-party.txt',
    './licences/cormorant-garamond-OFL.txt',
    './licences/playfair-display-OFL.txt',
    './licences/dm-mono-OFL.txt',
    './licences/avaz-nastaliq-OFL.txt',
    './licences/avaz-zar-OFL.txt',
  ]);
  for (const link of links) {
    const res = await request.get(new URL(link, baseURL).toString());
    expect(res.ok(), link).toBe(true);
    expect((await res.text()).length, link).toBeGreaterThan(1000);
  }
  const list = await (
    await request.get(new URL('licences/third-party.txt', baseURL).toString())
  ).text();
  const listed = new Map(
    [...list.matchAll(/^(@?[\w./-]+) (\d+\.\d+\.\d+\S*)\nLicence: (.+)$/gm)].map((m) => [
      m[1]!,
      m[3]!,
    ]),
  );
  // What the app's own code asks for by name.
  const wanted = Object.keys(
    (JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> })
      .dependencies,
  );
  // What the service worker is put together from: it carries the names itself.
  const worker = readdirSync('dist')
    .filter((name) => /^(sw|workbox-[\w-]+)\.js$/.test(name))
    .map((name) => readFileSync(`dist/${name}`, 'utf8'))
    .join('\n');
  const inWorker = [...new Set([...worker.matchAll(/workbox:([a-z-]+):/g)].map((m) => m[1]!))];
  expect(inWorker.length).toBeGreaterThan(2);
  for (const name of [...wanted, ...inWorker.map((part) => `workbox-${part}`)])
    expect([name, listed.has(name)]).toEqual([name, true]);
  for (const [name, licence] of listed)
    expect([name, licence]).toEqual([
      name,
      expect.stringMatching(/^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|0BSD)$/),
    ]);
  // Each entry carries the text of its licence, not only its name.
  expect(list.match(/Permission is hereby granted, free of charge/g)!.length).toBeGreaterThan(8);
  expect(list).toContain('Apache License');

  // Once there is practice here, the line for visitors is gone: the copy's owner is not told it daily.
  await page.goto('./#/practise/reading.treble.60');
  const tryIt = page.getByTestId('try-it');
  await expect(page.getByTestId('drill-name-note')).toBeVisible();
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  await page.getByTestId('answer-C').click();
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('own-copy-line')).toHaveCount(0);
});
