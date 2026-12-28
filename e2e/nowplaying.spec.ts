// What plays is held at the bottom of the page for as long as it plays: its
// name, a pause, a stop, and how far it has come. And how a learner comes by a
// piece: every find can be heard, says who plays in it, the list can be
// narrowed to one kind of player, and the way to a newer song stands on top.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { find, kindsOf, readCatalogue, searchedPiece, type Kind } from '../src/engine/songs/pieces';
import { installEar, sounded } from './ear';
import { choose, openFresh, stepsAmiss, wear, withDocs } from './helpers';
import { audioNow, installRoom, recordedSound, recordStart } from './room';
import { butTheList, EASY, inKind, installWeb, isFolk, isPrinted, mxl, nothing } from './web';

// Every tune here is made up. A real title is only used to look for it.

/** The white keys from the C below the middle one, three octaves of them. */
const WHITE = [48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83];
const LETTERS = 'C, D, E, F, G, A, B, C D E F G A B c d e f g a b'.split(' ');
const BARS = 64;
/** Two notes a second, up the white keys and round again: every place in it is told by what sounds there. */
const WALK = [
  'X:1',
  'T:A Long Walk',
  'M:4/4',
  'L:1/4',
  'Q:1/4=120',
  'K:C',
  `${Array.from({ length: BARS }, (_, bar) =>
    [0, 1, 2, 3].map((beat) => LETTERS[(4 * bar + beat) % WHITE.length]).join(' '),
  ).join(' | ')} |]`,
  '',
].join('\n');
/** The key that is struck so many seconds into it. */
const keyAt = (seconds: number) => WHITE[Math.round(seconds * 2) % WHITE.length]!;

const CATALOGUE = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).map(
  searchedPiece,
);
const known = (words: string) => find(CATALOGUE, words).items;

/** Every library gives the walk, whatever is asked of it. Folk tunes and printed pages are not there. */
const walkWeb = (page: Page) =>
  installWeb(page, (url) => (isPrinted(url) || isFolk(url) ? 'silence' : inKind(url, WALK)));

const secondsOf = (clock: string) => {
  const [, minutes, seconds] = /^(\d+):(\d\d) /.exec(clock)!;
  return 60 * Number(minutes) + Number(seconds);
};

/** Looks for a song that a library of songs has, and has the first find played. */
async function hearFirst(page: Page) {
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await walkWeb(page);
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('clair de lune jaëll');
  await page.getByTestId('search').click();
  const first = page.getByTestId('free-pieces').locator('.find').first();
  await first.getByTestId('find-hear').click();
  await expect(page.getByTestId('now-playing')).toBeVisible();
  return first;
}

test('what plays is held, taken up where it was, moved to another place, and ended', async ({
  page,
}) => {
  const first = await hearFirst(page);
  const bar = page.getByTestId('now-playing');
  const clock = page.getByTestId('now-clock');
  const pause = page.getByTestId('now-pause');
  const [piece] = known('clair de lune jaëll');
  await expect(page.getByTestId('now-title')).toHaveText(`${piece!.title}, ${piece!.by}`);
  // 64 bars of two seconds each, and the last note rings out.
  await expect(clock).toHaveText(/^0:0\d \/ 2:0[89]$/);
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Stop');
  await expect(pause).toHaveAccessibleName('Pause');

  // It is held. The clock stands, and nothing that was still to come is heard.
  await page.waitForTimeout(2300);
  await pause.click();
  const heldAt = await audioNow(page);
  await expect(pause).toHaveAccessibleName('Go on');
  const stood = (await clock.textContent())!;
  await page.waitForTimeout(250);
  await recordStart(page);
  await page.waitForTimeout(1000);
  expect((await recordedSound(page)).peak).toBeLessThan(0.0005);
  await expect(clock).toHaveText(stood);
  await expect(bar).toBeVisible();
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Go on');
  const before = (await sounded(page)).tones;
  const begun = before.filter(({ at }) => at < heldAt);
  expect(begun.length).toBeGreaterThanOrEqual(4);
  expect(begun.length).toBeLessThanOrEqual(8);
  expect(begun.map(({ midi }) => midi)).toEqual(WHITE.slice(0, begun.length));
  expect(Math.abs(begun[1]!.at - begun[0]!.at - 0.5)).toBeLessThan(0.03);
  // (Far more had been handed to the sound machine than had begun. None of that was heard.)
  expect(before.length).toBeGreaterThan(begun.length + 20);

  // It goes on from there, and not from the beginning.
  await pause.click();
  await expect(pause).toHaveAccessibleName('Pause');
  await page.waitForTimeout(1500);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.02);
  const after = (await sounded(page)).tones;
  const from = WHITE.indexOf(after[0]!.midi);
  // (The note it was held in goes on, and is not struck a second time.)
  expect(from).toBe(begun.length);
  expect(after.slice(0, 8).map(({ midi }) => midi)).toEqual(
    Array.from({ length: 8 }, (_, i) => WHITE[(from + i) % WHITE.length]),
  );
  const gone = secondsOf((await clock.textContent())!) - secondsOf(stood);
  expect(gone).toBeGreaterThanOrEqual(1);
  expect(gone).toBeLessThanOrEqual(3);

  // It is moved to its second minute, and plays what stands there.
  await page.getByTestId('now-where').fill('60');
  await page.waitForTimeout(1300);
  await expect(clock).toHaveText(/^1:0[0-2] \/ 2:0[89]$/);
  const moved = (await sounded(page)).tones;
  expect(moved.slice(0, 6).map(({ midi }) => midi)).toEqual(
    [0, 1, 2, 3, 4, 5].map((i) => keyAt(60 + i / 2)),
  );

  // And it is ended: the bar goes, and nothing more is heard or handed over.
  await page.getByTestId('now-stop').click();
  await expect(bar).toHaveCount(0);
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Hear it');
  await page.waitForTimeout(250);
  await recordStart(page);
  await sounded(page);
  await page.waitForTimeout(1000);
  expect((await recordedSound(page)).peak).toBeLessThan(0.0005);
  expect((await sounded(page)).tones).toEqual([]);
});

test('a find is looked at more closely while it plays: the music goes on without a break, and the notes light up there and in the list', async ({
  page,
}) => {
  const first = await hearFirst(page);
  const lit = first.locator('.notation .n-lit').first();
  await expect(lit).toBeVisible();
  await first.getByRole('button', { name: 'Look closer' }).click();
  const offer = page.getByTestId('sheet-offer');
  await expect(offer.getByTestId('now-pause')).toHaveAccessibleName('Pause');
  await expect(offer.locator('.notation .n-lit').first()).toBeVisible();
  await page.waitForTimeout(2000);
  await page.getByTestId('sheet-close').click();
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Stop');
  await expect(lit).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(lit).toBeVisible();
  // From the first note on, each has come half a second after the one before it.
  const { tones } = await sounded(page);
  expect(tones.slice(0, 40).map(({ midi }) => midi)).toEqual(
    Array.from({ length: 40 }, (_, i) => WHITE[i % WHITE.length]),
  );
  const steps = tones.slice(1).map(({ at }, i) => (at - tones[i]!.at).toFixed(1));
  expect([...new Set(steps)]).toEqual(['0.5']);
});

for (const [name, width, letters] of [
  ['a phone', 390, 100],
  ['the narrowest phone with the largest letters', 320, 140],
] as const)
  test(`on ${name} the bar holds its buttons, the name, the slider and the clock, all within the screen`, async ({
    page,
  }) => {
    await walkWeb(page);
    await openFresh(page);
    await page.setViewportSize({ width, height: 720 });
    await choose(page, { textSize: letters });
    await page.goto(`./#/add/${encodeURIComponent('clair de lune jaëll')}`);
    const first = page.getByTestId('free-pieces').locator('.find').first();
    await first.getByTestId('find-hear').click();
    const bar = page.getByTestId('now-playing');
    await expect(bar).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('now-clock')).toHaveText(/^0:0\d \/ 2:0[89]$/);
    const boxes = await Promise.all(
      ['now-playing', 'now-pause', 'now-stop', 'now-title', 'now-where', 'now-clock'].map(
        async (id) => (await page.getByTestId(id).boundingBox())!,
      ),
    );
    const [whole, pause, stop, title, slider, clockBox] = boxes;
    // Everything lies inside the bar, and the bar inside the screen.
    expect(whole!.x).toBeGreaterThanOrEqual(0);
    expect(whole!.x + whole!.width).toBeLessThanOrEqual(width);
    for (const box of boxes.slice(1)) {
      expect(box.x).toBeGreaterThanOrEqual(whole!.x);
      expect(box.x + box.width).toBeLessThanOrEqual(whole!.x + whole!.width + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(whole!.y);
      expect(box.y + box.height).toBeLessThanOrEqual(whole!.y + whole!.height + 0.5);
    }
    // A thumb can hit both buttons, and they do not lie on each other.
    for (const button of [pause!, stop!]) {
      expect(button.width).toBeGreaterThanOrEqual(40);
      expect(button.height).toBeGreaterThanOrEqual(40);
    }
    expect(pause!.x + pause!.width).toBeLessThanOrEqual(stop!.x);
    // The name has room to be read, the slider to be moved, and the clock lies on neither.
    expect(title!.width).toBeGreaterThan(80);
    expect(slider!.width).toBeGreaterThan(80);
    const apart = (a: typeof title, b: typeof title) =>
      a!.x + a!.width <= b!.x ||
      b!.x + b!.width <= a!.x ||
      a!.y + a!.height <= b!.y ||
      b!.y + b!.height <= a!.y;
    expect(apart(clockBox, title)).toBe(true);
    expect(apart(clockBox, slider)).toBe(true);
    await page.getByTestId('now-stop').click();
    await expect(bar).toHaveCount(0);
  });

test('a piece plays on when the list it was found in is gone, and can still be ended', async ({
  page,
}) => {
  await hearFirst(page);
  await page.getByTestId('which-song').fill('');
  await expect(page.getByTestId('results')).toHaveCount(0);
  await expect(page.getByTestId('free-pieces')).toHaveCount(0);
  // It is still heard, and the bar says how far it has come.
  await recordStart(page);
  await page.waitForTimeout(1900);
  await expect(page.getByTestId('now-playing')).toBeVisible();
  await expect(page.getByTestId('now-clock')).toHaveText(/^0:0[1-5] /);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.02);
  await page.getByTestId('now-stop').click();
  await expect(page.getByTestId('now-playing')).toHaveCount(0);
  await page.waitForTimeout(250);
  await recordStart(page);
  await page.waitForTimeout(1000);
  expect((await recordedSound(page)).peak).toBeLessThan(0.0005);
});

test('every find can be heard, says who plays in it, and the list can be narrowed to one kind of player', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await walkWeb(page);
  await openFresh(page);
  await page.goto('./#/add/mozart');
  const all = known('mozart');
  const of = (kind: Kind) => all.filter((piece) => kindsOf(piece).includes(kind));
  const finds = page.getByTestId('free-pieces').locator('.find');
  await expect(finds).toHaveCount(6);
  // What can be heard on this page stands before what cannot.
  const orderOf = () =>
    finds.evaluateAll((items) =>
      items
        .map((item) => (item.querySelector('[data-testid=find-silent]') ? 'silent' : 'heard'))
        .join(' '),
    );
  expect(await orderOf()).toBe('heard heard heard heard heard heard');
  await expect(finds.getByTestId('find-plays').first()).toHaveText(/^For \S+/);

  // Who plays, and in how many of them.
  await expect(page.getByTestId('kind-all')).toHaveText(`All ${all.length}`);
  await expect(page.getByTestId('kind-all')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('kind-keys')).toHaveText(`Piano alone ${of('keys').length}`);
  await expect(page.getByTestId('kind-strings')).toHaveText(`Strings ${of('strings').length}`);
  expect(of('strings').length).toBeGreaterThan(6);
  expect(of('strings').length).toBeLessThan(all.length);

  // One that is far down the list has no notes yet. It fetches them when it is asked to play.
  const later = finds.nth(4);
  await expect(later.locator('.notation')).toHaveCount(0);
  const title = (await later.getByTestId('look').textContent())!;
  await later.getByTestId('find-hear').click();
  await expect(later.getByTestId('find-hear')).toHaveAccessibleName('Stop');
  await expect(page.getByTestId('now-title')).toContainText(title);
  await expect(later.locator('.notation svg')).toBeVisible();
  // Another one takes its place: only one piece plays at a time.
  const other = (await finds.first().getByTestId('look').textContent())!;
  expect(other).not.toBe(title);
  await finds.first().getByTestId('find-hear').click();
  await expect(finds.first().getByTestId('find-hear')).toHaveAccessibleName('Stop');
  await expect(later.getByTestId('find-hear')).toHaveAccessibleName('Hear it');
  await expect(page.getByTestId('now-title')).toContainText(other);

  // Narrowed to the violin and its family. What plays goes on.
  await page.getByTestId('kind-strings').click();
  await expect(page.getByTestId('kind-strings')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('kind-all')).toHaveAttribute('aria-pressed', 'false');
  await expect(finds).toHaveCount(6);
  const plays = await finds.getByTestId('find-plays').allTextContents();
  expect(plays).toHaveLength(6);
  for (const text of plays)
    expect(kindsOf({ forWhat: text.replace(/^For /, '') }), text).toContain('strings');
  expect(await orderOf()).toMatch(/^(heard ?)*(silent ?)*$/);
  await expect(page.getByTestId('now-title')).toContainText(other);
  const { length: many } = of('strings');
  await expect(page.getByTestId('more-pieces')).toHaveText(
    many > 18 ? 'Show more pieces' : `Show all ${many} pieces`,
  );
  await page.getByTestId('more-pieces').click();
  await expect(finds).toHaveCount(Math.min(18, of('strings').length));
  expect(await orderOf()).toMatch(/^(heard ?)*(silent ?)*$/);

  // And wide again.
  await page.getByTestId('kind-all').click();
  await expect(finds).toHaveCount(6);
  await expect(finds.first().getByTestId('look')).toHaveText(other);
  await page.getByTestId('now-stop').click();
  await expect(page.getByTestId('now-playing')).toHaveCount(0);

  // With other words the list is wide again by itself.
  await page.getByTestId('kind-keys').click();
  await page.getByTestId('which-song').fill('schubert');
  await expect(page.getByTestId('kind-all')).toHaveAttribute('aria-pressed', 'true');
});

test('the way to a newer song stands under the box, and what is found comes before it', async ({
  page,
}) => {
  const asked = await installWeb(page, nothing);
  await openFresh(page);
  await page.goto('./#/add');
  const card = page.getByTestId('newer-song');
  await expect(card).toBeVisible();
  await expect(card.locator('ol > li')).toHaveCount(3);
  const link = page.getByTestId('at-musescore');
  await expect(link).toHaveText('Open MuseScore.com');
  await expect(link).toHaveAttribute('href', 'https://musescore.com/sheetmusic');
  await expect(link).toHaveAttribute('target', '_blank');
  // It stands above the way for those who have the song already, and nobody has been asked anything for it.
  const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y;
  expect(await top('newer-song')).toBeLessThan(await top('have-it'));
  expect(await top('which-song')).toBeLessThan(await top('newer-song'));
  expect(butTheList(asked)).toEqual([]);

  // It follows the name in the box.
  await page.getByTestId('which-song').fill('  all caps ');
  await expect(link).toHaveText('Look for “all caps” at MuseScore.com');
  await expect(link).toHaveAttribute('href', 'https://musescore.com/sheetmusic?text=all%20caps');
  await expect(page.getByTestId('results')).toBeVisible();
  expect(await top('results')).toBeLessThan(await top('newer-song'));
  expect(asked.filter((url) => /musescore/.test(url))).toEqual([]);

  // Its third step takes the file that was saved there.
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('choose-saved').click();
  await (
    await chooser
  ).setFiles({
    name: 'All of it.mxl',
    mimeType: 'application/vnd.recordare.musicxml',
    buffer: Buffer.from(mxl(EASY)),
  });
  await expect(page.getByTestId('sheet-offer')).toContainText('G major, 3/4, 8 bars');
  await expect(page.getByTestId('offer-title')).toHaveValue('A Made-up Tune');
});

/** A name that somebody may well look for, and a single word that no button has room for. */
const LONG_NAME = 'the girl from ipanema garota de ipanema astrud gilberto and stan getz';
const LONG_WORD = 'Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichen';

test('the steps to a newer song keep the width they need: at every width of the page, in a pane narrower than its window, with large letters, and with a name no button has room for', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await installWeb(page, nothing);
  await openFresh(page);
  const amiss: string[] = [];
  for (const [look, textSize] of [
    // Capitals, widely spaced: the widest buttons there are.
    ['nocturne', 100],
    ['nocturne', 140],
    ['charcoal', 100],
    ['daylight', 140],
  ] as const) {
    await wear(page, look);
    await choose(page, { textSize });
    for (const name of ['all caps', LONG_NAME, LONG_WORD, '']) {
      await page.goto(name ? `./#/add/${encodeURIComponent(name)}` : './#/add');
      await expect(page.getByTestId('newer-song')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const narrowed = (room: number | null) =>
        page.locator('main').evaluate((main, room) => {
          (main as HTMLElement).style.maxWidth = room === null ? '' : `${room}px`;
        }, room);
      for (const width of [320, 390, 600, 759, 760, 900, 1316, 1900]) {
        await page.setViewportSize({ width, height: 720 });
        for (const what of await stepsAmiss(page))
          amiss.push(`${look} ${textSize}, ${width} px, “${name}”: ${what}`);
      }
      // Inside Obsidian a pane can be narrow in a wide window: the steps go by the room they have.
      await page.setViewportSize({ width: 1600, height: 720 });
      for (const room of [280, 420, 620]) {
        await narrowed(room);
        for (const what of await stepsAmiss(page))
          amiss.push(`${look} ${textSize}, ${room} px of 1600, “${name}”: ${what}`);
      }
      await narrowed(null);
    }
  }
  expect(amiss).toEqual([]);

  // A button carries the beginning of a long name, up to the end of a word. What is looked for is all of it.
  await page.goto(`./#/add/${encodeURIComponent(LONG_NAME)}`);
  const link = page.getByTestId('at-musescore');
  await expect(link).toHaveText(
    'Look for “the girl from ipanema garota de ipanema…” at MuseScore.com',
  );
  await expect(link).toHaveAttribute(
    'href',
    `https://musescore.com/sheetmusic?text=${encodeURIComponent(LONG_NAME)}`,
  );

  // On the narrowest phone, with the largest letters of the widest look, a button gives some of its
  // margin to its words: the address on it still stands in one piece.
  await wear(page, 'nocturne');
  await choose(page, { textSize: 140 });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('./#/add/all%20caps');
  await expect(link).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const lines = await link.evaluate((button, word) => {
    const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      const from = text.textContent!.indexOf(word);
      if (from < 0) continue;
      const range = document.createRange();
      range.setStart(text, from);
      range.setEnd(text, from + word.length);
      return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size;
    }
    return 0;
  }, 'MuseScore.com');
  expect(lines).toBe(1);
});

test('long notes stay short on their page while they play. A window that keeps its size has all of them: they go along with the music until somebody scrolls, and come back when they are asked to', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1040, height: 720 });
  await openFresh(page);
  // A bar in a second, on more lines than the window has room for.
  const abc = WALK.replace('Q:1/4=120', 'Q:1/4=240').replace('A Long Walk', 'A Quick Walk');
  const data = {
    id: 'walk',
    title: 'A Quick Walk',
    abc,
    source: 'mine',
    origin: 'mine',
    addedAt: 1,
  };
  await withDocs(page, [{ kind: 'song', id: 'walk', data }]);
  await page.reload();
  await page.goto('./#/song/walk');
  /** Of the notes in the window, or else on the page: how many lines there are, which of them sounds, how far under the top of its box it stands, and how far that is scrolled. */
  const places = () =>
    page.evaluate(() => {
      const box =
        document.querySelector('.sheet .notation') ?? document.querySelector('.notation')!;
      const lines = [...box.querySelectorAll('.abcjs-staff-wrapper')];
      const at = lines.findIndex((line) => line.querySelector('.n-lit'));
      const { top = NaN } = lines[at]?.getBoundingClientRect() ?? {};
      const under = top - box.getBoundingClientRect().top;
      return { many: lines.length, at, under, scrolled: Math.round(box.scrollTop) };
    });
  await expect(page.locator('.notation svg').first()).toBeVisible();
  const { many } = await places();
  const knob = page.getByTestId('now-where');
  await page.getByTestId('play-song').click();
  for (const second of ['10', '30']) {
    await knob.fill(second);
    await expect.poll(places).toMatchObject({ many, at: 0 });
  }
  await page.getByTestId('now-stop').click();

  await page.getByTestId('show-all').click();
  const pageAt = await page.evaluate(() => window.scrollY);
  const sheet = page.getByTestId('sheet-notes');
  const play = page.getByTestId('now-pause');
  /** Where everything stands that is not to move: the window, its button to close it and the player's. */
  const fixed = () =>
    Promise.all([sheet, page.getByTestId('sheet-close'), play].map((it) => it.boundingBox()));
  const atRest = await fixed();
  const isAtTheTop = () =>
    expect
      .poll(async () => {
        const { at, under } = await places();
        return at > many && under >= 0 && under < 40;
      })
      .toBe(true);
  // The knob finds a place before anything plays.
  await knob.fill('20');
  await isAtTheTop();
  await play.click();
  await expect(play).toHaveAccessibleName('Pause');
  await knob.fill('30');
  await isAtTheTop();
  const back = page.getByTestId('to-music');
  await expect(back).toHaveCount(0);
  expect(await fixed()).toEqual(atRest);

  const { scrolled: before } = await places();
  await sheet.locator('.notation').hover();
  await page.mouse.wheel(0, -300);
  await expect(back).toBeVisible();
  await expect.poll(async () => (await places()).scrolled).toBe(before - 300);
  // Long enough for the music to come to another line.
  await page.waitForTimeout(5000);
  expect((await places()).scrolled).toBe(before - 300);
  await back.click();
  await isAtTheTop();
  await expect(back).toHaveCount(0);

  // Closed, it plays on, and the page is where it was.
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageAt);
  await expect.poll(places).toMatchObject({ many, at: 0 });
  await expect(play).toHaveAccessibleName('Pause');
});

test('on a phone a song keeps the note that sounds in sight, and no sign of its notes is cut off', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFresh(page);
  // Every fourth bar ends with a letter under its last note, and an ending begins behind the last bar line of a line.
  const line = 'CDEF GABc | cBAG FEDC | CDEF GABc | cBAG FED!ppp!C |';
  const abc = [
    'X:1',
    'T:Slow hands',
    'M:4/4',
    'L:1/8',
    'Q:1/4=200',
    'K:C',
    `|: ${Array(11).fill(line).join('\n')}1 ${line.replaceAll('!ppp!', '').slice(0, -2)} :|2`,
    `${line}]`,
    '',
  ].join('\n');
  const added = { source: 'mine', origin: 'mine', addedAt: 1 };
  await withDocs(page, [
    { kind: 'song', id: 'slow', data: { id: 'slow', title: 'Slow hands', abc, ...added } },
  ]);
  await page.reload();
  await page.goto('./#/song/slow');
  await page.getByTestId('play-song').click();
  const isInSight = () =>
    page.evaluate(() => {
      const under = document.querySelector('.now-playing')?.getBoundingClientRect().top ?? 0;
      return [...document.querySelectorAll('.notation .n-lit')].some((note) => {
        const { top, bottom } = note.getBoundingClientRect();
        return top > 0 && bottom < under;
      });
    });
  // At the beginning, and later on, in bars that lay below the edge of the screen.
  const clock = page.getByTestId('now-clock');
  for (const seconds of [1, 8, 16]) {
    await expect
      .poll(async () => secondsOf((await clock.textContent())!), { timeout: 20_000 })
      .toBeGreaterThanOrEqual(seconds);
    await expect.poll(isInSight).toBe(true);
  }
  const over = await page.locator('.notation svg').evaluateAll((all) =>
    (all as SVGSVGElement[]).map((svg) => {
      const { x, width } = svg.getBBox();
      return x + width - svg.viewBox.baseVal.width;
    }),
  );
  expect(Math.max(...over)).toBeLessThanOrEqual(0);
});

test('the words over the notes say what they mean, and while a piece plays its bars and notes keep one size', async ({
  page,
}) => {
  // Bars with one note and bars with sixteen, words over some of them, and a bar with two sharps more.
  const quick = 'CDEF GABc cBAG FEDC'.replace(/([A-Gc])/g, '$1/');
  const abc = [
    'X:1',
    'T:A Walk with Words',
    'M:4/4',
    'L:1/8',
    'Q:"Andante" 1/4=240',
    'K:C',
    `C8 | "^dolce"E4 G4 | c8 | C2 E2 G2 c2 | ${quick} | "^poco rit."${quick} | C8 | G8 |`,
    `${'C8 | E4 G4 | c8 | G8 |\n'.repeat(3)}[K:D] "^a tempo"${quick} | D8 | "^As if half asleep"A8 | D8 |]`,
    '',
  ].join('\n');
  await page.setViewportSize({ width: 390, height: 844 });
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/bring');
  await page.getByTestId('song-file').setInputFiles({
    name: 'words.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(abc),
  });
  const offer = page.getByTestId('sheet-offer');

  await page.getByTestId('to-other').click();
  await offer.getByText('What the words over the notes mean').click();
  const said = offer.getByTestId('said');
  await expect(said).toContainText('Andante At a walking pace.', { useInnerText: true });
  await expect(said).toContainText('Sweetly.');
  // (What is English already needs no explanation.)
  await expect(said).not.toContainText('asleep');
  // A finger on the word itself.
  await page.getByTestId('to-notes').click();
  const dolce = offer.locator('.notation text', { hasText: 'dolce' }).first();
  await dolce.scrollIntoViewIfNeeded();
  await dolce.click();
  await expect(page.getByTestId('said-beside')).toContainText('Sweetly. (Italian) Gentle and soft');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('said-beside')).toHaveCount(0);
  await expect(offer).toBeVisible();

  /** How large the notes are, and how wide each kind of line. */
  const sizes = (box: string) =>
    // (Asked in one go: a page that is turned has another drawing.)
    page.evaluate((from) => {
      const svg = document.querySelector<SVGSVGElement>(`${from} .notation svg`)!;
      const { a } = svg.getScreenCTM()!;
      const heads = [...svg.querySelectorAll('.abcjs-notehead')].map(
        (head) => head.getBoundingClientRect().height,
      );
      return `${a.toFixed(3)} ${Math.min(...heads).toFixed(1)}`;
    }, `[data-testid="${box}"]`);
  const everywhere = async (box: string) => {
    const all = new Set([await sizes(box)]);
    await page.getByTestId(box === 'song' ? 'play-song' : 'now-pause').click();
    for (const seconds of ['0', '5', '9', '14', '20']) {
      await page.getByTestId('now-where').fill(seconds);
      await expect(page.locator(`[data-testid="${box}"] .n-lit`).first()).toBeVisible();
      all.add(await sizes(box));
    }
    await page.getByTestId('now-stop').click();
    return [...all];
  };
  expect(await everywhere('sheet-offer')).toHaveLength(1);
  await page.getByTestId('to-other').click();
  await page.getByTestId('add-later').click();
  await page.getByRole('link', { name: /words/i }).first().click();
  await expect(page.getByTestId('song').getByTestId('said')).toContainText(
    'Slowing down a little.',
  );
  expect(await everywhere('song')).toHaveLength(1);
});
