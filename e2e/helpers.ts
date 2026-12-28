import { expect, type Locator, type Page } from '@playwright/test';
import type { OwnColours } from '../src/app/colours';
import { lookOf } from '../src/app/looks';
import type { Prefs } from '../src/app/prefs';
import { GROUPS, isPreset, SETTINGS, shownNumber } from '../src/app/settings';
import { TAPS } from '../src/engine/ear/groove';
import { chordVoicing } from '../src/engine/music/chords';
import { learnerDay } from '../src/engine/schedule/scheduler';
import { melodyRange } from '../src/engine/score/score';
import { builtInSongs, type Song } from '../src/engine/songs/library';
import { passageTimeline, patternTimeline, type Timeline } from '../src/engine/time/timeline';
import { answerRound, beatOf, homeOf, installEar, IS_TOLD, nextPiece, sounded } from './ear';

const LETTERS = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
const songs = builtInSongs();

/** The letter of a MIDI note, ignoring sharps. */
export function letterOf(midi: number): string {
  return LETTERS[((midi % 12) + 12) % 12]!;
}

/** The melody notes a chunk skill expects, or those of some of its bars, read from the same song data the app uses. */
export function chunkNotes(
  skillId: string,
  extraAbc: Record<string, number[]> = {},
  bars?: readonly number[],
): number[] {
  const m = /^song\.([a-z0-9-]+)\.(?:notes|time|sing|chords|hands)\.(\d+)-(\d+)$/.exec(skillId);
  if (!m) throw new Error(`Not a chunk skill: ${skillId}`);
  if (extraAbc[skillId]) return extraAbc[skillId]!;
  const song = songs.find((s) => s.id === m[1]);
  if (!song) throw new Error(`Unknown song in ${skillId}`);
  const [from, to] = bars ?? [Number(m[2]), Number(m[3])];
  return song.score.melody
    .filter((n) => n.bar >= from! && n.bar <= to!)
    .map((n) => Math.round(n.midi));
}

/** Moves the page's calendar forward without touching its timers. Takes effect on the next load. */
export async function installClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const offset = Number(localStorage.getItem('test.clockOffsetMs') ?? '0');
    if (!offset) return;
    const RealDate = Date;
    class ShiftedDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) super(RealDate.now() + offset);
        else super(...(args as [number]));
      }
      static override now() {
        return RealDate.now() + offset;
      }
    }
    (window as unknown as { Date: typeof Date }).Date = ShiftedDate as unknown as typeof Date;
  });
}

export async function travelDays(page: Page, days: number): Promise<void> {
  await page.evaluate(
    (ms) => localStorage.setItem('test.clockOffsetMs', String(ms)),
    days * 86_400_000,
  );
  await page.reload();
  await page.waitForSelector(
    '[data-testid=home], [data-testid=settings], [data-testid=songs], [data-testid=song]',
  );
}

/** A practice log written by hand, day by day, each day at noon. */
export class HandLog {
  readonly events: StoredEvent[] = [];

  constructor(private readonly first: Date) {}

  /** Noon on a day, counted from the first one. */
  noon(day: number, seconds = 0): Date {
    const { first } = this;
    return new Date(first.getFullYear(), first.getMonth(), first.getDate() + day, 12, 0, seconds);
  }

  add(day: number, type: string, data: Record<string, unknown>): this {
    const n = this.events.length;
    const t = this.noon(day, n).getTime();
    this.events.push({ id: `hand-${n}`, deviceId: 'by-hand', t, type, data });
    return this;
  }

  tried(day: number, skill: string, correct = true, more: Record<string, unknown> = {}): this {
    const on = learnerDay(this.noon(day));
    const grade = correct ? 3 : 1;
    return this.add(day, 'attempt', { skill, drill: 'by-hand', correct, grade, day: on, ...more });
  }

  /** Right on three days, so that it counts as known. */
  learned(...skills: string[]): this {
    for (const day of [0, 1, 3]) for (const skill of skills) this.tried(day, skill);
    return this;
  }
}

/**
 * Puts a practice log written by hand into the browser's storage, sets the
 * page's calendar to a moment, and opens the app again. Needs installClock.
 */
export async function withLog(
  page: Page,
  events: readonly StoredEvent[],
  now: Date,
  database = DATABASE,
): Promise<void> {
  await page.evaluate(
    ({ list, name, offset }) =>
      new Promise<void>((resolve, reject) => {
        localStorage.setItem('test.clockOffsetMs', String(offset));
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction('events', 'readwrite');
          for (const event of list) work.objectStore('events').put(event);
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    { list: [...events], name: database, offset: now.getTime() - Date.now() },
  );
  await page.reload();
  await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
}

/** Puts documents into the record as if they had been kept earlier, and opens the app again. */
export async function withDocs(
  page: Page,
  docs: readonly { kind: string; id: string; data: unknown }[],
  database = DATABASE,
): Promise<void> {
  await page.evaluate(
    ({ list, name }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const work = open.result.transaction('docs', 'readwrite');
          for (const { kind, id, data } of list)
            work.objectStore('docs').put({
              key: `${kind}:${id}`,
              kind,
              id,
              data,
              updatedAt: Date.now(),
              deviceId: 'test',
            });
          work.onerror = () => reject(work.error);
          work.oncomplete = () => {
            open.result.close();
            resolve();
          };
        };
      }),
    { list: [...docs], name: database },
  );
  await page.reload();
  await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
}

/**
 * Runs a preparation in the page: before anything else on its next load, or
 * at once in a page that cannot be loaded again, such as Obsidian's window.
 */
async function prepare(page: Page, work: () => void, when: 'next load' | 'now'): Promise<void> {
  if (when === 'now') await page.evaluate(work);
  else await page.addInitScript(work);
}

/** Replaces the browser's MIDI with a pretend keyboard that tests can press. */
export function installMidi(page: Page, when: 'next load' | 'now' = 'next load'): Promise<void> {
  return prepare(
    page,
    () => {
      const input = {
        id: 'test-in',
        name: 'Test Keyboard',
        state: 'connected',
        type: 'input',
        onmidimessage: null as null | ((e: unknown) => void),
        close: async () => input,
      };
      const access = {
        inputs: new Map([[input.id, input]]),
        outputs: new Map(),
        onstatechange: null,
        sysexEnabled: false,
      };
      (navigator as unknown as { requestMIDIAccess: unknown }).requestMIDIAccess = async () =>
        access;
      (window as unknown as { __midiSend: unknown }).__midiSend = (bytes: number[]) =>
        input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp: performance.now() });
      // A real cable stamps each message with the moment it arrived, which is earlier than the moment the page hears of it.
      (window as unknown as { __midiSendAt: unknown }).__midiSendAt = (
        bytes: number[],
        timeStamp: number,
      ) => input.onmidimessage?.({ data: new Uint8Array(bytes), timeStamp });
    },
    when,
  );
}

export function midiSend(page: Page, bytes: number[]): Promise<void> {
  return page.evaluate(
    (b) => (window as unknown as { __midiSend: (b: number[]) => void }).__midiSend(b),
    bytes,
  );
}

/** Sends several messages a known number of milliseconds apart, timed inside the page. */
export function midiSendTimed(
  page: Page,
  messages: { bytes: number[]; at: number }[],
): Promise<void> {
  return page.evaluate(
    (list) =>
      new Promise<void>((resolve) => {
        const send = (window as unknown as { __midiSend: (b: number[]) => void }).__midiSend;
        const start = performance.now();
        let i = 0;
        const step = () => {
          while (i < list.length && performance.now() - start >= list[i]!.at)
            send(list[i++]!.bytes);
          if (i < list.length) setTimeout(step, 1);
          else resolve();
        };
        step();
      }),
    messages,
  );
}

/** Replaces the microphone with generated sound that tests can play into it. */
export function installMic(page: Page, when: 'next load' | 'now' = 'next load'): Promise<void> {
  return prepare(
    page,
    () => {
      let ctx: AudioContext | null = null;
      let dest: MediaStreamAudioDestinationNode | null = null;
      const ensure = () => {
        if (!ctx) {
          ctx = new AudioContext();
          dest = ctx.createMediaStreamDestination();
        }
        return ctx;
      };
      navigator.mediaDevices.getUserMedia = async () => {
        ensure();
        void ctx!.resume();
        return dest!.stream;
      };
      const w = window as unknown as Record<string, unknown>;
      /** tones: [{ hz, at, dur, decay?, gain?, type?, vibrato? }], times in seconds from now. */
      w.__micPlay = (
        tones: {
          hz: number;
          at: number;
          dur: number;
          decay?: boolean;
          gain?: number;
          type?: OscillatorType;
          vibrato?: number;
        }[],
      ) => {
        const c = ensure();
        const t0 = c.currentTime + 0.05;
        for (const tone of tones) {
          const osc = c.createOscillator();
          const g = c.createGain();
          osc.type = tone.type ?? 'triangle';
          osc.frequency.value = tone.hz;
          if (tone.vibrato) {
            const lfo = c.createOscillator();
            const depth = c.createGain();
            lfo.frequency.value = 5.5;
            depth.gain.value = tone.hz * (2 ** (tone.vibrato / 1200) - 1);
            lfo.connect(depth).connect(osc.frequency);
            lfo.start(t0 + tone.at);
            lfo.stop(t0 + tone.at + tone.dur + 0.1);
          }
          const peak = tone.gain ?? 0.5;
          const start = t0 + tone.at;
          g.gain.setValueAtTime(0.0001, start);
          g.gain.exponentialRampToValueAtTime(peak, start + 0.01);
          if (tone.decay) g.gain.exponentialRampToValueAtTime(0.002, start + tone.dur);
          else {
            g.gain.setValueAtTime(peak, start + Math.max(0.02, tone.dur - 0.03));
            g.gain.linearRampToValueAtTime(0.0001, start + tone.dur);
          }
          osc.connect(g).connect(dest!);
          osc.start(start);
          osc.stop(start + tone.dur + 0.05);
        }
      };
    },
    when,
  );
}

export interface MicTone {
  hz: number;
  at: number;
  dur: number;
  decay?: boolean;
  gain?: number;
  type?: OscillatorType;
  vibrato?: number;
}

export function micPlay(page: Page, tones: MicTone[]): Promise<void> {
  return page.evaluate(
    (t) => (window as unknown as { __micPlay: (t: unknown) => void }).__micPlay(t),
    tones,
  );
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export interface StoredEvent {
  id: string;
  deviceId: string;
  t: number;
  type: string;
  data: Record<string, unknown>;
}

/** The name of the app's database in the browser. */
export const DATABASE = 'reprise-practice-v1';

/** Reads the practice log straight from the browser's storage. */
export function storedEvents(page: Page, database = DATABASE): Promise<StoredEvent[]> {
  return page.evaluate(
    (name) =>
      new Promise<StoredEvent[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('events').objectStore('events').getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            db.close();
            resolve((request.result as StoredEvent[]).sort((a, b) => a.t - b.t));
          };
        };
      }),
    database,
  );
}

/** Somebody who has something wrong: what they press for a key that is asked for, and what they call a note. */
export interface Mistaken {
  press?: (midi: number) => number;
  call?: (letter: string, clef: string) => string;
}

export interface PlayOptions extends Mistaken {
  /** Return true to answer this drill wrongly on purpose. Called once per drill shown. */
  miss?: (skill: string, drill: string, seen: number) => boolean;
  /** Called for each drill before it is answered. `bars` are those that are shown, for a passage: "1-4". */
  onDrill?: (skill: string, drill: string, label: string, bars: string | null) => void;
  /** Called for each thing the session says after a miss, while it is on the screen. */
  onDiagnosis?: (kind: string, text: string) => void | Promise<void>;
  maxDrills?: number;
  /** With maxDrills: return after that many drills instead of failing. */
  stopAfter?: boolean;
}

/** What a lesson can have on the screen that moves it on, in the order it comes. */
const LESSON_BUTTONS = ['guess-skip', 'part-done', 'go-on', 'say-skip', 'try-it'];

/**
 * Reads a lesson from where it stands, without guessing or explaining, up to
 * its question. Returns false when a session's part of it ended before that:
 * then the lesson is left for another day, and nothing was asked.
 */
export async function readLesson(page: Page): Promise<boolean> {
  const next = page
    .locator([...LESSON_BUTTONS, 'question'].map((id) => `[data-testid=${id}]`).join(', '))
    .first();
  for (let guard = 0; guard < 60; guard += 1) {
    await next.waitFor();
    const id = await next.getAttribute('data-testid');
    if (id === 'question') return true;
    await next.click();
    if (id === 'part-done') return false;
  }
  throw new Error('The lesson has no end.');
}

/** Answers the question "which note is this?" on the page, past its first showing where there is one. */
export async function answerNote(page: Page, letter: string): Promise<void> {
  await expect(page.getByTestId('drill-name-note')).toBeVisible();
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();
  await page.getByTestId(`answer-${letter}`).click();
}

/** Taps an even beat on the pad, as often as an ear game wants it, and waits until the app has read it. */
export async function tapBeat(page: Page, seconds: number, read = 'tap-read'): Promise<void> {
  await tapTimed(page, 'tap-pad', TAPS, seconds * 1000);
  await expect(page.getByTestId(read)).toBeVisible();
}

/**
 * Answers a drill for the ear that has just come up in a session, all of it
 * right or all of it wrong. Whatever sounded before is forgotten: the first
 * question is heard to its end and then asked for once more.
 */
async function answerByEar(page: Page, drill: string, isMissed: boolean): Promise<void> {
  await installEar(page, 'now');
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();
  // A session chooses the level. Nobody is asked for it there.
  await expect(page.getByTestId('level-1')).toHaveCount(0);
  const again = async () => {
    await sounded(page);
    await page.getByTestId('hear').click();
  };
  if (drill === 'ear-choice') {
    await page.locator(IS_TOLD).waitFor();
    await again();
    return answerRound(page, isMissed ? { miss: 'all' } : {});
  }
  if (drill === 'ear-tempo') {
    const level = Number(await page.getByTestId('drill-ear-tempo').getAttribute('data-level'));
    for (let i = 0; i < 3; i += 1) {
      await sounded(page);
      await page.getByTestId(i === 0 ? 'start-run' : 'go-on').click();
      // Neither the beat nor half or twice of it.
      await tapBeat(page, beatOf(await nextPiece(page), level) * (isMissed ? 1.4 : 1));
    }
  } else {
    await expect(page.getByTestId('hear')).toHaveAccessibleName('Hear it again');
    await again();
    for (let i = 0; i < 3; i += 1) {
      if (i > 0) {
        await sounded(page);
        await page.getByTestId('go-on').click();
      }
      const home = homeOf(await nextPiece(page));
      await pressKey(page, (home + (isMissed ? 1 : 0)) % 12);
      await page.getByTestId('take').click();
    }
  }
  await page.getByTestId('go-on').click();
  await expect(page.getByTestId('outcome')).toBeVisible();
}

/** Presses the first key on the screen with this name, 0 for C to 11 for B. */
export async function pressKey(page: Page, pc: number): Promise<void> {
  const keys = await page
    .locator('[data-testid^=key-]')
    .evaluateAll((all) => all.map((key) => Number(key.getAttribute('data-testid')!.slice(4))));
  await page.getByTestId(`key-${keys.find((midi) => midi % 12 === pc)}`).click();
}

/** Presses the bars of a page in the order in which they are played, after a wrong one if that is wanted. */
export async function walkOn(page: Page, wrong = false): Promise<void> {
  const walk = page.getByTestId('walk');
  const order = (await walk.getAttribute('data-order'))!.split(' ');
  if (wrong) await page.getByTestId('bar-end').click();
  for (const bar of order) await page.getByTestId(`bar-${bar}`).click();
  await page.getByTestId('bar-end').click();
  await expect(page.getByTestId('outcome')).toBeVisible();
}

/** Answers one drill of the kinds built so far. Returns false for part of a lesson, where nothing is asked. */
export async function answerDrill(
  page: Page,
  skill: string,
  drill: string,
  wrong: boolean,
  { press = (midi) => midi, call = (letter) => letter }: Mistaken = {},
): Promise<boolean> {
  if (drill === 'why') {
    if (!(await readLesson(page))) return false;
    await page
      .locator(`[data-testid^=option-][data-right=${wrong ? 'no' : 'yes'}]`)
      .first()
      .click();
    await expect(page.getByTestId('outcome')).toBeVisible();
    return true;
  }
  if (drill.startsWith('ear-')) {
    await answerByEar(page, drill, wrong);
    return true;
  }
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  if (drill === 'read-sign') {
    await page
      .getByTestId(wrong ? /^answer-\d$/ : 'answer-right')
      .first()
      .click();
  } else if (drill === 'page-way') {
    await walkOn(page, wrong);
    return true;
  } else if (drill === 'name-note') {
    const [, clef, midi] = skill.split('.');
    const right = letterOf(Number(midi));
    const letter = wrong ? (right === 'A' ? 'B' : 'A') : call(right, clef!);
    await page.getByTestId(`answer-${letter}`).click();
  } else if (drill === 'find-note') {
    const midi = Number(skill.split('.')[2]);
    const octave = Math.floor(midi / 12) * 12;
    const target = wrong ? (midi === octave ? octave + 2 : octave) : press(midi);
    await page.getByTestId(`key-${target}`).click();
  } else if (drill === 'wait-chunk') {
    const bars = await page.getByTestId('drill').getAttribute('data-bars');
    const targets = chunkNotes(skill, {}, bars!.split('-').map(Number));
    if (wrong) {
      // Three wrong keys: past the tolerance for any short passage.
      const stranger = targets[0] === 71 ? 69 : 71;
      for (let i = 0; i < 3; i += 1) await page.getByTestId(`key-${stranger}`).click();
    }
    for (const midi of targets) {
      // The app waits until the right key is pressed.
      if (press(midi) !== midi) await page.getByTestId(`key-${press(midi)}`).click();
      await page.getByTestId(`key-${midi}`).click();
    }
  } else if (drill === 'tap-rhythm') {
    const root = page.getByTestId('drill-tap-rhythm');
    const timeline = patternTimeline(
      (await root.getAttribute('data-meter'))!,
      (await root.getAttribute('data-pattern'))!,
      Number(await root.getAttribute('data-bpm')),
    );
    await page.getByTestId('start-run').click();
    // A miss: one tap, then nothing.
    const onsets = wrong ? timeline.onsets.slice(0, 1) : timeline.onsets;
    await perform(
      page,
      'drill-tap-rhythm',
      onsets.map((o) => ({ at: o.ms, kind: 'tap' as const })),
    );
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
    return true;
  } else if (drill === 'play-time' || drill === 'play-through') {
    const root = page.getByTestId(`drill-${drill}`);
    const timeline = skillTimeline(skill, Number(await root.getAttribute('data-bpm')));
    await page.getByTestId('start-run').click();
    const onsets = wrong ? timeline.onsets.slice(0, 1) : timeline.onsets;
    await perform(
      page,
      `drill-${drill}`,
      onsets.map((o) => ({ at: o.ms, kind: 'key' as const, midi: press(o.midi!) })),
    );
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
    return true;
  } else if (drill === 'chords-chunk') {
    const root = page.getByTestId('drill-chords-chunk');
    const timeline = skillTimeline(skill, Number(await root.getAttribute('data-bpm')));
    const split = Number(await root.getAttribute('data-split'));
    await page.getByTestId('start-run').click();
    const melody = (wrong ? timeline.onsets.slice(0, 1) : timeline.onsets).map((o) => ({
      at: o.ms,
      kind: 'midi' as const,
      bytes: [0x90, o.midi!, 80],
    }));
    const left = (wrong ? [] : timeline.chords).flatMap((spot) =>
      leftHand(spot.chord, split).map((key) => ({
        at: spot.ms,
        kind: 'midi' as const,
        bytes: [0x90, key, 70],
      })),
    );
    await perform(page, 'drill-chords-chunk', [...melody, ...left]);
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
    return true;
  } else {
    throw new Error(`The test helper cannot answer the drill "${drill}" yet.`);
  }
  await expect(page.getByTestId('outcome')).toBeVisible();
  return true;
}

/** How long a timed run takes from Start to its result, with room to spare, in milliseconds. */
export function runMs(timeline: Pick<Timeline, 'countInBeats' | 'beats' | 'beatMs'>): number {
  return (timeline.countInBeats + timeline.beats) * timeline.beatMs + 8000;
}

/** The passage a "play in time", "with chords" or "without stopping" skill asks for, laid out at a tempo, from the same song data the app uses. */
export function skillTimeline(skillId: string, bpm: number, extra: Song[] = []): Timeline {
  const m = /^song\.([a-z0-9-]+)\.(?:(?:time|chords)\.(\d+)-(\d+)|through)$/.exec(skillId);
  if (!m) throw new Error(`Not a timed song skill: ${skillId}`);
  const song = [...extra, ...songs].find((s) => s.id === m[1]);
  if (!song) throw new Error(`Unknown song in ${skillId}`);
  const { bars } = song.score;
  const [from, to] = m[2] ? [Number(m[2]), Number(m[3])] : [bars[0]!.number, bars.at(-1)!.number];
  return passageTimeline(song.score, from!, to!, bpm);
}

/** The lowest note of a song's tune: everything below it is the left hand. */
export function splitOf(song: Song): number {
  return Math.round(melodyRange(song.score).low);
}

/** A chord's own notes, close together, just under the split. */
export function leftHand(chord: Parameters<typeof chordVoicing>[0], split: number): number[] {
  let shape = chordVoicing(chord, split - 8);
  while (Math.max(...shape) >= split) shape = shape.map((k) => k - 12);
  return shape;
}

export interface TimedAction {
  /** Milliseconds after the moment the element names in its `data-start` (a time on the page's clock). */
  at: number;
  /** tap: the tap button. key: an on-screen piano key. space: the space bar. press: another key of the computer's keyboard. midi: a message from the pretend keyboard. */
  kind: 'tap' | 'key' | 'space' | 'press' | 'midi';
  /** For tap: its name, where it is not the only pad. */
  pad?: string;
  /** For press: which key. */
  press?: string;
  /** For key: which key. */
  midi?: number;
  /** For midi: the bytes. */
  bytes?: number[];
}

/**
 * Does things at exact moments of a run, timed inside the page against the
 * run's own start. A tap is made on the stroke of its moment (the page is
 * held still for the last few milliseconds); a cable message is stamped with
 * its moment, as a real one would be.
 */
export function perform(page: Page, rootTestId: string, actions: TimedAction[]): Promise<void> {
  const list = [...actions].sort((a, b) => a.at - b.at);
  return page.getByTestId(rootTestId).evaluate(
    (root, todo) =>
      new Promise<void>((resolve, reject) => {
        // The page or, inside Obsidian, the box the app is drawn in.
        const around = root.getRootNode() as Document | ShadowRoot;
        // In a window that another one opened, the app runs in the first: the moments are on that one's clock.
        const first = (window.opener as Window | null) ?? window;
        const clock = first.performance;
        const sendAt = (first as unknown as { __midiSendAt?: (b: number[], t: number) => void })
          .__midiSendAt;
        const giveUp = clock.now() + 120_000;
        let i = 0;
        const step = (): void => {
          for (;;) {
            if (i >= todo.length) return resolve();
            // Read afresh each time: the page keeps this moment current while its sound clock settles.
            const start = Number(root.getAttribute('data-start') || NaN);
            if (!Number.isFinite(start)) {
              if (clock.now() > giveUp) return reject(new Error('The run never started.'));
              setTimeout(step, 10);
              return;
            }
            const action = todo[i]!;
            const due = start + action.at;
            const wait = due - clock.now();
            if (wait > 16) {
              setTimeout(step, Math.min(wait - 14, 150));
              return;
            }
            if (action.kind === 'midi') {
              if (wait > 0) {
                setTimeout(step, wait);
                return;
              }
              if (!sendAt) return reject(new Error('The pretend keyboard is not installed.'));
              sendAt(action.bytes!, due);
            } else {
              while (clock.now() < due) {
                // Hold the page still until the exact moment.
              }
              // Like a real press, each carries the window it was made in.
              const how = { bubbles: true, cancelable: true, view: window };
              if (action.kind === 'space' || action.kind === 'press') {
                const key = action.press ?? ' ';
                window.dispatchEvent(new KeyboardEvent('keydown', { ...how, key }));
              } else {
                const target = around.querySelector(
                  action.kind === 'tap'
                    ? `[data-testid="${action.pad ?? 'tap-pad'}"]`
                    : `[data-testid="key-${action.midi}"]`,
                );
                if (!target)
                  return reject(new Error(`Nothing to press: ${action.kind} ${action.midi ?? ''}`));
                target.dispatchEvent(new PointerEvent('pointerdown', how));
              }
            }
            i += 1;
          }
        };
        step();
      }),
    list,
  );
}

export interface Shown {
  skill: string;
  drill: string;
  label: string;
  wrong: boolean;
  /** False for part of a lesson, which is read and not asked about. */
  asked: boolean;
  /** What the button said that led on from it, where it was asked. */
  onward?: string;
}

/** Plays a session from the first drill to the summary. Returns what was shown, in order. */
export async function playSession(page: Page, options: PlayOptions = {}): Promise<Shown[]> {
  const shown: Shown[] = [];
  const max = options.maxDrills ?? 80;
  for (let i = 0; ; i += 1) {
    if (shown.length >= max) {
      if (options.stopAfter) return shown;
      break;
    }
    const first = await Promise.race([
      page
        .getByTestId('summary')
        .waitFor()
        .then(() => 'summary' as const),
      page
        .getByTestId('drill')
        .waitFor()
        .then(() => 'drill' as const),
      page
        .getByTestId('diagnosis')
        .waitFor()
        .then(() => 'diagnosis' as const),
    ]);
    if (first === 'summary') return shown;
    if (first === 'diagnosis') {
      const card = page.getByTestId('diagnosis');
      const kind = (await card.getAttribute('data-kind')) ?? '';
      await options.onDiagnosis?.(kind, await card.innerText());
      await page.getByTestId('continue').click();
      await expect(card).toHaveCount(0);
      continue;
    }
    const host = page.getByTestId('drill');
    const skill = (await host.getAttribute('data-skill'))!;
    const drill = (await host.getAttribute('data-drill'))!;
    const label = (await host.locator('.small.muted').first().innerText()).split(':')[0]!.trim();
    options.onDrill?.(skill, drill, label, await host.getAttribute('data-bars'));
    const wrong =
      options.miss?.(skill, drill, shown.filter((s) => s.skill === skill).length) ?? false;
    const asked = await answerDrill(page, skill, drill, wrong, options);
    const isRight =
      !asked || (await page.getByTestId('outcome').getAttribute('data-right')) === 'yes';
    const onward = asked ? { onward: (await page.getByTestId('next').textContent())! } : {};
    shown.push({ skill, drill, label, wrong: !isRight, asked, ...onward });
    // Wait for this drill to leave the screen before looking for the next thing.
    if (asked) {
      await page.getByTestId('next').click();
      await expect(page.getByTestId('outcome')).toHaveCount(0);
    } else {
      await expect(page.locator(`[data-testid=drill][data-skill="${skill}"]`)).toHaveCount(0);
    }
  }
  throw new Error('The session did not end.');
}

/** What a session would hold that began now: the title of each thing in it. */
export async function planned(page: Page): Promise<string[]> {
  await page.goto('./#/about');
  await page.goto('./#/settings/sessions');
  await expect(page.getByTestId('next-session')).toBeVisible();
  return page
    .locator('[data-testid="next-session"] .strip-item[title]')
    .evaluateAll((all) => all.map((el) => el.getAttribute('title')!));
}

export async function openFresh(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
}

/** Taps an element a number of times, a known number of milliseconds apart, timed inside the page. */
export function tapTimed(page: Page, testId: string, count: number, gapMs: number): Promise<void> {
  return page.getByTestId(testId).evaluate(
    (el, { n, gap }) =>
      new Promise<void>((resolve) => {
        const start = performance.now();
        let i = 0;
        const step = () => {
          const due = start + i * gap;
          if (performance.now() >= due) {
            el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            i += 1;
          }
          if (i < n) setTimeout(step, Math.max(0, start + i * gap - performance.now() - 2));
          else resolve();
        };
        step();
      }),
    { n: count, gap: gapMs },
  );
}

export interface StoredDocRow {
  key: string;
  kind: string;
  id: string;
  data: unknown;
  deleted?: boolean;
}

/** Reads stored documents of one kind straight from the browser's storage. */
export function storedDocs(page: Page, kind: string, database = DATABASE): Promise<StoredDocRow[]> {
  return page.evaluate(
    ({ wanted, name }) =>
      new Promise<StoredDocRow[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction('docs').objectStore('docs').getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            db.close();
            resolve(
              (request.result as StoredDocRow[]).filter((d) => d.kind === wanted && !d.deleted),
            );
          };
        };
      }),
    { wanted: kind, name: database },
  );
}

/** Every setting as it is kept in the browser's storage: the learner's half and this device's. */
export async function keptSettings(page: Page): Promise<Partial<Prefs>> {
  const mine = (await storedDocs(page, 'settings')).filter((doc) => doc.id === 'prefs');
  const here = await storedDocs(page, 'device');
  return Object.assign({}, ...[...mine, ...here].map((doc) => doc.data)) as Partial<Prefs>;
}

/** Where a setting is found on the settings page. The length of a session stands above all groups. */
export function settingsAddress(key: string): string {
  const group = GROUPS.find(({ rows }) => rows.some((row) => !isPreset(row) && row.key === key));
  return `./#/settings${group ? `/${group.id}` : ''}`;
}

/** Gives looks colours of the learner's own, by typing the code of each. The looks have to be worn, one by day or one by night. */
async function typeColours(page: Page, all: OwnColours): Promise<void> {
  for (const [look, own] of Object.entries(all)) {
    const pick = page.getByTestId(`colours-of-${look}`);
    if (await pick.isVisible()) await pick.click();
    await expect(page.getByTestId('colours')).toHaveAttribute('data-look', look);
    for (const [paint, colour] of Object.entries(own)) {
      await page.getByTestId(`code-${paint}`).fill(colour);
      await page.getByTestId(`code-${paint}`).press('Enter');
    }
    await expect
      .poll(async () => (await keptSettings(page)).colours?.[look], {
        message: `colours of ${look}`,
      })
      .toEqual(own);
  }
}

/** Changes settings on their page the way a learner does, and waits until each is kept. */
export async function choose(page: Page, some: Partial<Prefs>): Promise<void> {
  for (const [key, value] of Object.entries(some)) {
    const { control } = SETTINGS.find((setting) => setting.key === key)!;
    await page.goto(settingsAddress(key));
    const at = page.getByTestId(key);
    if (control.kind === 'colours') {
      await typeColours(page, value as OwnColours);
      continue;
    }
    if (control.kind === 'slider') await at.fill(String(shownNumber(control, value as number)));
    else if (control.kind === 'typed') {
      await at.fill(String(value));
      await at.blur();
    } else if (control.kind === 'switch') await at.setChecked(value as boolean);
    else if (control.kind === 'choice') await page.getByTestId(`${key}-${value as string}`).click();
    else if (control.kind === 'look') await page.getByTestId(`look-${value as string}`).click();
    else for (const area of value as string[]) await page.getByTestId(`area-${area}`).click();
    await expect
      .poll(async () => (await keptSettings(page))[key as keyof Prefs], { message: key })
      .toEqual(value);
  }
}

/** Puts one look on for good, whether the device is light or dark. */
export async function wear(page: Page, look: string): Promise<void> {
  const { scheme } = lookOf(look);
  await choose(page, {
    scheme: scheme,
    ...(scheme === 'dark' ? { lookDark: look } : { lookLight: look }),
  });
  await expect(page.locator('html')).toHaveAttribute('data-theme', look);
}

/** What runs off the side of the page, or stands out of it on the left, and the buttons that are too small for their words. */
export const offTheSide = (page: Page) =>
  page.evaluate(() => {
    const edge = document.documentElement.clientWidth;
    const out = document.documentElement.scrollWidth > edge ? ['the page'] : [];
    // What stands in a box that scrolls sideways by itself is not cut off.
    const scrolls = (el: Element) => {
      for (let up = el.parentElement; up && up !== document.body; up = up.parentElement)
        if (getComputedStyle(up).overflowX !== 'visible') return true;
      return false;
    };
    for (const el of document.querySelectorAll('main *, .sheet, .sheet *')) {
      const box = el.getBoundingClientRect();
      if (box.width === 0 || el.closest('svg')) continue;
      if ((box.right > edge + 1 || box.left < -1) && !scrolls(el))
        out.push(`${el.tagName.toLowerCase()}.${el.className}`);
      if (el.matches('button, .button')) {
        const words = document.createRange();
        words.selectNodeContents(el);
        const inside = words.getBoundingClientRect();
        // The arrow on a large button is drawn beside the words, and is no word: it shows in the width of what scrolls.
        const isOver =
          el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible';
        // (Browsers reckon in sixty-fourths of a pixel, and round the letters otherwise than the box.)
        const isOut = inside.right > box.right + 0.5 || inside.left < box.left - 0.5;
        if (inside.width > 0 && (isOut || isOver)) out.push(`the words of “${el.textContent}”`);
      }
    }
    return out;
  });

/**
 * Words that are pressed into a column too narrow to read: what a row does that gives its width
 * to the buttons and leaves the sentence between them a few letters. A column counts as too
 * narrow where a short word is broken in two, or where twenty letters or more take four lines or
 * more at a width under five letters' height (under eight where the page has room to give: on a
 * phone with large letters a column of seven is simply all there is).
 */
export const squeezed = (page: Page, within: Locator = page.locator('body')) =>
  within.evaluate((root: Element) => {
    const out: string[] = [];
    const main = root.querySelector('main');
    if (!main) return out;
    const roomy =
      main.getBoundingClientRect().width >= 28 * parseFloat(getComputedStyle(main).fontSize);
    const least = roomy ? 8 : 5;
    const range = document.createRange();
    // What is there for a screen reader alone is kept in a box of one dot, and is not seen.
    const isUnseen = (el: Element) => {
      for (let up: Element | null = el; up && up !== main; up = up.parentElement)
        if (up.getBoundingClientRect().width <= 2 && getComputedStyle(up).overflowX === 'hidden')
          return true;
      return false;
    };
    for (const el of main.querySelectorAll('*')) {
      if (el.closest('svg, textarea, [contenteditable]')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || isUnseen(el)) continue;
      const size = parseFloat(style.fontSize);
      for (const node of el.childNodes) {
        const text = node.nodeType === Node.TEXT_NODE ? (node.textContent ?? '') : '';
        if (text.trim().length < 2) continue;
        range.selectNodeContents(node);
        const pieces = [...range.getClientRects()].filter((piece) => piece.width > 0);
        if (pieces.length === 0) continue;
        const lines = new Set(pieces.map((piece) => Math.round(piece.top))).size;
        const width = range.getBoundingClientRect().width;
        const shown = `${el.tagName.toLowerCase()} “${text.trim().slice(0, 30)}”`;
        if (text.trim().length >= 20 && lines >= 4 && width < least * size)
          out.push(`${shown}: ${lines} lines at ${(width / size).toFixed(1)} letters' height`);
        else if (lines > 1 && width < 12 * size) {
          // A word of ordinary length belongs on one line. (Not an address or a word with a
          // hyphen: those may be broken where they are joined.)
          for (const found of text.matchAll(
            /(?<=^|\s)[“"(]?([\p{L}\p{N}’']{2,12})[”".,;:!?)]*(?=\s|$)/gu,
          )) {
            const from = found.index + found[0].indexOf(found[1]!);
            range.setStart(node, from);
            range.setEnd(node, from + found[1]!.length);
            const tops = new Set([...range.getClientRects()].map((piece) => Math.round(piece.top)));
            if (tops.size > 1) {
              out.push(`${shown}: “${found[1]}” is broken in two`);
              break;
            }
          }
        }
      }
    }
    return out;
  });

/**
 * What is amiss with the way the steps to a newer song stand: one that is out of its row, lies
 * beside the one before it on the wrong side, or is broken into lines while it shares its line
 * with another. (A step is only ever broken where it is wider than the whole card, and then it has
 * a line to itself.) And a button that stands out of the row, or words that stand out of their
 * button.
 */
export const stepsAmiss = (page: Page, within: Locator = page.locator('body')) =>
  within.evaluate(async (root: Element) => {
    // The page may have been made narrower just now: the menu beside it goes a frame later.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const list = root.querySelector('[data-testid="newer-song"] .steps');
    if (!list) return ['there are no steps'];
    const out: string[] = [];
    const row = list.getBoundingClientRect();
    const range = document.createRange();
    const steps = [...list.children].map((li) => {
      // From the top of its first line to the foot of its last, against the height of one line.
      let [top, foot, line] = [Infinity, -Infinity, 0];
      const texts = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        range.selectNodeContents(node);
        for (const piece of range.getClientRects()) {
          if (piece.width === 0) continue;
          top = Math.min(top, piece.top);
          foot = Math.max(foot, piece.bottom);
          line = Math.max(line, piece.height);
        }
      }
      return { box: li.getBoundingClientRect(), isBroken: foot - top > 1.6 * line };
    });
    steps.forEach((step, at) => {
      const { box } = step;
      if (box.left < row.left - 1 || box.right > row.right + 1)
        out.push(`step ${at + 1} stands out of its row`);
      const beside = steps.some(
        (other, i) => i !== at && other.box.top < box.bottom - 1 && other.box.bottom > box.top + 1,
      );
      if (step.isBroken && beside) out.push(`step ${at + 1} is broken into lines beside another`);
      const before = steps[at - 1]?.box;
      if (before && box.top < before.bottom - 1 && box.left < before.right - 1)
        out.push(`step ${at + 1} does not come after step ${at}`);
    });
    for (const button of list.querySelectorAll('button, .button')) {
      range.selectNodeContents(button);
      const words = range.getBoundingClientRect();
      const box = button.getBoundingClientRect();
      if (words.left < box.left - 0.5 || words.right > box.right + 0.5)
        out.push(`the words of “${button.textContent}” stand out of their button`);
      if (box.left < row.left - 1 || box.right > row.right + 1)
        out.push(`the button “${button.textContent}” stands out of its row`);
    }
    return out;
  });
