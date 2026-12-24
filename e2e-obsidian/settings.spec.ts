// The app's page among Obsidian's own settings. The settings themselves are on
// it, whether the app has been opened or not, and they are the same ones as
// behind the gear inside the app.

import type { Locator, Page } from '@playwright/test';
import { expect, test, VAULT_DATABASE } from './obsidian';
import { storedEvents } from '../e2e/helpers';
import { GROUPS, isPreset } from '../src/app/settings';

/** Everything on the settings page that the Tab key can come to, by the name the tests know it by. */
const focused = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    let at = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    return at?.closest('[data-testid]')?.getAttribute('data-testid') ?? null;
  });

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
  const [about, colours, setup, time, voice] = [
    'about',
    'settings/colours',
    'setup',
    'time',
    'voice',
  ];
  expect([...links].sort()).toEqual([about, colours, setup, time, voice].map((to) => `#/${to}`));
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

test('the keyboard reaches every field there, types into it whatever is typed, and leaves with Escape', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // A question of the app waits behind the settings.
  await obsidian.openApp();
  await obsidian.show('practise/reading.treble.60');
  await expect(page.getByTestId('drill-name-note')).toBeVisible();
  if (await page.getByTestId('try-it').isVisible()) await page.getByTestId('try-it').click();
  await expect(page.getByTestId('answer-C')).toBeVisible();

  const settings = await obsidian.openSettings();
  const { box, page: there } = settings;
  const { keyboard } = there;
  const reached: (string | null)[] = [];
  for (let i = 0; i < 12 && reached.at(-1) !== 'group-reviews'; i += 1) {
    await keyboard.press('Tab');
    reached.push(await focused(there));
  }
  // In the order in which they stand there.
  expect(reached.slice(reached.indexOf('minutes'))).toEqual([
    'minutes',
    'minutes-number',
    'group-sessions',
    'group-reviews',
  ]);
  await keyboard.press('Enter');
  await expect(box.getByTestId('settings')).toHaveAttribute('data-group', 'reviews');

  // Arrows move the slider, and only the slider.
  await box.getByTestId('minutes').focus();
  await keyboard.press('ArrowRight');
  await keyboard.press('ArrowUp');
  await keyboard.press('ArrowLeft');
  await keyboard.press('ArrowRight');
  await expect(box.getByTestId('minutes')).toHaveValue('7');
  expect(await focused(there)).toBe('minutes');

  // Letters that lead from one of Obsidian's settings to the next are letters like any other in a field.
  await box.getByTestId('group-record').click();
  await box.getByTestId('folder-choose-other').click();
  await box.getByTestId('folder-path').click();
  await keyboard.press('ControlOrMeta+A');
  await keyboard.type('High jinks/kGlG');
  await expect(box.getByTestId('folder-path')).toHaveValue('High jinks/kGlG');
  await expect(box.getByTestId('folder-look')).toHaveAttribute('data-kind', 'new');
  await box.getByTestId('folder-cancel').click();

  // A letter pressed here is no answer to the question behind, and neither is one on another page of the settings.
  await box.getByTestId('group-sessions').focus();
  for (const key of ['e', 'c', '1']) await keyboard.press(key);
  const pages = there.locator('.vertical-tab-nav-item:visible');
  await pages.filter({ hasText: /^\s*Appearance$/ }).click();
  await expect(box).toHaveCount(0);
  for (const key of ['e', 'c', '1']) await keyboard.press(key);
  await page.waitForTimeout(300);
  await expect(page.getByTestId('outcome')).toHaveCount(0);
  await pages.filter({ hasText: /^\s*Reprise$/ }).click();
  await box.getByTestId('group-sessions').focus();

  // From any of its own settings a newer Obsidian goes back to the list on the left first, and out of them from there.
  const areOpen = async () =>
    there === page ? (await page.locator('.modal.mod-settings').count()) > 0 : !there.isClosed();
  for (let i = 0; i < 2 && (await areOpen()); i += 1) {
    // (A window that closes is gone before it can say that the key was pressed.)
    void keyboard.press('Escape').catch(() => undefined);
    await page.waitForTimeout(400);
  }
  expect(await areOpen()).toBe(false);
  const answered = await storedEvents(page, VAULT_DATABASE);
  expect(answered.filter((event) => event.type === 'attempt')).toEqual([]);
  // Now that the settings are gone the keys are the app's again.
  await page.getByTestId('drill').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('c');
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
});

test('the pipette copies a colour from the screen with a click of the mouse, and Escape lets it go', async ({
  obsidian,
}) => {
  await obsidian.turn('light');
  const { box } = await obsidian.openSettings();
  await box.getByTestId('group-colours').click();
  const [pipette, code] = [box.getByTestId('pipette-card'), box.getByTestId('code-card')];
  const card = box.locator('[data-testid=colour-sample] [data-paint=rust]');
  // The app in small on top, and the row of the panels' colour below it.
  await box.getByTestId('colour-sample').evaluate((el) => el.scrollIntoView());
  for (const at of [pipette, card]) await expect(at).toBeInViewport({ ratio: 1 });
  const colour = await filled(card);
  expect(await code.inputValue()).not.toBe(colour);
  // The picture of the screen that the pipette works from is taken as it opens.
  await expect(card).toHaveCSS('opacity', '1');
  await box.page().waitForTimeout(500);

  const windows = obsidian.windowsOnScreen();
  /** Presses the pipette and waits for it to appear: a small window of its own that follows the mouse. */
  const takePipette = async () => {
    await obsidian.clickOnScreen(pipette);
    await expect(pipette).toHaveClass(/\bon\b/);
    await expect.poll(() => obsidian.windowsOnScreen()).toBe(windows + 1);
    // For the first half second it takes no colour, so that none is taken by mistake.
    await box.page().waitForTimeout(700);
  };
  await takePipette();
  await obsidian.clickOnScreen(card);
  await expect(code).toHaveValue(colour);
  await expect(pipette).not.toHaveClass(/\bon\b/);
  await expect.poll(() => obsidian.kept().colours).toEqual({ folio: { card: colour } });

  // Escape puts the pipette away. The settings stay, and so does the colour.
  await takePipette();
  obsidian.pressOnScreen('Escape');
  await expect(pipette).not.toHaveClass(/\bon\b/);
  expect(obsidian.windowsOnScreen()).toBe(windows);
  await expect(box.getByTestId('colours')).toBeVisible();
  await expect(code).toHaveValue(colour);
});

test('what it plays ends when the page is left, and left while it is still being drawn it is there only once', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // Keeps an eye on every sound system the app starts.
  await page.evaluate(() => {
    const w = window as unknown as { AudioContext: typeof AudioContext; heard: AudioContext[] };
    w.heard = [];
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.heard.push(this);
      }
    };
  });
  const sound = () =>
    page.evaluate(() => (window as unknown as { heard: AudioContext[] }).heard.map((c) => c.state));
  const settings = await obsidian.openSettings();
  await settings.box.getByTestId('group-sound').click();
  await settings.box.getByTestId('hear-it').click();
  await expect.poll(sound).toEqual(['running']);
  await settings.page
    .locator('.vertical-tab-nav-item:visible', { hasText: /^\s*Appearance$/ })
    .click();
  await expect.poll(sound).toEqual(['suspended']);
  await settings.close();

  // From the click to the page there is a moment in which the app's code is read for the first time.
  for (const moment of [0, 5, 20, 50, 100]) {
    await obsidian.switchPlugin('off');
    await obsidian.switchPlugin('on');
    const hurried = await obsidian.settingsAfter(() => obsidian.command('app:open-settings'));
    await page.evaluate(async (wait) => {
      const { setting } = (
        window as unknown as { app: { setting: { openTabById(id: string): unknown } } }
      ).app;
      setting.openTabById('reprise');
      await new Promise((resolve) => setTimeout(resolve, wait));
      setting.openTabById('appearance');
      setting.openTabById('reprise');
    }, moment);
    await expect(hurried.page.getByTestId('minutes'), `after ${moment} ms`).toBeVisible();
    await page.waitForTimeout(200);
    await expect(hurried.page.locator('.reprise-settings'), `after ${moment} ms`).toHaveCount(1);
    await hurried.close();
  }
});

test('closed with its cross, opened again, and the plugin switched off meanwhile: nothing breaks and nothing is left', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const leftBehind = () =>
    page.evaluate(() => ({
      typefaces: document.getElementById('reprise-typefaces') !== null,
      ours: document.querySelectorAll('.reprise-settings, .reprise-view').length,
    }));
  for (const minutes of [6, 7, 8]) {
    const settings = await obsidian.openSettings();
    await settings.box.getByTestId('minutes').fill(String(minutes));
    await expect.poll(() => obsidian.kept().minutes).toBe(minutes);
    await settings.closeByCross();
  }
  // A look the app has not worn yet, with a colour of its own: chosen here, worn there.
  let settings = await obsidian.openSettings();
  await expect(settings.box.getByTestId('minutes')).toHaveValue('8');
  await settings.box.getByTestId('group-look').click();
  await settings.box.getByTestId('look-daylight').click();
  await settings.box.getByTestId('group-colours').click();
  await settings.box.getByTestId('code-paper').fill('#fff0f5');
  await settings.box.getByTestId('code-paper').press('Enter');
  await expect.poll(() => obsidian.kept().colours).toEqual({ daylight: { paper: '#fff0f5' } });
  await settings.closeByCross();
  await obsidian.turn('light');
  await obsidian.openApp();
  await expect.poll(() => filled(page.getByTestId('reprise-app'))).toBe('#fff0f5');
  await obsidian.closeTabs();

  // Switched off while only the settings are on the screen.
  settings = await obsidian.openSettings();
  await obsidian.switchPlugin('off');
  await expect(settings.page.locator('.reprise-settings')).toHaveCount(0);
  expect(await leftBehind()).toEqual({ typefaces: false, ours: 0 });
  await settings.close();
  await obsidian.switchPlugin('on');
  settings = await obsidian.openSettings();
  await expect(settings.box.getByTestId('minutes')).toHaveValue('8');
  await settings.close();
  await obsidian.openApp();
  await expect.poll(() => filled(page.getByTestId('reprise-app'))).toBe('#fff0f5');
});
