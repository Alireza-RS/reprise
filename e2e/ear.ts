// An ear for the tests. It hears what the page really gives to the browser's
// sound machine, note by note, and answers the ear games from that alone, as a
// learner would. The page is never asked what is right.

import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { noteWeights, rankKeys } from '../src/engine/listen/keyfind';
import { CLICK_ACCENT_HZ, CLICK_HZ } from '../src/engine/time/clicksound';

/** One source of sound, as it was started. */
interface Source {
  type: OscillatorType | 'recording' | 'round';
  hz: number;
  /** Where it glides to, or the same as hz. */
  toHz: number;
  /** On the page's audio clock, in seconds. */
  at: number;
  until: number;
  /** How strong each of its harmonics is, where the page has said so itself. */
  levels: number[] | null;
  /** For a recording: when it was handed over, how many samples it has, and how many times as fast it is played. */
  made?: number;
  /** When it is let go, where the page says so. */
  ended?: number;
  samples?: number;
  rate?: number;
  /** For either of them: how strong it is on the whole. */
  level?: number;
  /** For a round: how long it takes once, in seconds. */
  seconds?: number;
  /** For either of them: where in it it begins, in seconds. */
  from?: number;
  /** For a round: where in its sound the round begins, and how many samples a second that sound and the sound card have. */
  start?: number;
  perSecond?: number;
  clock?: number;
}

export interface Tone {
  at: number;
  dur: number;
  midi: number;
  /** Where it ends: another key where the sound glides. */
  to: number;
  levels: number[] | null;
  /** Plucked, as the low notes under a chord are. */
  isLow: boolean;
}

export interface Sounded {
  tones: Tone[];
  /** Notes of the piano that were struck before and go on from there: where a piece is taken up again. */
  goingOn: Tone[];
  /** When a click of the metronome came, and which of them were the high ones that begin a bar. */
  clicks: number[];
  firsts: number[];
  /** Taps without a tone: when, and whether with the flat hand. */
  taps: { at: number; isHand: boolean }[];
  /** How long each recording is that was played, in seconds. The piano's do not count: they are tones. */
  recordings: number[];
  /** Each time a recording was played: when, from which second of it, when it was handed over for that, which one, as told by its number of samples, how many of them make a second and how strong it is on the whole, and how many times as fast. */
  strokes: {
    at: number;
    from: number;
    made: number;
    ended: number | null;
    samples: number;
    perSecond: number;
    level: number;
    rate: number;
  }[];
  /** What is played round and round, as a beat is: how long it takes once, where in it it begins, how strong it is, and from when until when it went on. */
  rounds: {
    seconds: number;
    from: number;
    level: number;
    at: number;
    until: number;
    /** When it was handed over: what is handed over after it should have begun begins late. */
    made: number;
    /** Where in its sound the round begins, how many times as fast it is played, and how many samples a second its sound and the sound card have. */
    start: number;
    rate: number;
    perSecond: number;
    clock: number;
  }[];
}

type EarWindow = Window & { __sources?: Source[] };

/** Listens from now on, or, before a page is opened, from its first moment. */
export async function installEar(page: Page, when: 'next load' | 'now' = 'next load') {
  const listen = () => {
    const w = window as EarWindow;
    if (w.__sources) return;
    const all: Source[] = (w.__sources = []);
    const waves = new WeakMap<PeriodicWave, number[]>();
    const shaped = new WeakMap<OscillatorNode, number[]>();
    const open = new WeakMap<AudioScheduledSourceNode, Source>();
    const recorded = new WeakMap<AudioScheduledSourceNode, Source>();
    const make = BaseAudioContext.prototype.createPeriodicWave;
    BaseAudioContext.prototype.createPeriodicWave = function (real, imag, ...more) {
      const wave = make.call(this, real, imag, ...more);
      waves.set(wave, [...imag].slice(1));
      return wave;
    };
    const shape = OscillatorNode.prototype.setPeriodicWave;
    OscillatorNode.prototype.setPeriodicWave = function (wave) {
      shaped.set(this, waves.get(wave) ?? []);
      shape.call(this, wave);
    };
    const ends = new WeakMap<AudioParam, number>();
    const glide = AudioParam.prototype.exponentialRampToValueAtTime;
    AudioParam.prototype.exponentialRampToValueAtTime = function (value, at) {
      ends.set(this, value);
      return glide.call(this, value, at);
    };
    const { start, stop } = AudioScheduledSourceNode.prototype;
    AudioScheduledSourceNode.prototype.start = function (at = 0) {
      if (this instanceof OscillatorNode) {
        const { type, frequency } = this;
        const levels = shaped.get(this) ?? null;
        const hz = frequency.value;
        const toHz = ends.get(frequency) ?? hz;
        const source = { type, hz, toHz, at, until: Infinity, levels };
        all.push(source);
        open.set(this, source);
      }
      start.call(this, at);
    };
    const levels = new WeakMap<AudioBuffer, number>();
    const levelOf = (buffer: AudioBuffer) => {
      // The piano's recording takes two minutes. Adding it up would hold up the page that is listened to.
      if (buffer.duration > 60) return 0;
      let level = levels.get(buffer);
      if (level === undefined) {
        const samples = buffer.getChannelData(0);
        level = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
        levels.set(buffer, level);
      }
      return level;
    };
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (at = 0, ...more) {
      const silent = { hz: 0, toHz: 0, at, levels: null };
      if (this.loop) {
        const round: Source = {
          ...silent,
          type: 'round',
          until: Infinity,
          made: this.context.currentTime,
          seconds: this.loopEnd,
          from: more[0] ?? 0,
          level: levelOf(this.buffer!),
          start: this.loopStart,
          rate: this.playbackRate.value,
          perSecond: this.buffer!.sampleRate,
          clock: this.context.sampleRate,
        };
        all.push(round);
        open.set(this, round);
      } else {
        const recording: Source = {
          ...silent,
          type: 'recording',
          until: at + (this.buffer?.duration ?? 0),
          from: more[0] ?? 0,
          made: this.context.currentTime,
          samples: this.buffer?.length ?? 0,
          level: this.buffer ? levelOf(this.buffer) : 0,
          rate: this.playbackRate.value,
          perSecond: this.buffer?.sampleRate ?? 0,
        };
        all.push(recording);
        recorded.set(this, recording);
      }
      play.call(this, at, ...more);
    };
    AudioScheduledSourceNode.prototype.stop = function (at = 0) {
      const source = open.get(this);
      if (source) source.until = Math.min(source.until, at);
      const recording = recorded.get(this);
      if (recording) recording.ended = at;
      stop.call(this, at);
    };
  };
  await (when === 'now' ? page.evaluate(listen) : page.addInitScript(listen));
}

/** The app plays at 440, so whole keys come out as whole numbers but for the last digits. */
const keyOf = (hz: number) => Math.round((69 + 12 * Math.log2(hz / 440)) * 1000) / 1000;

/** The piano: all its notes lie in one long recording, and this list says where, and how high each of them is. */
const PIANO = JSON.parse(
  readFileSync(new URL('../borrowed/piano/notes.json', import.meta.url), 'utf8'),
) as { seconds: number; notes: { midi: number; at: number }[] };
const isPiano = ({ type, at, until }: Source) =>
  type === 'recording' && Math.abs(until - at - PIANO.seconds) < 1;
const noteOf = ({ from = 0 }: Source) => PIANO.notes.findLast((note) => note.at < from + 0.01)!;
/** Whether it is a stroke, and is heard from its beginning on. (Coders put up to a twentieth of a second of silence before everything.) */
const isStroke = (source: Source) => (source.from ?? 0) <= noteOf(source).at + 0.06;
/** A key of the piano: from where in the recording it was played, and how fast. */
const struck = (source: Source): Tone => {
  const { at, ended, until, rate = 1 } = source;
  const key = Math.round((noteOf(source).midi + 12 * Math.log2(rate)) * 1000) / 1000;
  return { at, dur: (ended ?? until) - at, midi: key, to: key, levels: null, isLow: false };
};
const TAP_SECONDS = 0.0715;
const isTap = ({ type, at, until }: Source) =>
  type === 'recording' && Math.abs(until - at - TAP_SECONDS) < 0.0002;

/** Everything that has been given to the sound machine since the last time, and forgets it. */
export async function sounded(page: Page): Promise<Sounded> {
  const everything = await page.evaluate(() => (window as EarWindow).__sources!.splice(0));
  const all = everything.filter((one) => !isPiano(one) && !isTap(one));
  // Twice and three times as fast as something that begins with it: an overtone, and no note of its own.
  const isOvertone = (one: Source) =>
    all.some(({ hz, at }) => at === one.at && [2, 3].some((n) => Math.abs(hz * n - one.hz) < 0.01));
  const isClick = ({ type, hz }: Source) =>
    type === 'sine' && [CLICK_HZ, CLICK_ACCENT_HZ].includes(hz);
  const tones = all
    .filter(({ type }) => type !== 'recording' && type !== 'round')
    .filter((one) => one.type !== 'sine' || (!isClick(one) && !isOvertone(one)))
    .map(({ type, hz, toHz, at, until, levels }): Tone => {
      return {
        at,
        dur: until - at,
        midi: keyOf(hz),
        to: keyOf(toHz),
        levels,
        isLow: type === 'sawtooth',
      };
    })
    .concat(everything.filter((one) => isPiano(one) && isStroke(one)).map(struck))
    .sort((a, b) => a.at - b.at || a.midi - b.midi);
  const goingOn = everything.filter((one) => isPiano(one) && !isStroke(one)).map(struck);
  const taps = everything
    .filter(isTap)
    .map(({ at, rate }) => ({ at, isHand: rate !== 1 }))
    .sort((a, b) => a.at - b.at);
  const clicks = all
    .filter(isClick)
    .map(({ at }) => at)
    .sort((a, b) => a - b);
  const firsts = all
    .filter((one) => isClick(one) && one.hz === CLICK_ACCENT_HZ)
    .map(({ at }) => at)
    .sort((a, b) => a - b);
  const recordings = all
    .filter(({ type }) => type === 'recording')
    .map(({ at, until }) => Math.round(until - at));
  const strokes = all
    .filter(({ type }) => type === 'recording')
    .map((one) => {
      const { at, from = 0, made = 0, ended = null } = one;
      const { samples = 0, perSecond = 0, level = 0, rate = 1 } = one;
      return { at, from, made, ended, samples, perSecond, level, rate };
    })
    .sort((a, b) => a.at - b.at);
  const rounds = all
    .filter(({ type }) => type === 'round')
    .map(
      ({
        seconds = 0,
        from = 0,
        level = 0,
        at,
        until,
        made = 0,
        start = 0,
        rate = 1,
        perSecond = 0,
        clock = 0,
      }) => ({
        seconds,
        from,
        level,
        at,
        until,
        made,
        start,
        rate,
        perSecond,
        clock,
      }),
    );
  return { tones, goingOn, taps, clicks, firsts, recordings, strokes, rounds };
}

/** A number of samples that is whole, give or take what a division leaves behind. */
const isWhole = (samples: number) => Math.abs(samples - Math.round(samples)) < 1e-6;
/**
 * Is a round handed to the sound card so that nothing of it has to be made
 * anew? Then it is at its own speed, and its start, the place in it and its
 * length are all on whole samples. Says what is not, and nothing if all is.
 */
export function madeAnew(round: Sounded['rounds'][number]): string[] {
  const wrong: string[] = [];
  if (round.rate !== 1) wrong.push(`played ${round.rate} times as fast`);
  if (round.perSecond !== round.clock)
    wrong.push(`${round.perSecond} samples a second for a sound card with ${round.clock}`);
  for (const [name, seconds] of [
    ['begins', round.at],
    ['its round begins', round.start],
    ['its round takes', round.seconds],
    ['it begins in its round', round.from],
  ] as const)
    if (!isWhole(seconds * round.clock)) wrong.push(`${name} at ${seconds} s, between two samples`);
  return wrong;
}

/** Tells a tune from the chords that are played with it: its notes in their order, and everything else. */
export function apart(
  tones: readonly Tone[],
  tune: readonly number[],
): { tune: Tone[]; under: Tone[] } {
  const found: Tone[] = [];
  for (const one of tones) if (Math.abs(one.midi - tune[found.length]!) < 0.01) found.push(one);
  return { tune: found, under: tones.filter((one) => !found.includes(one)) };
}

const gaps = (moments: readonly number[]) => moments.slice(1).map((t, i) => t - moments[i]!);
/** The moments at which something begins. What begins together counts once. */
const onsets = (tones: readonly Tone[]) =>
  [...new Set(tones.map(({ at }) => Math.round(at * 1e4)))]
    .sort((a, b) => a - b)
    .map((t) => t / 1e4);
const together = (tones: readonly Tone[], at: number) =>
  tones.filter((one) => Math.abs(one.at - at) < 0.001);
const middle = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** What somebody with a good ear says to each game. */
const ANSWERS: Readonly<Record<string, (heard: Sounded) => string>> = {
  higher: ({ tones }) => (tones.at(-1)!.midi > tones[0]!.midi ? 'second' : 'first'),
  'step-jump': ({ tones }) =>
    Math.abs(tones.at(-1)!.midi - tones.at(-2)!.midi) <= 2 ? 'step' : 'jump',
  interval: ({ tones }) => String(Math.abs(tones[1]!.midi - tones[0]!.midi)),
  // The key in which these notes are most at home.
  mode: ({ tones }) =>
    rankKeys(noteWeights(tones.map(({ midi, dur }) => ({ midi, length: dur }))))[0]!.mode,
  // How many beats lie between one low note and the next.
  meter: ({ tones }) => {
    const beat = middle(gaps(onsets(tones)));
    const firsts = onsets(tones.filter((one) => one.isLow));
    return String(Math.round(gaps(firsts)[0]! / beat));
  },
  pace: ({ clicks }) => (60 / middle(gaps(clicks)) > 100 ? 'faster' : 'slower'),
  // Where between two beats the note in between lies.
  swing: ({ tones, clicks }) => {
    const beat = middle(gaps(clicks));
    const places = onsets(tones).map((t) => ((t - clicks[0]!) / beat) % 1);
    return middle(places.filter((x) => x > 0.1 && x < 0.9)) > 0.53 ? 'swung' : 'straight';
  },
  bright: ({ tones }) => {
    const [first, second] = tones.map(({ levels }) => {
      const all = levels!.map(Math.abs);
      return all.reduce((sum, a, i) => sum + a * (i + 1), 0) / all.reduce((sum, a) => sum + a, 0);
    });
    return second! > first! ? 'second' : 'first';
  },
  // The two stretches have a silence between them.
  busy: ({ tones }) => {
    const moments = onsets(tones);
    const breaks = gaps(moments);
    const split = breaks.indexOf(Math.max(...breaks)) + 1;
    return split > moments.length - split ? 'first' : 'second';
  },
};

const drill = (page: Page) => page.getByTestId('drill-ear');

/** Waits for the next piece and says what is in it. The page gives a piece to the sound machine whole. */
export async function nextPiece(page: Page): Promise<Sounded> {
  await expect
    .poll(() => page.evaluate(() => (window as EarWindow).__sources!.length))
    .toBeGreaterThan(0);
  return sounded(page);
}

/** A question of which enough has been heard. */
export const IS_TOLD = '[data-testid=drill-ear][data-phase=ask][data-tell=yes]';

/** Waits until enough of a question has been heard, and says what the answer is. */
export async function hearQuestion(page: Page): Promise<{ right: string; heard: Sounded }> {
  await page.locator(IS_TOLD).waitFor();
  const heard = await nextPiece(page);
  const game = (await drill(page).getAttribute('data-game'))!;
  return { right: ANSWERS[game]!(heard), heard };
}

export interface EarRound {
  /** Which questions to answer wrongly, counted from 0. */
  miss?: readonly number[] | 'all';
  /** Called with every question before it is answered. */
  onQuestion?: (index: number, question: { right: string; heard: Sounded }) => void | Promise<void>;
  /** Called while the app says what a missed question was. */
  onMiss?: (index: number, question: { right: string; said: string }) => void | Promise<void>;
}

/** Answers a round of questions from the first to the last. */
export async function answerRound(page: Page, round: EarRound = {}): Promise<void> {
  const of = await page.getByTestId('beads').locator('li').count();
  for (let i = 0; i < of; i += 1) {
    await expect(drill(page)).toHaveAttribute('data-asked', String(i));
    const question = await hearQuestion(page);
    await round.onQuestion?.(i, question);
    const isMiss = round.miss === 'all' || round.miss?.includes(i);
    const { right } = question;
    const others = page.locator(`[data-testid^=answer-]:not([data-testid=answer-${right}])`);
    const picked = isMiss ? others.first() : page.getByTestId(`answer-${right}`);
    const said = (await picked.getAttribute('data-testid'))!.replace('answer-', '');
    await picked.click();
    if (!isMiss) continue;
    await expect(page.getByTestId('ear-miss')).toBeVisible();
    await round.onMiss?.(i, { right, said });
    // What settled the miss has been heard, and is no part of the next question.
    await sounded(page);
    await page.getByTestId('go-on').click();
  }
  await expect(page.getByTestId('outcome')).toBeVisible();
}

/**
 * The beat of music to tap along with, in seconds. At the first level a low
 * note comes on every beat, at the third a chord on every fourth, and
 * otherwise a low note on every other one.
 */
export function beatOf({ tones }: Sounded, level = 1): number {
  const marks = tones.filter((one) =>
    level === 3 ? together(tones, one.at).length > 2 : one.isLow,
  );
  return Math.min(...gaps(onsets(marks))) / (level === 3 ? 4 : level === 1 ? 1 : 2);
}

/** The home note of a tune, 0 for C to 11 for B: the one that its notes lean on. */
export const homeOf = ({ tones }: Sounded): number =>
  rankKeys(noteWeights(tones.map(({ midi, dur }) => ({ midi, length: dur }))))[0]!.pc;

/** What is known of each instrument's file: how long it is, and where each recorded note lies in it. */
const INSTRUMENTS = Object.assign(
  {},
  ...['instruments', 'choir'].map((folder) =>
    JSON.parse(readFileSync(new URL(`../borrowed/${folder}/notes.json`, import.meta.url), 'utf8')),
  ),
) as Record<string, { seconds: number; notes: { midi: number; at: number }[] }>;

/**
 * The keys that came from the recordings of an instrument, and from whose. A note is begun where
 * it lies in its instrument's file, a moment later by what the coder of the file put before
 * everything. Two files can be nearly as long as each other, so the instrument is told by that
 * place: it is the one that has a note beginning just there.
 */
export function bowedOrBlown({ strokes }: Sounded): { by: string; midi: number; at: number }[] {
  return strokes.flatMap(({ samples, from, rate, at }) => {
    const fits = Object.entries(INSTRUMENTS)
      .filter(([, { seconds }]) => Math.abs(samples / 48000 - seconds) < 0.2)
      .flatMap(([by, { notes }]) => {
        const note = notes.findLast((one) => one.at < from + 0.001);
        return note ? [{ by, note, after: from - note.at }] : [];
      })
      .filter(({ after }) => after < 0.08)
      .sort((a, b) => a.after - b.after);
    const [best] = fits;
    return best
      ? [{ by: best.by, midi: Math.round(best.note.midi + 12 * Math.log2(rate)), at }]
      : [];
  });
}

/**
 * What one person sang. No recording of theirs is played: every note is made out of single waves
 * shortly before it is due, as long as it lasts, with as many samples a second as nothing else has.
 */
export const sungAlone = ({ strokes }: Sounded): { at: number; lasts: number }[] =>
  strokes
    .filter(({ perSecond }) => perSecond === 44100)
    .map(({ at, samples }) => ({ at, lasts: samples / 44100 }));

/** What is known of the drums' file: how long it is, and where each sound lies in it. */
const DRUMS = JSON.parse(
  readFileSync(new URL('../borrowed/instruments/drums.json', import.meta.url), 'utf8'),
) as { seconds: number; sounds: Record<string, number[]> };

/**
 * The strokes on the drums: which recording of the kit each one was, and when. A stroke is begun
 * where its sound lies in the file, a moment later by what the coder of the file put before
 * everything.
 */
export function drummed({ strokes }: Sounded): { sound: string; at: number }[] {
  const sounds = Object.entries(DRUMS.sounds).sort(([, a], [, b]) => a[0]! - b[0]!);
  return strokes
    .filter(({ samples }) => Math.abs(samples / 48000 - DRUMS.seconds) < 0.2)
    .flatMap(({ from, at }) => {
      const found = sounds.findLast(([, [begins]]) => begins! < from + 0.001);
      return found && from - found[1][0]! < 0.08 ? [{ sound: found[0], at }] : [];
    });
}
