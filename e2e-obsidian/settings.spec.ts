// The app's page among Obsidian's own settings. The settings themselves are on
// it, whether the app has been opened or not, and they are the same ones as
// behind the gear inside the app.

import type { Locator, Page } from '@playwright/test';
import { expect, test } from './obsidian';
import { GROUPS, isPreset } from '../src/app/settings';

/** What can be seen of Obsidian's own colours and letters. */
const obsidians = (page: Page) =>
  page.evaluate(() =>
    ['body', '.workspace-split.mod-left-split', '.workspace-tab-header', '.status-bar'].map(
      (selector) => {
        const style = getComputedStyle(document.querySelector(selector)!);
        return [style.color, style.backgroundColor, style.fontFamily, style.fontSize].join(' ');
      },
    ),
  );

/** The colour something is filled with, in the figures a learner types. */
const filled = (at: Locator) =>
  at.evaluate((el) => {
    const [, ...parts] = /(\d+), (\d+), (\d+)/.exec(getComputedStyle(el).backgroundColor) ?? [];
    return `#${parts.map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
  });

test('the app’s page in Obsidian’s settings holds every one of its settings, and nothing there sends you elsewhere for them', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // The app has not been opened, and does not have to be.
  const settings = await obsidian.openSettings();
  const { box } = settings;
  await expect(box.getByTestId('minutes')).toBeVisible();
  const windows = page.context().pages().length;
  const missing: string[] = [];
  const wide: string[] = [];
  const links = new Set<string>();
  for (const group of GROUPS) {
    await box.getByTestId(`group-${group.id}`).click();
    await expect(box.getByTestId('settings')).toHaveAttribute('data-group', group.id);
    for (const row of group.rows) {
      const name = isPreset(row) ? row.id : row.key;
      if (!(await box.getByTestId(`row-${name}`).isVisible())) missing.push(name);
    }
    if (await box.evaluate((el) => el.scrollWidth > el.clientWidth)) wide.push(group.id);
    for (const link of await box.locator('a[href]').all())
      links.add((await link.getAttribute('href'))!);
  }
  expect(missing).toEqual([]);
  expect(wide).toEqual([]);
  // What is not a row of the list: the folder, backups, where the app opens.
  await box.getByTestId('group-record').click();
  for (const name of ['folder-card', 'export', 'import'])
    await expect(box.getByTestId(name)).toBeVisible();
  await box.getByTestId('group-app').click();
  await expect(box.getByTestId('opening-card')).toBeVisible();
  // The links lead to things to do or to read, or from one group to another. None leads to settings that are not here.
  expect([...links].sort()).toEqual(
    [
      'about',
      'listen',
      'recommend',
      'settings/colours',
      'setup',
      'time',
      'voice',
      'why/loudness',
    ].map((to) => `#/${to}`),
  );
  // Looking through them has opened nothing.
  await expect(obsidian.tabs).toHaveCount(0);
  expect(page.context().pages().length).toBe(windows);
  await settings.close();
});

test('what is changed there is changed in the app, and the other way round, while Obsidian keeps its own look', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const app = page.getByTestId('reprise-app');
  await obsidian.turn('light');
  await obsidian.openApp();
  const theirs = await obsidians(page);
  const settings = await obsidian.openSettings();
  const { box } = settings;

  await box.getByTestId('minutes').fill('9');
  await expect.poll(() => obsidian.kept().minutes).toBe(9);
  // A colour of the look the app wears, seen on the board behind the settings while they are still open.
  await box.getByTestId('group-colours').click();
  await box.getByTestId('code-main').fill('#204060');
  await box.getByTestId('code-main').press('Enter');
  await box.getByTestId('code-paper').fill('#e0f0ff');
  await box.getByTestId('code-paper').press('Enter');
  await expect.poll(() => filled(app)).toBe('#e0f0ff');
  await expect.poll(() => filled(app.getByTestId('today-card'))).toBe('#204060');
  // The settings around it are drawn in Obsidian's colours, and Obsidian has kept them.
  await expect(box).toHaveAttribute('data-theme', 'host');
  expect(await obsidians(page)).toEqual(theirs);
  await expect
    .poll(() => obsidian.kept().colours)
    .toEqual({
      folio: { main: '#204060', paper: '#e0f0ff' },
    });

  // Another look, and light or dark. The settings stay as Obsidian is.
  await box.getByTestId('group-look').click();
  await box.getByTestId('look-paper').click();
  await expect(app).toHaveAttribute('data-theme', 'paper');
  await box.getByTestId('scheme-dark').click();
  await expect(app).toHaveAttribute('data-theme', 'nocturne');
  await expect(box).toHaveAttribute('data-theme', 'host');
  await expect(box).toHaveCSS('color-scheme', 'light');
  await obsidian.turn('dark');
  await expect(box).toHaveCSS('color-scheme', 'dark');

  // And from the app to here, on the same page behind its gear.
  await obsidian.show('settings/sessions');
  await expect(app.getByTestId('minutes')).toHaveValue('9');
  await app.getByTestId('minutes').fill('12');
  await expect(box.getByTestId('minutes')).toHaveValue('12');
  await expect(box.getByTestId('minutes-value')).toHaveText('12 minutes');
  await settings.close();
  await expect(app.getByTestId('minutes')).toHaveValue('12');
});

test('settings made before the app was ever opened are there when it is, in the folder that was chosen for them', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const settings = await obsidian.openSettings();
  const { box } = settings;
  await box.getByTestId('minutes').fill('7');
  await expect.poll(() => obsidian.kept().minutes).toBe(7);
  // The folder is chosen here as well.
  await box.getByTestId('group-record').click();
  await box.getByTestId('folder-choose-other').click();
  await box.getByTestId('folder-path').fill('Music/Practice');
  await expect(box.getByTestId('folder-look')).toHaveAttribute('data-kind', 'new');
  await box.getByTestId('folder-move').click();
  await expect(box.getByTestId('folder-name')).toHaveText('Music/Practice');
  await expect.poll(() => obsidian.kept('Music/Practice').minutes).toBe(7);
  await expect.poll(() => obsidian.list('')).not.toContain('Reprise');

  // A link to a part of the app closes the settings and opens the app there.
  await box.getByTestId('group-time').click();
  await box.getByRole('link', { name: 'Try it in Time' }).click();
  await expect(page.getByTestId('reprise-app').getByTestId('time')).toBeVisible();
  await expect.poll(() => page.context().pages().length).toBe(1);
  await expect(page.locator('.modal.mod-settings')).toHaveCount(0);
  await expect(obsidian.tabs).toHaveCount(1);
  await page.getByTestId('page-home').click();
  await expect(page.getByTestId('home')).toBeVisible();
  // The same link once more, with the app open: it shows there, in the same tab.
  const again = await obsidian.openSettings();
  await again.box.getByTestId('group-time').click();
  await again.box.getByRole('link', { name: 'Try it in Time' }).click();
  await expect(page.getByTestId('reprise-app').getByTestId('time')).toBeVisible();
  await expect(obsidian.tabs).toHaveCount(1);
  await obsidian.show('settings');
  await expect(page.getByTestId('minutes-value')).toHaveText('7 minutes');
});
