// A recording into notes, in a real browser: files that are opened, what is
// shown and heard, what the learner can put right, and the microphone. The
// recordings are made up. What the app makes of them is held against what was
// played.

import { expect, test, type Page } from '@playwright/test';
import type { SongRecord } from '../src/engine/songs/library';
import { parseScore, performVoice, type Score } from '../src/engine/score/score';
import { meterTicks } from '../src/engine/score/sheet';
import { longSong } from '../tests/helpers/long';
import { BOOK, hit } from './band';
import { apart, installEar, sounded, type Sounded } from './ear';
import { choose, hz, offTheSide, perform, storedDocs, wear } from './helpers';
import { facts, fileOf, openFile, openPlayed, played, recording } from './recordings';
import { wavOf } from './records';
import {
  audioNow,
  installRoom,
  isMicOn,
  pullOutMic,
  recordedSound,
  recordStart,
  roomPlay,
} from './room';

const press = (page: Page, id: string) => page.getByTestId(id).click();
const start = (page: Page) => page.goto('./#/recording');
/** The tune of a song: when each note comes, which one it is and how long it lasts. */
const tuneOf = (score: Score) =>
  performVoice(score, 0).map(({ note, startTick }) => [startTick, note.midi, note.durTicks]);
/** The songs that were added. */
const songsIn = async (page: Page) =>
  (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
/** Each of them lies this close to its partner, in the same order. */
const near = (these: readonly number[], those: readonly number[], by: number) => {
  expect(these.length).toBe(those.length);
  expect(Math.max(...these.map((one, i) => Math.abs(one - those[i]!)))).toBeLessThan(by);
};
const second = async (page: Page) =>
  Number(await page.getByTestId('strip').getAttribute('aria-valuenow'));

test.describe('a file', () => {
  test('becomes a page of music, and then a song among the others, note for note', async ({
    page,
  }) => {
    await page.goto('./#/add');
    await press(page, 'from-recording');
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    const { score } = await openPlayed(
      page,
      'stepping-stones',
      { seed: 3 },
      '03 - stepping about.wav',
    );
    await expect(page.getByTestId('take-name')).toHaveValue('Stepping about');
    const { bpm, ...told } = await facts(page);
    expect(Math.abs(bpm - score.tempoBpm)).toBeLessThanOrEqual(3);
    expect(told).toEqual({
      meter: '4/4',
      key: 'C major',
      right: expect.stringMatching(/^(9|10) of 10/),
    });

    await press(page, 'to-editor');
    await expect(page.getByTestId('editor')).toBeVisible();
    await press(page, 'finish');
    await expect(page.getByTestId('finish-title')).toHaveValue('Stepping about');
    await press(page, 'save-practise');
    await expect(page.getByTestId('song')).toBeVisible();
    const [kept] = await songsIn(page);
    expect(kept!.source).toBe('From a recording');
    expect(tuneOf(parseScore(kept!.abc))).toEqual(tuneOf(score));
    expect(await storedDocs(page, 'draft')).toEqual([]);
  });

  test('in a minor key stays in it, and both hands go onto the page', async ({ page }) => {
    await start(page);
    const { score } = await openPlayed(page, 'grey-morning', { seed: 2 });
    expect((await facts(page)).key).toBe('A minor');
    const staves = page.getByTestId('page-card').locator('.abcjs-staff');
    const lines = await staves.count();
    await press(page, 'wants-hands');
    await expect(page.getByTestId('wants-hands')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => staves.count()).toBeGreaterThanOrEqual(2 * lines);
    await press(page, 'to-editor');
    await expect(page.getByTestId('editor')).toBeVisible();
    await press(page, 'finish');
    await expect(page.getByTestId('finish-minor')).toHaveAttribute('aria-checked', 'true');
    await press(page, 'save-wait');
    await expect(page.getByTestId('song')).toBeVisible();
    const [kept] = await songsIn(page);
    expect(kept!.waits).toBe(true);
    const made = parseScore(kept!.abc);
    expect(made.key.mode).toBe('minor');
    expect(tuneOf(made).map(([, midi]) => midi)).toEqual(tuneOf(score).map(([, midi]) => midi));
    // The left hand has the chords, below the tune.
    expect(performVoice(made, 1).length).toBeGreaterThan(20);
  });

  test('in minor stays there when it is added, also where the tune ends on another note', async ({
    page,
  }) => {
    // It ends on C, which by itself would speak for C major.
    const score = parseScore(
      [
        'X:1',
        'T:Made up',
        'M:4/4',
        'L:1/4',
        'Q:1/4=96',
        'K:Am',
        '"Am"A2 e2 | "Am"c2 A2 | "Dm"d2 f2 | "E"e2 ^G2 | "Am"A2 e2 | "Dm"f2 d2 | "E"e2 ^G2 | "Am"c4 |]',
      ].join('\n'),
    );
    await start(page);
    await openPlayed(page, score, { seed: 2 });
    expect(await facts(page)).toMatchObject({ meter: '4/4', key: 'A minor' });
    await press(page, 'to-editor');
    await expect(page.getByTestId('editor')).toBeVisible();
    await press(page, 'finish');
    await expect(page.getByTestId('finish-minor')).toHaveAttribute('aria-checked', 'true');
    await press(page, 'save-wait');
    await expect(page.getByTestId('song')).toBeVisible();
    const made = parseScore((await songsIn(page))[0]!.abc);
    expect(made.key).toEqual(score.key);
    expect(tuneOf(made)).toEqual(tuneOf(score));
  });
});

test.describe('what is heard', () => {
  test('is the recording from the place that is looked at, with the notes and the beat laid over it in time', async ({
    page,
  }) => {
    await installEar(page);
    await start(page);
    const { beats, bars, notes, tune } = await openPlayed(page, 'small-waltz', { seed: 2 });
    const first = notes[0]!.from;
    await press(page, 'take-play');
    await expect(page.getByTestId('take-play')).toHaveText('Stop');
    const heard = await sounded(page);
    // It begins half a second before the first note, and not with the silence before it.
    expect(heard.strokes).toHaveLength(1);
    const { at, from } = heard.strokes[0]!;
    expect(Math.abs(from - (first - 0.5))).toBeLessThan(0.05);
    const into = (moments: readonly number[]) => moments.map((moment) => moment - at + from);
    // (After the last beat of the song comes the end of its last note.)
    near(into(heard.clicks).slice(0, beats.length - 1), beats.slice(0, -1), 0.06);
    near(into(heard.firsts).slice(0, bars.length), bars, 0.06);
    // With them the tune, as it was played, or everything, if everything is to go onto the page.
    const laidOver = ({ tones }: Sounded, since: number, sinceWhen: number) =>
      // (What is stopped before it begins is never heard.)
      tones
        .filter(({ dur }) => dur > 0)
        .map(({ at: when, midi }) => ({ midi, from: when - since + sinceWhen }));
    const missing = (
      laid: { midi: number; from: number }[],
      of: { midi: number; from: number }[],
    ) =>
      of.filter(
        (note) =>
          !laid.some((one) => one.midi === note.midi && Math.abs(one.from - note.from) < 0.06),
      ).length;
    const laid = laidOver(heard, at, from);
    expect(missing(laid, tune)).toBe(0);
    expect(laid).toHaveLength(tune.length);
    await press(page, 'wants-hands');
    const more = await sounded(page);
    const all = laidOver(more, more.strokes[0]!.at, more.strokes[0]!.from);
    expect(more.strokes[0]!.from).toBeLessThan(2);
    const rest = notes.filter((note) => note.from > more.strokes[0]!.from);
    expect(missing(all, rest)).toBeLessThanOrEqual(0.05 * rest.length);
    expect(all.length).toBeLessThanOrEqual(1.15 * notes.length);

    // Stopped, and on from there: from the same second.
    await page.waitForTimeout(1500);
    await press(page, 'take-play');
    await expect(page.getByTestId('take-play')).toHaveText('Play');
    const place = await second(page);
    await press(page, 'take-play');
    const goesOn = await sounded(page);
    const again = goesOn.strokes[0]!;
    expect(Math.abs(again.from - place)).toBeLessThan(0.6);
    expect(again.from).toBeGreaterThan(from + 1);
    // Nothing of what lies before it is played, and the picture runs on from there.
    const since = laidOver(goesOn, again.at, again.from).map((note) => note.from);
    expect(since.length).toBeGreaterThan(10);
    expect(Math.min(...since)).toBeGreaterThan(again.from - 0.1);
    await page.waitForTimeout(1200);
    expect(await second(page)).toBeGreaterThan(place);
    // At its end it stops by itself. Then it begins from the start again.
    await press(page, 'take-play');
    await page.getByTestId('strip').press('End');
    await press(page, 'take-play');
    expect((await sounded(page)).strokes[0]!.from).toBe(0);
  });

  test('is also the page: the bars that are shown, as they are written, and no others', async ({
    page,
  }) => {
    await installEar(page);
    await start(page);
    const { score } = await openPlayed(page, 'five-finger-walk', { seed: 2 });
    const bar = meterTicks(score.meter);
    const written = (from: number, to: number) =>
      performVoice(score, 0)
        .filter(({ startTick }) => startTick >= from * bar && startTick < to * bar)
        .map(({ note }) => note.midi);
    const [hear, listen] = [page.getByTestId('hear-page'), page.getByTestId('take-play')];
    /** The tune is heard from its first note to its last, and with it a low note at the beginning and in the middle of each bar, and chords. */
    const heardAre = async (from: number, to: number) => {
      const { tones } = await sounded(page);
      const { tune, under } = apart(tones, written(from, to));
      expect(tune).toHaveLength(written(from, to).length);
      expect(under.filter(({ midi }) => midi < 47.5)).toHaveLength(2 * (to - from));
      expect(Math.max(...under.map(({ midi }) => midi))).toBeLessThan(70);
      // Nothing comes after the last bar.
      expect(under.at(-1)!.at).toBeLessThan(tune.at(-1)!.at + 4);
    };
    await sounded(page);
    await hear.click();
    await expect(hear).toHaveText('Stop');
    await heardAre(0, 8);
    // The recording and the page are not heard at the same time, whichever comes first.
    await listen.click();
    await expect(hear).toHaveText(/^Hear these bars/);
    await expect(listen).toHaveText('Stop');
    await hear.click();
    await expect(listen).toHaveText('Play');
    await expect(hear).toHaveText('Stop');
    await hear.click();
    await expect(hear).toHaveText(/^Hear these bars/);

    await page.getByTestId('strip').press('End');
    await expect(page.getByTestId('page-card')).toHaveAttribute('data-from', '8');
    await sounded(page);
    await hear.click();
    await expect(hear).toHaveText('Stop');
    await heardAre(8, 16);
  });

  test('each of the three can be switched on and off while it plays', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await start(page);
    // (Somebody recorded it twenty times too softly. It is heard all the same.)
    const soft = played('five-finger-walk', { chords: 0 }).sound.map((sample) => sample / 20);
    await openFile(page, fileOf(soft));
    // The clicks lie far above everything that was played, and the notes that were heard are plain tones.
    const clicks = [4400, 5500];
    const listen = async () => {
      await page.waitForTimeout(200);
      await recordStart(page);
      await page.waitForTimeout(1400);
      const { peak, levels } = await recordedSound(page, clicks);
      return { peak, clicks: Math.max(...levels) };
    };
    const isOn = (track: string) =>
      expect(page.getByTestId(`hear-${track}`)).toHaveAttribute('aria-pressed', 'true');

    await press(page, 'take-play');
    await isOn('recording');
    const alone = await listen();
    expect(alone.peak).toBeGreaterThan(0.05);
    await press(page, 'hear-beat');
    await isOn('beat');
    const both = await listen();
    expect(both.clicks).toBeGreaterThan(10 * alone.clicks);
    await press(page, 'hear-recording');
    await press(page, 'hear-beat');
    const none = await listen();
    expect(none.peak).toBeLessThan(0.002);
    await press(page, 'hear-notes');
    await isOn('notes');
    const notes = await listen();
    expect(notes.peak).toBeGreaterThan(0.02);
    expect(notes.clicks).toBeLessThan(0.1 * both.clicks);
  });
});

test.describe('the picture', () => {
  test('is pulled along, by a finger or with the keys, and the page turns with it', async ({
    page,
  }) => {
    await start(page);
    const { bars, notes, sound } = await openPlayed(page, 'five-finger-walk', { seed: 2 });
    const roll = page.getByTestId('roll');
    const [card, strip] = [page.getByTestId('page-card'), page.getByTestId('strip')];
    await expect(card).toHaveAttribute('data-from', '0');
    const box = (await roll.boundingBox())!;
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(middle.x, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x - 260, middle.y, { steps: 5 });
    await page.mouse.up();
    const pulled = await second(page);
    expect(pulled).toBeGreaterThan(1);
    await expect(page.getByTestId('take-clock')).toHaveText(
      new RegExp(` of 0:${Math.floor(sound.length / 22050)}$`),
    );

    // The keys that light up are those that sound at that moment.
    await strip.focus();
    for (const key of ['Home', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(key);
    const now = await second(page);
    expect(now).toBe(10);
    const lit = async () =>
      ((await roll.getAttribute('data-under')) ?? '').split(' ').filter(Boolean).map(Number);
    const sounding = notes.filter(({ from, to }) => from < now - 0.1 && to > now + 0.1);
    expect(sounding.length).toBeGreaterThan(0);
    for (const { midi } of sounding) expect(await lit()).toContain(midi);
    await page.keyboard.press('Home');
    expect(await lit()).toEqual([]);

    // The page shows the eight bars around the place.
    const ninth = bars[8]!;
    await page.keyboard.press('End');
    for (let i = 0; i < 40 && (await second(page)) > ninth + 5; i += 1)
      await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveAttribute('data-from', '8');
    // Its last bar line is a double one, and that of the first eight bars is not: there the piece goes on.
    const strokes = card.locator('.abcjs-bar').last().locator('path');
    await expect(strokes).toHaveCount(2);
    while ((await second(page)) >= Math.floor(ninth)) await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveAttribute('data-from', '0');
    await expect(strokes).toHaveCount(1);

    // A place on the strip is touched.
    const whole = (await strip.boundingBox())!;
    await page.mouse.click(whole.x + 0.75 * whole.width, whole.y + whole.height / 2);
    expect(Math.abs((await second(page)) - 0.75 * (sound.length / 22050))).toBeLessThan(2);
  });

  test('comes closer and goes away, and a note that is touched is played and says how sure it is', async ({
    page,
  }) => {
    await installEar(page);
    await start(page);
    const { tune } = await openPlayed(page, 'grey-morning', { seed: 2 });
    const first = page.locator('.roll-notes rect.is-tune').first();
    const wide = async () => (await first.boundingBox())!.width;
    const usual = await wide();
    await press(page, 'zoom-in');
    await expect(page.getByTestId('zoom-in')).toBeDisabled();
    expect((await wide()) / usual).toBeGreaterThan(1.7);
    await press(page, 'zoom-out');
    await press(page, 'zoom-out');
    await expect(page.getByTestId('zoom-out')).toBeDisabled();
    expect((await wide()) / usual).toBeLessThan(0.65);
    await press(page, 'zoom-in');

    await sounded(page);
    const legend = page.getByTestId('legend');
    await expect(legend).toContainText('touch a note to hear it');
    await page.getByTestId('roll').scrollIntoViewIfNeeded();
    // Whoever pulls the picture by a note does not mean the note.
    const pull = async (by: number) => {
      const { x, y, width, height } = (await first.boundingBox())!;
      await page.mouse.move(x + width / 2, y + height / 2);
      await page.mouse.down();
      await page.mouse.move(x + width / 2 + by, y + height / 2, { steps: 4 });
      await page.mouse.up();
    };
    const stood = (await first.boundingBox())!.x;
    await pull(-30);
    expect((await first.boundingBox())!.x).toBeLessThan(stood - 20);
    await pull(30);
    await expect(legend).toContainText('touch a note to hear it');
    const box = (await first.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(legend).toContainText('I am quite sure of it.');
    expect((await sounded(page)).tones.map(({ midi }) => midi)).toEqual([tune[0]!.midi]);
    // Seen closer, the notes lie elsewhere, and the one that is touched is still the one that is meant.
    await press(page, 'zoom-in');
    const third = (await page.locator('.roll-notes rect.is-tune').nth(2).boundingBox())!;
    await page.mouse.click(third.x + third.width / 2, third.y + third.height / 2);
    await expect
      .poll(async () => (await sounded(page)).tones.map(({ midi }) => midi))
      .toEqual([tune[2]!.midi]);
  });
});

test.describe('the beat', () => {
  test('eight taps put it right, and from then on it is clicked', async ({ page }) => {
    await installEar(page);
    await start(page);
    const { beats } = await openPlayed(page, 'five-finger-walk');
    const before = await facts(page);
    // The learner counts it half as fast, and begins with the second of those beats.
    const half = beats.filter((_, i) => i % 2 === 1);
    await press(page, 'tap-beat');
    await expect(page.getByTestId('tapping')).toHaveAttribute('data-count', '0');
    await perform(
      page,
      'tapping',
      half.slice(0, 8).map((at, i) => ({ at: 1000 * at, kind: i % 2 ? 'space' : 'tap' })),
    );
    await expect(page.getByTestId('beat-card')).toHaveAttribute('aria-busy', 'false');
    const { bpm } = await facts(page);
    expect(Math.abs(2 * bpm - before.bpm)).toBeLessThanOrEqual(3);
    // It goes on playing, and the clicks lie where the taps were, up to the end.
    await expect(page.getByTestId('hear-beat')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('take-play')).toHaveText('Stop');
    const { strokes, clicks } = await sounded(page);
    const { at, from } = strokes.at(-1)!;
    const new_ = clicks.filter((click) => click >= at).map((click) => click - at + from);
    const wanted = half.filter((beat) => beat >= from - 0.02 && beat < half.at(-1)! - 0.1);
    expect(wanted.length).toBeGreaterThan(8);
    for (const beat of wanted)
      expect(Math.min(...new_.map((one) => Math.abs(one - beat)))).toBeLessThan(0.08);
  });

  test('tapping can be given up, and nothing has changed', async ({ page }) => {
    await start(page);
    await openPlayed(page, 'small-waltz');
    const before = await facts(page);
    await press(page, 'tap-beat');
    // Seven are not enough yet: the page has asked for eight.
    for (let i = 1; i <= 7; i += 1) {
      await page.waitForTimeout(150);
      await page.keyboard.press('Space');
      await expect(page.getByTestId('tapping')).toHaveAttribute('data-count', String(i));
    }
    await press(page, 'tap-cancel');
    await expect(page.getByTestId('take-play')).toHaveText('Play');
    await expect(page.getByTestId('beat-card')).toBeVisible();
    expect(await facts(page)).toEqual(before);
    // A tap that comes too late counts for nothing.
    await page.keyboard.press('Space');
    expect(await facts(page)).toEqual(before);
  });

  test('is also put right by a button or by a number, and so are the bars', async ({ page }) => {
    await installEar(page);
    await start(page);
    const { beats, bars } = await openPlayed(page, 'small-waltz', { seed: 2 });
    const settled = () =>
      expect(page.getByTestId('beat-card')).toHaveAttribute('aria-busy', 'false');
    const told = async () => {
      await settled();
      const { bpm, meter } = await facts(page);
      return { bpm, meter };
    };
    /** Where the beats lie and where the bars begin, as they are clicked. */
    const clicked = async () => {
      await settled();
      await page.getByTestId('strip').press('Home');
      await sounded(page);
      await press(page, 'take-play');
      const { strokes, clicks, firsts } = await sounded(page);
      await press(page, 'take-play');
      const into = (moments: readonly number[]) =>
        moments.map((moment) => moment - strokes[0]!.at + strokes[0]!.from);
      return { all: into(clicks), firsts: into(firsts) };
    };
    const usual = await told();
    expect(usual.meter).toBe('3/4');

    await press(page, 'twice');
    expect(Math.abs((await told()).bpm - 2 * usual.bpm)).toBeLessThanOrEqual(2);
    await press(page, 'half');
    expect((await told()).bpm).toBe(usual.bpm);
    near((await clicked()).all.slice(0, beats.length - 1), beats.slice(0, -1), 0.06);
    // While it plays, a new beat is clicked from there on, without another word.
    await press(page, 'take-play');
    await sounded(page);
    await press(page, 'twice');
    expect(Math.abs((await told()).bpm - 2 * usual.bpm)).toBeLessThanOrEqual(2);
    await page.waitForTimeout(100);
    const { strokes, clicks } = await sounded(page);
    expect(strokes).toHaveLength(1);
    const toCome = beats.filter((beat) => beat > strokes[0]!.from).length;
    expect(clicks.length).toBeGreaterThan(1.7 * toCome);
    await press(page, 'take-play');
    await press(page, 'half');
    expect((await told()).bpm).toBe(usual.bpm);
    // A number out of a streaming service. Nonsense is not taken.
    await page.getByTestId('known-pace').fill('7');
    await expect(page.getByTestId('use-pace')).toBeDisabled();
    await page.getByTestId('known-pace').fill('54');
    await press(page, 'use-pace');
    expect(Math.abs((await told()).bpm - 54)).toBeLessThanOrEqual(2);
    await page.getByTestId('known-pace').fill('108');
    await page.getByTestId('known-pace').press('Enter');
    expect(Math.abs((await told()).bpm - 108)).toBeLessThanOrEqual(2);

    // The bars begin a beat later, and again where they did.
    const before = (await clicked()).firsts;
    near(before.slice(0, bars.length), bars, 0.06);
    await press(page, 'bar-later');
    const later = (await clicked()).firsts.filter((at) => at > bars[0]!);
    near(
      later.slice(0, bars.length - 1),
      bars.slice(0, -1).map((at) => beats[beats.indexOf(at) + 1]!),
      0.06,
    );
    await press(page, 'bar-earlier');
    expect((await clicked()).firsts).toHaveLength(before.length);
    // Whoever counts the bars anew has the first beat where it is likeliest, and not the shift of before.
    await press(page, 'bar-later');
    await press(page, 'bar-of-3');
    near((await clicked()).firsts.slice(0, bars.length), bars, 0.06);

    // Quick beats that fall into three are written as triplets, slow ones in eighths.
    for (const [button, meter] of [
      ['bar-of-2', '2/4'],
      ['bar-of-4', '4/4'],
      ['parts-three', '4/4'],
      ['half', '6/8'],
      ['bar-of-3', '9/8'],
      ['parts-two', '3/4'],
      ['twice', '3/4'],
    ] as const) {
      await press(page, button);
      await expect(page.getByTestId('take-meter')).toHaveText(meter);
      await settled();
      if (/bar|parts/.test(button))
        await expect(page.getByTestId(button)).toHaveAttribute('aria-pressed', 'true');
    }
    expect((await told()).bpm).toBe(usual.bpm);
  });
});

test('a second look that fails takes nothing away', async ({ page }) => {
  await start(page);
  await openPlayed(page, 'small-waltz');
  const { bpm } = await facts(page);
  await page.evaluate(() => {
    const { postMessage } = Worker.prototype;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...more: never[]) {
      if ((message as { work?: string }).work === 'reading') throw new Error('no room');
      return postMessage.call(this, message, ...more);
    };
    Object.assign(window, { mend: () => (Worker.prototype.postMessage = postMessage) });
  });
  await press(page, 'half');
  await expect(page.getByTestId('take-trouble')).toHaveText('Something went wrong. (no room)');
  await expect(recording(page)).toHaveAttribute('data-stage', 'done');
  await expect(page.getByTestId('beat-card')).toHaveAttribute('aria-busy', 'false');
  expect((await facts(page)).bpm).toBe(bpm);
  // And when it works again, nothing is said any more.
  await page.evaluate(() => (window as unknown as { mend(): void }).mend());
  await press(page, 'half');
  await expect.poll(async () => (await facts(page)).bpm).toBe(Math.round(bpm / 2));
  await expect(page.getByTestId('take-trouble')).toHaveCount(0);
});

test('of several wishes the last one counts, whichever is done first', async ({ page }) => {
  await start(page);
  await openPlayed(page, 'small-waltz');
  const { bpm } = await facts(page);
  // The first answer takes its time.
  await page.evaluate(() => {
    const { postMessage } = Worker.prototype;
    let asked = 0;
    Worker.prototype.postMessage = function (this: Worker, message: unknown, ...more: never[]) {
      const send = () => postMessage.call(this, message, ...more);
      const isReading = (message as { work?: string }).work === 'reading';
      if (isReading && (asked += 1) === 1) setTimeout(send, 900);
      else send();
    };
  });
  await press(page, 'twice');
  await press(page, 'bar-of-2');
  await expect(page.getByTestId('take-meter')).toHaveText('2/4');
  await expect(page.getByTestId('beat-card')).toHaveAttribute('aria-busy', 'false');
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('take-meter')).toHaveText('2/4');
  expect(Math.abs((await facts(page)).bpm - 2 * bpm)).toBeLessThanOrEqual(2);
});

test('both ears of a stereo recording count, at whatever rate it was made', async ({ page }) => {
  await start(page);
  // The tune comes from the left and the chords from the right.
  const [tune, all] = [
    played('small-waltz', { rate: 44_100, chords: 0 }),
    played('small-waltz', { rate: 44_100 }),
  ];
  const chords = all.notes.length - all.tune.length;
  const sound = new Float32Array(2 * all.sound.length);
  all.sound.forEach((x, i) => {
    sound[2 * i] = tune.sound[i]!;
    sound[2 * i + 1] = x - tune.sound[i]!;
  });
  await openFile(page, {
    name: 'Wide.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(sound, 44_100, 2),
  });
  const heard = Number(await page.getByTestId('roll').getAttribute('data-notes'));
  expect(heard).toBeGreaterThan(tune.tune.length + 0.9 * chords);
  expect((await facts(page)).meter).toBe('3/4');
});

test.describe('a file that cannot be used', () => {
  const trouble = (page: Page) => page.getByTestId('take-trouble');

  test('is refused in words, and the next one is taken', async ({ page }) => {
    await start(page);
    const choose = (name: string, buffer: Buffer) =>
      page.getByTestId('recording-file').setInputFiles({ name, mimeType: 'audio/mpeg', buffer });
    await choose('letter.mp3', Buffer.from('Dear all, this is no music.'));
    await expect(trouble(page)).toHaveText('This file holds no sound that can be read here.');
    await expect(page.getByTestId('open-recording')).toBeVisible();
    // (A field that still held it would not notice when the same file is chosen again.)
    await expect(page.getByTestId('recording-file')).toHaveValue('');
    // Nothing but its beginning.
    await choose('empty.wav', fileOf(new Float32Array(0)).buffer);
    await expect(trouble(page)).toContainText('no sound');
    // Silence is a recording, but there are no notes in it.
    await openFile(page, fileOf(new Float32Array(22050 * 4), 'silence.wav'));
    await expect(trouble(page)).toHaveCount(0);
    await expect(page.getByTestId('no-notes')).toContainText('too few notes');
    await press(page, 'another');
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    await openPlayed(page, 'small-waltz');
    await expect(page.getByTestId('page-card')).toBeVisible();
  });

  test('is not even unpacked when it is longer than half an hour', async ({ page }) => {
    await start(page);
    // Thirty-one minutes of silence, as small as a file can be made.
    const long = wavOf(new Float32Array(31 * 60 * 3000), 3000);
    await page.evaluate((size) => {
      const unpack = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function (...all) {
        // The app unpacks its own piano at some time after it is opened: that is another matter.
        if (all[0].byteLength === size) document.body.dataset.unpacked = 'yes';
        return unpack.apply(this, all);
      };
    }, long.length);
    await page
      .getByTestId('recording-file')
      .setInputFiles({ name: 'evening.wav', mimeType: 'audio/wav', buffer: long });
    await expect(trouble(page)).toContainText('31 minutes long, and there is room for 30');
    expect(await page.evaluate(() => document.body.dataset.unpacked)).toBeUndefined();
  });
});

test.describe('when a part of the app is missing', () => {
  // (The service worker would have it all the same.)
  test.use({ serviceWorkers: 'block' });

  test('it says what to do, and lets the microphone go', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await page.route(/numbers-[^/]*\.js/, (route) => route.abort());
    await start(page);
    const trouble = page.getByTestId('take-trouble');
    await page
      .getByTestId('recording-file')
      .setInputFiles(fileOf(played('small-waltz').sound, 'One.wav'));
    await expect(trouble).toContainText('Is this device connected?');
    await press(page, 'listen-live');
    await expect(trouble).toContainText('Is this device connected?');
    await expect(page.getByTestId('open-recording')).toBeVisible();
    await expect.poll(() => isMicOn(page)).toBe(false);
  });
});

test.describe('from where it comes', () => {
  /** Lets go of a file over a part of the page. */
  const drop = async (page: Page, onto: string, file: ReturnType<typeof fileOf>) => {
    const data = await page.evaluateHandle(
      ([text, name]) => {
        const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
        const transfer = new DataTransfer();
        transfer.items.add(new File([bytes], name, { type: 'audio/wav' }));
        return transfer;
      },
      [file.buffer.toString('base64'), file.name] as const,
    );
    await page.dispatchEvent(onto, 'dragover', { dataTransfer: data });
    await page.dispatchEvent(onto, 'drop', { dataTransfer: data });
  };

  test('it may be dropped on the page, also where another one was, and on “Add a song”', async ({
    page,
  }) => {
    const [waltz, walk] = [played('small-waltz'), played('five-finger-walk')];
    await page.goto('./#/add');
    await expect(page.getByTestId('from-recording')).toBeVisible();
    await drop(page, 'main', fileOf(waltz.sound, 'waltz.wav'));
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    await expect(page.getByTestId('take-name')).toHaveValue('Waltz');
    await expect(page.getByTestId('take-meter')).toHaveText('3/4');
    await drop(page, '[data-testid=recording]', fileOf(walk.sound, 'walk.wav'));
    await expect(page.getByTestId('take-name')).toHaveValue('Walk');
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    await expect(page.getByTestId('take-meter')).toHaveText('4/4');
  });

  test('and where a file of notes is chosen, a recording is known for what it is', async ({
    page,
  }) => {
    await page.goto('./#/add');
    await page.getByTestId('song-file').setInputFiles(fileOf(played('small-waltz').sound));
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
  });

  test('what is being listened to can be forgotten for another one', async ({ page }) => {
    await start(page);
    const [once, short] = [played('five-finger-walk', { bpm: 40 }).sound, played('small-waltz')];
    // Three times in a row: enough work for some seconds.
    const long = Float32Array.from({ length: 3 * once.length }, (_, i) => once[i % once.length]!);
    await page.getByTestId('recording-file').setInputFiles(fileOf(long, 'Long.wav'));
    await expect(page.getByTestId('take-says')).toContainText('Listening to it');
    // (The helpers beside the page can be seen from here, a moment after they were called.)
    await expect.poll(() => page.workers().length).toBeGreaterThan(0);
    await press(page, 'take-cancel');
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    // They stop where they are, and do not finish it first.
    await expect.poll(() => page.workers().length, { timeout: 1500 }).toBe(0);
    // One after the other, without waiting for either.
    await page.getByTestId('recording-file').setInputFiles(fileOf(long, 'Long.wav'));
    await expect(page.getByTestId('take-says')).toContainText('Listening to it');
    await drop(page, '[data-testid=recording]', fileOf(short.sound, 'Short.wav'));
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    await expect(page.getByTestId('take-name')).toHaveValue('Short');
    await expect(page.getByTestId('take-meter')).toHaveText('3/4');
    // The long one does not come back, and nobody works on it any more.
    await expect.poll(() => page.workers().length).toBe(0);
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('take-name')).toHaveValue('Short');
    await expect(page.getByTestId('take-meter')).toHaveText('3/4');
  });

  test('a look at another page costs nothing', async ({ page }) => {
    await installEar(page);
    await start(page);
    await openPlayed(page, 'small-waltz');
    const before = await facts(page);
    await page.goto('./#/songs');
    await expect(page.getByTestId('songs')).toBeVisible();
    await start(page);
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    expect(await facts(page)).toEqual(before);
    // While it plays as well: whoever goes has stopped it.
    await sounded(page);
    await press(page, 'take-play');
    await page.waitForTimeout(600);
    await page.goto('./#/songs');
    await expect(page.getByTestId('songs')).toBeVisible();
    const { strokes } = await sounded(page);
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.ended).not.toBeNull();
    await start(page);
    await expect(page.getByTestId('take-play')).toHaveText('Play');
    await press(page, 'another');
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
  });
});

test.describe('what is there already', () => {
  const already = (page: Page) => page.getByTestId('already');

  test('is looked up by the name of the file, and the beat of a hit can be taken over', async ({
    page,
  }) => {
    await start(page);
    const { title } = BOOK.find(({ id }) => id === 'hit-3')!;
    const { tempo } = hit('hit-3');
    await openPlayed(page, 'five-finger-walk', {}, `${title}.wav`);
    await expect(page.getByTestId('already-hit-3').getByRole('link')).toHaveAttribute(
      'href',
      /chart\/hit-3$/,
    );
    // It is in 6/8: two beats in a bar, and each falls into three.
    await expect(page.getByTestId('use-its-speed')).toContainText('2 in a bar');
    await press(page, 'use-its-speed');
    await expect(page.getByTestId('take-bpm')).not.toHaveText('96');
    const { bpm } = await facts(page);
    expect(Math.abs(bpm / tempo - 1)).toBeLessThan(0.12);
    for (const chosen of ['bar-of-2', 'parts-three'])
      await expect(page.getByTestId(chosen)).toHaveAttribute('aria-pressed', 'true');
  });

  test('says so when it goes as fast as here, and offers no other beat', async ({ page }) => {
    await start(page);
    // Any hit in 4/4 at a walking pace will do.
    const { id } = BOOK.find((one) => {
      const { chart, tempo } = hit(one.id);
      return chart.meter.num === 4 && chart.meter.den === 4 && tempo > 90 && tempo < 100;
    })!;
    const { title } = BOOK.find((one) => one.id === id)!;
    await openPlayed(page, 'five-finger-walk', { bpm: hit(id).tempo });
    await expect(already(page)).toHaveCount(0);
    // The name is typed.
    await page.getByTestId('take-name').fill(title);
    const row = page.getByTestId(`already-${id}`);
    await expect(row).toContainText('the beat is probably right');
    await expect(row.getByTestId('use-its-speed')).toHaveCount(0);
    // Counted twice as fast it is not the same any more.
    await press(page, 'half');
    await expect(row.getByTestId('use-its-speed')).toContainText('4 in a bar');
    await row.getByTestId('use-its-speed').click();
    await expect(row).toContainText('the beat is probably right');
    // As fast, but with three beats in a bar: that is not the same either.
    await press(page, 'bar-of-3');
    await expect(row.getByTestId('use-its-speed')).toBeVisible();
    await expect(row).not.toContainText('the beat is probably right');
  });

  test('may be one of your own songs, or free in a library', async ({ page }) => {
    await start(page);
    await openPlayed(page, 'small-waltz', {}, 'small waltz.wav');
    await expect(already(page)).toContainText('is in your songs');
    await already(page).getByRole('link').first().click();
    await expect(page.getByTestId('song')).toBeVisible();
    await start(page);
    await page.getByTestId('take-name').fill('No song in the world is called this');
    await expect(already(page)).toHaveCount(0);
    await page.getByTestId('take-name').fill('Greensleeves');
    await expect(page.getByTestId('already-free')).toHaveAttribute('href', /add\/Greensleeves$/);
  });

  test('before any recording: the search that is there for it', async ({ page }) => {
    await start(page);
    await page.getByTestId('look-words').fill('  clair de lune ');
    await press(page, 'look-first');
    await expect(page.getByTestId('which-song')).toHaveValue('clair de lune');
  });
});

test('it all happens on this device, and nothing is kept but the page', async ({
  page,
  context,
}) => {
  const asked: string[] = [];
  page.on('request', (request) => asked.push(request.url()));
  await start(page);
  await openPlayed(page, 'small-waltz', {}, 'A secret tune.wav');
  await press(page, 'take-play');
  // Not even the name goes out: it is looked up in lists that the app has with it.
  await page.waitForTimeout(800);
  expect(asked.filter((url) => !/^(http:\/\/localhost|blob:|data:)/.test(url))).toEqual([]);
  expect(asked.filter((url) => /secret/i.test(url))).toEqual([]);
  const kept = await page.evaluate(async () => {
    const open = indexedDB.open('reprise-practice-v1');
    await new Promise((done) => (open.onsuccess = done));
    const db = open.result;
    const count = (name: string) =>
      new Promise<number>((done) => {
        const all = db.transaction(name).objectStore(name).count();
        all.onsuccess = () => done(all.result);
      });
    const counts = [await count('blobs'), await count('docs'), await count('events')];
    db.close();
    return counts;
  });
  expect(kept).toEqual([0, 0, 0]);

  // Once the app is there, it needs no connection for this either.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(recording(page)).toHaveAttribute('data-stage', 'start');
  await openPlayed(page, 'stepping-stones');
  await expect(page.getByTestId('take-key')).toHaveText('C major');
  await context.setOffline(false);
});

test('without helpers that work beside the page it takes longer, and comes to the same', async ({
  page,
}) => {
  await start(page);
  await openPlayed(page, 'small-waltz');
  const told = async () => [
    await facts(page),
    await page.getByTestId('roll').getAttribute('data-notes'),
    await page.getByTestId('page-card').locator('.abcjs-note').count(),
  ];
  const usual = await told();
  await page.addInitScript(() => {
    // (As in a browser that does not let a page start any.)
    window.Worker = class {
      constructor() {
        if (localStorage.getItem('test-helpers') === 'silent') return;
        throw new DOMException('not here', 'SecurityError');
      }
      // They are there, and all that comes of them is that they do not run.
      postMessage() {
        setTimeout(() => this.onerror?.(new ErrorEvent('error', { message: 'not here' })), 5);
      }
      onerror: ((event: ErrorEvent) => void) | null = null;
      terminate() {}
    } as unknown as typeof Worker;
  });
  for (const kind of ['forbidden', 'silent']) {
    await page.evaluate((one) => localStorage.setItem('test-helpers', one), kind);
    await page.reload();
    const since = Date.now();
    await openPlayed(page, 'small-waltz');
    expect(await told(), kind).toEqual(usual);
    // Nobody waits for those who have said that they do not run.
    expect(Date.now() - since, kind).toBeLessThan(7500);
  }
});

test.describe('live', () => {
  /** A scale up and down, struck strings, played into the pretend microphone. */
  const SCALE = [60, 62, 64, 65, 67, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60];
  const EACH = 0.45;
  const strum = async (page: Page, keys: readonly number[], after = 0.4) => {
    const at = (await audioNow(page)) + after;
    await roomPlay(
      page,
      keys.flatMap((midi, i) =>
        [1, 2, 3].map((n) => ({
          at: at + i * EACH,
          hz: n * hz(midi),
          dur: EACH - 0.03,
          gain: 0.12 / n,
          type: 'sine' as const,
        })),
      ),
    );
    return 1000 * (after + keys.length * EACH);
  };
  const notes = async (page: Page) =>
    Number(await page.getByTestId('roll').getAttribute('data-notes'));

  test('the notes come while they are played, and in the end they are a page', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await start(page);
    await press(page, 'listen-live');
    await expect(page.getByTestId('live-done')).toBeVisible();
    await expect(page.getByTestId('take-says')).toHaveText('Play or sing.');
    const long = await strum(page, SCALE);
    // Long before the end the first ones are there, and what sounds is named.
    await expect.poll(() => notes(page), { timeout: 4000 }).toBeGreaterThan(3);
    expect(await notes(page)).toBeLessThan(SCALE.length);
    await expect(page.getByTestId('take-sounding')).toHaveText(/^[A-G][45]/);
    await page.waitForTimeout(long - 1500);
    await expect.poll(() => notes(page)).toBeGreaterThanOrEqual(SCALE.length);
    await press(page, 'live-done');
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    expect(await notes(page)).toBe(SCALE.length);
    const { bpm, key } = await facts(page);
    expect(key).toBe('C major');
    // A note is a beat, or half of one.
    expect(Math.min(Math.abs(bpm - 60 / EACH), Math.abs(2 * bpm - 60 / EACH))).toBeLessThan(5);
    // It can be heard again, as it came in.
    await press(page, 'take-play');
    await recordStart(page);
    await page.waitForTimeout(1500);
    expect((await recordedSound(page)).peak).toBeGreaterThan(0.02);
  });

  test('whoever leaves the page has stopped, and what was heard is kept', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await start(page);
    await press(page, 'listen-live');
    await expect(page.getByTestId('live-done')).toBeVisible();
    expect(await isMicOn(page)).toBe(true);
    await strum(page, SCALE.slice(0, 9));
    await expect.poll(() => notes(page)).toBeGreaterThan(6);
    await page.goto('./#/songs');
    await expect(page.getByTestId('songs')).toBeVisible();
    // The microphone is off again: nothing in the app listens any more.
    await expect.poll(() => isMicOn(page)).toBe(false);
    await start(page);
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    expect(await notes(page)).toBeGreaterThan(6);
    // From the start again: forgotten at once.
    await press(page, 'another');
    await press(page, 'listen-live');
    await expect(page.getByTestId('live-done')).toBeVisible();
    await press(page, 'take-cancel');
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    await expect.poll(() => isMicOn(page)).toBe(false);
  });

  test('when the microphone is pulled out, it goes on with what was heard', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await start(page);
    await press(page, 'listen-live');
    await expect(page.getByTestId('live-done')).toBeVisible();
    await strum(page, SCALE.slice(0, 8));
    await expect.poll(() => notes(page)).toBeGreaterThan(6);
    await pullOutMic(page);
    await expect(recording(page)).toHaveAttribute('data-stage', 'done');
    expect(await notes(page)).toBeGreaterThan(6);
  });

  test('whoever leaves while the browser still asks is not listened to', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await page.addInitScript(() => {
      const devices = navigator.mediaDevices;
      const ask = devices.getUserMedia.bind(devices);
      const said: (() => void)[] = [];
      devices.getUserMedia = async (how) => {
        await new Promise<void>((resolve) => said.push(resolve));
        return ask(how);
      };
      Object.assign(window, { asked: () => said.length, allow: () => said.shift()?.() });
    });
    type Asking = { asked(): number; allow(): void };
    const isAsked = () => page.evaluate(() => (window as unknown as Asking).asked() === 1);
    const allow = () => page.evaluate(() => (window as unknown as Asking).allow());

    await start(page);
    await press(page, 'listen-live');
    await expect.poll(isAsked).toBe(true);
    await page.goto('./#/songs');
    await expect(page.getByTestId('songs')).toBeVisible();
    await allow();
    await page.waitForTimeout(500);
    expect(await isMicOn(page)).toBe(false);
    await start(page);
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    // The same for a change of mind on the page itself.
    await press(page, 'listen-live');
    await expect.poll(isAsked).toBe(true);
    await press(page, 'take-cancel');
    await allow();
    await page.waitForTimeout(500);
    expect(await isMicOn(page)).toBe(false);
    await expect(recording(page)).toHaveAttribute('data-stage', 'start');
    // And whoever stays is heard.
    await press(page, 'listen-live');
    await expect.poll(isAsked).toBe(true);
    await allow();
    await strum(page, SCALE.slice(0, 5));
    await expect.poll(() => notes(page)).toBeGreaterThan(3);
  });

  test('without a microphone it says what to do', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await start(page);
    await press(page, 'listen-live');
    await expect(page.getByTestId('take-trouble')).toContainText('Allow it for this site');
    await expect(page.getByTestId('open-recording')).toBeVisible();
    await openPlayed(page, 'small-waltz');
  });
});

test('a song of six minutes: the page answers all the while, and all of it is there in the end', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const score = parseScore(longSong({ minutes: 6 }));
  const one = played(score, { seed: 3 });
  const seconds = one.sound.length / 22050;
  expect(seconds).toBeGreaterThan(350);
  await start(page);
  await page.evaluate(() => {
    const w = window as unknown as { longest: number };
    let last = performance.now();
    w.longest = 0;
    setInterval(() => {
      const now = performance.now();
      w.longest = Math.max(w.longest, now - last);
      last = now;
    }, 10);
    // (The test itself takes a moment to hand such a file over.)
    const chosen = () => {
      w.longest = 0;
      last = performance.now();
    };
    document.addEventListener('change', chosen, { capture: true });
  });
  await page.getByTestId('recording-file').setInputFiles(fileOf(one.sound, 'Six minutes.wav'));
  // It says how far it is, and the picture fills from the left.
  await expect(page.getByTestId('take-says')).toContainText(/Listening to it … [0-5]:\d\d of 6:/);
  await expect(recording(page)).toHaveAttribute('data-stage', 'done', { timeout: 90_000 });
  expect(
    await page.evaluate(() => (window as unknown as { longest: number }).longest),
  ).toBeLessThan(500);
  const { bpm, meter } = await facts(page);
  expect(Math.abs(bpm / score.tempoBpm - 1)).toBeLessThan(0.03);
  expect(meter).toBe(`${score.meter.num}/${score.meter.den}`);

  // From the first bar to the last one.
  const card = page.getByTestId('page-card');
  await expect(card).toHaveAttribute('data-from', '0');
  await page.getByTestId('strip').press('End');
  const bars = one.bars.length;
  await expect
    .poll(async () => Number(await card.getAttribute('data-from')))
    .toBeGreaterThanOrEqual(bars - 9);
  // Played from there it is the end of the recording that is heard.
  await press(page, 'wants-hands');
  await expect(page.getByTestId('about-page')).toContainText(/\d{2,3} bars/);
  await press(page, 'wants-tune');
  await press(page, 'to-editor');
  await expect(page.getByTestId('editor')).toBeVisible();
  await press(page, 'finish');
  await press(page, 'save-wait');
  await expect(page.getByTestId('song')).toBeVisible();
  const [kept] = await songsIn(page);
  const made = parseScore(kept!.abc);
  expect(Math.abs(made.bars.length - bars)).toBeLessThanOrEqual(2);
  // Nearly every note stands where it was played.
  const [want, got] = [tuneOf(score), new Set(tuneOf(made).map(([at, midi]) => `${at} ${midi}`))];
  const right = want.filter(([at, midi]) => got.has(`${at} ${midi}`)).length;
  expect(right / want.length).toBeGreaterThan(0.95);
  // It is long enough to be learned in sections.
  expect(kept!.sections!.length).toBeGreaterThan(3);
});

test('on a narrow phone with large letters nothing runs off the side, in light and in dark', async ({
  page,
}) => {
  await page.goto('./');
  const cut: string[] = [];
  for (const [look, textSize, width] of [
    ['folio', 100, 360],
    ['charcoal', 140, 320],
  ] as const) {
    await page.setViewportSize({ width, height: 720 });
    await wear(page, look);
    await choose(page, { textSize });
    if (width === 320) await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
    const note = async (what: string) => {
      for (const one of await offTheSide(page)) cut.push(`${what} at ${width}: ${one}`);
    };
    await start(page);
    await note('start');
    const { title } = BOOK.find(({ id }) => id === 'hit-3')!;
    await openPlayed(page, 'grey-morning', { seed: 2 }, `${title}.wav`);
    await expect(page.getByTestId('already')).toBeVisible();
    await note('done');
    await press(page, 'wants-hands');
    await note('both hands');
    await press(page, 'tap-beat');
    await note('tapping');
    await press(page, 'tap-cancel');
    await press(page, 'another');
  }
  expect(cut).toEqual([]);
});
