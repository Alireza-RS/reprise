// The piano: a concert grand that Alexander Holm recorded, every third key of
// it (see borrowed/piano). The keys in between are the one beside them, run a
// little faster or slower: never by more than one key, or it would be heard.
//
// All notes lie one after the other in one file. It is read once, early, and
// until then the app sounds its notes with its own plain tones. Where the file
// lies is the host's business: beside the web page, or beside the plugin.

import kept from '../../borrowed/piano/notes.json';
import { pianoFile } from '../app/host';

interface Recorded {
  /** How high it was measured to be, as a key. Nothing that is recorded is quite in tune. */
  midi: number;
  /** Where in the file it begins, when it gets loud from there on, and how much of it there is, in seconds. */
  at: number;
  hits: number;
  long: number;
}
const NOTES: readonly Recorded[] = kept.notes;
/** The lowest of them, and how many keys lie from one to the next. */
const LOWEST = 21;
const STEP = 3;

/** What a sound card usually runs at. Where it runs at something else, the browser sees to it. */
const RATE = 48000;

interface Piano {
  track: AudioBuffer;
  /** Coders put a moment of silence before everything, and not all of them the same. */
  late: number;
}
let piano: Piano | null = null;
let coming: Promise<void> | null = null;
/** Whether what is on its way may ask another site. */
let isAsking = false;
/** When an attempt that asked other sites last came to nothing, on the page's clock. */
let failedAt = -Infinity;
/** For so long a note that finds no piano leaves it at that, in ms. Whoever starts a piece asks at once. */
const ASKS_AGAIN_AFTER_MS = 20_000;

async function load(mayAsk: boolean): Promise<void> {
  const file = await pianoFile(mayAsk);
  // This kind of context may work before anybody has touched the page.
  const track = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  piano = { track, late: latenessOf(track.getChannelData(0), track.sampleRate) };
}

/** Forgets an attempt that failed, so that the next call tries again. */
function tried(attempt: Promise<void>, hasAsked: boolean): Promise<void> {
  attempt.catch(() => {
    if (hasAsked) failedAt = performance.now();
    if (coming === attempt) coming = null;
  });
  return attempt;
}

/**
 * Fetches the piano, if it is not there or on its way. Without `mayAsk` it is
 * only looked for where the app itself lies: no other site hears of it before
 * somebody wants to hear a note. Rejects where it cannot be had.
 */
export function fetchPiano(mayAsk = true): Promise<void> {
  if (!coming) {
    isAsking = mayAsk;
    coming = tried(load(mayAsk), mayAsk);
  } else if (mayAsk && !isAsking) {
    // What is on its way looks only at this device. Where that finds nothing, other sites are asked after all.
    isAsking = true;
    coming = tried(
      coming.catch(() => load(true)),
      true,
    );
  }
  return coming;
}

/** Whether the piano is there to be played. */
export const hasPiano = (): boolean => piano !== null;

/** Gives back the room that it takes, 25 MB. It is fetched again when a note is to sound. */
export function dropPiano(): void {
  piano = null;
  coming = null;
  isAsking = false;
  failedAt = -Infinity;
}

/** How long a piece waits for the piano, in ms. It takes a third of a second to be there. */
const WAIT_MS = 3000;

/** Begins to play now or, when the app has only just been opened, as soon as the piano is there: nobody should hear the first bars on another instrument. */
export function withPiano(begin: () => { stop: () => void }): { stop: () => void } {
  if (piano) return begin();
  let playing: { stop: () => void } | null = null;
  let isOver = false;
  const start = () => {
    window.clearTimeout(limit);
    if (!isOver) playing ??= begin();
  };
  const limit = window.setTimeout(start, WAIT_MS);
  fetchPiano().then(start, start);
  return {
    stop() {
      isOver = true;
      window.clearTimeout(limit);
      playing?.stop();
    },
  };
}

/** How much of its loudest moment a note has to reach to count as begun. The list was made with the same. */
export const BEGUN = 0.1;

/** By how much all notes come later than the list says: what most of them agree on. */
export function latenessOf(samples: Float32Array, rate: number): number {
  const each = NOTES.map(({ at, hits }) => {
    const from = Math.max(0, Math.round((at - 0.02) * rate));
    const part = samples.subarray(from, from + Math.round(0.4 * rate));
    let peak = 0;
    for (const x of part) peak = Math.max(peak, Math.abs(x));
    const first = part.findIndex((x) => Math.abs(x) > BEGUN * peak);
    return (from + first) / rate - at - hits;
  }).sort((a, b) => a - b);
  return Math.max(0, each[each.length >> 1]!);
}

/** The height of a vibration as a key of a piano on which the A above middle C is 440. */
const keyAt = (hz: number) => 69 + 12 * Math.log2(hz / 440);

export interface Struck {
  /** On the audio clock, in seconds: when it is struck, and for how long the key stays down. */
  when: number;
  dur: number;
  /** As for the app's own tones: 0.28 is an ordinary stroke. */
  gain: number;
  target: AudioNode;
  /** It was struck so many seconds before, and is heard from there on. */
  already?: number;
}

/** What is begun in the middle of its sound fades in over this, or it would click. */
const FADE_IN = 0.012;

/** Makes an ordinary stroke of the recordings as loud as the app's own tones are (scripts/piano.py says how it is worked out). */
const LEVEL = 2.5;
/** Below this a stroke is not only quieter but also darker, as felt is soft where it is not driven hard. */
const FULL_TONE = 0.24;

/**
 * Strikes the key that is nearest to a vibration, exactly in tune. Gives back
 * the way to let its damper fall at a moment, which says until when the
 * string is heard, or nothing if there is no piano yet.
 */
function ring(
  ctx: BaseAudioContext,
  hz: number,
  how: Omit<Struck, 'dur'>,
): ((at: number) => number) | null {
  if (!piano) {
    // (Not with every note of a piece that is played where there is no connection.)
    if (performance.now() - failedAt > ASKS_AGAIN_AFTER_MS)
      void fetchPiano().catch(() => undefined);
    return null;
  }
  const { when, gain, target, already = 0 } = how;
  const { track, late } = piano;
  const key = keyAt(hz);
  const place = Math.round((key - LOWEST) / STEP);
  const note = NOTES[Math.min(NOTES.length - 1, Math.max(0, place))]!;
  const source = ctx.createBufferSource();
  source.buffer = track;
  const speed = 2 ** ((key - note.midi) / 12);
  source.playbackRate.value = speed;
  const past = Math.min(note.long, already * speed);
  const level = ctx.createGain();
  if (past > 0) {
    level.gain.setValueAtTime(0, when);
    level.gain.linearRampToValueAtTime(LEVEL * gain, when + FADE_IN);
  } else level.gain.setValueAtTime(LEVEL * gain, when);
  if (gain < FULL_TONE) {
    const felt = ctx.createBiquadFilter();
    felt.type = 'lowpass';
    felt.Q.value = 0.4;
    felt.frequency.value = Math.min(14000, 700 + hz + 11000 * (gain / FULL_TONE) ** 1.6);
    source.connect(felt).connect(level);
  } else source.connect(level);
  level.connect(target);
  source.start(when, note.at + late + past, note.long - past);
  // The damper falls back on the string. The highest strings have none.
  const fall = key > 88 ? 0.3 : key < 45 ? 0.11 : 0.075;
  return (at) => {
    level.gain.setTargetAtTime(0, at, fall);
    const until = Math.min(at + 7 * fall, when + (note.long - past) / speed);
    source.stop(until);
    return until;
  };
}

/** Plays a note of known length. Says until when it rings, or nothing if there is no piano yet. */
export function strikePiano(ctx: BaseAudioContext, hz: number, how: Struck): number | null {
  const damp = ring(ctx, hz, how);
  return damp ? damp(how.when + how.dur) : null;
}

/**
 * Strikes a key that somebody holds down, now: the string rings until the key
 * is let go, or until it has died away by itself. Gives back the way to let
 * it go, or nothing if there is no piano yet.
 */
export function holdPiano(
  ctx: BaseAudioContext,
  hz: number,
  how: Omit<Struck, 'when' | 'dur'>,
): (() => number) | null {
  const damp = ring(ctx, hz, { ...how, when: ctx.currentTime });
  return damp ? () => damp(ctx.currentTime) : null;
}
