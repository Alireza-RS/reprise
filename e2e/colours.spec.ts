// A learner's own colours on top of a look, and the way to the settings where
// they are chosen. What is claimed about colours is read from the browser,
// which has worked out what is really drawn.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { contrast, PAINTS, paintNamed, toHex } from '../src/app/colours';
import { LOOKS } from '../src/app/looks';
import {
  answerNote,
  choose,
  installClock,
  keptSettings,
  openFresh,
  travelDays,
  wear,
} from './helpers';
import { installWeb } from './web';

const PAINT_IDS = PAINTS.flatMap((group) => group.paints.map((paint) => paint.id));

/** What the page and its text are drawn in, as codes. */
const drawn = async (page: Page) => {
  const found = await page.evaluate(() => {
    const root = document.documentElement;
    return {
      look: root.dataset.theme,
      paper: getComputedStyle(root).backgroundColor,
      ink: getComputedStyle(document.body).color,
      scheme: getComputedStyle(root).colorScheme,
      bar: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content,
    };
  });
  return { ...found, paper: toHex(found.paper), ink: toHex(found.ink) };
};

/** The colours of the learner's own that are in the record, for one look. */
const kept = async (page: Page, look: string) => (await keptSettings(page)).colours?.[look] ?? {};

/**
 * What a colour field tells the page while the browser's own window with the
 * colours is open: an "input" for every colour on the way, a "change" at the end.
 */
const say = (field: Locator, kind: 'input' | 'change', colour: string) =>
  field.evaluate(
    (el, { type, value }) => {
      (el as HTMLInputElement).value = value;
      el.dispatchEvent(new Event(type, { bubbles: true }));
    },
    { type: kind, value: colour },
  );

/** Puts functions into the page that say which colours are really seen, whatever words a stylesheet has for them. */
async function installReader(page: Page) {
  await page.addInitScript(() => {
    type Colour = readonly [number, number, number, number];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    const known = new Map<string, Colour>();
    const read = (colour: string): Colour => {
      const before = known.get(colour);
      if (before) return before;
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = colour;
      pen.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
      const out = [r!, g!, b!, a! / 255] as const;
      known.set(colour, out);
      return out;
    };
    const over = (top: Colour, below: Colour): Colour => {
      const mix = (i: 0 | 1 | 2) => top[i] * top[3] + below[i] * (1 - top[3]);
      return [mix(0), mix(1), mix(2), 1];
    };
    const behind = (el: Element | null): Colour => {
      if (!el) return [255, 255, 255, 1];
      const own = read(getComputedStyle(el).backgroundColor);
      return own[3] === 1 ? own : over(own, behind(el.parentElement));
    };
    const light = ([r, g, b]: Colour) => {
      const [x, y, z] = [r, g, b].map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    /** How far the text of an element is from what is behind it. */
    const contrastOf = (el: Element) => {
      const ground = behind(el);
      const [a, b] = [light(over(read(getComputedStyle(el).color), ground)), light(ground)];
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    };
    Object.assign(window, { contrastOf });
  });
}

/** How far the text of an element is from what is really behind it. */
const contrastIn = (el: Locator) =>
  el.evaluate((node) =>
    (window as unknown as { contrastOf(el: Element): number }).contrastOf(node),
  );

/** Every text on the page that is too close to what is really behind it. Large type may be fainter than the rest. */
function faintTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const { contrastOf } = window as unknown as { contrastOf(el: Element): number };
    const out = new Set<string>();
    for (const el of document.querySelectorAll<HTMLElement>('main *')) {
      const text = [...el.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent!.trim())
        .join(' ')
        .trim();
      if (!text || !el.getClientRects().length) continue;
      if (getComputedStyle(el).visibility === 'hidden') continue;
      // Samples are drawn in looks and colours of their own, and what is switched off is meant to be faint.
      if (el.closest('[aria-hidden=true], svg, :disabled')) continue;
      if (el.closest('[data-theme]') !== document.documentElement) continue;
      const { fontSize, fontWeight } = getComputedStyle(el);
      const size = parseFloat(fontSize);
      const least = size >= 24 || (size >= 18.6 && Number(fontWeight) >= 700) ? 3 : 4.5;
      const ratio = contrastOf(el);
      if (ratio < least - 0.02)
        out.add(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()}.${el.className}: ${text}`);
    }
    return [...out];
  });
}

test.beforeEach(({ page }) => installReader(page));

test('a colour is worn by the whole app while it is being chosen, and kept once it is', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/settings/colours');
  const field = page.getByTestId('colour-paper');
  await expect(field).toHaveValue('#f5f0e8');
  for (const colour of ['#ffe0b0', '#ffd090']) {
    await say(field, 'input', colour);
    await expect.poll(() => drawn(page)).toMatchObject({ paper: colour, bar: colour });
    await expect(page.getByTestId('code-paper')).toHaveValue(colour);
  }
  expect(await kept(page, 'folio')).toEqual({});

  // The page is left before anything was chosen: then nothing was.
  await page.goto('./#/songs');
  await expect.poll(() => drawn(page)).toMatchObject({ paper: '#f5f0e8', bar: '#f5f0e8' });

  await page.goto('./#/settings/colours');
  await say(field, 'input', '#ffe0b0');
  await say(field, 'change', '#ffe0b0');
  await expect.poll(() => kept(page, 'folio')).toEqual({ paper: '#ffe0b0' });
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  expect(await drawn(page)).toMatchObject({ look: 'folio', paper: '#ffe0b0', ink: '#1a1208' });
});

test('a colour can be typed as a code, short or long, and what is no colour changes nothing', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/settings/colours');
  const code = page.getByTestId('code-ink');
  const type = async (text: string) => {
    await code.fill(text);
    await code.press('Enter');
  };
  await expect(code).toHaveValue('#1a1208');
  await type('#036');
  await expect.poll(() => kept(page, 'folio')).toEqual({ ink: '#003366' });
  await expect(code).toHaveValue('#003366');
  await expect(page.getByTestId('colour-ink')).toHaveValue('#003366');
  await type('0A2B4C');
  await expect.poll(() => kept(page, 'folio')).toEqual({ ink: '#0a2b4c' });
  for (const nonsense of ['green', '#12', '', '#0a2b4g']) {
    await type(nonsense);
    await code.blur();
    await expect(code, nonsense).toHaveValue('#0a2b4c');
  }
  expect(await kept(page, 'folio')).toEqual({ ink: '#0a2b4c' });
  // Typed as the look has it: then it is the look's again, and there is nothing to go back from.
  await expect(page.getByTestId('back-ink')).toHaveText('Back to Folio’s');
  await type('#1a1208');
  await expect.poll(() => kept(page, 'folio')).toEqual({});
  await expect(page.getByTestId('back-ink')).toHaveCount(0);
  expect(await drawn(page)).toMatchObject({ ink: '#1a1208' });
});

test('the pipette takes the colour of what is clicked, and Escape leaves everything as it was', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The browser's own pipette needs a real screen. Here a stand-in answers as that one does.
  await page.addInitScript(() => {
    const window_ = window as unknown as Record<string, unknown>;
    window_.EyeDropper = class {
      open() {
        return new Promise((resolve, reject) => {
          window_.clickOn = (sRGBHex: string) => resolve({ sRGBHex });
          window_.escape = () => reject(new DOMException('Cancelled', 'AbortError'));
        });
      }
    };
  });
  await openFresh(page);
  await page.goto('./#/settings/colours');
  const pipette = page.getByTestId('pipette-card');
  await expect(page.getByTestId('colours')).toContainText('The pipette copies the colour');
  await expect(page.locator('.pipette')).toHaveCount(PAINT_IDS.length);
  const clickOn = (colour: string) =>
    page.evaluate((c) => (window as unknown as { clickOn(c: string): void }).clickOn(c), colour);

  await pipette.click();
  await expect(pipette).toHaveClass(/\bon\b/);
  await clickOn('#FFF8E1');
  await expect.poll(() => kept(page, 'folio')).toEqual({ card: '#fff8e1' });
  await expect(pipette).not.toHaveClass(/\bon\b/);
  // On some systems the browser gives the same thing in other words.
  await pipette.click();
  await clickOn('rgba(250, 240, 230, 1)');
  await expect.poll(() => kept(page, 'folio')).toEqual({ card: '#faf0e6' });

  await pipette.click();
  await page.evaluate(() => (window as unknown as { escape(): void }).escape());
  await expect(pipette).not.toHaveClass(/\bon\b/);
  await expect(page.getByTestId('code-card')).toHaveValue('#faf0e6');
  expect(await kept(page, 'folio')).toEqual({ card: '#faf0e6' });
  expect(errors).toEqual([]);
});

test('where the browser has no pipette, as on a phone, nothing speaks of one', async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as unknown as { EyeDropper?: unknown }).EyeDropper;
  });
  await openFresh(page);
  await page.goto('./#/settings/colours');
  await expect(page.getByTestId('colour-paper')).toBeVisible();
  await expect(page.locator('.pipette')).toHaveCount(0);
  await expect(page.getByTestId('settings')).not.toContainText(/pipette/i);
});

test('every colour has a part in the picture, and clicking the part leads to its row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 620 });
  await openFresh(page);
  await page.goto('./#/settings/colours');
  const picture = page.getByTestId('colour-sample');
  const parts = await picture.evaluate((el) =>
    [el, ...el.querySelectorAll('[data-paint]')].map((part) => part.getAttribute('data-paint')),
  );
  expect([...new Set(parts)].sort()).toEqual([...PAINT_IDS].sort());
  for (const id of PAINT_IDS) {
    // The top left corner of a part is its own, whatever lies on it.
    const part = id === 'paper' ? picture : picture.locator(`[data-paint="${id}"]`).first();
    await part.click({ position: { x: 3, y: 3 } });
    const row = page.getByTestId(`paint-${id}`);
    await expect(row, id).toHaveClass(/\blit\b/);
    await expect(page.locator('.paint.lit')).toHaveCount(1);
    await expect(page.getByTestId(`colour-${id}`), id).toBeFocused();
    await expect(page.getByTestId(`colour-${id}`), id).toBeInViewport({ ratio: 0.9 });
    await page.keyboard.press('Escape');
  }
});

test('a colour that is hard to read is told, with the nearest shade that is not, and undone in one press', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/settings/colours');
  await expect(page.getByTestId('colour-faults')).toHaveCount(0);
  const set = async (paint: string, colour: string) => {
    await page.getByTestId(`code-${paint}`).fill(colour);
    await page.getByTestId(`code-${paint}`).press('Enter');
    await expect.poll(async () => (await kept(page, 'folio'))[paint]).toBe(colour);
  };
  await set('ink', '#c9b79c');
  const fault = page.getByTestId('fault-ink');
  // The number that is said is the one the browser draws.
  const seen = await drawn(page);
  const ratio = contrast(seen.ink!, seen.paper!).toFixed(1);
  await expect(fault).toContainText(`Hard to read on the page. The contrast is ${ratio},`);
  await expect(page.getByTestId('colour-faults')).toContainText(paintNamed('ink').name);
  // That it cannot be read is said where it can be.
  expect(await page.getByTestId('colour-faults').evaluate((el) => getComputedStyle(el).color)).toBe(
    'rgb(26, 18, 8)',
  );

  await page.getByTestId('mend-ink').click();
  await expect(fault).toHaveCount(0);
  await expect(page.getByTestId('colour-faults')).toHaveCount(0);
  const mended = await drawn(page);
  expect(contrast(mended.ink!, mended.paper!)).toBeGreaterThanOrEqual(4.5);
  // (On the box of a wrong answer, the darkest ground there is for it, it is then 4.5.)
  expect(contrast(mended.ink!, mended.paper!)).toBeLessThan(8);
  expect(await faintTexts(page)).toEqual([]);
  await page.getByTestId('colours-undo').click();
  await expect.poll(async () => (await kept(page, 'folio')).ink).toBe('#c9b79c');
  await page.getByTestId('colours-undo').click();
  await expect.poll(() => kept(page, 'folio')).toEqual({});
  await expect(page.getByTestId('colours-undo')).toHaveCount(0);

  // One dark page under everything that was made for a light one, and one press that puts it right.
  await set('paper', '#20242c');
  await expect(page.getByTestId('colour-faults')).toBeVisible();
  expect((await faintTexts(page)).length).toBeGreaterThan(5);
  await page.getByTestId('mend-all').click();
  await expect(page.getByTestId('colour-faults')).toHaveCount(0);
  // The page is as it was chosen, and the panels, which nobody had chosen, have gone along with it.
  const { paper, card } = (await kept(page, 'folio')) as { paper: string; card: string };
  expect(paper).toBe('#20242c');
  expect(contrast(card, paper)).toBeLessThan(1.6);
  expect(await drawn(page)).toMatchObject({ paper: '#20242c', bar: '#20242c', scheme: 'dark' });
  expect(await faintTexts(page)).toEqual([]);
  // A light panel on it by the learner's own choice: no text fits both, and that is all that can be said.
  await set('card', '#f0f0f0');
  await expect(page.getByTestId('colour-faults')).toContainText('Make those two more alike');
  await expect(page.getByTestId('mend-all')).toHaveCount(0);
  await expect(page.getByTestId('mend-ink')).toHaveCount(0);
  // And back to how the look was made.
  await page.getByTestId('colours-original').click();
  await expect.poll(() => kept(page, 'folio')).toEqual({});
  await expect(page.getByTestId('colours-original')).toBeDisabled();
  expect(await drawn(page)).toMatchObject({ paper: '#f5f0e8', scheme: 'light' });
});

test('what the app calls readable is readable on its pages, with colours nobody planned for', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installClock(page);
  await openFresh(page);
  await installWeb(page);
  // A little practice, so that the pages have something to say: one right answer and one wrong.
  await page.goto('./#/practise/reading.treble.60');
  await answerNote(page, 'C');
  await expect(page.locator('.verdict-mark')).toBeVisible();
  await page.goto('./#/');
  await travelDays(page, 3);
  const wild: Record<string, Record<string, string>> = {
    folio: {
      paper: '#ffd9e8',
      card: '#c4f0d0',
      accent: '#ffe000',
      main: '#ffef9f',
      edge: '#ffd9e8',
    },
    charcoal: {
      paper: '#2b0a3d',
      card: '#0a3d2b',
      link: '#5a2a7a',
      primary: '#f5f5dc',
      rust: '#fefefe',
    },
  };
  for (const [look, own] of Object.entries(wild)) {
    await wear(page, look);
    await choose(page, { colours: { [look]: own } });
    await expect(page.getByTestId('colour-faults')).toBeVisible();
    await page.getByTestId('mend-all').click();
    await expect(page.getByTestId('colour-faults')).toHaveCount(0);
    const faint: string[] = [];
    for (const path of [
      '',
      'today',
      'stuck',
      'songs',
      'add/clair%20de%20lune',
      'write',
      'edit/small-waltz',
      'drums/small-waltz',
      'guitar',
      'settings/sessions',
      'settings/time',
      'settings/keys',
      'settings/colours',
      'roadmap',
      'why',
      'why/octave',
      'time',
      'practise/reading.treble.62',
    ]) {
      await page.goto(`./#/${path}`);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      if (path.startsWith('practise')) {
        await answerNote(page, 'C');
        await expect(page.locator('.verdict-mark')).toBeVisible();
      }
      await page.waitForTimeout(350); // until nothing fades in any more
      for (const text of await faintTexts(page)) faint.push(`${look} ${path || 'home'}: ${text}`);
    }
    expect(faint).toEqual([]);
  }
});

test('colours belong to one look: the others keep theirs, and light and dark each have their own', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openFresh(page);
  await page.goto('./#/settings/colours');
  const colours = page.getByTestId('colours');
  // It opens at the look that is worn, and the other is one press away.
  await expect(colours).toHaveAttribute('data-look', 'folio');
  await choose(page, { colours: { folio: { paper: '#e8f0e0' }, nocturne: { paper: '#0a1420' } } });
  await expect(colours).toHaveAttribute('data-look', 'nocturne');
  await expect(page.getByTestId('code-paper')).toHaveValue('#0a1420');
  expect(await drawn(page)).toMatchObject({ look: 'folio', paper: '#e8f0e0', scheme: 'light' });
  await page.getByTestId('flip-scheme').click();
  await expect
    .poll(() => drawn(page))
    .toMatchObject({ look: 'nocturne', paper: '#0a1420', bar: '#0a1420', scheme: 'dark' });

  // Each look is shown in the row of looks as it would be worn.
  await page.goto('./#/settings/look');
  const sample = async (id: string) =>
    toHex(
      await page.getByTestId(`look-${id}`).evaluate((el) => getComputedStyle(el).backgroundColor),
    );
  await expect(page.getByTestId('look-nocturne')).toBeVisible();
  expect(await sample('nocturne')).toBe('#0a1420');
  expect(await sample('ember')).toBe('#1d1a17');
  await page.getByTestId('look-ember').click();
  await expect.poll(() => drawn(page)).toMatchObject({ look: 'ember', paper: '#1d1a17' });
  await page.getByTestId('look-nocturne').click();
  await expect.poll(() => drawn(page)).toMatchObject({ look: 'nocturne', paper: '#0a1420' });
});

test('own colours are on the page before the app itself has started, by day and by night', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openFresh(page);
  await choose(page, {
    colours: { folio: { paper: '#e8f0e0', ink: '#102030' }, nocturne: { paper: '#0a1420' } },
  });
  const client = await page.context().newCDPSession(page);
  await client.send('ServiceWorker.enable');
  await client.send('Network.enable');
  await client.send('ServiceWorker.stopAllWorkers');
  await client.send('Network.setBypassServiceWorker', { bypass: true });
  let held = 0;
  await page.route(/\/assets\/.*\.js$/, (route) => {
    held += 1;
    return route.abort();
  });
  for (const [scheme, wanted] of [
    ['light', { look: 'folio', paper: '#e8f0e0', ink: '#102030' }],
    ['dark', { look: 'nocturne', paper: '#0a1420', ink: '#ede8dc' }],
  ] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    held = 0;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => held).toBeGreaterThan(0);
    await expect(page.locator('main')).toHaveCount(0);
    expect(await drawn(page)).toMatchObject(wanted);
  }
});

test('own colours are part of the learner’s default, and of the record', async ({ page }) => {
  await openFresh(page);
  await choose(page, { colours: { folio: { accent: '#2f6f6f' } } });
  await page.getByTestId('default-save').click();
  await expect(page.getByTestId('default-state')).toHaveText('Everything is as you saved it.');
  await choose(page, { colours: { folio: { accent: '#6f2f6f' } } });
  await expect(page.getByTestId('default-state')).toContainText('1 setting differs');
  await page.getByTestId('default-restore').click();
  await expect.poll(() => kept(page, 'folio')).toEqual({ accent: '#2f6f6f' });
  await expect(page.getByTestId('code-accent')).toHaveValue('#2f6f6f');
  await page.getByTestId('default-original').click();
  await expect.poll(() => kept(page, 'folio')).toEqual({});
});

test('the gear leads to the settings from every page, and a link there works a second time', async ({
  page,
}) => {
  await openFresh(page);
  const gear = page.getByTestId('to-settings');
  for (const [width, height] of [
    [1280, 720],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of [
      'songs',
      'song/small-waltz',
      'add',
      'write',
      'edit/small-waltz',
      'drums/small-waltz',
      'setup',
      'roadmap',
      'about',
      'time',
      'instruments',
      'guitar',
      'listen',
      'taste',
      'ear',
      'flow',
      'beats',
      'flow/on/example/tap',
      'chords',
      'hits',
      'chart/hit-3',
      'sheet',
      'recording',
      'walk/grey-morning',
      'why',
      'why/octave',
      'practise/keys.treble.60',
    ]) {
      await page.goto(`./#/${path}`);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      const [a, b] = [
        (await gear.boundingBox())!,
        (await page.getByTestId('flip-scheme').boundingBox())!,
      ];
      const where = `${path} at ${width}`;
      expect(Math.abs(a.y - b.y), where).toBeLessThanOrEqual(1);
      expect(b.x - (a.x + a.width), where).toBeGreaterThanOrEqual(4);
      expect(b.x - (a.x + a.width), where).toBeLessThanOrEqual(12);
      expect(Math.min(a.width, a.height), where).toBeGreaterThanOrEqual(38);
    }
  }
  await expect(gear).toHaveAccessibleName('Settings');
  await gear.click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await expect(gear).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('main')).toHaveAttribute('data-testid', /practise|drill/);

  // From the first page by its own button, which has the word beside the gear.
  await page.goto('./#/');
  await expect(gear).toHaveCount(0);
  await expect(page.getByTestId('link-settings')).toHaveText(/Settings/);
  await page.getByTestId('link-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();

  // Not from the middle of a session, which would end it.
  await page.goto('./#/session');
  await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
  await expect(gear).toHaveCount(0);
  await expect(page.getByTestId('flip-scheme')).toHaveCount(1);

  // The rows of looks have a link to their colours. The address then says so already, and it works again.
  await page.goto('./#/settings/look');
  const settings = page.getByTestId('settings');
  for (let i = 0; i < 2; i += 1) {
    await page.getByTestId('group-look').click();
    await expect(settings).toHaveAttribute('data-group', 'look');
    await page.getByRole('link', { name: 'Change its colours' }).first().click();
    await expect(settings).toHaveAttribute('data-group', 'colours');
    await expect(page.getByTestId('group-colours')).toBeInViewport();
  }
});

test('what is chosen, and what is to be pressed, stays readable under the pointer in every look', async ({
  page,
}) => {
  await openFresh(page);
  for (const look of LOOKS) {
    await wear(page, look.id);
    for (const [path, button] of [
      ['settings/time', page.getByTestId('group-time')],
      ['settings/sound', page.getByTestId('noteVoice').locator('[aria-checked=true]')],
      ['settings/sound', page.getByTestId('hear-it')],
      ['settings/sound', page.getByTestId('group-look')],
      ['songs', page.locator('.button.primary, button.primary').first()],
      ['songs', page.getByTestId('page-home')],
      ['', page.getByTestId('start-session')],
    ] as const) {
      await page.goto(`./#/${path}`);
      await button.hover();
      await page.waitForTimeout(250); // the colour of a button changes over a moment
      expect(await button.evaluate((el) => el.matches(':hover'))).toBe(true);
      const where = `${look.id}: ${await button.innerText()}`;
      expect(await contrastIn(button), where).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test('a slider is filled as far as its knob, however it was set', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/settings/sessions');
  const slider = page.getByTestId('newNotes');
  const filled = () =>
    slider.evaluate((el) => {
      const input = el as HTMLInputElement;
      return [
        Number(getComputedStyle(input).getPropertyValue('--share')),
        (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min)),
      ];
    });
  const expectFilled = async (value: string) => {
    await expect(slider).toHaveValue(value);
    const [share, knob] = await filled();
    expect(share).toBeCloseTo(knob!, 5);
  };
  await expectFilled('3');
  await slider.fill('8');
  await expectFilled('8');
  await page.getByTestId('newNotes-number').fill('1');
  await page.getByTestId('newNotes-number').press('Enter');
  await expectFilled('1');
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expectFilled('2');
  await page.getByTestId('newNotes-usual').click();
  await expectFilled('3');
});
