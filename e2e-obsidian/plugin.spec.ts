// The plugin as its owner meets it: the icon, the tab, the window of its own,
// and living beside notes without getting in their way.

import type { Page } from '@playwright/test';
import {
  hz,
  installMic,
  installMidi,
  micPlay,
  midiSend,
  perform,
  playSession,
  runMs,
  skillTimeline,
  squeezed,
  stepsAmiss,
  storedEvents,
} from '../e2e/helpers';
import { lessonById } from '../src/content/lessons';
import { patternTimeline } from '../src/engine/time/timeline';
import { GROUPS } from '../src/app/settings';
import { plenty } from '../e2e/web';
import { expect, test, VAULT_DATABASE } from './obsidian';

/** The settings page, once for each of its groups. */
const SETTINGS = GROUPS.map(({ id }) => `settings/${id}`);

/** What the browser works out for an element from every style that reaches it. */
function stylesOf(page: Page, selectors: string[]): Promise<Record<string, string>> {
  return page.evaluate((list) => {
    const box = document.querySelector('.reprise-view > div')?.shadowRoot;
    const out: Record<string, string> = {};
    for (const selector of list) {
      const element = document.querySelector(selector) ?? box?.querySelector(selector);
      if (!element) throw new Error(`Nothing matches ${selector}`);
      const style = getComputedStyle(element);
      out[selector] = [...style]
        // Names handed down from Obsidian reach the box but mean nothing in it; what counts is what is drawn.
        .filter((name) => !name.startsWith('--'))
        .map((name) => `${name}:${style.getPropertyValue(name)}`)
        .join(';');
    }
    return out;
  }, selectors);
}

test('the icon opens the app in a tab, and none of the app has run before that', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // The engine itself can say how many of the plugin's functions have run so far.
  const engine = await page.context().newCDPSession(page);
  await engine.send('Profiler.enable');
  const functionsRun = async () => {
    const { result } = await engine.send('Profiler.getBestEffortCoverage');
    const plugin = result.find((script) => script.url.includes('reprise'))!;
    return plugin.functions.filter((f) => f.ranges[0]!.count > 0).length;
  };
  const traces = () =>
    page.evaluate(async () => ({
      databases: (await indexedDB.databases()).filter((d) => d.name?.startsWith('reprise')).length,
      typefaces: document.getElementById('reprise-typefaces') !== null,
    }));
  // What puts the icon there is about ten functions. The app is more than a thousand.
  expect(await functionsRun()).toBeLessThan(25);
  expect(await traces()).toEqual({ databases: 0, typefaces: false });
  expect(obsidian.list('Reprise')).toEqual([]);

  // A tab with a note in it is left alone: the app gets a tab of its own.
  await obsidian.openNote('A note.md');
  await obsidian.openApp();
  await expect(
    page.locator('.workspace-tab-header-inner-title', { hasText: 'A note' }),
  ).toHaveCount(1);
  await expect(obsidian.tabs).toHaveCount(1);
  await expect(page.getByTestId('due-line')).toContainText('Your first session: 3 notes');
  expect(await functionsRun()).toBeGreaterThan(500);
  expect(await traces()).toEqual({ databases: 1, typefaces: true });
  // What only makes sense on the web page is not here.
  await expect(page.getByTestId('own-copy-line')).toHaveCount(0);

  // The icon again brings the same tab back. It never makes a second one.
  await page.locator('.workspace-tab-header-inner-title', { hasText: 'A note' }).click();
  await expect(page.getByTestId('home')).toBeHidden();
  await obsidian.openApp();
  await expect(obsidian.tabs).toHaveCount(1);
});

test('a whole first session works, with a miss that comes back, and Obsidian’s back button leads through the screens', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await page.getByTestId('start-session').click();
  const shown = await playSession(page, {
    miss: (skill, _drill, seen) => skill === 'keys.treble.62' && seen === 0,
  });
  expect(shown.filter((s) => s.skill === 'keys.treble.62').length).toBeGreaterThanOrEqual(2);
  expect(shown.at(-1)!.wrong).toBe(false);
  await page.getByTestId('summary-home').click();
  await expect(page.getByTestId('door-week')).toContainText('1 of 3');
  const attempts = (await storedEvents(page, VAULT_DATABASE)).filter((e) => e.type === 'attempt');
  expect(attempts.length).toBe(shown.filter((s) => s.asked).length);

  await page.getByTestId('door-songs').click();
  await expect(page.getByTestId('songs')).toBeVisible();
  await page.getByTestId('song-small-waltz').click();
  await expect(page.getByTestId('song')).toBeVisible();
  await obsidian.command('app:go-back');
  await expect(page.getByTestId('songs')).toBeVisible();
  await obsidian.command('app:go-back');
  await expect(page.getByTestId('home')).toBeVisible();
  await obsidian.command('app:go-forward');
  await expect(page.getByTestId('songs')).toBeVisible();

  // What opens over the board closes with the back button, or by itself. Closed, it is not met again on the way back.
  await page.getByTestId('song-small-waltz').click();
  await page.getByTestId('page-home').click();
  await page.getByTestId('door-week').click();
  const sheet = page.getByTestId('sheet-week');
  await expect(sheet).toBeVisible();
  await obsidian.command('app:go-back');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('home')).toBeVisible();
  for (const close of ['its button', 'the Escape key']) {
    await page.getByTestId('door-week').click();
    await expect(sheet).toBeFocused();
    if (close === 'its button') await page.getByTestId('sheet-close').click();
    else await page.keyboard.press('Escape');
    await expect(sheet, close).toHaveCount(0);
    await expect(page.getByTestId('door-week'), close).toBeFocused();
  }
  await obsidian.command('app:go-back');
  await expect(page.getByTestId('song')).toBeVisible();
});

test('the computer’s keys answer a drill, and words typed in a note beside it stay in the note', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('practise/reading.treble.60');
  const drill = page.getByTestId('drill');
  await expect(drill).toBeVisible();
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();

  // Typing in the note: "c" would be the right answer, "b" a wrong one.
  await obsidian.openNote('A note.md', 'beside');
  await expect(drill).toBeVisible();
  await page.locator('.cm-line', { hasText: 'Some words of my own.' }).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' cab bed face');
  await expect.poll(() => obsidian.read('A note.md')).toContain('of my own. cab bed face');
  await expect(page.getByTestId('outcome')).toHaveCount(0);

  // The same note opened for reading has no place to type, and still a key pressed there is not an answer.
  await obsidian.command('markdown:toggle-preview');
  await page.locator('.markdown-preview-view', { hasText: 'cab bed face' }).click();
  await page.keyboard.press('b');
  await page.waitForTimeout(300);
  await expect(page.getByTestId('outcome')).toHaveCount(0);

  // Back in the app, with Obsidian's own search box open over it: its letters are not answers either.
  await drill.click({ position: { x: 5, y: 5 } });
  await obsidian.command('command-palette:open');
  await page.keyboard.type('b');
  await expect(page.locator('.prompt-input')).toHaveValue('b');
  await page.keyboard.press('Escape');
  await expect(page.locator('.prompt-input')).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toHaveCount(0);

  // Obsidian's settings have a window of their own, and it hands every key pressed there on to the first one.
  const settings = await obsidian.settingsAfter(() => obsidian.command('app:open-settings'));
  await settings.page.keyboard.type('b');
  await settings.close();
  await page.waitForTimeout(300);
  await expect(page.getByTestId('outcome')).toHaveCount(0);

  // In the app itself the same key is the answer.
  await drill.click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('c');
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('practise-result')).toBeVisible();
  const attempts = (await storedEvents(page, VAULT_DATABASE)).filter((e) => e.type === 'attempt');
  expect(attempts.map((a) => a.data.correct)).toEqual([true]);
  expect(obsidian.read('A note.md')).toContain('of my own. cab bed face');
});

test('a lesson reads to its end in the tab, and what was said about it is in the vault', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const octave = lessonById('octave')!;
  await obsidian.openApp();
  await obsidian.show('why/octave');
  for (const [i, step] of octave.steps.entries()) {
    const here = page.getByTestId(`step-${i + 1}`);
    await expect(here).toBeVisible();
    if (i > 0) {
      // Each step comes up to the top of the tab, unless the page ends before that, and has the focus.
      await expect
        .poll(() =>
          here.evaluate((el) => {
            const root = el.getRootNode() as ShadowRoot;
            const app = root.querySelector('[data-testid=reprise-app]')!;
            const down = el.getBoundingClientRect().top - app.getBoundingClientRect().top;
            const atEnd = app.scrollTop + app.clientHeight >= app.scrollHeight - 2;
            return (Math.abs(down - 12) < 2 || (atEnd && down > 0)) && root.activeElement === el;
          }),
        )
        .toBe(true);
    }
    if (step.guess) await page.getByTestId(`guess-${step.guess.answer}`).click();
    if (step.demo) {
      await expect(here.getByTestId('demo')).toHaveAttribute('data-demo', step.demo);
      await here.getByTestId('demo-play').click();
    }
    await page.getByTestId('go-on').click();
  }
  // Letters that are piano keys elsewhere in the app are only letters here.
  const words = 'As fast again: all of it fits. (a, s, d, f)';
  await page.getByTestId('say-text').click();
  await page.keyboard.type(words);
  await expect(page.getByTestId('say-text')).toHaveValue(words);
  await page.getByTestId('say-done').click();
  await page.getByTestId('point-0').check();
  await page.getByTestId('try-it').click();
  await page.locator('[data-testid^=option-][data-right=yes]').click();
  await page.getByTestId('next').click();
  await expect(page.getByTestId('lesson-answered')).toBeVisible();
  const kept = (type: string) =>
    (obsidian.record()?.events ?? []).filter((e) => e.type === type).map((e) => e.data);
  await expect
    .poll(() => kept('explain').at(-1))
    .toEqual({ lesson: 'octave', text: words, points: 1, of: octave.say.points.length });
  await expect
    .poll(() => kept('lesson'))
    .toEqual(octave.steps.map((_, i) => ({ lesson: 'octave', step: i + 1 })));
  await expect
    .poll(() => kept('attempt'))
    .toMatchObject([{ skill: 'theory.octave', correct: true, item: 0 }]);
});

test('Obsidian looks the same with the app open, and the loudest theme does not change the app', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  obsidian.write(
    '.obsidian/snippets/loud.css',
    `* { color: rgb(255, 0, 0) !important; font: 700 40px/3 serif !important; margin: 9px !important;
         letter-spacing: 5px !important; border-radius: 20px !important; }
     body { --ink: red; --paper: lime; --rem: 40px; --font-body: serif; --text: 40px; }
     button { box-shadow: 0 0 9px red !important; background: lime !important; }`,
  );
  const obsidians = ['body', '.workspace-split.mod-left-split', '.nav-file-title', '.status-bar'];
  // Obsidian holds its own animations back for a moment as it starts.
  await expect(page.locator('.no-transition')).toHaveCount(0);
  const before = await stylesOf(page, obsidians);
  await obsidian.openApp();
  await page.mouse.move(700, 5);
  // The app fits its type to its room, so it is measured in a room of one size.
  await page.locator('.reprise-view > div').evaluate((el) => {
    el.style.cssText = 'width: 600px !important; height: 500px !important;';
  });
  const apps = ['.reprise-app', '.reprise-app h1', '[data-testid=start-session]', '.reprise-app p'];
  const quiet = await stylesOf(page, apps);
  expect(await stylesOf(page, obsidians)).toEqual(before);

  await page.evaluate(async () => {
    const { customCss } = (
      window as unknown as {
        app: {
          customCss: {
            readSnippets(): Promise<void>;
            setCssEnabledStatus(name: string, on: boolean): void;
          };
        };
      }
    ).app;
    await customCss.readSnippets();
    customCss.setCssEnabledStatus('loud', true);
  });
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(255, 0, 0)');
  expect(await stylesOf(page, apps)).toEqual(quiet);
});

test('the looks work inside a tab, typefaces included, and the choice is still there on the next opening', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  const box = page.getByTestId('reprise-app');
  await expect(box).toHaveAttribute('data-theme', 'folio');
  await expect(box).toHaveCSS('background-color', 'rgb(245, 240, 232)');
  const faces = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
  });
  for (const family of ['Cormorant Garamond', 'DM Mono']) expect(faces.join()).toContain(family);

  await obsidian.show('settings/look');
  await page.getByTestId('look-paper').click();
  await expect(box).toHaveAttribute('data-theme', 'paper');
  await obsidian.closeTabs();
  await obsidian.openApp();
  await expect(box).toHaveAttribute('data-theme', 'paper');
});

test('the app goes light and dark with Obsidian, at once and wherever it is shown, until its owner says otherwise', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const app = page.getByTestId('reprise-app');
  await obsidian.turn('dark');
  // The very first picture of the app has the right look: nothing has to be loaded for that.
  await page.evaluate(() => {
    const seen = new Set<string>();
    (window as unknown as { seen: Set<string> }).seen = seen;
    const look = () => {
      const root = document
        .querySelector('.reprise-view > div')
        ?.shadowRoot?.querySelector<HTMLElement>('.reprise-app');
      if (root) seen.add(root.dataset.theme ?? 'none');
      requestAnimationFrame(look);
    };
    look();
  });
  await obsidian.openApp();
  await expect(app).toHaveCSS('background-color', 'rgb(26, 18, 8)');
  expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toEqual(
    ['nocturne'],
  );

  await obsidian.turn('light');
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await expect(app).toHaveCSS('background-color', 'rgb(245, 240, 232)');

  // Another look for the dark: it is worn when Obsidian is dark, and only then.
  await obsidian.show('settings/look');
  await page.getByTestId('look-ember').click();
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await obsidian.turn('dark');
  await expect(app).toHaveAttribute('data-theme', 'ember');
  // Always light, whatever Obsidian does.
  await page.getByTestId('scheme-light').click();
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await obsidian.turn('light');
  await obsidian.turn('dark');
  await page.waitForTimeout(300);
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await page.getByTestId('scheme-follow').click();
  await expect(app).toHaveAttribute('data-theme', 'ember');

  // The button in the corner turns the light on in the app, and leaves Obsidian as it is.
  await obsidian.show('');
  const flip = page.getByTestId('flip-scheme');
  await expect(flip).toHaveAccessibleName('Switch to light');
  await flip.click();
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await expect(page.locator('body.theme-dark')).toBeVisible();
  // Pressed again the two agree, and from then on they go together.
  await flip.click();
  await expect(app).toHaveAttribute('data-theme', 'ember');
  await obsidian.turn('light');
  await expect(app).toHaveAttribute('data-theme', 'folio');
  await obsidian.turn('dark');
  await expect(app).toHaveAttribute('data-theme', 'ember');

  // In a window of its own as well.
  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = (await opened).getByTestId('reprise-app');
  await expect(own).toHaveAttribute('data-theme', 'ember');
  await obsidian.turn('light');
  await expect(own).toHaveAttribute('data-theme', 'folio');
});

test('in a window of its own the app draws, answers keys, and times taps by the right clock', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('settings/app');
  await page.getByTestId('opens-in-window').check();
  await expect.poll(() => obsidian.read('.obsidian/plugins/reprise/data.json')).toContain('window');
  await obsidian.closeTabs();

  const opened = page.context().waitForEvent('page');
  await obsidian.icon.click();
  const own = await opened;
  await expect(own.getByTestId('home')).toBeVisible();
  await expect(obsidian.tabs).toHaveCount(0);
  await expect(own.getByTestId('reprise-app')).toHaveCSS('background-color', 'rgb(245, 240, 232)');
  const faces = await own.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
  });
  expect(faces.join()).toContain('Cormorant Garamond');

  // The computer's keys are answered in this window, and no longer in the first one.
  await obsidian.show('practise/reading.treble.60');
  const tryIt = own.getByTestId('try-it');
  await expect(own.getByTestId('drill')).toBeVisible();
  if (await tryIt.isVisible()) await tryIt.click();
  await page.keyboard.press('c');
  await expect(own.getByTestId('outcome')).toHaveCount(0);
  await own.getByTestId('drill').click({ position: { x: 5, y: 5 } });
  await own.keyboard.press('c');
  await expect(own.getByTestId('outcome')).toBeVisible();

  // This window's clock began later than the one the app runs on. Taps made exactly on the beat are judged so.
  const apart = await own.evaluate(
    () => performance.timeOrigin - (window.opener as Window).performance.timeOrigin,
  );
  expect(apart).toBeGreaterThan(1000);
  await obsidian.show('practise/rhythm.pulse');
  const rhythm = own.getByTestId('drill-tap-rhythm');
  await expect(own.getByTestId('drill')).toBeVisible();
  if (await tryIt.isVisible()) await tryIt.click();
  await expect(rhythm).toBeVisible();
  const timeline = patternTimeline(
    (await rhythm.getAttribute('data-meter'))!,
    (await rhythm.getAttribute('data-pattern'))!,
    Number(await rhythm.getAttribute('data-bpm')),
  );
  await own.getByTestId('start-run').click();
  await perform(
    own,
    'drill-tap-rhythm',
    timeline.onsets.map((o) => ({ at: o.ms, kind: 'tap' as const })),
  );
  await expect(own.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  const last = (await storedEvents(page, VAULT_DATABASE))
    .filter((e) => e.type === 'attempt')
    .at(-1)!;
  expect(last.data).toMatchObject({ skill: 'rhythm.pulse', correct: true });

  // The icon brings that window forward instead of opening another.
  await obsidian.icon.click();
  await page.waitForTimeout(500);
  expect(page.context().pages().length).toBe(2);
});

test('a tab that is moved into a window of its own while a drill is open goes on there', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('practise/reading.treble.60');
  const drill = page.getByTestId('drill');
  await expect(drill).toBeVisible();
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();

  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = await opened;
  // The same drill, as it was: not started again, and not left behind.
  await expect(own.getByTestId('answer-C')).toBeVisible();
  await expect(own.getByTestId('try-it')).toHaveCount(0);
  await expect(drill).toHaveCount(0);
  const faces = await own.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
  });
  expect(faces.join()).toContain('DM Mono');
  await own.getByTestId('drill').click({ position: { x: 5, y: 5 } });
  await own.keyboard.press('c');
  await expect(own.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
});

test('there is one tab: a second one closes itself, and the first comes to the front as it was', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('songs');
  await obsidian.command('workspace:split-vertical');
  await expect(obsidian.tabs).toHaveCount(1);
  await expect(page.getByTestId('songs')).toBeVisible();
  // An earlier version left several behind. Obsidian puts them all back when it starts, and one stays.
  await obsidian.quit();
  const layout = JSON.parse(obsidian.read('.obsidian/workspace.json')!) as {
    main: { children: { children: { id: string }[] }[] };
  };
  const [tabs] = layout.main.children;
  const ours = tabs!.children.at(-1)!;
  for (const n of [1, 2, 3]) tabs!.children.push({ ...ours, id: `${ours.id.slice(0, -1)}${n}` });
  obsidian.write('.obsidian/workspace.json', JSON.stringify(layout));
  const again = await obsidian.start();
  await expect(again.getByTestId('reprise-app')).toHaveCount(1);
  await expect(obsidian.tabs).toHaveCount(1);
});

test('the icon opens one tab at once, however busy Obsidian is and however often it is clicked', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // Obsidian reads files one after the other. Another plugin has asked for a great many of them.
  await page.evaluate(() => {
    type Queue = { queue(job: () => Promise<unknown>): unknown };
    const { app } = window as unknown as { app: { vault: { adapter: Queue } } };
    void app.vault.adapter.queue(() => new Promise((resolve) => setTimeout(resolve, 9000)));
  });
  const found = await obsidian.icon.evaluate(async (icon) => {
    const since = performance.now();
    for (let i = 0; i < 10; i += 1) (icon as HTMLElement).click();
    const tab = () => document.querySelector('.reprise-view');
    while (!tab()) await new Promise((resolve) => setTimeout(resolve, 5));
    return { said: tab()!.textContent, after: performance.now() - since };
  });
  expect(found.said).toBe('Opening Reprise…');
  expect(found.after).toBeLessThan(500);
  await expect(page.getByTestId('home')).toBeVisible({ timeout: 4000 });
  await expect(obsidian.tabs).toHaveCount(1);
});

test('the microphone, the cable and the click work inside Obsidian', async ({ obsidian }) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await installMic(page, 'now');
  await installMidi(page, 'now');
  await obsidian.openApp();
  await obsidian.show('setup');
  // Obsidian allows the cable without asking, so a keyboard that is plugged in is simply there.
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await midiSend(page, [0x90, 64, 90]);
  await expect(page.getByTestId('midi-last')).toContainText('E4');

  await page.getByTestId('mic-start').click();
  await expect(page.getByTestId('mic-state')).toHaveText('Listening.');
  await micPlay(page, [{ hz: 261.63, at: 0, dur: 4 }]);
  const note = page.getByTestId('mic-note');
  await expect(note).toHaveAttribute('data-midi', '60');
  expect(Math.abs(Number(await note.getAttribute('data-cents')))).toBeLessThan(10);
  await page.waitForTimeout(4200);
  await micPlay(page, [{ hz: hz(69), at: 0, dur: 2 }]);
  await expect(note).toHaveAttribute('data-midi', '69');

  // Two bars played over the cable, in time with the click.
  const skill = 'song.stepping-stones.time.1-2';
  await obsidian.show(`practise/${skill}`);
  const drill = page.getByTestId('drill-play-time');
  await expect(page.getByTestId('drill')).toBeVisible();
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();
  const timeline = skillTimeline(skill, Number(await drill.getAttribute('data-bpm')));
  await page.getByTestId('start-run').click();
  await perform(
    page,
    'drill-play-time',
    timeline.onsets.map((o) => ({ at: o.ms, kind: 'midi' as const, bytes: [0x90, o.midi!, 80] })),
  );
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  const last = (await storedEvents(page, VAULT_DATABASE))
    .filter((e) => e.type === 'attempt')
    .at(-1)!;
  expect(last.data).toMatchObject({ skill, correct: true, source: 'midi' });
});

test('every screen opens in a tab, every link leads somewhere, and nothing is wider than the tab', async ({
  obsidian,
}) => {
  // (They are more than six hundred by now.)
  test.setTimeout(240_000);
  const { page } = obsidian;
  await obsidian.openApp();
  const seen = new Set<string>();
  const wide: string[] = [];
  obsidian.web.answer = plenty;
  // One pattern of chords leads to another, and each of them to songs that have it: a few of each will do.
  const some = new Map<string, number>();
  const isEnough = (path: string) => {
    const [name] = path.split('/') as [string];
    if (path === name || !['chords', 'walk', 'add'].includes(name)) return false;
    some.set(name, (some.get(name) ?? 0) + 1);
    return some.get(name)! > 5;
  };
  let frontier = [
    ...['', 'bring', 'bring/sing', 'beats', 'songs', 'song/stepping-stones', 'about', 'setup'],
    ...['add', 'write', 'edit/stepping-stones', ...SETTINGS],
  ];
  for (let depth = 0; depth < 3; depth += 1) {
    const next: string[] = [];
    for (const path of frontier) {
      if (seen.has(path) || isEnough(path)) continue;
      seen.add(path);
      await obsidian.show(path);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      expect(await page.locator('main[data-testid^="missing"]').count(), path).toBe(0);
      const app = page.getByTestId('reprise-app');
      if (await app.evaluate((el) => el.scrollWidth > el.clientWidth)) wide.push(path);
      const links = await page
        .locator('main a[href]')
        .evaluateAll((els) => els.map((el) => el.getAttribute('href')!));
      // Either a screen of the app, or a full address that Obsidian opens in the browser.
      for (const link of links) expect(link, path).toMatch(/^(#\/|https:\/\/)/);
      next.push(...links.filter((l) => l.startsWith('#/')).map((l) => l.slice(2)));
    }
    frontier = [...new Set(next)].filter((p) => !seen.has(p));
  }
  expect(wide).toEqual([]);
  expect(seen.size).toBeGreaterThan(20);
  expect([...seen].filter((path) => path.startsWith('licences/')).length).toBe(6);
  await obsidian.show('licences/third-party');
  for (const name of ['preact', 'dexie', 'abcjs', 'ts-fsrs'])
    await expect(page.getByTestId('licence')).toContainText(new RegExp(`^${name} \\d`, 'm'));
});

test('in a pane that is narrower than its window nothing is pressed together: the app goes by the room it has, not by the window', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const app = page.getByTestId('reprise-app');
  const longName = 'the girl from ipanema garota de ipanema astrud gilberto and stan getz';
  for (const wide of [1500, 1000]) {
    await page.setViewportSize({ width: wide, height: 820 });
    if (wide === 1500) {
      await obsidian.openApp();
      await obsidian.openNote('A note.md', 'beside');
    }
    // A web page of its own would have room to spare in such a window. The pane has half of it.
    const pane = (await app.boundingBox())!.width;
    expect(pane, `${wide}`).toBeLessThan(0.62 * wide);
    expect(pane, `${wide}`).toBeGreaterThan(280);
    for (const path of [
      'add',
      'add/all caps',
      `add/${longName}`,
      '',
      'songs',
      'bring',
      'beats',
      // Rows of words beside a picture, a switch, a bar or a button.
      'recording',
      'hits',
      'write',
      'settings/sessions',
    ]) {
      await obsidian.show(path);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await squeezed(page, app), `${wide} px, "${path}"`).toEqual([]);
      if (path.startsWith('add'))
        expect(await stepsAmiss(page, app), `${wide} px, "${path}"`).toEqual([]);
    }
  }
});

test('on a phone the app fits above Obsidian’s own bar, with nothing out of reach', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await page.setViewportSize({ width: 390, height: 780 });
  await Promise.all([
    page.waitForEvent('load'),
    page.evaluate(() =>
      (window as unknown as { app: { emulateMobile(on: boolean): void } }).app.emulateMobile(true),
    ),
  ]);
  await obsidian.ready();
  await expect(page.locator('body.is-phone')).toBeVisible();
  await obsidian.command('reprise:open');
  await expect(page.getByTestId('home')).toBeVisible();
  // There is one place for it on a phone, so there is nothing to choose.
  await obsidian.show('settings/app');
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(page.getByTestId('opening-card')).toHaveCount(0);

  const app = page.getByTestId('reprise-app');
  for (const path of [
    '',
    'today',
    'week',
    'stuck',
    'bring',
    'bring/sing',
    'beats',
    'songs',
    'song/small-waltz',
    'add',
    'add/clair de lune',
    'write',
    'edit/small-waltz',
    'time',
    'listen',
    ...SETTINGS,
    'practise/keys.treble.60',
    'skills',
    'skills/keys.treble.60',
    'look/keys.treble.60',
    'about',
    'why',
    'why/octave',
  ]) {
    await obsidian.show(path);
    await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
    const over = ['today', 'week', 'stuck', 'skills/keys.treble.60'].includes(path);
    if (over) await expect(page.locator('[data-testid^="sheet-"][role="dialog"]')).toBeVisible();
    // Scrolled to the end, the last thing on the screen is a finger's width clear of the bar that floats over the bottom.
    const { wide, gap } = await app.evaluate((el, sheet) => {
      const scrolls = sheet ? el.querySelector('.sheet-over')! : el;
      scrolls.scrollTop = scrolls.scrollHeight;
      const page = el.querySelector(sheet ? '.sheet' : 'main')!;
      const last = page.lastElementChild!.getBoundingClientRect();
      const bar = document.querySelector('.mobile-navbar')?.getBoundingClientRect();
      return {
        wide: scrolls.scrollWidth - scrolls.clientWidth,
        gap: bar && bar.height > 0 ? bar.top - last.bottom : null,
      };
    }, over);
    expect(wide, path).toBeLessThanOrEqual(0);
    expect(gap, path).not.toBeNull();
    expect(gap!, path).toBeGreaterThanOrEqual(44);
    // And no words are pressed into a narrow column or broken in two.
    expect(await squeezed(page, app), path).toEqual([]);
  }

  // In a drill, what is pressed stands above that bar from the start, and stays there while the beat runs.
  const skill = 'song.small-waltz.time.0-4';
  await obsidian.show(`practise/${skill}`);
  await expect(page.locator('.notation svg').first()).toBeVisible();
  const above = (testId: string) =>
    page.getByTestId(testId).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const bar = document.querySelector('.mobile-navbar')!.getBoundingClientRect();
      const around = el.getRootNode() as ShadowRoot;
      const met = around.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return { clear: bar.top - box.bottom, top: Math.round(box.top), met: el.contains(met) };
    });
  expect(await above('start-run')).toMatchObject({ met: true });
  const key = await above('key-60');
  expect(key.met).toBe(true);
  expect(key.clear).toBeGreaterThanOrEqual(0);
  const drill = page.getByTestId('drill-play-time');
  const timeline = skillTimeline(skill, Number(await drill.getAttribute('data-bpm')));
  await page.getByTestId('start-run').click();
  await perform(
    page,
    'drill-play-time',
    timeline.onsets.slice(0, 5).map((onset) => ({ at: onset.ms, kind: 'key', midi: onset.midi! })),
  );
  expect(await above('key-60')).toEqual(key);
  // The notes have come up above what is pressed. (The mark under the note to play is drawn anew with each note.)
  await expect
    .poll(() =>
      app.evaluate((el) => {
        const mark = el.querySelector('.notation .n-cue-current')?.getBoundingClientRect();
        const dock = el.querySelector('.dock')!.getBoundingClientRect();
        return !!mark && mark.top > 0 && mark.bottom <= dock.top + 1;
      }),
    )
    .toBe(true);

  // A page of music is written with the keys above that bar as well, and with the staff in sight.
  await obsidian.show('write');
  await page.getByTestId('head-close').click();
  await expect.poll(async () => (await above('key-60')).clear).toBeGreaterThanOrEqual(0);
  await page.getByTestId('key-60').click();
  await expect(page.getByTestId('caret')).toBeVisible();
  for (const part of ['key-60', 'key-83', 'shape-1', 'finish', 'tab-bars'])
    expect((await above(part)).met, part).toBe(true);
  const staff = await app.evaluate((el) => {
    const sheet = el.querySelector('.sheet-view')!.getBoundingClientRect();
    const caret = el.querySelector('[data-testid=caret]')!.getBoundingClientRect();
    return Math.min(
      caret.top - Math.max(sheet.top, el.getBoundingClientRect().top),
      sheet.bottom - caret.bottom,
    );
  });
  expect(staff).toBeGreaterThanOrEqual(0);
  await obsidian.show('');
});

test('an engine too old for the app is told so, in words that say what to do', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await page.evaluate(() => {
    CSS.supports = () => false;
  });
  await obsidian.icon.click();
  await expect(page.locator('.reprise-says')).toContainText('newest installer');
  await expect(page.getByTestId('home')).toHaveCount(0);
  // It is written in the console as well, where someone helping would look.
  expect(obsidian.errors.splice(0).join()).toContain('too old');
});
