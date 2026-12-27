// The other instruments: recordings that their players gave away without
// conditions (see borrowed/instruments), a few notes of each, and a choir
// (borrowed/choir). The notes in between are the nearest one, run a little
// faster or slower.
//
// There are two kinds. A struck or plucked note dies away by itself, as a
// piano's does. A bowed or blown one lasts as long as the player wants, which
// no recording can know: so the middle of such a recording runs round and
// round for as long as the key is down, and its end is never reached.
//
// Each instrument is a file of its own, some hundreds of kilobytes, and is
// fetched when a piece first needs it. Until it is there the piano plays, and
// `lacking` says so.

import { signal } from '@preact/signals';
import sung from '../../borrowed/choir/notes.json';
import kept from '../../borrowed/instruments/notes.json';
import { instrumentFile } from '../app/host';
import type { Instrument } from '../engine/score/players';
import type { Swell } from '../engine/score/playing';
import { fetchPiano, withPiano } from './piano';
import { makeSteady } from './steady';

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
const LIST: Readonly<Record<Instrument, Kept>> = { ...kept, ...sung };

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
/** So many are kept at most, 7 MB each (and the choir 26), beside the ones of the piece that plays. */
const MOST_KEPT = 6;
/** The ones that the piece on the stand needs. */
let wanted = new Set<Instrument>();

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

/** So many are fetched at once: on a slow line an orchestra comes one by one, and not all of it at the very end. */
const LANES = 3;
let busy = 0;
const waiting: (() => void)[] = [];

async function load(name: Instrument): Promise<void> {
  if (busy < LANES) busy += 1;
  else await new Promise<void>((begin) => waiting.push(begin));
  try {
    const file = await instrumentFile(name, true);
    // This kind of context may work before anybody has touched the page.
    const track = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
    const { sampleRate } = track;
    const late = latenessOf(track.getChannelData(0), sampleRate);
    for (const { at, long, turn } of LIST[name].notes) {
      if (!turn) continue;
      const [from, to, end] = [...turn, long].map((s) => Math.round((at + late + s!) * sampleRate));
      // (A choir stands to the left and to the right.)
      for (let side = 0; side < track.numberOfChannels; side += 1)
        makeSteady(track.getChannelData(side), sampleRate, from!, to!, end! - to!);
    }
    packs.set(name, { track, late, usedAt: performance.now() });
    tidy();
  } finally {
    // (Whoever asked last goes first: that is what somebody wants to hear now.)
    const next = waiting.pop();
    if (next) next();
    else busy -= 1;
  }
}

export type Needed = Instrument | 'drums';

/** What a piece lacks that plays or is about to: for the page, so that the piano never stands in for anything unsaid. */
export interface Lacking {
  /** How many had to be fetched. */
  of: number;
  coming: readonly Needed[];
  /** What could not be had. */
  failed: readonly Needed[];
  /** Whether the piece still waits for them. */
  isWaiting: boolean;
}
/** The recordings that a piece consists of, such as a beat: it begins when all of them are here. */
export interface Fetching {
  of: number;
  here: number;
  /** What the page says where one of them could not be had. */
  failed: string | null;
}
export const lacking = signal<Lacking | Fetching | null>(null);
/** What a piece of notes lacks. */
const lackingNotes = (): Lacking | null =>
  lacking.value && 'coming' in lacking.value ? lacking.value : null;

/** Takes note that something has come, or that it could not be had. */
export function tookNote(name: Needed, isThere: boolean): void {
  const now = lackingNotes();
  if (!now || ![...now.coming, ...now.failed].includes(name)) return;
  const others = (names: readonly Needed[]) => names.filter((one) => one !== name);
  const coming = others(now.coming);
  const failed = [...others(now.failed), ...(isThere ? [] : [name])];
  const isOver = !now.isWaiting && coming.length === 0 && failed.length === 0;
  lacking.value = isOver ? null : { ...now, coming, failed };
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
      () => {
        coming.delete(name);
        tookNote(name, true);
      },
      () => {
        failedAt.set(name, performance.now());
        coming.delete(name);
        tookNote(name, false);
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

/** How long a piece waits for its instruments while none of them comes, in ms. An orchestra's are five megabytes. */
const WAIT_MS = 15_000;
/** Counts the pieces: one that was stopped long ago has nothing to say about what is lacking now. */
let turn = 0;

/**
 * Begins to play as soon as the instruments of the piece are there: nobody
 * should hear the first bars of a quartet on a piano. `players` says who plays
 * each part, where null is the piano. What has not come in time is played by
 * the piano until it has, and drums that have not come are not heard until
 * they have. `lacking` says all of it while it is so.
 */
export function withInstruments(
  players: readonly (Instrument | null)[],
  begin: () => { stop: () => void },
  /** For a piece with drums. */
  drums?: { isThere: () => boolean; fetch: () => Promise<void> },
): { stop: () => void } {
  const names = [...new Set(players)].filter((one) => one !== null);
  wanted = new Set(names);
  turn += 1;
  const mine = turn;
  const missing: Needed[] = names.filter((name) => !packs.has(name));
  if (drums && !drums.isThere()) missing.push('drums');
  const isAllThere = missing.length === 0;
  lacking.value = isAllThere
    ? null
    : { of: missing.length, coming: missing, failed: [], isWaiting: true };
  // (A quartet needs no piano, unless something for it cannot be had.)
  const needsPiano = names.length === 0 || players.includes(null);
  if (isAllThere) return needsPiano ? withPiano(begin) : begin();

  let playing: { stop: () => void } | null = null;
  let isOver = false;
  let limit = 0;
  const start = () => {
    window.clearTimeout(limit);
    if (isOver || playing) return;
    const now = lackingNotes();
    const isLacking = turn === mine && now && now.coming.length + now.failed.length > 0;
    if (turn === mine) lacking.value = isLacking ? { ...now, isWaiting: false } : null;
    playing = needsPiano || isLacking ? withPiano(begin) : begin();
  };
  const waitOn = () => {
    window.clearTimeout(limit);
    limit = window.setTimeout(start, WAIT_MS);
  };
  waitOn();
  const all = missing.map((name) => (name === 'drums' ? drums!.fetch() : fetchInstrument(name)));
  for (const one of all) one.then(waitOn, () => undefined);
  void Promise.allSettled(needsPiano ? [...all, fetchPiano()] : all).then(start);
  return {
    stop() {
      isOver = true;
      window.clearTimeout(limit);
      if (turn === mine) lacking.value = null;
      playing?.stop();
    },
  };
}

/**
 * Somebody is switched on in a piece that plays already. Until their recordings
 * have come the piano stands in, or for drums nobody, and `lacking` says so.
 */
export function wantNow(
  who: Instrument | null | { isThere: () => boolean; fetch: () => Promise<void> },
): void {
  if (who === null) return;
  const isDrums = typeof who === 'object';
  if (!isDrums) wanted.add(who);
  if (isDrums ? who.isThere() : packs.has(who)) return;
  const name: Needed = isDrums ? 'drums' : who;
  const now = lackingNotes() ?? { of: 0, coming: [], failed: [], isWaiting: false };
  if (!now.coming.includes(name))
    lacking.value = { ...now, of: now.of + 1, coming: [...now.coming, name] };
  void (isDrums ? who.fetch() : fetchInstrument(who)).catch(() => undefined);
}

/** The height of a vibration as a key of a piano on which the A above middle C is 440. */
const keyAt = (hz: number) => 69 + 12 * Math.log2(hz / 440);

/**
 * How fast a note dies once it is let go, in seconds: after so long a third of
 * it is left. A bow or a breath that stops leaves a short ring, and many
 * singers do not stop quite at once. A finger damps a string more slowly. And
 * what nobody damps rings on (null).
 */
const FALLS: Partial<Record<Instrument, number | null>> = {
  organ: 0.09,
  choir: 0.1,
  harpsichord: 0.07,
  guitar: 0.18,
  pluckedbass: 0.12,
  kettledrums: 0.35,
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
  /** How it grows and fades from there. A string that is plucked, or a key that is struck, cannot. */
  swell?: Swell;
  /** It takes over from the note before it without a new stroke, as a player slurs: the breath goes on. */
  isJoined?: boolean;
  /** It sways after a moment, as a player's breath does. For recordings of players who held their notes still. */
  sways?: boolean;
  /** It was begun so many seconds before, and is heard from there on. */
  already?: number;
  target: AudioNode;
}

/** A note that takes over begins where its tone has settled, this far into the recording, and fades in while the other fades out, in seconds. */
const SETTLED = 0.3;
const TAKES_OVER = 0.05;

/** When a held note begins to sway, in seconds, and how long it takes to come to its full width. */
const SWAYS_AFTER = 0.45;
const SWAYS_IN = 0.7;
/** How far it sways to each side, as a share of its pitch: a fifth of a half step. And about how many times a second. */
const SWAYS_BY = 2 ** (20 / 1200) - 1;
const SWAYS_AT = 5.1;

/** Lets a note sway from some moment on. No two of them do it alike. */
function sway(ctx: BaseAudioContext, source: AudioBufferSourceNode, start: number): void {
  const wave = ctx.createOscillator();
  wave.frequency.value = SWAYS_AT * (0.94 + 0.12 * Math.random());
  const wide = ctx.createGain();
  wide.gain.value = 0;
  wide.gain.setValueAtTime(0, start + SWAYS_AFTER);
  wide.gain.linearRampToValueAtTime(
    source.playbackRate.value * SWAYS_BY,
    start + SWAYS_AFTER + SWAYS_IN,
  );
  wave.connect(wide).connect(source.playbackRate);
  wave.start(start + SWAYS_AFTER);
  source.addEventListener('ended', () => wave.stop());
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
  const { already = 0 } = how;
  const joins = (how.isJoined === true || already > 0) && note.turn !== undefined;
  const slow = Math.min(MOST_EARLY, Math.max(0, (note.rises ?? 0) - SPEAKS));
  const early =
    joins || already > 0
      ? 0
      : Math.min(slow / speed, Math.max(0, how.when - ctx.currentTime - 0.005));
  const skipped = joins ? SETTLED : Math.min(note.long, slow + (already - early) * speed);
  const start = how.when - early;

  const loud = ctx.createGain();
  const full = level * how.gain;
  const fadeIn = joins ? TAKES_OVER : skipped > 0.002 ? FADE_IN : 0;
  if (fadeIn > 0) {
    loud.gain.setValueAtTime(0, start);
    loud.gain.linearRampToValueAtTime(full, start + fadeIn);
  } else loud.gain.setValueAtTime(full, start);
  if (kind === 'held')
    for (const { at, times } of how.swell ?? [])
      if (how.when + at > start + fadeIn)
        loud.gain.exponentialRampToValueAtTime(full * times, how.when + at);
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
  if (how.sways && kind === 'held' && (lasts === undefined || lasts > SWAYS_AFTER))
    sway(ctx, source, start);
  const itsEnd = runsRound ? Infinity : start + (note.long - skipped) / speed;

  const fall: number | null = name in FALLS ? (FALLS[name] ?? null) : HELD_FALL;
  return (at) => {
    if (fall === null) return itsEnd;
    const lets = Math.max(at, start + fadeIn);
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

/** A note that somebody holds down. */
export interface HeldNote {
  /** Lets it go, and says until when it is heard. */
  letGo(): number;
  /** Makes it so many times as loud as it began, without a step. A string that was plucked or struck only fades. */
  louder(times: number): void;
}

/** How fast a note follows a finger that slides, in seconds: at once to the ear, and without a click. */
const FOLLOWS = 0.04;

/** Begins a note that somebody holds down, now, or gives back nothing where the piano has to play it. */
export function holdInstrument(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  { swell = [], target, ...how }: Omit<Sounded, 'when'>,
): HeldNote | null {
  const now = ctx.currentTime;
  // Growing by itself and following a finger each have a place of their own on the way to the
  // loudspeaker, so that neither disturbs the other, nor how the note ends.
  const [grows, follows] = [ctx.createGain(), ctx.createGain()];
  const letGo = begin(ctx, name, hz, { ...how, when: now, target: grows });
  if (!letGo) return null;
  grows.connect(follows).connect(target);
  const canGrow = isHeld(name);
  grows.gain.setValueAtTime(1, now);
  if (canGrow)
    for (const { at, times } of swell) grows.gain.exponentialRampToValueAtTime(times, now + at);
  return {
    letGo: () => letGo(ctx.currentTime),
    louder(times) {
      if (canGrow) follows.gain.setTargetAtTime(times, ctx.currentTime, FOLLOWS);
    },
  };
}
