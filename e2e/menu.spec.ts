// The menu: every part of the app by its name. It stands beside the page where
// there is room for both, and lies over it where there is not. And the name of
// the app, which leads home from everywhere.

import { expect, test, type Page } from '@playwright/test';
import { APP_PLACES, placeAt, SECTIONS } from '../src/content/places';
import { openFresh } from './helpers';
import { installWeb } from './web';

const EVERY = [...SECTIONS.flatMap(({ places }) => places), ...APP_PLACES];
/** Of these two the page is a sheet over the home page. */
const ON_HOME = ['week', 'stuck'];

const beside = (page: Page) => page.getByTestId('side-menu');
const over = (page: Page) => page.getByTestId('menu');
/** Where it says that one is. */
const marked = (page: Page) => page.locator('.menu-lists [aria-current=page]');

test('beside a page it names every part of the app, leads to each of them, and marks the one that is open', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openFresh(page);
  // The home page has all of it on its cards.
  await expect(beside(page)).toHaveCount(0);
  await page.getByTestId('door-songs').click();
  await expect(beside(page)).toBeVisible();
  await expect(page.getByTestId('open-menu')).toHaveCount(0);
  const entries = beside(page).locator('.menu-lists a');
  expect(await entries.evaluateAll((all) => all.map((el) => el.dataset.testid))) //
    .toEqual(EVERY.map(({ path }) => `menu-${path}`));

  for (const { path, name } of EVERY) {
    await page.goto('./#/songs');
    await page.getByTestId(`menu-${path}`).click();
    await expect(page, name).toHaveURL(new RegExp(`#/${path}$`));
    if (ON_HOME.includes(path)) await expect(page.getByTestId(`sheet-${path}`)).toBeVisible();
    else await expect(marked(page), path).toHaveText(new RegExp(`${name}$`));
  }

  // What has no door of its own is marked as the part it lies behind. So is what was looked for.
  for (const [path, door] of [
    ['song/small-waltz', 'songs'],
    ['edit/small-waltz', 'songs'],
    ['why/octave', 'why'],
    ['settings/sound', 'settings'],
    ['licences/app', 'about'],
  ] as const) {
    await page.goto(`./#/${path}`);
    await expect(marked(page), path).toHaveText(placeAt(door)!.name);
  }
  // In a low window that place is brought into view, by whatever way one has come.
  await page.setViewportSize({ width: 1085, height: 630 });
  for (const path of ['skills', 'bring', 'about']) {
    await page.goto('./#/');
    await page.goto(`./#/${path}`);
    await expect(marked(page), path).toHaveText(placeAt(path)!.name);
    await expect(marked(page), path).toBeInViewport({ ratio: 1 });
  }
  await installWeb(page);
  await beside(page).getByTestId('find-box').fill('greensleeves');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('which-song')).toHaveValue('greensleeves');
  await expect(page.getByTestId('results')).toContainText('Greensleeves');
  await expect(marked(page)).toHaveCount(0);
  await expect(beside(page).locator('.find-box')).toHaveClass(/is-here/);

  // The name of the app leads home.
  await page.getByTestId('menu-home').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
});

test('nothing stands beside what is being played, and there it is one press away', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/practise/keys.treble.60');
  await expect(page.getByTestId('practise')).toBeVisible();
  await expect(beside(page)).toHaveCount(0);
  await page.getByTestId('open-menu').click();
  await page.getByTestId('menu-guitar').click();
  await expect(page.getByTestId('guitar')).toBeVisible();
  await expect(beside(page)).toBeVisible();
  await page.goto('./');
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('session')).toBeVisible();
  await expect(beside(page)).toHaveCount(0);
});

test('on a phone it lies over the page, and closes in every usual way', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openFresh(page);
  await page.goto('./#/songs');
  await expect(beside(page)).toHaveCount(0);
  const button = page.getByTestId('open-menu');
  for (const [way, close] of Object.entries({
    'its button': () => page.getByTestId('close-menu').click(),
    'the Escape key': () => page.keyboard.press('Escape'),
    'the name of the page that is open': () => page.getByTestId('menu-songs').click(),
  })) {
    await button.click();
    await expect(over(page), way).toBeFocused();
    await expect(marked(page)).toHaveText('My songs');
    // What lies under it cannot be reached.
    await expect(page.locator('.frame')).toHaveAttribute('inert', /.*/);
    await close();
    await expect(over(page), way).toHaveCount(0);
    await expect(page.locator('.frame')).not.toHaveAttribute('inert', /.*/);
    await expect(button, way).toBeFocused();
    await expect(page.getByTestId('songs')).toBeVisible();
  }

  // The last thing in it can be reached as well. Back leads to the page before, and not into the menu.
  await button.click();
  await page.getByTestId('menu-about').click();
  await expect(page.getByTestId('about')).toBeVisible();
  await expect(over(page)).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('songs')).toBeVisible();
  await expect(over(page)).toHaveCount(0);

  // Home by the name of the app, also from the home page itself.
  for (const _ of ['from the songs', 'from home']) {
    await button.click();
    await page.getByTestId('menu-home').click();
    await expect(page.getByTestId('home')).toBeVisible();
    await expect(over(page)).toHaveCount(0);
  }
});

test('what plays goes on while somebody looks for something else, and its bar hides nothing of the menu', async ({
  page,
}) => {
  await openFresh(page);
  const bar = page.getByTestId('now-playing');
  for (const [width, height] of [
    [1280, 720],
    [980, 600],
    [390, 700],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./#/song/small-waltz');
    await page.getByTestId('play-song').click();
    await expect(bar).toBeVisible();
    await page.goto('./#/why');
    await expect(page.getByTestId('why-list')).toBeVisible();
    await expect(bar).toBeVisible();
    if (width > 390) {
      const [menu, its] = [(await beside(page).boundingBox())!, (await bar.boundingBox())!];
      expect(its.x, `${width}`).toBeGreaterThanOrEqual(menu.x + menu.width);
      expect(its.x + its.width, `${width}`).toBeLessThanOrEqual(width);
    } else {
      await page.getByTestId('open-menu').click();
      await expect(over(page).getByTestId('now-pause')).toBeInViewport();
    }
    // (A press on what something else lies over would fail.)
    await page.getByTestId('menu-about').click();
    await expect(page.getByTestId('about')).toBeVisible();
    await page.getByTestId('now-stop').click();
    await expect(bar).toHaveCount(0);
  }
});
