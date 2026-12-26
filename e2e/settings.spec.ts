// The settings page, and what each setting does.
//
// Twenty of the settings are checked without a page (tests/settings.test.ts).
// Here are all the others, each in the part of the app that works by it: what
// is heard is measured on the speakers, what is seen is read from the browser.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { PAINTS } from '../src/app/colours';
import { isDeviceKey, type Prefs } from '../src/app/prefs';
import { GROUPS, isPreset } from '../src/app/settings';
import { withDrums, type DrumHit } from '../src/engine/drums/kit';
import { learnerDay } from '../src/engine/schedule/scheduler';
import { Catalog } from '../src/engine/skills/catalog';
import { builtInSongs } from '../src/engine/songs/library';
import { patternTimeline } from '../src/engine/time/timeline';
import type { OnThePage } from '../tests/helpers/settings';
import { drummed, installEar, sounded } from './ear';
import { folderList, folderWrite, installFolder } from './folder';
import { levelAt } from './hearing';
import {
  answerNote,
  choose,
  HandLog,
  hz,
  installClock,
  installMidi,
  keptSettings,
  midiSend,
  openFresh,
  planned,
  playSession,
  storedDocs,
  travelDays,
  wear,
  withDocs,
  withLog,
} from './helpers';
import { clips, installPlayer, play, pressed as pressedRecord } from './records';
import {
  audioNow,
  installRoom,
  recordedClicks,
  recordedSamples,
  recordedSound,
  recordStart,
  roomPlay,
  type Recording,
  type RoomTone,
} from './room';
import {
  openSinging,
  partOnPage,
  singNow,
  singPart,
  startOf,
  withPrefs,
  withRange,
  yourTurn,
} from './voice';
import { installWeb, isForTheList, nothing } from './web';

const look = (page: Page) => page.evaluate(() => document.documentElement.dataset.theme);

/** A style of the first element that fits, as the browser has worked it out. */
const styleOf = (page: Page, selector: string, name: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el, property) => getComputedStyle(el).getPropertyValue(property), name);

/** One press of an on-screen key, as it leaves the speakers: how loud, and how strong at its own pitch and at twice that. */
async function pressed(page: Page, midi = 69, a4 = 440) {
  await page.goto('./#/settings/keys');
  const key = page.getByTestId(`key-${midi}`);
  await expect(key).toBeVisible();
  await recordStart(page);
  await key.click();
  await page.waitForTimeout(400);
  const own = (hz(midi) * a4) / 440;
  const { peak, levels } = await recordedSound(page, [own, 2 * own]);
  // The note dies away before the next one is listened to.
  await page.waitForTimeout(600);
  return { peak, own: levels[0]!, double: levels[1]! };
}

/** The start of a run of a rhythm drill, as many beats as are asked for, and the clicks that were heard in it. */
async function clicksIn(page: Page, beats: number) {
  await page.goto('./#/practise/rhythm.pulse');
  const drill = page.getByTestId('drill-tap-rhythm');
  const beat = 60_000 / Number(await drill.getAttribute('data-bpm'));
  await recordStart(page);
  await page.getByTestId('start-run').click();
  await expect(drill).toHaveAttribute('data-phase', 'count');
  await page.waitForTimeout(250 + beat * (beats - 0.4));
  const heard = await recordedClicks(page);
  const { peak } = await recordedSound(page);
  const shown = await page.getByTestId('beat-lights').getAttribute('data-beat');
  await page.goto('./#/'); // which ends the run
  await page.waitForTimeout(600);
  return { heard, peak, shown };
}

interface Check {
  title: string;
  run: (page: Page) => Promise<void>;
}

const heard: Check = {
  title:
    'loudness, the silent keys, the sound of a note and of an answer, measured on the speakers',
  run: async (page) => {
    await installRoom(page);
    await page.goto('./#/settings/keys');
    await page.getByTestId('key-69').click(); // wakes the sound card
    await page.waitForTimeout(700);
    const usual = await pressed(page);
    expect(usual.peak).toBeGreaterThan(0.1);
    expect(usual.double / usual.own).toBeGreaterThan(0.2);

    await choose(page, { loudness: 0.5 });
    const half = await pressed(page);
    // (On a busy computer a note can lose the first moment of its start, which is its loudest.)
    expect(half.peak / usual.peak).toBeGreaterThan(0.42);
    expect(half.peak / usual.peak).toBeLessThan(0.6);
    await choose(page, { loudness: 0 });
    expect((await pressed(page)).peak).toBeLessThan(0.001);

    // A pure tone has nothing at twice its own pitch.
    await choose(page, { loudness: 1, noteVoice: 'sine' });
    const pure = await pressed(page);
    expect(pure.own).toBeGreaterThan(0.05);
    expect(pure.double / pure.own).toBeLessThan(0.02);
    // The same key, for an instrument tuned to another A.
    await choose(page, { a4: 415 });
    const low = await pressed(page, 69, 415);
    expect(low.own).toBeGreaterThan(0.05);
    await choose(page, { a4: 440 });

    await choose(page, { keySound: false });
    expect((await pressed(page)).peak).toBeLessThan(0.001);

    // The two notes for a right answer: there, and gone when they are not wanted.
    const answer = async () => {
      await page.goto('./#/practise/reading.treble.60');
      const tryIt = page.getByTestId('try-it');
      await expect(page.getByTestId('drill-name-note')).toBeVisible();
      if (await tryIt.isVisible()) await tryIt.click();
      await recordStart(page);
      await page.getByTestId('answer-C').click();
      await page.waitForTimeout(400);
      const sound = await recordedSamples(page);
      await page.getByTestId('next').click();
      return sound;
    };
    // How strong a pitch is where it is strongest. (Over all that was recorded it would depend on
    // how long the click took, which is another matter and differs from one computer to the next.)
    const strongest = (sound: Recording, pitch: number) => {
      let most = 0;
      for (let at = 0; at + 0.06 <= sound.samples.length / sound.rate; at += 0.02)
        most = Math.max(most, levelAt(sound, at, 0.06, pitch));
      return most;
    };
    const chime = await answer();
    await choose(page, { chime: false });
    // (The note that was asked for is still played: it belongs to the answer.)
    const without = await answer();
    for (const pitch of [880, 1318.5]) {
      expect(strongest(without, pitch)).toBeLessThan(0.001);
      expect(strongest(chime, pitch)).toBeGreaterThan(0.02);
    }

    // The silent keys still count.
    await page.goto('./#/practise/keys.treble.60');
    await expect(page.getByTestId('drill-find-note')).toBeVisible();
    if (await page.getByTestId('try-it').isVisible()) await page.getByTestId('try-it').click();
    await page.getByTestId('key-60').click();
    await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  },
};

const clicks: Check = {
  title:
    'the click: how loud, how high on the first beat, and whether it goes on after the count-in',
  run: async (page) => {
    await installRoom(page);
    await page.goto('./#/settings/keys');
    await page.getByTestId('key-60').click();
    await page.waitForTimeout(800);
    const usual = await clicksIn(page, 6);
    expect(usual.heard.map((c) => c.hz > 4950)).toEqual([true, false, false, false, true, false]);

    await choose(page, { clickVolume: 0.25, clickAccent: false });
    const plain = await clicksIn(page, 6);
    expect(plain.heard.map((c) => c.hz > 4950)).toEqual(Array(6).fill(false));
    expect(plain.peak / usual.peak).toBeGreaterThan(0.45);
    expect(plain.peak / usual.peak).toBeLessThan(0.55);
    // The metronome goes by the same two.
    await page.goto('./#/time');
    await page.getByTestId('metro-slider').fill('120');
    await recordStart(page);
    await page.getByTestId('metro-toggle').click();
    await page.waitForTimeout(2300);
    const metronome = await recordedClicks(page);
    expect(metronome.length).toBeGreaterThanOrEqual(4);
    expect(metronome.filter((c) => c.hz > 4950)).toEqual([]);
    const ratio = (await recordedSound(page)).peak / usual.peak;
    expect(ratio).toBeGreaterThan(0.45);
    expect(ratio).toBeLessThan(0.55);
    await page.getByTestId('metro-toggle').click();

    // Four clicks to count in, and then only the lights.
    await choose(page, { clickThrough: false });
    const led = await clicksIn(page, 6);
    expect(led.heard).toHaveLength(4);
    expect(led.shown).toBe('5');
  },
};

const names: Check = {
  title: 'names and letters on the on-screen keys, and never where finding the key is the task',
  run: async (page) => {
    const onKeys = async (address: string) => {
      await page.goto(address);
      await expect(page.getByTestId('drill')).toHaveAttribute(
        'data-skill',
        address.split('/').at(-1)!,
      );
      const keys = page.getByTestId('keys');
      await expect(keys).toBeVisible();
      // While a new key is being shown its name is shown too: that is the lesson, not the task.
      const tryIt = page.getByTestId('try-it');
      if (await tryIt.isVisible()) await tryIt.click();
      const hints = await keys.locator('.hint').allInnerTexts();
      const labels = await keys.locator('.white > span:not(.hint)').allInnerTexts();
      return { labels, hints };
    };
    const PLAY = './#/practise/song.stepping-stones.notes.1-2';
    const FIND = './#/practise/keys.treble.62';
    expect(await onKeys(PLAY)).toEqual({ labels: [], hints: [] });
    await choose(page, { keyNames: 'c' });
    const some = await onKeys(PLAY);
    expect(some.labels.length).toBeGreaterThan(0);
    expect(new Set(some.labels)).toEqual(new Set(['C']));
    await choose(page, { keyNames: 'all', keyLetters: true });
    const all = await onKeys(PLAY);
    expect(new Set(all.labels)).toEqual(new Set('CDEFGAB'.split('')));
    expect(all.hints).toContain('S');
    expect(all.hints).toContain('W');
    expect(await onKeys(FIND)).toEqual({ labels: [], hints: [] });
  },
};

const sizes: Check = {
  title: 'the size of the text and of the notes, on a phone too',
  run: async (page) => {
    const PLAY = './#/practise/song.stepping-stones.notes.1-2';
    const measured = async () => {
      await page.goto('./#/');
      await page.goto(PLAY);
      const staff = page.locator('.notation svg .abcjs-staff').first();
      await expect(staff).toBeVisible();
      await page.waitForTimeout(200);
      return {
        button: (await page.getByTestId('listen').boundingBox())!.height,
        text: parseFloat(await styleOf(page, '.prompt', 'font-size')),
        staff: (await staff.boundingBox())!.height,
        beyond: await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      };
    };
    const usual = await measured();
    await choose(page, { textSize: 140 });
    const large = await measured();
    expect(large.text / usual.text).toBeCloseTo(1.4, 2);
    expect(large.button / usual.button).toBeCloseTo(1.4, 1);
    // The notes have more room on the larger page, so they may grow a little with it. They never shrink.
    expect(large.staff).toBeGreaterThanOrEqual(usual.staff - 0.5);
    await choose(page, { textSize: 100, notationSize: 150 });
    const notes = await measured();
    expect(notes.staff / usual.staff).toBeCloseTo(1.5, 1);
    expect(notes.text).toBe(usual.text);
    await choose(page, { notationSize: 70 });
    expect((await measured()).staff / usual.staff).toBeCloseTo(0.7, 1);
    // Both as large as they go, on a narrow phone: nothing runs off the side.
    await page.setViewportSize({ width: 360, height: 700 });
    await choose(page, { textSize: 140, notationSize: 180 });
    const phone = await measured();
    expect(Math.abs(phone.staff / usual.staff - 1.8)).toBeLessThan(0.15);
    expect(phone.beyond).toBeLessThanOrEqual(0);
  },
};

const looks: Check = {
  title: 'light and dark as the device is, or always the one, each in the look chosen for it',
  run: async (page) => {
    await openFresh(page);
    expect(await look(page)).toBe('folio');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => look(page)).toBe('nocturne');
    await choose(page, { lookLight: 'paper', lookDark: 'ember' });
    expect(await look(page)).toBe('ember');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect.poll(() => look(page)).toBe('paper');
    // From here on it stays dark, whatever is around it.
    await choose(page, { scheme: 'dark' });
    expect(await look(page)).toBe('ember');
    await expect(page.getByTestId('row-lookLight')).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId('settings')).toBeVisible();
    expect(await look(page)).toBe('ember');
    await choose(page, { scheme: 'light' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(100);
    expect(await look(page)).toBe('paper');
  },
};

/** Where in the app each colour is looked for: a page, something on it, and which of its styles has the colour. */
const SEEN: Record<string, { at: string; on: string; style: string }> = {
  paper: { at: 'roadmap', on: 'html', style: 'background-color' },
  card: { at: 'settings', on: '[data-testid=sessions-head]', style: 'background-color' },
  ink: { at: 'settings', on: '[data-testid=sessions-head] h2', style: 'color' },
  muted: { at: 'settings', on: '.set-words p', style: 'color' },
  link: { at: 'settings/time', on: '.set-example a', style: 'color' },
  primary: { at: 'settings/sound', on: '[data-testid=hear-it]', style: 'background-color' },
  edge: { at: 'settings', on: '[data-testid=group-sound]', style: 'border-top-color' },
  accent: { at: 'settings', on: '[data-testid=group-sessions]', style: 'background-color' },
  good: { at: 'practise/reading.treble.60', on: '.verdict-mark', style: 'color' },
  bad: { at: 'practise/reading.treble.62', on: '.verdict-mark', style: 'color' },
  warn: { at: '', on: '.folder-home .note-box.warn', style: 'border-left-color' },
  main: { at: '', on: '[data-testid=today-card]', style: 'background-color' },
  rust: { at: '', on: '[data-testid=song-card]', style: 'background-color' },
  sage: { at: '', on: '[data-testid=stuck-card]', style: 'background-color' },
  slate: { at: '', on: '[data-testid=time-card]', style: 'background-color' },
  'key-white': { at: 'settings/keys', on: '[data-testid=key-60]', style: 'background-color' },
  'key-black': { at: 'settings/keys', on: '[data-testid=key-61]', style: 'background-color' },
};

/** Judges one song, with a pretend record playing where the app is to listen along. */
async function judgeOne(page: Page, name: string, isAlong: boolean): Promise<void> {
  await page.goto('./#/listen');
  await expect(page.getByTestId('listen')).toBeVisible();
  await page.goto(`./#/listen/x-${name}/${name}/Nobody`);
  await expect(page.getByTestId('listen-track')).toHaveAttribute('data-phase', 'ready');
  const sound = pressedRecord(7, 50, { drums: 'beat', bpm: 96 });
  // Where the microphone has been on before, it comes on by itself.
  const isReady = page.getByTestId('along-mic').or(page.getByTestId('along-level'));
  if (isAlong) {
    await expect(isReady).toBeVisible();
    if (await page.getByTestId('along-mic').isVisible())
      await page.getByTestId('along-mic').click();
    await expect(page.getByTestId('along-level')).toBeVisible();
  } else await expect(isReady).toHaveCount(0);
  await page.getByTestId('listen-start').click();
  if (isAlong) await play(page, sound);
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('listen-saved')).toBeVisible();
}

const alongside: Check = {
  title: 'the app listens along with a record, and keeps its opening, only where it is asked to',
  run: async (page) => {
    await installPlayer(page);
    await openFresh(page);
    await judgeOne(page, 'one', false);
    await expect(page.getByTestId('heard-card')).toHaveCount(0);
    await choose(page, { listenAlong: true });
    await judgeOne(page, 'two', true);
    await expect(page.getByTestId('heard-card')).toBeVisible();
    expect(await clips(page)).toEqual([]);
    await choose(page, { keepClips: true });
    await judgeOne(page, 'three', true);
    await judgeOne(page, 'three', true);
    // Twenty seconds of it, and only the latest of each song.
    const [clip, ...more] = await clips(page);
    expect(more).toEqual([]);
    expect(clip!.key).toBe('x-three');
    const seconds = (clip!.bytes - 44) / 2 / 24_000;
    expect(seconds).toBeGreaterThan(18);
    expect(seconds).toBeLessThan(21);
  },
};

const colours: Check = {
  title: 'every colour that can be changed is the one its row says it is, in both kinds of look',
  run: async (page) => {
    test.setTimeout(90_000);
    await openFresh(page);
    for (const look of ['folio', 'charcoal']) {
      await wear(page, look);
      const own: Record<string, string> = {};
      // Colours that are told apart from each other and from everything a look has.
      const paints = PAINTS.flatMap((group) => group.paints);
      for (const [i, { id }] of paints.entries())
        own[id] =
          `#${(0x20 + i * 11).toString(16)}${(0xf0 - i * 9).toString(16)}${(0x60 + ((i * 37) % 120)).toString(16)}`;
      await choose(page, { colours: { [look]: own } });
      const wrong: string[] = [];
      for (const { id } of paints) {
        const place = SEEN[id];
        if (!place) throw new Error(`Say where ${id} is seen`);
        await page.goto(`./#/${place.at}`);
        if (place.at.startsWith('practise/reading')) await answerNote(page, 'C');
        const drawn = await styleOf(page, place.on, place.style);
        const wanted = `rgb(${[1, 3, 5].map((at) => parseInt(own[id]!.slice(at, at + 2), 16)).join(', ')})`;
        if (drawn !== wanted) wrong.push(`${look} ${id}: ${drawn} and not ${wanted}`);
        await page.goto('./#/');
      }
      expect(wrong).toEqual([]);
    }
  },
};

/** A made-up song of four bars with drums: the kick on one and three, the snare on two and four. */
const BEATEN = (() => {
  const beat = (at: number, key: number): DrumHit => ({ at: at * 20160, key, loud: 100 });
  const bar = [beat(0, 36), beat(1, 38), beat(2, 36), beat(3, 38)];
  const abc = ['X:1', 'T:Beaten', 'M:4/4', 'L:1/4', 'Q:1/4=176', 'K:C', 'c4 | d4 | e4 | c4 |]', ''];
  return {
    id: 'beaten',
    title: 'Beaten',
    abc: withDrums(abc.join('\n'), [bar, bar, bar, bar]),
    source: 'made up',
    origin: 'mine',
    instrument: 'keys',
    addedAt: 1,
  };
})();

const drums: Check = {
  title:
    "a song's own drums: how loud they are, and whether they keep the beat in place of the click",
  run: async (page) => {
    await installRoom(page);
    await installEar(page);
    await openFresh(page);
    await withDocs(page, [{ kind: 'song', id: BEATEN.id, data: BEATEN }]);

    // How loud: the tune rests, so that the drums are heard alone.
    const drumsAlone = async () => {
      await page.goto('./#/');
      await page.goto('./#/song/beaten');
      await expect(page.getByTestId('song-drums')).toBeVisible();
      await recordStart(page);
      await page.getByTestId('play-song').click();
      await page.waitForTimeout(1300);
      const { peak } = await recordedSound(page);
      await page.getByTestId('play-song').click();
      await page.waitForTimeout(500);
      return peak;
    };
    await page.goto('./#/song/beaten');
    await page.getByTestId('song-part-0').click();
    await expect(page.getByTestId('song-part-0')).toHaveAttribute('aria-pressed', 'false');
    await page.getByTestId('play-song').click(); // wakes the sound card, and fetches the kit
    await expect.poll(async () => drummed(await sounded(page)).length).toBeGreaterThan(0);
    await page.getByTestId('play-song').click();
    await page.waitForTimeout(700);
    const full = await drumsAlone();
    expect(full).toBeGreaterThan(0.2);
    await choose(page, { drumVolume: 0.5 });
    const half = await drumsAlone();
    expect(half / full).toBeGreaterThan(0.45);
    expect(half / full).toBeLessThan(0.55);
    await choose(page, { drumVolume: 1 });

    // In timed practice: four clicks count in, and then the song's drums keep the beat.
    const run = async () => {
      await page.goto('./#/');
      await page.goto('./#/practise/song.beaten.time.1-4');
      const drill = page.getByTestId('drill-play-time');
      await expect(page.getByTestId('start-run')).toBeVisible();
      const beat = 60 / Number(await drill.getAttribute('data-bpm'));
      await sounded(page);
      await page.getByTestId('start-run').click();
      await page.waitForTimeout(250 + beat * 6600);
      const heard = await sounded(page);
      await page.goto('./#/'); // which ends the run
      await page.waitForTimeout(500);
      const [first] = heard.clicks;
      const after = (at: number) => Math.round(((at - first!) / beat) * 10) / 10;
      return {
        clicks: heard.clicks.map(after).filter((beats) => beats < 5.5),
        strokes: drummed(heard)
          .map(({ sound, at }) => `${sound.split('-')[0]} ${after(at)}`)
          .filter((_, i) => i < 2),
      };
    };
    expect(await run()).toEqual({ clicks: [0, 1, 2, 3], strokes: ['kick 4', 'snare 5'] });
    await choose(page, { drumsKeepTime: 'never' });
    expect(await run()).toEqual({ clicks: [0, 1, 2, 3, 4, 5], strokes: [] });
  },
};

/** For every setting that needs a page: that it does what its row says. */
const DOES: Record<OnThePage, Check> = {
  drumVolume: drums,
  drumsKeepTime: drums,
  loudness: heard,
  noteVoice: heard,
  keySound: heard,
  chime: heard,
  clickVolume: clicks,
  clickAccent: clicks,
  clickThrough: clicks,
  keyNames: names,
  keyLetters: names,
  textSize: sizes,
  notationSize: sizes,
  scheme: looks,
  lookLight: looks,
  lookDark: looks,
  colours,
  listenAlong: alongside,
  keepClips: alongside,

  grain: {
    title: 'the grain in the paper',
    run: async (page) => {
      const drawn = () =>
        page.evaluate(() =>
          [document.documentElement, document.body, ...document.querySelectorAll('body *')].some(
            (el) =>
              [null, '::before', '::after'].some((part) =>
                getComputedStyle(el, part).backgroundImage.includes('feTurbulence'),
              ),
          ),
        );
      await openFresh(page);
      expect(await drawn()).toBe(true);
      await choose(page, { grain: false });
      expect(await drawn()).toBe(false);
    },
  },

  micKeys: {
    title:
      'both hands through the microphone: it listens by itself, and sessions bring such parts without a cable',
    run: async (page) => {
      await installClock(page);
      await installRoom(page, { gain: 0 });
      await openFresh(page);
      // Everything that comes before both hands in the first two bars is known already.
      const part = 'song.two-hands.hands.1-2';
      const all = new Catalog(builtInSongs());
      const before = new Set<string>();
      const add = (id: string): void =>
        all.get(id)!.prereqs.forEach((one) => {
          if (before.has(one)) return;
          before.add(one);
          add(one);
        });
      add(part);
      // And these bars in time with one hand, which would come first.
      const time = 'song.two-hands.time.1-2';
      before.add(time);
      add(time);
      const log = new HandLog(new Date(2027, 0, 4)).learned(...before);
      await withLog(page, log.events, log.noon(5));
      await withPrefs(page, { songId: 'two-hands', micOk: true, areasOff: ['voice'] });
      const { title } = all.get(part)!;
      const input = page.getByTestId('hands-input');
      expect(await planned(page)).not.toContain(title);
      await page.goto(`./#/practise/${part}`);
      await expect(input).toHaveAttribute('data-by', 'screen');
      await choose(page, { micKeys: true });
      expect(await planned(page)).toContain(title);
      await page.goto(`./#/practise/${part}`);
      await expect(input).toHaveAttribute('data-by', 'microphone');
    },
  },

  calm: {
    title: 'less movement: nothing slides or fades',
    run: async (page) => {
      const moving = async () => {
        await page.goto('./#/roadmap');
        await expect(page.getByTestId('roadmap')).toBeVisible();
        return page.evaluate(
          () =>
            [...document.querySelectorAll('main *')].filter((el) => {
              const style = getComputedStyle(el);
              return style.transitionDuration.split(', ').some((s) => parseFloat(s) > 0);
            }).length,
        );
      };
      await openFresh(page);
      expect(await moving()).toBeGreaterThan(0);
      await choose(page, { calm: true });
      expect(await moving()).toBe(0);
    },
  },

  midiChannel: {
    title: 'the channel the keyboard plays on',
    run: async (page) => {
      await installMidi(page);
      await page.goto('./#/setup');
      await page.getByTestId('midi-start').click();
      await choose(page, { midiChannel: 2 });
      await page.goto('./#/practise/keys.treble.60');
      if (await page.getByTestId('try-it').isVisible()) await page.getByTestId('try-it').click();
      await midiSend(page, [0x90, 60, 90]); // channel 1: not the keys any more
      await page.waitForTimeout(150);
      await expect(page.getByTestId('outcome')).toHaveCount(0);
      await midiSend(page, [0x91, 60, 90]);
      await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
    },
  },

  micTaps: {
    title: 'claps count in a rhythm drill, once that is asked for',
    run: async (page) => {
      test.setTimeout(90_000);
      await installRoom(page, { gain: 0.4 });
      await page.goto('./#/settings/keys');
      await page.getByTestId('key-60').click();
      const clapped = async () => {
        await page.goto('./#/');
        await page.goto('./#/practise/rhythm.pulse');
        const drill = page.getByTestId('drill-tap-rhythm');
        const timeline = patternTimeline(
          (await drill.getAttribute('data-meter'))!,
          (await drill.getAttribute('data-pattern'))!,
          Number(await drill.getAttribute('data-bpm')),
        );
        await page.waitForTimeout(500);
        await page.getByTestId('start-run').click();
        await expect(drill).not.toHaveAttribute('data-origin-audio', '');
        const origin = Number(await drill.getAttribute('data-origin-audio'));
        // A clap: a handful of pitches that have nothing to do with one another, gone in a moment.
        const claps: RoomTone[] = timeline.onsets.flatMap((o) =>
          [613, 1187, 1571, 2203].map((pitch) => ({
            at: origin + o.ms / 1000,
            hz: pitch,
            dur: 0.04,
            gain: 0.25,
            type: 'square' as const,
          })),
        );
        await roomPlay(page, claps);
        await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 25_000 });
        const strip = page.getByTestId('timing-strip');
        const counted = {
          hits: Number(await strip.getAttribute('data-hits')),
          right: await page.getByTestId('outcome').getAttribute('data-right'),
        };
        await page.getByTestId('next').click();
        return counted;
      };
      expect(await clapped()).toEqual({ hits: 0, right: 'no' });
      await choose(page, { micTaps: true });
      expect(await clapped()).toEqual({ hits: 8, right: 'yes' });
    },
  },

  areasOff: {
    title:
      'a kind of practice switched off is left out of sessions, and can still be opened by itself',
    run: async (page) => {
      await choose(page, { areasOff: ['keys'] });
      await choose(page, { minutes: 2, lessonSeconds: 0, secondLooks: 0 });
      await page.goto('./#/');
      await page.getByTestId('start-session').click();
      const shown = await playSession(page);
      expect(shown.length).toBeGreaterThan(1);
      expect(shown.filter((s) => s.drill === 'find-note')).toEqual([]);
      await page.goto('./#/practise/keys.treble.60');
      await expect(page.getByTestId('drill-find-note')).toBeVisible();
      // The last kind that is left cannot be switched off as well. Singing does not count as long
      // as nothing has been sung: a session could not be made of it.
      await page.goto('./#/settings/sessions');
      for (const area of ['reading', 'rhythm', 'theory'])
        await page.getByTestId(`area-${area}`).click();
      await expect(page.getByTestId('area-song')).toBeEnabled();
      await page.getByTestId('area-ear').click();
      await expect(page.getByTestId('area-voice')).toBeEnabled();
      await expect(page.getByTestId('area-song')).toBeDisabled();
      await expect(page.getByTestId('row-areasOff')).toContainText('Songs stays on');
      await page.getByTestId('area-voice').click();
      await expect(page.getByTestId('area-song')).toBeDisabled();
    },
  },

  fitWaits: {
    title: 'the waits follow how fast things fade for the learner, unless that is switched off',
    run: async (page) => {
      await installClock(page);
      await openFresh(page);
      // Sixteen days of somebody who still has a thing after one day, and never after two.
      const start = Date.UTC(2026, 10, 2, 10);
      let n = 0;
      const tried = (skill: string, day: number, correct: boolean) => {
        const t = start + day * 86_400_000 + n * 1000;
        n += 1;
        const data = { skill, correct, grade: correct ? 3 : 1, day: learnerDay(new Date(t)) };
        const more = { drill: 'x' };
        return { id: `e${n}`, deviceId: 'd', t, type: 'attempt', data: { ...data, ...more } };
      };
      const notes = [60, 62, 64, 65, 67, 69, 71].flatMap((midi) =>
        ['reading', 'keys'].map((kind) => `${kind}.treble.${midi}`),
      );
      const days = [0, 1, 3, 4, 6, 7, 9, 10, 12, 13, 15, 16];
      const log = days.flatMap((day, i) =>
        notes.map((skill) => tried(skill, day, i === 0 || i % 2 === 1)),
      );
      // One thing that was right each time it came back.
      log.push(...[0, 1, 3, 7, 14].map((day) => tried('keys.treble.72', day, true)));
      await withLog(page, log, new Date(start + 16 * 86_400_000 + 3_600_000));

      const read = async () => {
        await page.goto('./#/settings/reviews');
        const waits = (await page.getByTestId('waits').getAttribute('data-days'))!;
        await page.goto('./#/skills/keys.treble.72');
        const says = await page.getByTestId('skill-says').innerText();
        await page.goto('./#/stuck');
        const pace = await page.getByTestId('pace').innerText();
        return { waits: waits.split(' ').map(Number), says, pace };
      };
      const own = await read();
      // Those of today and those of the first day say nothing yet: 14 notes on ten days, and four more.
      expect(own.pace).toContain('The waits follow your own memory, going by 144 answers');
      expect(own.pace).toMatch(/fade about \d0% faster for you than for most people/);
      await choose(page, { fitWaits: false });
      const usual = await read();
      expect(usual.pace).toContain('The waits go by how fast most people forget.');
      expect(usual.waits).toEqual([1, 2, 4, 7, 13, 22]);
      own.waits.forEach((days, i) => expect(days).toBeLessThanOrEqual(usual.waits[i]!));
      expect(own.waits.at(-1)).toBeLessThan(22);
      // What is waiting already is worked out afresh: the 16th day of November was the 14th day.
      expect(usual.says).toMatch(/^Known\. It comes back on (29 November|November 29)\.$/);
      expect(own.says).toMatch(
        /^Known\. It comes back on (\w+day|2[0-7] November|November 2[0-7])\.$/,
      );
      expect(own.says).not.toBe(usual.says);
      // Switched on again, it holds after the app is opened anew.
      await choose(page, { fitWaits: true });
      await page.reload();
      expect(await read()).toEqual(own);
    },
  },

  endOnWin: {
    title:
      'a session that ended on a mistake gets one easy thing more, unless that is switched off',
    run: async (page) => {
      const few = { newNotes: 1, newPassages: 0, newOthers: 0, lessonSeconds: 0, secondLooks: 0 };
      const ending = async (endOnWin: boolean) => {
        await choose(page, { endOnWin });
        await page.goto('./#/');
        await page.getByTestId('start-session').click();
        const shown = await playSession(page, { miss: (skill) => skill.startsWith('keys.') });
        // No lesson comes in, however often a key is missed: they were switched off.
        expect(shown.filter((s) => s.drill === 'why')).toEqual([]);
        return shown.slice(-2).map(({ drill, wrong }) => ({ drill, wrong }));
      };
      await choose(page, { ...few, newRounds: 6 });
      expect((await ending(false)).at(-1)).toEqual({ drill: 'find-note', wrong: true });
      expect(await ending(true)).toEqual([
        { drill: 'find-note', wrong: true },
        { drill: 'name-note', wrong: false },
      ]);
    },
  },

  stopAfter: {
    title: 'the suggestion to stop comes after the time that was set, or never',
    run: async (page) => {
      const suggested = async (minutes: number) => {
        await openFresh(page);
        await page.evaluate((ms) => {
          const t = Date.now();
          sessionStorage.setItem(
            'reprise.run',
            JSON.stringify({ start: t - ms, last: t - 30_000 }),
          );
        }, minutes * 60_000);
        await page.reload();
        await page.getByTestId('start-session').click();
        await playSession(page, { maxDrills: 1, stopAfter: true });
        await expect(
          page.locator('[data-testid=stop-suggestion], [data-testid=drill]').first(),
        ).toBeVisible();
        return page.getByTestId('stop-suggestion').isVisible();
      };
      await choose(page, { stopAfter: 10 });
      expect(await suggested(8)).toBe(false);
      expect(await suggested(11)).toBe(true);
      await choose(page, { stopAfter: 0 });
      expect(await suggested(55)).toBe(false);
    },
  },

  holdSeconds: {
    title: 'a note that is hummed back counts after as long as was set',
    run: async (page) => {
      await installRoom(page, { gain: 0.4 });
      await openFresh(page);
      await withRange(page);
      const counted = async (seconds: number) => {
        await choose(page, { holdSeconds: seconds });
        await openSinging(page, 'voice.match');
        const [note] = (await yourTurn(page)) as [number];
        await expect(page.getByTestId('voice-hold')).toContainText(`hold ${seconds} s`);
        await singNow(page, [{ at: 0, dur: 2.2, midi: note }]);
        // If anything is to come of it, it has by the time that the voice is silent again.
        await page.waitForTimeout(2900);
        return page.getByTestId('outcome').isVisible();
      };
      expect(await counted(1.5)).toBe(true);
      expect(await counted(3)).toBe(false);
    },
  },

  singWith: {
    title:
      'a part of a song is sung with the click, with nothing but the count-in, or with the tune',
    run: async (page) => {
      await installRoom(page, { gain: 0 });
      await openFresh(page);
      await withRange(page);
      const along = async (singWith: Prefs['singWith']) => {
        await choose(page, { singWith });
        await openSinging(page, 'song.morning-round.sing.1-2');
        const [first, second] = await partOnPage(page);
        const until = async (at: number) =>
          page.waitForTimeout(Math.max(0, (at - (await audioNow(page))) * 1000));
        // Sung notes are deep, and clicks are high.
        const clicks = async () => (await recordedClicks(page)).filter((c) => c.hz > 700).length;
        await recordStart(page);
        const origin = await startOf(page);
        await until(origin - 0.1);
        // The count-in and the first note are there either way.
        expect(await clicks(), singWith).toBeGreaterThanOrEqual(3);
        const { levels } = await recordedSound(page, [hz(first!.midi), hz(first!.midi + 0.7)]);
        expect(levels[0], singWith).toBeGreaterThan(4 * levels[1]!);
        await until(origin + second!.ms / 1000 - 0.05);
        await recordStart(page);
        await until(origin + (second!.ms + second!.lengthMs) / 1000 + 0.05);
        const tune = (await recordedSound(page, [hz(second!.midi)])).levels[0]!;
        const heard = { clicks: (await clicks()) > 0, tune: tune > 0.002 };
        await page.getByTestId('stop-run').click();
        return heard;
      };
      expect(await along('click')).toEqual({ clicks: true, tune: false });
      expect(await along('nothing')).toEqual({ clicks: false, tune: false });
      expect(await along('tune')).toEqual({ clicks: false, tune: true });
    },
  },

  keepTakes: {
    title: 'what is sung is kept to compare with later, or can be heard once and is gone',
    run: async (page) => {
      await installRoom(page, { gain: 0 });
      await openFresh(page);
      await withRange(page);
      const kept = async (keepTakes: boolean) => {
        await choose(page, { keepTakes });
        await openSinging(page, 'song.morning-round.sing.1-2');
        await singPart(page);
        await expect(page.getByTestId('hear-self')).toBeEnabled();
        await page.goto('./#/voice');
        await expect(page.locator('[data-testid=take], [data-testid=no-takes]')).toBeVisible();
        return page.getByTestId('take').count();
      };
      expect(await kept(false)).toBe(0);
      await expect(page.getByTestId('no-takes')).toContainText('not to keep recordings');
      expect(await kept(true)).toBe(1);
      // What has been kept is not thrown away when it is switched off again.
      await choose(page, { keepTakes: false });
      await page.goto('./#/voice');
      await expect(page.getByTestId('take')).toBeVisible();
    },
  },

  ownSounds: {
    title:
      'a part for the violin is played by recordings of a violin, and by the piano when that is switched off',
    run: async (page) => {
      const violin = (
        JSON.parse(
          readFileSync(new URL('../borrowed/instruments/notes.json', import.meta.url), 'utf8'),
        ) as Record<string, { seconds: number; notes: { midi: number; at: number }[] }>
      ).violin!;
      // Made up: four short notes and one that is held for four seconds, over two low notes of a piano.
      const duo = [
        'X:1',
        'T:Made up for two',
        'M:4/4',
        'L:1/4',
        'Q:1/4=120',
        '%%score 1 2',
        'K:C',
        'V:1 name="Violino"',
        'V:2 name="Piano" clef=bass',
        '[V:1] c d e g | e4- | e4 |]',
        '[V:2] C,2 G,,2 | C,4 | C,4 |]',
        '',
      ].join('\n');
      await installEar(page);
      await openFresh(page);
      const hear = async () => {
        await page.goto('./#/add');
        await page
          .getByTestId('song-file')
          .setInputFiles({ name: 'duo.abc', mimeType: 'text/plain', buffer: Buffer.from(duo) });
        await sounded(page);
        await page.getByTestId('offer-hear').click();
        await expect(page.getByTestId('offer-hear')).toHaveText('Stop');
        // The last note is handed over two seconds before it sounds.
        await page.waitForTimeout(4500);
        const all = await sounded(page);
        await page.getByTestId('offer-hear').click();
        return all;
      };
      /** The keys that came from the violin's file, by where in it each was begun and how fast it ran. */
      const bowed = ({ strokes }: Awaited<ReturnType<typeof sounded>>) =>
        strokes
          .filter(({ samples }) => Math.abs(samples / 48000 - violin.seconds) < 0.5)
          .map(({ from, rate }) => {
            const { midi } = violin.notes.findLast((note) => note.at < from + 0.01)!;
            return Math.round((midi + 12 * Math.log2(rate)) * 100) / 100;
          });

      const written = await hear();
      expect(bowed(written)).toEqual([72, 74, 76, 79]);
      // The long note runs round in its middle for as long as it is written (the end of a piece
      // slows down, so it is longer than its four seconds), and no key of the piano plays it.
      expect(written.rounds).toHaveLength(1);
      const [long] = written.rounds;
      expect(long!.until - long!.at).toBeGreaterThan(3.5);
      expect(long!.until - long!.at).toBeLessThan(9);
      const low = (tones: { midi: number }[]) => tones.map(({ midi }) => Math.round(midi));
      expect(low(written.tones)).toEqual([48, 43, 48, 48]);

      await choose(page, { ownSounds: false });
      const onThePiano = await hear();
      expect(bowed(onThePiano)).toEqual([]);
      expect(onThePiano.rounds).toHaveLength(0);
      expect(low(onThePiano.tones).sort((a, b) => a - b)).toEqual([
        43, 48, 48, 48, 72, 74, 76, 76, 79,
      ]);
    },
  },

  newPieces: {
    title:
      'switched off, "Add a song" asks nobody for a newer list of free pieces, and its button still does',
    run: async (page) => {
      await installClock(page);
      const asked = await installWeb(page, nothing);
      const forTheList = () => asked.filter(isForTheList).length;
      await openFresh(page);
      // As it comes, the page looks by itself.
      await page.goto('./#/add');
      await expect.poll(forTheList).toBe(1);
      // A day later it would look again. Switched off, it does not.
      await page.goto('./#/');
      await travelDays(page, 1);
      await choose(page, { newPieces: false });
      await page.goto('./#/add');
      await expect(page.getByTestId('list-line')).toBeVisible();
      // (Long enough for a look to have gone out: switched on, it is out in a tenth of that.)
      await page.waitForTimeout(1500);
      expect(forTheList()).toBe(1);
      await page.getByTestId('list-look').click();
      await expect(page.getByTestId('list-said')).toHaveAttribute('data-found', 'nothing');
      expect(forTheList()).toBe(2);
      // Switched on again, it looks by itself on the next day.
      await page.goto('./#/');
      await travelDays(page, 2);
      await choose(page, { newPieces: true });
      await page.goto('./#/add');
      await expect.poll(forTheList).toBe(3);
    },
  },

  historyDays: {
    title: 'as many daily copies as were asked for are kept in the folder',
    run: async (page) => {
      await installFolder(page);
      await openFresh(page);
      // Copies of twelve earlier days, as the app leaves them.
      for (let day = 1; day <= 12; day += 1)
        await folderWrite(
          page,
          `history/reprise-record-2026-10-${String(day).padStart(2, '0')}.json`,
          JSON.stringify({ format: 'reprise-backup', version: 1, events: [], docs: [] }),
        );
      const practise = async (note: string, letter: string) => {
        await page.goto(`./#/practise/reading.treble.${note}`);
        if (await page.getByTestId('try-it').isVisible()) await page.getByTestId('try-it').click();
        await page.getByTestId(`answer-${letter}`).click();
        await expect(page.getByTestId('outcome')).toBeVisible();
      };
      await practise('60', 'C');
      await page.goto('./#/settings/record');
      await page.getByTestId('folder-choose').click();
      await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'on');
      await choose(page, { historyDays: 5 });
      await practise('62', 'D');
      await expect
        .poll(async () => (await folderList(page, 'history')).length, { timeout: 10_000 })
        .toBe(5);
      const kept = await folderList(page, 'history');
      expect(kept.slice(0, 4)).toEqual(
        ['09', '10', '11', '12'].map((day) => `reprise-record-2026-10-${day}.json`),
      );
    },
  },
};

test.describe('what each setting does', () => {
  for (const check of new Set(Object.values(DOES)))
    test(check.title, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await check.run(page);
      expect(errors).toEqual([]);
    });

  test('what decides sessions, reviews and marking is in force at once, and after the app is opened again', async ({
    page,
  }) => {
    await openFresh(page);
    await expect(page.getByTestId('due-line')).toContainText('3 notes');
    await choose(page, { newNotes: 1, recall: 85, firstTempo: 50 });
    const inForce = async () => {
      // What a session is made of.
      await page.goto('./#/');
      await expect(page.getByTestId('due-line')).toContainText('1 note');
      // How a passage is taken: the marked speed of this tune is 88, and half of it 44.
      await page.goto('./#/practise/song.stepping-stones.time.1-2');
      await expect(page.getByTestId('drill-play-time')).toHaveAttribute('data-bpm', '44');
    };
    await inForce();
    await page.reload();
    await inForce();
    // When things come back: something right the first time waits longer than a day.
    await page.goto('./#/practise/reading.treble.60');
    if (await page.getByTestId('try-it').isVisible()) await page.getByTestId('try-it').click();
    await page.getByTestId('answer-C').click();
    await page.getByTestId('next').click();
    await expect(page.getByTestId('practise-result')).toBeVisible();
    await choose(page, { newNotes: 0, newPassages: 0, newOthers: 0 });
    await page.goto('./#/');
    await expect(page.getByTestId('due-line')).toContainText('The next review falls on');
    // The same practice under the usual setting: the review is tomorrow, worked out afresh.
    await choose(page, { recall: 97 });
    await page.goto('./#/');
    await expect(page.getByTestId('due-line')).toContainText('The next review falls tomorrow');
  });
});

test.describe('the settings page', () => {
  test('a slider shows what it would do while it is moved, and keeps it when it is let go', async ({
    page,
  }) => {
    await openFresh(page);
    await page.goto('./#/settings/sessions');
    const slider = page.getByTestId('newNotes');
    await slider.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const box = (await slider.boundingBox())!;
    await expect(page.getByTestId('next-new')).toHaveText(/7 new/);
    await page.mouse.move(box.x + (box.width * 3) / 8, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 2, box.y + box.height / 2, { steps: 5 });
    await expect(page.getByTestId('newNotes-number')).toHaveValue('0');
    await expect(page.getByTestId('next-session')).not.toContainText('7 new');
    expect((await keptSettings(page)).newNotes).toBeUndefined();
    await page.mouse.up();
    await expect.poll(async () => (await keptSettings(page)).newNotes).toBe(0);
    // One press puts it back to what it usually is, and then that button has done its work.
    await page.getByTestId('newNotes-usual').click();
    await expect(slider).toHaveValue('3');
    await expect(page.getByTestId('newNotes-usual')).toHaveCount(0);
    await expect(page.getByTestId('next-new')).toHaveText(/7 new/);
    // The arrow keys move it too.
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(async () => (await keptSettings(page)).newNotes).toBe(4);
  });

  test('a number can be typed: it is brought into range, and an empty field changes nothing', async ({
    page,
  }) => {
    await page.goto('./#/settings/reviews');
    const field = page.getByTestId('longestWait-number');
    await field.fill('90');
    await field.press('Enter');
    await expect(page.getByTestId('longestWait-phrase')).toHaveText('about 3 months');
    await expect.poll(async () => (await keptSettings(page)).longestWait).toBe(90);
    await field.fill('9999');
    await field.blur();
    await expect(field).toHaveValue('730');
    await expect(page.getByTestId('longestWait')).toHaveValue('730');
    await field.fill('');
    await field.blur();
    await expect(field).toHaveValue('730');
    await expect(page.getByTestId('longestWait-phrase')).toHaveText('2 years');
  });

  test('buttons for several settings at once: they set their rows, and say so when the rows are the learner’s own', async ({
    page,
  }) => {
    await page.goto('./#/settings/time');
    await expect(page.getByTestId('strictness-standard')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('strictness-strict').click();
    await expect(page.getByTestId('hitWindow')).toHaveValue('70');
    await expect(page.getByTestId('evenWithin')).toHaveValue('30');
    await expect(page.getByTestId('window')).toContainText('70 ms early');
    await expect(page.getByTestId('strictness-own')).toHaveCount(0);
    await page.getByTestId('hitWindow').fill('90');
    await expect(page.getByTestId('strictness-own')).toHaveText('your own');
    for (const which of ['kind', 'standard', 'strict'])
      await expect(page.getByTestId(`strictness-${which}`)).toHaveAttribute(
        'aria-checked',
        'false',
      );
  });

  test('the examples follow the settings, and light up the part a setting bears on', async ({
    page,
  }) => {
    await page.goto('./#/settings/reviews');
    const waits = page.getByTestId('waits');
    await expect(waits).toHaveAttribute('data-days', '1 2 4 7 13 22');
    await page.getByTestId('recall').fill('90');
    await expect(waits).not.toHaveAttribute('data-days', '1 2 4 7 13 22');
    await page.getByTestId('longestWait').fill('14');
    await expect
      .poll(async () =>
        Math.max(...(await waits.getAttribute('data-days'))!.split(' ').map(Number)),
      )
      .toBe(14);
    await page.goto('./#/settings/time');
    await expect(page.locator('.window-hit.lit')).toHaveCount(0);
    await page.getByTestId('row-hitWindow').hover();
    await expect(page.locator('.window-hit.lit')).toHaveCount(1);
    await page.getByTestId('row-tempoSteps').hover();
    await expect(page.locator('.window-hit.lit')).toHaveCount(0);
    await expect(page.locator('[data-testid=speeds].lit')).toHaveText('72, 80, 92, 100');
  });

  test('a default of the learner’s own: saved, gone back to, undone, and the original settings behind it', async ({
    page,
  }) => {
    await page.goto('./#/settings/sessions');
    const state = page.getByTestId('default-state');
    await expect(state).toContainText('None is saved yet');
    await expect(page.getByTestId('default-restore')).toHaveCount(0);
    await expect(page.getByTestId('default-original')).toBeDisabled();
    await choose(page, { minutes: 8, warmUps: 4, loudness: 0.6 });
    await page.getByTestId('default-save').click();
    await expect(state).toHaveText('Everything is as you saved it.');
    await expect(page.getByTestId('default-save')).toBeDisabled();

    await choose(page, { minutes: 12, loudness: 0.2 });
    await expect(state).toHaveText(
      '2 settings differ from what you saved: Length of a session, Loudness.',
    );
    await page.getByTestId('default-restore').click();
    await expect(state).toHaveText('Everything is as you saved it.');
    await expect.poll(() => keptSettings(page)).toMatchObject({ minutes: 8, loudness: 0.6 });
    await page.getByTestId('default-undo').click();
    await expect.poll(() => keptSettings(page)).toMatchObject({ minutes: 12, loudness: 0.2 });
    await expect(page.getByTestId('default-undo')).toHaveCount(0);

    await page.getByTestId('default-original').click();
    await expect(page.getByTestId('minutes-value')).toHaveText('5 minutes');
    await expect.poll(() => keptSettings(page)).toMatchObject({ minutes: 5, warmUps: 2 });
    await expect(page.getByTestId('default-original')).toBeDisabled();
    // What was saved is still there after the app is opened again, its two halves in their own places.
    await page.reload();
    await expect(state).toContainText('3 settings differ from what you saved');
    const mine = (await storedDocs(page, 'settings')).find((d) => d.id === 'default')!.data;
    const here = (await storedDocs(page, 'device-default'))[0]!.data;
    expect(mine).toMatchObject({ minutes: 8, warmUps: 4 });
    expect(here).toMatchObject({ loudness: 0.6 });
    expect(mine).not.toHaveProperty('loudness');
    await page.getByTestId('default-restore').click();
    await expect(page.getByTestId('minutes-value')).toHaveText('8 minutes');
  });

  test('opens at the group it was left at, or the one an address names', async ({ page }) => {
    await page.goto('./#/settings');
    await expect(page.getByTestId('settings')).toHaveAttribute('data-group', 'sessions');
    await page.getByTestId('group-sound').click();
    await expect(page.getByTestId('rows-sound')).toBeVisible();
    await expect(page.getByTestId('rows-sessions')).toHaveCount(0);
    await page.goto('./#/');
    await page.reload();
    await page.goto('./#/settings');
    await expect(page.getByTestId('settings')).toHaveAttribute('data-group', 'sound');
    await page.goto('./#/settings/record');
    await expect(page.getByTestId('folder-card')).toBeInViewport();
    await page.goto('./#/settings/no-such-group');
    await expect(page.getByTestId('settings')).toBeVisible();
  });

  test('marks what is kept for this device only, and says when a session falls short', async ({
    page,
  }) => {
    for (const group of GROUPS.filter((g) => g.rows.length > 0)) {
      await page.goto(`./#/settings/${group.id}`);
      for (const row of group.rows) {
        if (isPreset(row)) continue;
        const marks = page.getByTestId(`row-${row.key}`).getByTestId('device-mark');
        await expect(marks, row.key).toHaveCount(isDeviceKey(row.key) ? 1 : 0);
      }
    }
    // A first session of five minutes is about full; fifteen cannot be filled yet, and that is said.
    await page.goto('./#/settings');
    await expect(page.getByTestId('next-session')).toBeVisible();
    await expect(page.getByTestId('next-short')).toHaveCount(0);
    await page.getByTestId('minutes').fill('15');
    await expect(page.getByTestId('next-short')).toContainText('shorter than you asked for');
  });

  test('every control has a name and room for a finger, and nothing runs off a narrow screen, in both families', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 360, height: 720 });
    const wrong: string[] = [];
    for (const [id, textSize] of [
      ['folio', 100],
      ['charcoal', 140],
    ] as const) {
      await wear(page, id);
      await choose(page, { textSize });
      // The plain family is set in whatever letters the device has, and those can be a good deal
      // wider than the ones on the machine that runs this test.
      if (id === 'charcoal') await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
      for (const group of GROUPS) {
        await page.goto(`./#/settings/${group.id}`);
        await expect(page.getByTestId('settings')).toHaveAttribute('data-group', group.id);
        await page.waitForTimeout(120);
        const found = await page.evaluate(() => {
          const out: string[] = [];
          const edge = document.documentElement.clientWidth;
          const main = document.querySelector('main')!;
          for (const el of main.querySelectorAll<HTMLElement>('*')) {
            const box = el.getBoundingClientRect();
            if (box.width === 0 || el.closest('svg')) continue;
            if (box.right > edge + 1 || box.left < -1)
              out.push(`${el.tagName}.${el.className} runs off the side`);
          }
          for (const el of main.querySelectorAll<HTMLElement>('input, button, a, select')) {
            const named =
              el.getAttribute('aria-label') ||
              el.textContent?.trim() ||
              el.closest('label')?.textContent?.trim() ||
              (el as HTMLInputElement).labels?.[0]?.textContent?.trim();
            if (!named && !el.hidden) out.push(`${el.dataset.testid ?? el.tagName} has no name`);
            // The clickable part of a switch, a box or a dot is its whole label.
            const box = (el.closest('label') ?? el).getBoundingClientRect();
            if (box.height > 0 && box.height < 24 && el.tagName !== 'A' && !el.hidden)
              out.push(`${el.dataset.testid ?? el.tagName} is ${box.height.toFixed(0)} high`);
          }
          return [...new Set(out)];
        });
        wrong.push(...found.map((what) => `${id} ${group.id}: ${what}`));
      }
    }
    expect(wrong).toEqual([]);
  });

  test('settings that make no sense are put right when the app opens, and the rest is kept', async ({
    page,
  }) => {
    await choose(page, { minutes: 9, keyNames: 'c' });
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('reprise-practice-v1');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('docs', 'readwrite');
            const docs = tx.objectStore('docs');
            const all = docs.getAll();
            all.onsuccess = () => {
              for (const row of all.result as { kind: string; id: string; data: object }[])
                if (row.kind === 'settings' && row.id === 'prefs') {
                  Object.assign(row.data, { newNotes: 'lots', recall: 4000, fromLater: { a: 1 } });
                  docs.put(row);
                }
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
          };
        }),
    );
    await page.reload();
    await page.goto('./#/settings/reviews');
    await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');
    await expect(page.getByTestId('recall')).toHaveValue('99');
    await page.goto('./#/settings/sessions');
    await expect(page.getByTestId('newNotes')).toHaveValue('3');
    // What a newer version may have put there goes on being kept.
    await choose(page, { minutes: 10 });
    expect(await keptSettings(page)).toMatchObject({ keyNames: 'c', fromLater: { a: 1 } });
  });
});
