// The other instruments: recordings that their players gave away without
// conditions (see borrowed/instruments), a few notes of each. The notes in
// between are the nearest one, run a little faster or slower.
//
// There are two kinds. A struck or plucked note dies away by itself, as a
// piano's does. A bowed or blown one lasts as long as the player wants, which
// no recording can know: so the middle of such a recording runs round and
// round for as long as the key is down, and its end is never reached.
//
// Each instrument is a file of its own, some hundreds of kilobytes, and is
// fetched when a piece first needs it. Until it is there the piano plays.

import kept from '../../borrowed/instruments/notes.json';
import { instrumentFile } from '../app/host';
import type { Instrument } from '../engine/score/players';
import { fetchPiano, withPiano } from './piano';

interface Recorded {
  /** How high it was measured to be, as a key. Nothing that is recorded is quite in tune. */
  midi: number;
  /** Where in the file it begins and how much of it there is, in seconds. */
  at: number;
  long: number;
  /** The stretch that runs round while a held note lasts, in seconds from its beginning. */
  turn?: number[];
  /** How long it takes to speak, in seconds: until it is half as loud as it will be. */
  rises?: number;
}
interface Kept {
  /** `held` for as long as the key is down, or `struck` and dying away. */
  kind: string;
  /** Makes an ordinary note of it as loud as the piano's (scripts/instruments.py says how it is worked out). */
  level: number;
  notes: Recorded[];
}
/** (Every instrument that a part can be given has recordings: this line does not compile otherwise.) */
const LIST: Readonly<Record<Instrument, Kept>> = kept;

/** The keys between which an instrument was recorded: what it can really play. */
export function rangeOf(name: Instrument): [low: number, high: number] {
  const { notes } = LIST[name];
  return [Math.round(notes[0]!.midi), Math.round(notes.at(-1)!.midi)];
}

/** Whether its notes last as long as the key is down. */
export const isHeld = (name: Instrument): boolean => LIST[name].kind === 'held';

/** The keys that it sounds on at all: beyond what was recorded, its nearest note is stretched this far. */
export function reachOf(name: Instrument): [low: number, high: number] {
  const { notes } = LIST[name];
  return [Math.ceil(notes[0]!.midi - FURTHEST), Math.floor(notes.at(-1)!.midi + FURTHEST)];
}

/** Further than this from anything that was recorded, in keys, an instrument is not itself any more. */
const FURTHEST = 12;

/** What a sound card usually runs at. Where it runs at something else, the browser sees to it. */
const RATE = 48000;

interface Pack {
  track: AudioBuffer;
  /** Coders put a moment of silence before everything, and not all of them the same. */
  late: number;
  /** When a note of it was last begun, on the page's clock. */
  usedAt: number;
}
const packs = new Map<Instrument, Pack>();
const coming = new Map<Instrument, Promise<void>>();
/** When an attempt last came to nothing, on the page's clock. */
const failedAt = new Map<Instrument, number>();
/** For so long a note that finds no recordings leaves it at that, in ms. Whoever starts a piece asks at once. */
const ASKS_AGAIN_AFTER_MS = 20_000;
/** So many are kept at most, 7 MB each, beside the ones of the piece that plays. */
const MOST_KEPT = 6;
/** The ones that the piece on the stand needs. */
let wanted: ReadonlySet<Instrument> = new Set();

/**
 * Every file begins with a single click in a moment of silence, a fiftieth of
 * a second in (scripts/instruments.py). By how much later it is found, all
 * notes come later than the list says.
 */
const MARK = 0.02;
export function latenessOf(samples: Float32Array, rate: number): number {
  let at = 0;
  const within = Math.min(samples.length, Math.round(0.12 * rate));
  for (let i = 1; i < within; i += 1) if (Math.abs(samples[i]!) > Math.abs(samples[at]!)) at = i;
  return Math.max(0, at / rate - MARK);
}

function tidy(): void {
  const spare = [...packs].filter(([name]) => !wanted.has(name));
  spare.sort(([, a], [, b]) => a.usedAt - b.usedAt);
  for (const [name] of spare.slice(0, Math.max(0, spare.length - MOST_KEPT))) packs.delete(name);
}

async function load(name: Instrument): Promise<void> {
  const file = await instrumentFile(name, true);
  // This kind of context may work before anybody has touched the page.
  const track = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  packs.set(name, {
    track,
    late: latenessOf(track.getChannelData(0), track.sampleRate),
    usedAt: performance.now(),
  });
  tidy();
}

/** Whether an instrument's recordings are there. */
export const hasInstrument = (name: Instrument): boolean => packs.has(name);

/** Fetches an instrument's recordings, if they are not there or on their way. Rejects where they cannot be had. */
export function fetchInstrument(name: Instrument): Promise<void> {
  if (packs.has(name)) return Promise.resolve();
  let attempt = coming.get(name);
  if (!attempt) {
    attempt = load(name);
    coming.set(name, attempt);
    attempt.then(
      () => coming.delete(name),
      () => {
        failedAt.set(name, performance.now());
        coming.delete(name);
      },
    );
  }
  return attempt;
}

/** Gives back the room that they take. Each is fetched again when a note of it is to sound. */
export function dropInstruments(): void {
  packs.clear();
  coming.clear();
  failedAt.clear();
  wanted = new Set();
}

/** How long a piece waits for its instruments, in ms. */
const WAIT_MS = 5000;

/**
 * Begins to play as soon as the instruments of the piece are there, and the
 * piano: nobody should hear the first bars of a quartet on a piano. What has
 * not come in time is played by the piano until it has, and drums that have
 * not come are not heard until they have.
 */
export function withInstruments(
  names: readonly Instrument[],
  begin: () => { stop: () => void },
  /** Something else that the piece needs, such as the drums. */
  also?: { isThere: () => boolean; fetch: () => Promise<void> },
): { stop: () => void } {
  wanted = new Set(names);
  const missing = names.filter((name) => !packs.has(name));
  const more = also && !also.isThere() ? [also.fetch()] : [];
  if (missing.length === 0 && more.length === 0) return withPiano(begin);
  let playing: { stop: () => void } | null = null;
  let isOver = false;
  const start = () => {
    window.clearTimeout(limit);
    if (!isOver) playing ??= begin();
  };
  const limit = window.setTimeout(start, WAIT_MS);
  void Promise.allSettled([fetchPiano(), ...missing.map(fetchInstrument), ...more]).then(start);
  return {
    stop() {
      isOver = true;
      window.clearTimeout(limit);
      playing?.stop();
    },
  };
}

/** The height of a vibration as a key of a piano on which the A above middle C is 440. */
const keyAt = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/**
 * How fast a note dies once it is let go, in seconds: after so long a third of
 * it is left. A bow or a breath that stops leaves a short ring. A finger
 * damps a string more slowly. And what nobody damps rings on (null).
 */
const FALLS: Partial<Record<Instrument, number | null>> = {
  organ: 0.09,
  harpsichord: 0.07,
  guitar: 0.18,
  pluckedbass: 0.12,
  harp: null,
  marimba: null,
  xylophone: null,
  glockenspiel: null,
  vibraphone: null,
};
const HELD_FALL = 0.06;

/**
 * A bow and a breath take a moment to speak, a clarinet a tenth of a second.
 * Players begin that much before the beat without knowing it, and so does the
 * app: what speaks within a fiftieth of a second is on time, and a note is
 * begun earlier by what it takes beyond that. Where there is no time for it,
 * as under a finger on a key, the slow beginning is left out instead.
 */
const SPEAKS = 0.02;
const MOST_EARLY = 0.15;
/** A note that begins in its middle fades in over this, or it would click. */
const FADE_IN = 0.012;

export interface Sounded {
  /** On the audio clock, in seconds: when it is to be heard. */
  when: number;
  /** As for the piano: 0.28 is an ordinary note. */
  gain: number;
  target: AudioNode;
}

/** Begins a note. Gives back the way to let it go, which says until when it is heard, or nothing where there are no recordings of it (yet). */
function begin(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  how: Sounded,
  lasts?: number,
): ((at: number) => number) | null {
  const pack = packs.get(name);
  if (!pack) {
    // (Not with every note of a piece that is played where there is no connection.)
    if (performance.now() - (failedAt.get(name) ?? -Infinity) > ASKS_AGAIN_AFTER_MS)
      void fetchInstrument(name).catch(() => undefined);
    return null;
  }
  const { kind, level, notes } = LIST[name];
  const key = keyAt(hz);
  const note = notes.reduce((best, one) =>
    Math.abs(one.midi - key) < Math.abs(best.midi - key) ? one : best,
  );
  if (Math.abs(key - note.midi) > FURTHEST) return null;
  pack.usedAt = performance.now();
  const speed = 2 ** ((key - note.midi) / 12);
  const source = ctx.createBufferSource();
  source.buffer = pack.track;
  source.playbackRate.value = speed;
  const from = note.at + pack.late;

  // In seconds of the recording: what of its beginning lies before the beat, or is left out.
  const slow = Math.min(MOST_EARLY, Math.max(0, (note.rises ?? 0) - SPEAKS));
  const early = Math.min(slow / speed, Math.max(0, how.when - ctx.currentTime - 0.005));
  const skipped = Math.max(0, slow - early * speed);
  const start = how.when - early;

  const loud = ctx.createGain();
  const full = level * how.gain;
  const fadesIn = skipped > 0.002;
  if (fadesIn) {
    loud.gain.setValueAtTime(0, start);
    loud.gain.linearRampToValueAtTime(full, start + FADE_IN);
  } else loud.gain.setValueAtTime(full, start);
  source.connect(loud).connect(how.target);

  const turn = kind === 'held' ? note.turn : undefined;
  // (A note that is over before the recording is needs no turn.)
  const runsRound =
    turn !== undefined &&
    (lasts === undefined || skipped + (lasts + early) * speed > turn[1]! - 0.02);
  if (runsRound) {
    source.loop = true;
    source.loopStart = from + turn[0]!;
    source.loopEnd = from + turn[1]!;
    source.start(start, from + skipped);
  } else source.start(start, from + skipped, note.long - skipped);
  const itsEnd = runsRound ? Infinity : start + (note.long - skipped) / speed;

  const fall: number | null = name in FALLS ? (FALLS[name] ?? null) : HELD_FALL;
  return (at) => {
    if (fall === null) return itsEnd;
    const lets = Math.max(at, start + (fadesIn ? FADE_IN : 0));
    loud.gain.setTargetAtTime(0, lets, fall);
    const until = Math.min(itsEnd, lets + 7 * fall);
    source.stop(until);
    return until;
  };
}

/** Sounds a note of a piece, for `dur` seconds. Says until when it is heard, or nothing where the piano has to play it. */
export function soundInstrument(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  how: Sounded & { dur: number },
): number | null {
  const letGo = begin(ctx, name, hz, how, how.dur);
  return letGo ? letGo(how.when + how.dur) : null;
}

/** Begins a note that somebody holds down, now. Gives back the way to let it go, or nothing where the piano has to play it. */
export function holdInstrument(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  how: Omit<Sounded, 'when'>,
): (() => number) | null {
  const letGo = begin(ctx, name, hz, { ...how, when: ctx.currentTime });
  return letGo ? () => letGo(ctx.currentTime) : null;
}
