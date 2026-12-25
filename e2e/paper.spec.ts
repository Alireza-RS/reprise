// Music on paper, and what can be done to a page of it: the way in for
// whatever no library has, and the place where any song can be put right.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
import { TICKS_PER_QUARTER } from '../src/engine/score/score';
import { sounding } from '../src/engine/score/sheet';
import type { SongRecord } from '../src/engine/songs/library';
import {
  hz,
  installClock,
  installMic,
  installMidi,
  micPlay,
  midiSendTimed,
  openFresh,
  storedDocs,
  storedEvents,
  withLog,
  type StoredEvent,
} from './helpers';
import { installEar, sounded } from './ear';
import { audioNow, installRoom, recordedSound, recordStart, roomPlay } from './room';

/** The notes of a page as text: which key, and for how many quarter notes. */
const heard = (abc: string) =>
  sounding(readAbc(abc)).map((note) => [note.midi, note.dur / TICKS_PER_QUARTER]);

const songsKept = async (page: Page) =>
  (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);

// ---- from paper ---------------------------------------------------------------------

/** A table of notes, a bar in each line. */
const notesOf = (table: string) =>
  table
    .trim()
    .split('\n')
    .flatMap((line) => line.split(',').map((note) => note.trim().split(' ')));

/**
 * Eight bars made up for this test, as somebody sees them who has them in
 * front of them on paper: the key a note stands for, and what it looks like.
 */
const PAPER = notesOf(`
  G4 quarter, A4 quarter, B4 half
  D5 quarter dot, C5 eighth, B4 half
  A4 quarter, F♯4 quarter, A4 quarter, D4 quarter
  G4 half, rest quarter, D4 quarter
  E4 eighth, F♯4 eighth, G4 quarter, A4 half
  B4 quarter dot, A4 eighth, G4 half
  A4 quarter, B4 quarter, A4 quarter, F♯4 quarter
  G4 whole
`);
/** The same as numbers, worked out by hand: keys counted from middle C as 60, lengths in quarter notes. */
const MEANT = notesOf(`
  67 1, 69 1, 71 2
  74 1.5, 72 0.5, 71 2
  69 1, 66 1, 69 1, 62 1
  67 2, 62 1
  64 0.5, 66 0.5, 67 1, 69 2
  71 1.5, 69 0.5, 67 2
  69 1, 71 1, 69 1, 66 1
  67 4
`).map((note) => note.map(Number));

for (const [name, device] of [
  ['with a mouse', { viewport: { width: 1280, height: 720 } }],
  ['on a phone', { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }],
] as const)
  test.describe(name, () => {
    test.use(device);

    test('eight bars from paper, in and playing, by nothing but what can be read on the screen', async ({
      page,
    }) => {
      let taps = 0;
      const tap = async (what: Locator) => {
        taps += 1;
        if ('hasTouch' in device) await what.tap();
        else await what.click();
      };
      const button = (label: string) => page.getByRole('button', { name: label, exact: true });
      const link = (label: string | RegExp) => page.getByRole('link', { name: label });

      await openFresh(page);
      await tap(link('Songs'));
      await tap(link('Add a song'));
      await expect(page.getByRole('heading', { name: 'Add a song' })).toBeVisible();

      // The first page of it asks a question that anybody can answer. No kind of file is named.
      const shown = await page.getByRole('main').innerText();
      expect(shown).toMatch(/Which song\?/);
      expect(shown).toMatch(/What do you have in front of you\?/);
      expect(shown).not.toMatch(/midi|musicxml|\babc\b|\.mxl|\.mid/i);

      await tap(link(/^A page of notes/));
      // What stands at the beginning of the line: said once.
      await expect(page.getByText('How many sharps or flats stand behind it?')).toBeVisible();
      taps += 2; // One opens the list, the other chooses from it.
      await page
        .getByLabel('Sharps or flats at the beginning')
        .selectOption({ label: '1 sharp: F♯' });
      await expect(page.getByLabel('Time signature')).toHaveValue('4/4');
      await tap(button('That is how it begins'));

      // Each note: its key, and its shape where the app has drawn another one than the paper shows.
      let last = 'quarter';
      for (const [key, shape, dot] of PAPER as [string, string, string?][]) {
        await tap(key === 'rest' ? button('Rest') : button(`Key ${key}`));
        if (shape !== last) await tap(button(`${shape} ${key === 'rest' ? 'rest' : 'note'}`));
        if (dot) await tap(button('A dot behind it'));
        last = dot ? `dotted ${shape}` : shape;
      }
      await expect(page.getByRole('status')).toContainText('That fills bar 8. On to bar 9.');
      await tap(button('Done'));

      // It has counted the bars and found nothing wrong, and says why it takes it for G major.
      const sheet = page.getByRole('dialog');
      await expect(sheet).toContainText('This one ends on G, the home of G major');
      await expect(sheet).not.toContainText('not add up');
      await sheet.getByLabel('What is it called?').fill('Eight Bars');
      await tap(button('Add it and practise it'));

      await expect(page.getByRole('heading', { name: 'Eight Bars' })).toBeVisible();
      await expect(page.getByText('Your sessions work on this song')).toBeVisible();
      await tap(button('Play it'));
      await expect(page.locator('.notation .n-current').first()).toBeVisible();
      await tap(button('Stop'));

      // What the library has is what was on the paper, note for note.
      const [song] = await songsKept(page);
      expect(heard(song!.abc)).toEqual(MEANT);
      expect(song!.abc).toMatch(/^K:\s*G\b/m);
      expect(readAbc(song!.abc).bars).toHaveLength(8);
      test.info().annotations.push({ type: 'taps', description: String(taps) });
      console.log(
        `Eight bars from paper, ${name}: ${taps} taps for ${PAPER.length} notes and rests.`,
      );

      // And it can be practised: its first part waits for its first note.
      await tap(page.getByTestId('practise-song.eight-bars.notes.1-2'));
      const drill = page.getByTestId('drill-wait-chunk');
      await expect(drill).toHaveAttribute('data-total', '6');
      await tap(button('Key G4'));
      await expect(drill).toHaveAttribute('data-index', '1');
    });
  });

// ---- changing notes -----------------------------------------------------------------

/** Eight bars made up for these tests, plain enough to say by heart which note is which. */
const PLAIN = `X:1
T:Plain Page
M:4/4
L:1/4
Q:1/4=90
K:C
C D E F | G2 E2 | A G F E | D4 |
C D E F | G2 E2 | F D E2 | C4 |]
`;

/** Brings a tune in as a file, with all that is in it, and opens it to change its notes. */
async function change(page: Page, abc = PLAIN): Promise<void> {
  await page.goto('./#/add');
  await page.getByTestId('song-file').setInputFiles({
    name: 'tune.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(abc),
  });
  await expect(page.getByTestId('offer')).toBeVisible();
  for (const box of await page.locator('[data-testid^=comes-]').all()) await box.check();
  await page.getByTestId('add-practise').click();
  await page.getByTestId('change-notes').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  // What is on the page can be read there as text.
  await page.getByTestId('fold-text').locator('summary').click();
  await expect(page.getByTestId('abc-text')).toBeVisible();
}

const text = (page: Page) => page.getByTestId('abc-text').inputValue();
/** The notes that are on the page now. */
const onPage = async (page: Page) =>
  (await page.getByTestId('editor').getAttribute('data-notes')) === 'no'
    ? []
    : heard(await text(page));
const PLAIN_NOTES = heard(PLAIN);
/** The notes of the plain page with some of them other ones, by their place. */
const but = (others: Record<number, number[]>) =>
  PLAIN_NOTES.map((note, i) => others[i] ?? note).filter((note) => note.length > 0);

/** The drawn notes and rests, in the order they are read. */
const drawn = (page: Page) => page.getByTestId('page').locator('.abcjs-note, .abcjs-rest');

/** Waits until the notes have been drawn that the last change asked for: they are drawn anew after each one. */
const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let last = performance.now();
        const watch = new MutationObserver(() => (last = performance.now()));
        watch.observe(document.querySelector('.sheet-view')!, { childList: true, subtree: true });
        const look = () => {
          if (performance.now() - last < 150) return void requestAnimationFrame(look);
          watch.disconnect();
          resolve();
        };
        look();
      }),
  );

/** Where the middles of a drawn note's heads are, from low to high, and how far one line or space is on the screen. */
async function headsOf(page: Page, note: number) {
  await settled(page);
  await drawn(page)
    .nth(note)
    .evaluate((el) => el.scrollIntoView({ block: 'nearest', behavior: 'instant' }));
  const step =
    (await page.getByTestId('page').locator('.abcjs-staff').first().boundingBox())!.height / 8;
  const heads = await drawn(page)
    .nth(note)
    .locator('.abcjs-notehead')
    .evaluateAll((all) => all.map((head) => head.getBoundingClientRect().toJSON() as DOMRect));
  return heads
    .map((box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2, step }))
    .sort((a, b) => b.y - a.y);
}
const place = async (page: Page, note: number) => (await headsOf(page, note))[0]!;

/** How far the frame around the picked note stands off it on each side. */
const framed = (page: Page) =>
  page.evaluate(() => {
    const frame = document.querySelector('[data-testid=picked]')!.getBoundingClientRect();
    const note = [...document.querySelectorAll('[data-testid=page] .abcjs-note')]
      .map((el) => el.getBoundingClientRect())
      .find(
        (box) =>
          box.left < frame.right &&
          box.right > frame.left &&
          box.top < frame.bottom &&
          box.bottom > frame.top,
      )!;
    return [
      note.left - frame.left,
      frame.right - note.right,
      note.top - frame.top,
      frame.bottom - note.bottom,
    ];
  });

test.describe('changing the notes of a song', () => {
  test('a note is heard when it is tapped, moved with the mouse, and put back in one step', async ({
    page,
  }) => {
    await installRoom(page);
    await change(page);
    const says = page.getByTestId('pen-says');
    // The first note is picked already.
    await expect(says).toHaveText(
      'C, a quarter note. In bar 1. Press a key, tap a shape, or drag it.',
    );
    await expect(page.getByTestId('undo')).toBeDisabled();

    const third = await place(page, 2);
    await page.mouse.click(third.x, third.y);
    await expect(says).toContainText('E, a quarter note. In bar 1.');
    await recordStart(page);
    await page.mouse.click(third.x, third.y);
    await expect
      .poll(async () => (await recordedSound(page, [hz(64)])).levels[0])
      .toBeGreaterThan(0.01);
    // Picking is not a change.
    await expect(page.getByTestId('undo')).toBeDisabled();
    // The frame stands evenly around it.
    for (const off of await framed(page)) expect(Math.abs(off - 5)).toBeLessThan(1.5);

    // Up by two lines and spaces: it is a G while the mouse still holds it, and one step to take back.
    await page.mouse.move(third.x, third.y);
    await page.mouse.down();
    await page.mouse.move(third.x + 3, third.y - third.step, { steps: 3 });
    await expect(says).toContainText('F, a quarter note.');
    await page.mouse.move(third.x + 5, third.y - 2 * third.step, { steps: 3 });
    await expect(says).toContainText('G, a quarter note.');
    await page.mouse.up();
    expect(await onPage(page)).toEqual(but({ 2: [67, 1] }));
    // Once it is let go the mouse goes its own way again.
    await page.mouse.move(third.x, third.y + 40, { steps: 4 });
    expect(await onPage(page)).toEqual(but({ 2: [67, 1] }));
    await page.getByTestId('undo').click();
    expect(await onPage(page)).toEqual(PLAIN_NOTES);
    await expect(page.getByTestId('undo')).toBeDisabled();
    await page.getByTestId('redo').click();
    expect(await onPage(page)).toEqual(but({ 2: [67, 1] }));

    // Held and brought back to where it was: nothing has changed, and there is nothing to take back.
    await page.getByTestId('undo').click();
    await page.mouse.move(third.x, third.y);
    await page.mouse.down();
    await page.mouse.move(third.x, third.y - 3 * third.step, { steps: 4 });
    await expect(says).toContainText('A, a quarter note.');
    await page.mouse.move(third.x, third.y, { steps: 4 });
    await page.mouse.up();
    expect(await onPage(page)).toEqual(PLAIN_NOTES);
    await expect(page.getByTestId('undo')).toBeDisabled();

    // One after the other: each is moved from where the page is now.
    for (const [n, steps] of [
      [2, 2],
      [3, -1],
    ] as const) {
      const note = await place(page, n);
      await page.mouse.move(note.x, note.y);
      await page.mouse.down();
      await page.mouse.move(note.x, note.y - steps * note.step, { steps: 4 });
      await page.mouse.up();
    }
    expect(await onPage(page)).toEqual(but({ 2: [67, 1], 3: [64, 1] }));
  });

  test('the keys of a computer go along the page, move notes, give them shapes and take steps back', async ({
    page,
  }) => {
    await change(page);
    const says = page.getByTestId('pen-says');
    const press = async (...keys: string[]) => {
      for (const key of keys) await page.keyboard.press(key);
    };
    // Four notes on, to the G of the second bar, and up to B.
    await press('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight');
    await expect(says).toContainText('G, a half note. In bar 2.');
    await press('ArrowUp', 'ArrowUp');
    expect(await onPage(page)).toEqual(but({ 4: [71, 2] }));
    await press('ArrowDown');
    expect(await onPage(page)).toEqual(but({ 4: [69, 2] }));

    // Shapes: by the digit they are called by, and a dot.
    await press('4', '.');
    expect(await onPage(page)).toEqual(but({ 4: [69, 1.5] }));
    await expect(page.getByTestId('uneven')).toContainText('One bar does not add up: 2');
    await press('6');
    expect(await onPage(page)).toEqual(but({ 4: [69, 0.25] }));
    // Silence, and out with it.
    await press('0');
    await expect(says).toContainText('A sixteenth rest. In bar 2.');
    expect(await onPage(page)).toEqual(but({ 4: [] }));
    const rests = page.getByTestId('page').locator('.abcjs-rest');
    await expect(rests).toHaveCount(1);
    await press('Backspace');
    await expect(rests).toHaveCount(0);

    // Every one of those steps back, and on again.
    for (let i = 0; i < 8; i += 1) await press('Control+z');
    expect(await onPage(page)).toEqual(PLAIN_NOTES);
    await expect(page.getByTestId('undo')).toBeDisabled();
    await press('Control+y', 'Control+Shift+z');
    expect(await onPage(page)).toEqual(but({ 4: [71, 2] }));

    // In a field the same keys only type.
    await page.getByTestId('abc-text').focus();
    await press('End', '4', 'Backspace', 'ArrowUp');
    expect(await onPage(page)).toEqual(but({ 4: [71, 2] }));
    // In front of the last step the page behind it stays as it is.
    await page.getByTestId('finish').click();
    await page.getByTestId('save-changes').focus();
    await press('4', 'Backspace', 'ArrowUp', 'Control+z');
    await page.getByTestId('save-changes').click();
    await expect(page.getByTestId('song')).toBeVisible();
    expect(heard((await songsKept(page))[0]!.abc)).toEqual(but({ 4: [71, 2] }));
  });

  test('chord letters, words and bar lines go on the page as they stand on paper', async ({
    page,
  }) => {
    await change(page);
    const tap = (id: string) => page.getByTestId(id).click();
    const lineOf = async (sign: string) =>
      (await text(page)).split('\n').filter((line) => line.startsWith(sign));

    // Chord letters: those that fit the key are there to tap, any other is typed.
    await tap('tab-chords');
    await tap('chord-C');
    await expect(page.getByTestId('chord-C')).toHaveAttribute('aria-pressed', 'true');
    for (let i = 0; i < 4; i += 1) await tap('pen-next');
    await page.getByTestId('chord-field').fill('F#m7b5');
    await expect(page.getByTestId('chord-unknown')).toHaveCount(0);
    await page.getByTestId('chord-field').press('Enter');
    for (let i = 0; i < 2; i += 1) await tap('pen-next');
    await page.getByTestId('chord-field').fill('Hx');
    await expect(page.getByTestId('chord-unknown')).toContainText('does not know how it sounds');
    await page.getByTestId('chord-field').fill('G7');
    // Going on to the next note keeps what was typed.
    await tap('pen-next');
    expect((await lineOf('"C"'))[0]).toContain('"C"C2 D2 E2 F2 | "F#m7b5"G4 E4 | "G7"A2 G2');
    await expect(page.getByTestId('page').locator('.abcjs-chord')).toHaveCount(3);
    // And away with one.
    for (let i = 0; i < 7; i += 1) await tap('pen-before');
    await tap('chord-none');
    await expect(page.getByTestId('page').locator('.abcjs-chord')).toHaveCount(2);

    // Words: a space goes on to the next note, a hyphen too, where the word goes on.
    await tap('tab-words');
    await page.getByTestId('word-field').click();
    await page.keyboard.type('One step up-ward ');
    await expect(page.getByTestId('pen-says')).toContainText('G, a half note. In bar 2.');
    await page.keyboard.type('stop');
    await tap('word-next');
    expect(await lineOf('w:')).toEqual(['w: One step up- ward | stop']);
    await expect(page.getByTestId('page').locator('.abcjs-lyric').first()).toBeVisible();
    // A word that is put right does not go astray.
    await tap('word-before');
    await expect(page.getByTestId('word-field')).toHaveValue('stop');
    await page.getByTestId('word-field').fill('halt');
    await tap('word-next');
    expect(await lineOf('w:')).toEqual(['w: One step up- ward | halt']);

    // Bars: a line behind the second note cuts the first bar in two, and away with it again.
    const before = await text(page);
    await tap('tab-bars');
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('pen-says')).toContainText('D, a quarter note. In bar 1.');
    await tap('bar-line');
    expect(readAbc(await text(page)).bars).toHaveLength(9);
    await tap('bar-line');
    expect(await text(page)).toBe(before);
    // Played twice from here to there, with another end the second time.
    await tap('bar-opens');
    await expect(page.getByTestId('bar-opens')).toHaveAttribute('aria-pressed', 'true');
    for (let i = 0; i < 9; i += 1) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('pen-says')).toContainText('In bar 4.');
    await tap('bar-ending-1');
    await tap('bar-closes');
    await page.keyboard.press('ArrowRight');
    await tap('bar-ending-2');
    const { bars } = readAbc(await text(page));
    expect(bars.map((bar) => [!!bar.opens, !!bar.closes, bar.ending ?? ''])).toEqual([
      [true, false, ''],
      [false, false, ''],
      [false, false, ''],
      [false, true, '1'],
      [false, false, '2'],
      ...Array.from({ length: 3 }, () => [false, false, '']),
    ]);
    // An empty bar goes in, and says so until it is filled; and out again.
    await tap('bar-in');
    expect(readAbc(await text(page)).bars).toHaveLength(9);
    await tap('undo');
    await tap('bar-out');
    expect(readAbc(await text(page)).bars).toHaveLength(7);
    // The notes of all other bars are as they were.
    await tap('undo');
    expect(await onPage(page)).toEqual(PLAIN_NOTES);
  });

  test('ties, triplets, chords and other names', async ({ page }) => {
    await change(page);
    const tap = (id: string) => page.getByTestId(id).click();
    await tap('tab-signs');
    // The first note becomes a chord, key by key.
    await tap('sign-chord');
    await expect(page.getByTestId('adds')).toBeVisible();
    await tap('key-64');
    await tap('key-67');
    await page.getByRole('button', { name: 'That is all' }).click();
    expect((await onPage(page)).slice(0, 4)).toEqual([
      [60, 1],
      [64, 1],
      [67, 1],
      [62, 1],
    ]);
    // Each key of a chord is picked by where it is tapped, and moved by itself.
    for (const [from, to] of [
      [60, 62],
      [64, 65],
      [67, 69],
    ] as const) {
      const heads = await headsOf(page, 0);
      expect(heads).toHaveLength(3);
      const { x, y } = heads[[60, 64, 67].indexOf(from)]!;
      await page.mouse.click(x, y);
      await settled(page);
      const mark = (await page.locator('.pen-head').boundingBox())!;
      expect(Math.abs(mark.y + mark.height / 2 - y)).toBeLessThan(1.5);
      await page.keyboard.press('ArrowUp');
      expect((await onPage(page)).slice(0, 3).map(([midi]) => midi)).toEqual(
        [60, 64, 67].map((midi) => (midi === from ? to : midi)),
      );
      await tap('undo');
    }

    // The next note: sharper, and by its other name.
    await page.keyboard.press('ArrowRight');
    await tap('tab-signs');
    await tap('sign-sharp');
    await expect(page.getByTestId('pen-says')).toContainText('D♯, a quarter note.');
    await tap('sign-name');
    await expect(page.getByTestId('pen-says')).toContainText('E♭, a quarter note.');
    expect((await onPage(page))[3]).toEqual([63, 1]);
    // A tie leads to the same note again. Where the next one is another it says so.
    await tap('sign-tie');
    await expect(page.getByTestId('pen-says')).toContainText('leads to the same note again');
    await tap('undo');
    await tap('undo');
    // Two equal notes after all, held as one.
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowLeft');
    await tap('sign-tie');
    expect((await onPage(page)).slice(3, 5)).toEqual([
      [62, 2],
      [65, 1],
    ]);
    await expect(page.getByTestId('sign-tie')).toHaveAttribute('aria-pressed', 'true');

    // Three in the time of two, written at the end of the page: past the last note the pen writes on.
    await tap('tab-keys');
    for (let i = 0; i < 24; i += 1) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('pen-says')).toContainText('That fills bar 8. On to bar 9.');
    await tap('key-60');
    await tap('shape-8');
    await tap('tab-signs');
    await tap('sign-triplet');
    await expect(page.getByTestId('pen-says')).toContainText(
      'Go on: three of these take the time of two.',
    );
    await tap('tab-keys');
    await tap('key-62');
    await tap('key-64');
    await tap('key-65');
    const last = (await onPage(page)).slice(-4);
    expect(last.map(([midi]) => midi)).toEqual([60, 62, 64, 65]);
    for (const [, length] of last.slice(0, 3)) expect(length).toBeCloseTo(1 / 3, 5);
    expect(last[3]![1]).toBe(0.5);

    // More than the bar has room for is let be, and said, with by how much.
    await tap('shape-1');
    await expect(page.getByTestId('pen-says')).toHaveText(
      'F, a whole note. Too much for bar 9, by 1 beat.',
    );
  });
});

test.describe('what becomes of a song that is changed', () => {
  const part = (page: Page, bars: string) =>
    page.getByTestId(`practise-song.plain-page.notes.${bars}`);

  test('parts whose notes stay keep their history, a changed part starts fresh, and the old notes bring theirs back', async ({
    page,
  }) => {
    await installClock(page);
    await change(page);
    // Three parts of it have been practised on two days.
    const now = new Date(2027, 2, 31, 12);
    const tries = ['1-2', '3-4', '7-8'].flatMap((bars, i) =>
      [5, 2].map((back, k): StoredEvent => ({
        id: `hand-${i}-${k}`,
        deviceId: 'by-hand',
        t: now.getTime() - back * 86_400_000 + i * 1000,
        type: 'attempt',
        data: {
          skill: `song.plain-page.notes.${bars}`,
          drill: 'wait-chunk',
          correct: true,
          ms: 4000,
          day: `2027-03-${31 - back}`,
        },
      })),
    );
    await withLog(page, tries, now);
    await page.goto('./#/song/plain-page');
    for (const bars of ['1-2', '3-4', '7-8'])
      await expect(part(page, bars)).toHaveText(/known|learning/);
    const as = await part(page, '3-4').innerText();

    // The A that opens bar 3 is a B on the paper.
    await page.getByTestId('change-notes').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('pen-says')).toContainText('A, a quarter note. In bar 3.');
    await page.keyboard.press('ArrowUp');
    await page.getByTestId('finish').click();
    // What that does is said before it is done, and only about what has been learned.
    await expect(page.getByTestId('finish-fresh')).toContainText(
      /^Bars 3 to 4: these notes are other/,
    );
    await page.getByTestId('save-changes').click();

    await expect(page.getByTestId('song')).toBeVisible();
    await expect(part(page, '3-4')).toHaveText('new');
    for (const bars of ['1-2', '7-8']) await expect(part(page, bars)).toHaveText(/known|learning/);
    const [song] = await songsKept(page);
    expect(heard(song!.abc)).toEqual(but({ 6: [71, 1] }));
    // The page as it arrived is kept beside it, and nothing is gone from the record.
    expect(heard(song!.original!)).toEqual(PLAIN_NOTES);
    expect((await storedEvents(page)).filter((event) => event.type === 'attempt')).toHaveLength(6);

    // It can be seen next to the changed one, and be gone back to.
    await page.getByTestId('change-notes').click();
    await page.getByTestId('fold-original').locator('summary').click();
    await expect(page.getByTestId('fold-original').locator('svg')).toBeVisible();
    await page.getByTestId('from-original').click();
    await expect(page.getByTestId('fold-original')).toHaveCount(0);
    await page.getByTestId('finish').click();
    await page.getByTestId('save-changes').click();
    await expect(page.getByTestId('song')).toBeVisible();
    await expect(part(page, '3-4')).toHaveText(as);
    const [again] = await songsKept(page);
    expect(heard(again!.abc)).toEqual(PLAIN_NOTES);
    expect(again!.original).toBeUndefined();

    // A name can be changed as well, and says nothing of notes.
    await page.getByTestId('change-notes').click();
    await page.getByTestId('finish').click();
    await expect(page.getByTestId('finish-fresh')).toHaveCount(0);
    await page.getByTestId('finish-title').fill('');
    await page.getByTestId('save-changes').click();
    await expect(page.getByTestId('finish-problem')).toContainText('It needs a name');
    await page.getByTestId('finish-title').fill('Another Name');
    await page.getByTestId('save-changes').click();
    await expect(page.getByRole('heading', { name: 'Another Name' })).toBeVisible();
    await expect(part(page, '3-4')).toHaveText(as);
  });

  test('a page can be typed as text, and a tune that has lost all its notes is not saved', async ({
    page,
  }) => {
    await change(
      page,
      'X:1\nT:Two Hands Here\nM:4/4\nL:1/4\nK:C\nV:1\nV:2 clef=bass\n[V:1] C D E F | G4 |]\n[V:2] C,4 | C,4 |]\n',
    );
    const both = heard(await text(page));
    expect(both).toHaveLength(7);
    const type = async (abc: string) => {
      await page.getByTestId('abc-text').fill(abc);
      await page.getByTestId('abc-read').click();
    };
    // Something that is no music is not put on the page, and what was typed is still there to be mended.
    const typed = (await text(page)).replace(/^K:.*$/m, '');
    await page.getByTestId('abc-text').fill(typed);
    await expect(page.getByTestId('fold-text').locator('.note-box.bad')).toContainText(
      'It has no key yet',
    );
    await expect(page.getByTestId('abc-read')).toBeDisabled();
    expect(await text(page)).toBe(typed);

    await type(
      'X:1\nT:Two Hands Here\nM:4/4\nL:1/4\nK:C\nV:1\nV:2 clef=bass\n[V:1] z4 | z4 |]\n[V:2] C,4 | C,4 |]\n',
    );
    await expect(page.getByTestId('fold-text').locator('.note-box.bad')).toHaveCount(0);
    await expect.poll(() => onPage(page)).toEqual(both.filter(([midi]) => midi === 48));
    await page.getByTestId('finish').click();
    await page.getByTestId('save-changes').click();
    await expect(page.getByTestId('finish-problem')).toContainText('has no notes any more');
    await page.getByRole('button', { name: 'Go on writing' }).click();
    await page.getByTestId('undo').click();
    await page.getByTestId('finish').click();
    await page.getByTestId('save-changes').click();
    await expect(page.getByTestId('song')).toBeVisible();
    expect(heard((await songsKept(page))[0]!.abc)).toEqual(both);
  });
});

test('what is typed is drawn while it is typed, and what is wrong with it is said at once', async ({
  page,
}) => {
  await page.goto('./#/write');
  await page.getByTestId('head-close').click();
  await page.getByTestId('fold-text').locator('summary').first().click();
  const box = page.getByTestId('abc-text');
  const seen = page.getByTestId('typed-page');
  const notes = seen.locator('.abcjs-note');
  const remarks = page.getByTestId('abc-remarks');
  // An empty page is no fault. Its text ends where the notes are to begin, and the box says what it is for.
  await expect(notes).toHaveCount(0);
  await expect(remarks).toHaveCount(0);
  await expect(seen).toContainText('The notes are drawn here while you type.');
  const empty = await box.inputValue();
  expect(empty).toMatch(/\nK:C\n$/);
  await box.press('Control+End');
  await box.pressSequentially('C D E F');
  await expect(notes).toHaveCount(4);
  await expect(seen).not.toContainText('drawn here');
  await page.getByTestId('abc-back').click();
  await expect(box).toHaveValue(empty);
  await expect(notes).toHaveCount(0);
  await expect(seen).toContainText('drawn here');
  await box.fill('X:1\nM:3/4\nL:1/4\nK:C\n');
  await expect(remarks).toHaveText('There is no note in it yet.');
  const before = (await box.boundingBox())!;

  // One key after another, and nothing is pressed besides: the drawing keeps up.
  await box.press('Control+End');
  await box.pressSequentially('C E G |');
  await expect(notes).toHaveCount(3);
  await expect(remarks).toHaveCount(0);
  await expect(page.getByTestId('editor')).toHaveAttribute('data-notes', 'no');
  await expect(page.getByTestId('page').locator('.abcjs-note')).toHaveCount(0);
  // The mark is on the note that the cursor stands at or behind.
  const marked = () =>
    notes.evaluateAll((all) => all.findIndex((note) => note.classList.contains('n-current')));
  await expect.poll(marked).toBe(2);
  for (let i = 0; i < 3; i += 1) await box.press('ArrowLeft');
  await expect.poll(marked).toBe(2);
  await box.press('ArrowLeft');
  await expect.poll(marked).toBe(1);
  await box.press('Control+Home');
  await expect.poll(marked).toBe(-1);

  // A sign that means nothing, and a bar that does not add up: both are said, and lead to the place.
  await box.press('Control+End');
  await box.pressSequentially(' c ? B | c3 |]');
  await expect(remarks.getByRole('button')).toHaveText([
    'Line 5: “?” means nothing there and is left out.',
    'Bar 2 is one beat short.',
  ]);
  await remarks.getByRole('button').first().click();
  await expect(box).toBeFocused();
  await page.keyboard.type('A');
  await expect(remarks).toHaveCount(0);
  await expect(box).toHaveValue('X:1\nM:3/4\nL:1/4\nK:C\nC E G | c A B | c3 |]');
  await expect(notes).toHaveCount(7);
  // Nothing moved under the hands meanwhile.
  expect((await box.boundingBox())!).toEqual(before);

  // Without its key it cannot be read. The last drawing stays, and nothing can be put on the page.
  const whole = await box.inputValue();
  await box.fill(whole.replace('K:C', ''));
  await expect(remarks).toContainText('It has no key yet');
  await expect(notes).toHaveCount(7);
  await expect(page.getByTestId('abc-read')).toBeDisabled();
  // Of many faults the first five are listed.
  await box.fill('X:1\nM:3/4\nL:1/4\nK:C\n? C ? D ? E ? | ? F ? G ? A |]');
  await expect(remarks.getByRole('button')).toHaveCount(5);
  await expect(remarks.locator('li').last()).toHaveText('And 2 more.');
  await page.getByTestId('abc-back').click();
  await expect(box).not.toHaveValue(/c A B/);
  await expect(remarks).toHaveCount(0);

  await box.fill(whole);
  await page.getByTestId('abc-read').click();
  await expect
    .poll(async () => (await onPage(page)).map(([midi]) => midi))
    .toEqual([60, 64, 67, 72, 69, 71, 72]);
  await expect(page.getByTestId('page').locator('.abcjs-note')).toHaveCount(7);
  await expect(page.getByTestId('abc-read')).toBeDisabled();
  // The page's own way back goes for this as well, and the text follows the page.
  await page.getByTestId('undo').click();
  await expect(box).toHaveValue(empty);
  await expect(notes).toHaveCount(0);
  await expect(page.getByTestId('editor')).toHaveAttribute('data-notes', 'no');
});

test('in a long text the place that is meant is brought into view, in the text and in the drawing', async ({
  page,
}) => {
  await page.goto('./#/write');
  await page.getByTestId('head-close').click();
  await page.getByTestId('fold-text').locator('summary').first().click();
  const box = page.getByTestId('abc-text');
  const line = 'C D E F | G A B c | c B A G | F E D C |';
  const lines = Array.from({ length: 16 }, () => line);
  lines[13] = 'C D E F | G A B | c B A G | F E D C |';
  await box.fill(`X:1\nM:4/4\nL:1/4\nK:C\n${lines.join('\n')}`);
  await page
    .getByTestId('abc-remarks')
    .getByRole('button', { name: 'Bar 54 is one beat short.' })
    .click();
  await expect.poll(() => box.evaluate((el) => el.scrollTop)).toBeGreaterThan(50);
  const frame = (await page.getByTestId('typed-page').boundingBox())!;
  const note = page.getByTestId('typed-page').locator('.n-current').first();
  await expect
    .poll(async () => {
      const at = (await note.boundingBox())!;
      return at.y > frame.y && at.y + at.height < frame.y + frame.height;
    })
    .toBe(true);
});

test('what is typed in the moment a box comes to the page is not lost', async ({ page }) => {
  await openFresh(page);
  /** Goes somewhere, and types into a box as soon as it is there: before the page has been painted even once. */
  const typeAtOnce = (press: string, box: string, words: string) =>
    page.evaluate(
      ([from, into, text]) =>
        new Promise<void>((resolve) => {
          const watch = new MutationObserver(() => {
            const field = document.querySelector<HTMLInputElement>(`[data-testid=${into}]`);
            if (!field) return;
            watch.disconnect();
            field.value = text;
            field.dispatchEvent(new InputEvent('input', { bubbles: true }));
            resolve();
          });
          watch.observe(document, { childList: true, subtree: true });
          if (from.startsWith('#')) location.hash = from;
          else document.querySelector<HTMLElement>(from)!.click();
        }),
      [press, box, words] as const,
    );
  await typeAtOnce('#/add', 'which-song', 'aloha oe');
  await expect(page.getByTestId('free-pieces')).toBeVisible();
  await expect(page.getByTestId('which-song')).toHaveValue('aloha oe');

  await page.goto('./#/write');
  await page.getByTestId('head-close').click();
  await typeAtOnce('[data-testid=fold-text] summary', 'abc-text', 'X:1\nK:C\nC D E');
  await page.getByTestId('abc-read').click();
  await expect.poll(async () => (await onPage(page)).map(([midi]) => midi)).toEqual([60, 62, 64]);
});

test('pages that the drawing library has trouble with are drawn all the same', async ({ page }) => {
  await page.goto('./#/write');
  await page.getByTestId('head-close').click();
  await page.getByTestId('fold-text').locator('summary').click();
  const two = 'V:1\nV:2 clef=bass\n';
  for (const [what, head, body, notes] of [
    ['a triplet that begins with a very long rest', '', '(3:2:2z16 z | c8 |]', 1],
    ['one with a dot as well', '', '(3:2:3z24 c c | c8 |]', 3],
    ['a rest of a whole bar in a triplet of a short bar', 'M:3/4\n', '(3:2:2z8 z | c6 |]', 1],
    [
      'a rest in a triplet that is not to be printed',
      two,
      '[V:1] (3:2:3x2 c2 c2 c4 | c8 |]\n[V:2] C,8 | (3:2:3x4 C,4 C,4 |]',
      7,
    ],
    [
      'another key and clef where a line begins, with two voices',
      two,
      '[V:1] c8 | c8 | c8 | c8 [K:D] | f8 |]\n[V:2] C,8 | C,8 | C,8 | C,8 [K:D clef=treble] | f8 |]',
      10,
    ],
  ] as const) {
    await page.getByTestId('abc-text').fill(`X:1\nM:4/4\nL:1/8\n${head}K:C\n${body}\n`);
    await page.getByTestId('abc-read').click();
    await expect(page.getByTestId('page').locator('.abcjs-note'), what).toHaveCount(notes);
    await expect(page.getByTestId('page'), what).not.toContainText('could not be drawn');
  }
});

test.describe('a page that is not finished', () => {
  test('is there again after the app was closed in the middle, and goes on where it stopped', async ({
    page,
  }) => {
    await page.goto('./#/write/Half%20a%20Tune');
    await page.getByTestId('head-close').click();
    await expect(page.getByTestId('pen-says')).toContainText('Press the key of the first note');
    for (const midi of [60, 64, 67]) await page.getByTestId(`key-${midi}`).click();
    await page.getByTestId('shape-2').click();
    // Closed without a word, a little later.
    await expect.poll(async () => (await storedDocs(page, 'draft')).length).toBe(1);
    await page.reload();
    await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();

    await page.goto('./#/add');
    const unfinished = page.getByTestId('unfinished');
    await expect(unfinished).toContainText('You have not finished “Half a Tune” (1 bar so far).');
    await page.getByTestId('go-on').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await expect(page.getByTestId('beats')).toHaveAttribute('data-has', '4');
    // The next key goes behind the last one, in the next bar.
    await page.getByTestId('key-72').click();
    await expect(page.getByTestId('pen-says')).toContainText('C, a half note.');
    await expect(page.getByTestId('beats')).toContainText('Bar 2: 2 of 4');
    // Left by the way back, with no time for it to be kept meanwhile.
    await page.getByTestId('page-back').click();
    await expect(page.getByTestId('add')).toBeVisible();
    await page.goto('./#/add');
    await page.getByTestId('go-on').click();
    await expect(page.getByTestId('beats')).toContainText('Bar 2: 2 of 4');

    // Also where a note in the middle was being changed.
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect(page.getByTestId('pen-says')).toContainText('A, a half note. In bar 1.');
    await expect.poll(async () => JSON.stringify(await storedDocs(page, 'draft'))).toContain('A4');
    await page.reload();
    await expect(page.getByTestId('pen-says')).toContainText('A, a half note. In bar 1.');
    await page.keyboard.press('ArrowDown');

    // Saved, it is a song, and no longer something that waits to be finished.
    await page.getByTestId('finish').click();
    await expect(page.getByTestId('finish-title')).toHaveValue('Half a Tune');
    await page.getByTestId('save-wait').click();
    await expect(page.getByTestId('waits')).toBeVisible();
    const [song] = await songsKept(page);
    expect(heard(song!.abc)).toEqual([
      [60, 1],
      [64, 1],
      [67, 2],
      [72, 2],
    ]);
    await page.goto('./#/add');
    await expect(page.getByTestId('add')).toBeVisible();
    await expect.poll(async () => (await storedDocs(page, 'draft')).length).toBe(0);
    await expect(unfinished).toHaveCount(0);
  });

  test('is kept at once when another app comes to the front, for a phone may close this one meanwhile', async ({
    page,
  }) => {
    await change(page);
    await page.keyboard.press('ArrowUp');
    expect(await storedDocs(page, 'draft')).toEqual([]);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    // (By itself the page is put away a second and a half after a change.)
    await expect
      .poll(async () => (await storedDocs(page, 'draft')).length, { timeout: 700 })
      .toBe(1);
    const [draft] = await storedDocs(page, 'draft');
    expect(heard((draft!.data as { abc: string }).abc)).toEqual(but({ 0: [62, 1] }));
  });

  test('of a song is kept beside the song, which stays as it was until it is saved', async ({
    page,
  }) => {
    await change(page);
    await page.keyboard.press('ArrowUp');
    expect(await onPage(page)).toEqual(but({ 0: [62, 1] }));
    await page.goto('./#/song/plain-page');
    await expect(page.getByTestId('song')).toBeVisible();
    expect(heard((await songsKept(page))[0]!.abc)).toEqual(PLAIN_NOTES);

    await page.getByTestId('change-notes').click();
    await expect(page.getByTestId('unfinished')).toContainText('You had begun to change this song');
    await page.getByTestId('fold-text').locator('summary').click();
    expect(await onPage(page)).toEqual(but({ 0: [62, 1] }));
    await page.getByTestId('start-over').click();
    await expect(page.getByTestId('unfinished')).toHaveCount(0);
    await page.getByTestId('fold-text').locator('summary').click();
    expect(await onPage(page)).toEqual(PLAIN_NOTES);
    // It is not a new tune, so the page for adding songs does not speak of it.
    await page.goto('./#/add');
    await expect(page.getByTestId('add')).toBeVisible();
    await expect(page.getByTestId('unfinished')).toHaveCount(0);
  });
});

/** Another page made up for this: a flat, notes that come twice running, a leap of eight steps, a rest. */
const PLAYED = notesOf(`
  F4 quarter, F4 quarter, A4 quarter
  C5 half, C5 quarter
  B♭4 quarter dot, A4 eighth, G4 quarter
  A4 half dot
  rest quarter, F4 eighth, F4 eighth, F5 quarter
  E5 quarter, C5 half
  B♭4 eighth, B♭4 eighth, A4 quarter, G4 quarter
  F4 half dot
`);
const PLAYED_KEYS: Record<string, number> = {
  F4: 65,
  G4: 67,
  A4: 69,
  'B♭4': 70,
  C5: 72,
  E5: 76,
  F5: 77,
};
const PLAYED_MEANT = notesOf(`
  65 1, 65 1, 69 1
  72 2, 72 1
  70 1.5, 69 0.5, 67 1
  69 3
  65 0.5, 65 0.5, 77 1
  76 1, 72 2
  70 0.5, 70 0.5, 69 1, 67 1
  65 3
`).map((note) => note.map(Number));

/**
 * Writes that page the way somebody does who sits at an instrument: one hand
 * plays the note, the other says its shape with a digit of the computer.
 */
async function writePlayed(
  page: Page,
  play: (midi: number) => Promise<void>,
  begin?: () => Promise<void>,
): Promise<void> {
  await page.getByLabel('Sharps or flats at the beginning').selectOption({ label: '1 flat: B♭' });
  await page.getByLabel('Time signature').selectOption('3/4');
  await page.getByTestId('head-close').click();
  await page.getByTestId('fold-text').locator('summary').click();
  await begin?.();
  const written = async () => (await onPage(page)).length;
  const digit: Record<string, string> = { whole: '1', half: '2', quarter: '4', eighth: '8' };
  let last = 'quarter';
  for (const [key, shape, dot] of PLAYED as [string, string, string?][]) {
    const before = await written();
    if (key === 'rest') await page.keyboard.press('0');
    else {
      await play(PLAYED_KEYS[key]!);
      // It is there before the next thing is done.
      await expect.poll(written).toBe(before + 1);
    }
    // The app says what it has written.
    const name = key === 'rest' ? /rest/ : key.replace(/\d/, '');
    await expect(page.getByTestId('pen-says')).toContainText(name);
    if (shape !== last) await page.keyboard.press(digit[shape]!);
    if (dot) await page.keyboard.press('.');
    last = dot ? `dotted ${shape}` : shape;
  }
}

/** The page is what was played, every bar is full, and it can be kept as a song. */
async function endPlayed(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('This one ends on F, the home of F major');
  await expect(sheet).not.toContainText('not add up');
  await sheet.getByLabel('What is it called?').fill('Played In');
  await page.getByRole('button', { name: 'Add it and practise it', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Played In' })).toBeVisible();
  const [song] = await songsKept(page);
  expect(heard(song!.abc)).toEqual(PLAYED_MEANT);
  expect(readAbc(song!.abc).bars).toHaveLength(8);
}

test.describe('writing with an instrument', () => {
  test('a whole page through a cable, note by note', async ({ page }) => {
    await installMidi(page);
    await page.goto('./#/setup');
    await page.getByTestId('midi-start').click();
    await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
    await page.goto('./#/write');
    let down: number | null = null;
    await writePlayed(page, async (midi) => {
      // Each key is still down when the next one is struck, as in smooth playing. The same key has to come up first.
      const up = down === null ? [] : [{ bytes: [0x80, down, 0], at: down === midi ? 80 : 160 }];
      down = midi;
      await midiSendTimed(
        page,
        [{ bytes: [0x90, midi, 70], at: 120 }, ...up].sort((a, b) => a.at - b.at),
      );
    });
    await endPlayed(page);
  });

  test('a whole page through the microphone, with the speakers on', async ({ page }) => {
    test.setTimeout(90_000);
    // What the app plays comes back through the microphone, half as loud and a little later.
    await installRoom(page, { delayMs: 60, gain: 0.5 });
    await page.goto('./#/write');
    const listen = page.getByTestId('pen-listen');
    let count = 0;
    await writePlayed(
      page,
      async (midi) => {
        const at = (await audioNow(page)) + 0.05;
        // Every fourth note is struck so hard that its octave is heard first, for a tenth of a second.
        const late = (count += 1) % 4 === 0 ? 0.11 : 0;
        await roomPlay(page, [
          ...(late > 0 ? [{ at, hz: hz(midi + 12), dur: late, decay: false }] : []),
          { at: at + late, hz: hz(midi), dur: 0.9, decay: true },
        ]);
      },
      async () => {
        await listen.click();
        await expect(listen).toHaveAttribute('aria-pressed', 'true');
      },
    );
    // A note that is picked sounds from the speakers, and so does the whole page. Neither is written down.
    const before = await onPage(page);
    const first = await place(page, 0);
    await page.mouse.click(first.x, first.y);
    await expect(page.getByTestId('pen-says')).toContainText('F, a quarter note');
    await page.waitForTimeout(1200);
    expect(await onPage(page)).toEqual(before);
    await page.getByTestId('hear').click();
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: 'Stop', exact: true }).click();
    expect(await onPage(page)).toEqual(before);
    await endPlayed(page);
  });
  test('through a cable: keys struck at once are one chord, and one step', async ({ page }) => {
    await installMidi(page);
    await page.goto('./#/setup');
    await page.getByTestId('midi-start').click();
    await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
    await page.goto('./#/write');
    // The first key closes what stands at the beginning of the page: it has been said.
    await expect(page.getByTestId('head-name')).toBeVisible();
    const strike = (...keys: number[]) =>
      midiSendTimed(page, [
        ...keys.map((key, i) => ({ bytes: [0x90, key, 80], at: i * 8 })),
        ...keys.map((key, i) => ({ bytes: [0x80, key, 0], at: 200 + i })),
      ]);
    await strike(60, 64, 67);
    await expect(page.getByTestId('pen-says')).toContainText('C E G, a quarter note.');
    await strike(62);
    await strike(71);
    await page.getByTestId('fold-text').locator('summary').click();
    expect(await onPage(page)).toEqual([
      [60, 1],
      [64, 1],
      [67, 1],
      [62, 1],
      [71, 1],
    ]);
    for (let i = 0; i < 3; i += 1) await page.getByTestId('undo').click();
    await expect(page.getByTestId('undo')).toBeDisabled();
    await expect(page.getByTestId('editor')).toHaveAttribute('data-notes', 'no');
    await page.getByTestId('redo').click();
    expect(await onPage(page)).toEqual([
      [60, 1],
      [64, 1],
      [67, 1],
    ]);
  });

  test('through the microphone, for as long as it is asked to listen', async ({ page }) => {
    await installMic(page);
    await page.goto('./#/write');
    await page.getByTestId('head-close').click();
    const play = (...midis: number[]) =>
      micPlay(
        page,
        midis.map((midi, i) => ({ hz: hz(midi), at: 0.1 + i * 0.7, dur: 0.5, decay: true })),
      );
    const listen = page.getByTestId('pen-listen');
    await expect(listen).toHaveAttribute('aria-pressed', 'false');
    await listen.click();
    await expect(listen).toHaveAttribute('aria-pressed', 'true');
    await play(64, 67, 69);
    await page.getByTestId('fold-text').locator('summary').click();
    await expect.poll(async () => (await onPage(page)).map(([midi]) => midi)).toEqual([64, 67, 69]);
    await listen.click();
    await expect(listen).toHaveAttribute('aria-pressed', 'false');
    await play(72);
    await page.waitForTimeout(1200);
    expect((await onPage(page)).map(([midi]) => midi)).toEqual([64, 67, 69]);
  });
});

test('a long page is shown a few lines at a time, goes to a bar that does not add up, and plays from there', async ({
  page,
}) => {
  await installRoom(page);
  await installEar(page);
  // Forty bars, each on its own note of a scale up and down. One of them is a beat short.
  const scale = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'c', 'B', 'A', 'G', 'F', 'E', 'D'];
  const bars = Array.from({ length: 40 }, (_, i) => {
    const note = scale[i % scale.length]!;
    return i === 30 ? `${note}2 ${note}` : `${note}2 ${note}2`;
  });
  const rows = Array.from({ length: 10 }, (_, i) => bars.slice(4 * i, 4 * i + 4).join(' | '));
  await change(page, `X:1\nT:Long Way\nM:4/4\nL:1/4\nQ:1/4=200\nK:C\n${rows.join(' |\n')} |]\n`);
  const shown = page.getByTestId('page');
  await expect(shown).toHaveAttribute('data-bars', '0-12');
  await expect(page.getByTestId('bars-shown')).toHaveText('Bars 1 to 12 of 40');
  await expect(page.getByTestId('bars-earlier')).toBeDisabled();
  await page.getByTestId('bars-later').click();
  await expect(page.getByTestId('bars-shown')).toHaveText('Bars 9 to 20 of 40');
  await page.getByTestId('bars-earlier').click();
  await expect(page.getByTestId('bars-shown')).toHaveText('Bars 1 to 12 of 40');

  await page.getByTestId('uneven').getByRole('button', { name: '31', exact: true }).click();
  await expect(page.getByTestId('pen-says')).toContainText('In bar 31.');
  const [from, to] = (await shown.getAttribute('data-bars'))!.split('-').map(Number);
  expect(from).toBeLessThanOrEqual(30);
  expect(to).toBeGreaterThan(30);
  await expect(page.getByTestId('picked')).toBeInViewport();

  // (A note that is tapped sounds, and with it the app has made its first sound.)
  const { x, y } = await place(page, 0);
  await page.mouse.click(x, y);
  await expect(page.getByTestId('pen-says')).not.toContainText('In bar 31.');

  // It plays from the picked note on to the end, and the page goes along with it.
  await page.getByTestId('uneven').getByRole('button', { name: '31', exact: true }).click();
  await recordStart(page);
  await sounded(page);
  await page.getByTestId('hear').click();
  const lit = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen: string[] = [];
        let last = '';
        const look = () => {
          const shows = document.querySelector<HTMLElement>('[data-testid=page]')!;
          const note = shows.querySelector('.abcjs-note.n-current')?.getAttribute('class') ?? '';
          const [, bar, n] = /abcjs-mm(\d+) .*abcjs-n(\d+)/.exec(note) ?? [];
          const name = bar ? `${1 + parseInt(shows.dataset.bars!, 10) + Number(bar)}.${n}` : '';
          // (When the page goes on, its notes are drawn a moment after it says so.)
          if (name && name === last && seen.at(-1) !== name) seen.push(name);
          last = name;
          const button = document.querySelector('[data-testid=hear]')!;
          if (button.getAttribute('aria-label') === 'Stop') requestAnimationFrame(look);
          else resolve(seen);
        };
        look();
      }),
  );
  expect(lit).toEqual(Array.from({ length: 10 }, (_, i) => [`${31 + i}.0`, `${31 + i}.1`]).flat());
  await expect(page.getByTestId('bars-shown')).toHaveText('Bars 29 to 40 of 40');
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.01);
  // Whoever writes wants to hear what stands there: in time to the last note, and none that rings into the next.
  const { tones } = await sounded(page);
  expect(tones).toHaveLength(20);
  for (const [i, { at, dur }] of tones.entries()) {
    const next = tones[i + 1];
    if (next && i > 1) expect(Math.abs(next.at - at - 0.6)).toBeLessThan(0.014);
    if (next) expect(at + dur).toBeLessThan(next.at + 0.7);
  }
});

test.describe('changing notes with a finger', () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true });

  test('a tap picks a note, its handle moves it, and a page that is only scrolled stays as it is', async ({
    page,
  }) => {
    await change(page);
    const says = page.getByTestId('pen-says');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 0, y = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }],
      });

    // A tap beside the note means it too: a finger is wider than its head.
    const second = await place(page, 1);
    await page.touchscreen.tap(second.x + 6, second.y + 20);
    await expect(says).toContainText('D, a quarter note. In bar 1.');

    const handle = async () => {
      const box = (await page.getByTestId('handle').boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(38);
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const scrolled = () =>
      page.evaluate(() => [window.scrollY, document.querySelector('.notation')!.scrollTop]);
    const { step } = second;
    const at = await handle();
    const before = await scrolled();
    await touch('touchStart', at.x, at.y);
    for (let i = 1; i <= 8; i += 1) await touch('touchMove', at.x, at.y - (i * 3 * step) / 8);
    await expect(says).toContainText('G, a quarter note.');
    await touch('touchEnd');
    expect(await onPage(page)).toEqual(but({ 1: [67, 1] }));
    // The page has stood still under the finger.
    expect(await scrolled()).toEqual(before);
    // Its handle has come along under the note, and goes down as well.
    const again = await handle();
    await touch('touchStart', again.x, again.y);
    for (let i = 1; i <= 8; i += 1) await touch('touchMove', again.x, again.y + (i * 2 * step) / 8);
    await touch('touchEnd');
    expect(await onPage(page)).toEqual(but({ 1: [64, 1] }));

    // Something comes between, a call or a second finger: the note is where it was before.
    const third = await handle();
    await touch('touchStart', third.x, third.y);
    for (let i = 1; i <= 4; i += 1) await touch('touchMove', third.x, third.y + i * step);
    await expect(says).toContainText('A, a quarter note.');
    await touch('touchCancel');
    await expect(says).toContainText('E, a quarter note.');
    expect(await onPage(page)).toEqual(but({ 1: [64, 1] }));

    // A finger that goes over the notes scrolls them, and changes nothing and picks nothing.
    const from = await place(page, 3);
    const still = await scrolled();
    await touch('touchStart', from.x, from.y);
    for (let i = 1; i <= 10; i += 1) await touch('touchMove', from.x, from.y - i * 12);
    await touch('touchEnd');
    await expect.poll(async () => (await scrolled()).join()).not.toBe(still.join());
    await expect(says).toContainText('E, a quarter note.');
    expect(await onPage(page)).toEqual(but({ 1: [64, 1] }));
  });
});
