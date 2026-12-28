// The other instruments: recordings that their players gave away without
// conditions (see borrowed/instruments), a few notes of each, and a choir
// (borrowed/choir). The notes in between are the nearest one, run a little
// faster or slower. Whoever sings alone has no notes: see singers.ts.
//
// There are two kinds. A struck or plucked note dies away by itself, as a
// piano's does. A bowed or blown one lasts as long as the player wants, which
// no recording can know: so the middle of such a recording runs round and
// round for as long as the key is down, and its end is never reached.
//
// The players of an orchestra have more: how each of their notes ended, short
// strokes, and some of them a second file, in which they play softly or hard.
// How a note is put together out of these, engine/score/strokes says.
//
// Each file is some hundreds of kilobytes, a group of strings more than one
// thousand, and is fetched when a piece first needs it. Until it is there the
// piano plays, and `lacking` says so.

import { signal } from '@preact/signals';
import choir from '../../borrowed/choir/notes.json';
import kept from '../../borrowed/instruments/notes.json';
import { instrumentFile } from '../app/host';
import { holdsOf } from '../engine/score/flow';
import {
  isManner,
  isSinger,
  spanOfVoice,
  type Instrument,
  type Singer,
} from '../engine/score/players';
import type { Swell } from '../engine/score/playing';
import { driftOf, ownOf, type Own } from '../engine/score/beside';
import type { Desk } from '../engine/score/seats';
import type { Stretch } from '../engine/score/singer';
import {
  cutsFor,
  dying,
  type Cut,
  type Phrased,
  type Recorded,
  type Stroke,
} from '../engine/score/strokes';
import { fetchPiano, withPiano } from './piano';
import { isSungFile, singHeld, singNote, sungFileOf, SUNG_RATE, type SungFile } from './singers';
import { makeSteady } from './steady';

interface Kept {
  /** `held` for as long as the key is down, or `struck` and dying away. */
  kind: string;
  /** Makes an ordinary note of it as loud as the piano's (scripts/instruments.py says how it is worked out). */
  level: number;
  notes: Recorded[];
  /** The short strokes of an orchestra's players. */
  short?: Stroke[];
}
/** The same players once more, as they sound when they play softly or hard: nobody chooses these by name. */
type Manner = Exclude<keyof typeof kept, Instrument>;
/** Whatever has a file of its own. */
export type Recordings = Instrument | Manner | SungFile;
type Played = Exclude<Recordings, SungFile>;
/** (Every instrument that a part can be given has recordings: this line does not compile otherwise.) */
const LIST: Readonly<Record<Played, Kept>> = { ...kept, ...choir };

/** Under and over so many decibels against an ordinary note, players sound different, and not only softer or louder. */
const SOFT = -1.5;
const HARD = 1.5;

/** The file with which a note is played that a page wants so loud, where there is more than one, or by somebody with an instrument of their own. */
function fileFor(
  name: Exclude<Instrument, SungFile>,
  loud?: number,
  desks?: readonly Desk[],
): Played;
function fileFor(name: Instrument, loud?: number, desks?: readonly Desk[]): Recordings;
function fileFor(name: Instrument, loud = 0, desks: readonly Desk[] = []): Recordings {
  const which = desks[0]?.own ?? 0;
  if (isSinger(name)) return sungFileOf(name, which);
  const own = `${name}${ownOf(which).file ?? ''}`;
  if (own !== name && own in LIST) return own as Played;
  const other = `${name}-${loud <= SOFT ? 'soft' : 'loud'}`;
  return (loud <= SOFT || loud >= HARD) && other in LIST ? (other as Played) : name;
}

/** These are not for a device with little memory: a big orchestra takes 120 MB without them, and 200 with them. */
const HAS_ROOM = ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) > 4;

/** The files besides their players' own that these notes ask for. A piece begins without them if they take long. */
export const mannersIn = (
  notes: readonly { as?: Instrument; loud?: number; desks?: readonly Desk[] }[],
): Recordings[] => [
  ...new Set(
    notes.flatMap(({ as, loud, desks }) => {
      // (All that a singer needs is a few seconds.)
      const file = as && (HAS_ROOM || isSinger(as)) ? fileFor(as, loud, desks) : as;
      return file && file !== as ? [file] : [];
    }),
  ),
];

/** The keys between which an instrument was recorded: what it can really play. */
export function rangeOf(name: Instrument): [low: number, high: number] {
  if (isSinger(name)) return spanOfVoice(name);
  const { notes } = LIST[name];
  return [Math.round(notes[0]!.midi), Math.round(notes.at(-1)!.midi)];
}

/** Whether its notes last as long as the key is down. */
export const isHeld = (name: Instrument): boolean => isSinger(name) || LIST[name].kind === 'held';

/** The keys that it sounds on at all: beyond what was recorded, its nearest note is stretched this far. */
export function reachOf(name: Instrument): [low: number, high: number] {
  if (isSinger(name)) {
    const [low, high] = spanOfVoice(name);
    return [low - FURTHEST, high + FURTHEST];
  }
  const { notes } = LIST[name];
  return [Math.ceil(notes[0]!.midi - FURTHEST), Math.floor(notes.at(-1)!.midi + FURTHEST)];
}

/** Further than this from anything that was recorded, in keys, an instrument is not itself any more. */
const FURTHEST = 12;

/**
 * What a sound card usually runs at. Where it runs at something else, the browser sees to it. An
 * orchestra's files stay as they were made, at 32,000 a second: they take a third less room so.
 */
const RATE = 48000;
const RATE_OF_MANY = 32000;

interface Pack {
  track: AudioBuffer;
  /** Coders put a moment of silence before everything, and not all of them the same. */
  late: number;
  /** When a note of it was last begun, on the page's clock. */
  usedAt: number;
}
const packs = new Map<Recordings, Pack>();
const coming = new Map<Recordings, Promise<void>>();
/** When an attempt last came to nothing, on the page's clock. */
const failedAt = new Map<Recordings, number>();
/** For so long a note that finds no recordings leaves it at that, in ms. Whoever starts a piece asks at once. */
const ASKS_AGAIN_AFTER_MS = 20_000;
/** So much is kept at most, in bytes, beside what the piece that plays needs: most take 7 MB, a group of strings 20. */
const MOST_KEPT = 50e6;
/** The ones that the piece on the stand needs. */
let wanted = new Set<Recordings>();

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
  // The ones that were heard last are kept, as far as there is room.
  spare.sort(([, a], [, b]) => b.usedAt - a.usedAt);
  let room = MOST_KEPT;
  for (const [name, { track }] of spare) {
    room -= track.length * track.numberOfChannels * 4;
    if (room < 0) packs.delete(name);
  }
}

/** So many are fetched at once: on a slow line an orchestra comes one by one, and not all of it at the very end. */
const LANES = 3;
let busy = 0;
/** Who waits for a turn, and after all of those whoever can wait. */
const waiting: (() => void)[] = [];
const patient: (() => void)[] = [];

async function load(name: Recordings, isPatient: boolean): Promise<void> {
  if (busy < LANES) busy += 1;
  else await new Promise<void>((begin) => (isPatient ? patient : waiting).push(begin));
  try {
    const file = await instrumentFile(name, true);
    // This kind of context may work before anybody has touched the page.
    const its = isSungFile(name) ? null : LIST[name];
    const rate = its ? (its.short ? RATE_OF_MANY : RATE) : SUNG_RATE;
    const track = await new OfflineAudioContext(1, 1, rate).decodeAudioData(file);
    const { sampleRate } = track;
    const late = its ? latenessOf(track.getChannelData(0), sampleRate) : 0;
    for (const { at, long, turn } of its?.notes ?? []) {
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
    const next = waiting.pop() ?? patient.shift();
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

const isInstrument = (name: Recordings): name is Instrument => !isManner(name);
/** The first of these files that is there. */
const thereOf = <T extends Recordings>(...files: T[]): T =>
  files.find((file) => packs.has(file)) ?? files.at(-1)!;

/** Fetches an instrument's recordings, if they are not there or on their way. Rejects where they cannot be had. */
export function fetchInstrument(name: Recordings): Promise<void> {
  if (packs.has(name)) return Promise.resolve();
  let attempt = coming.get(name);
  if (!attempt) {
    const isIts = isInstrument(name);
    attempt = load(name, !isIts);
    coming.set(name, attempt);
    attempt.then(
      () => {
        coming.delete(name);
        if (isIts) tookNote(name, true);
      },
      () => {
        failedAt.set(name, performance.now());
        coming.delete(name);
        if (isIts) tookNote(name, false);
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

/** How long a piece waits for its instruments while none of them comes, in ms. An orchestra's are forty megabytes, a group of strings alone five. */
const WAIT_MS = 40_000;
/** And how long, once they are there, for those of the same players when they play softly or hard. */
const WAIT_LONGER_MS = 4000;
/** Counts the pieces: one that was stopped long ago has nothing to say about what is lacking now. */
let turn = 0;

/**
 * Begins to play as soon as the instruments of the piece are there: nobody
 * should hear the first bars of a quartet on a piano. `players` says who plays
 * each part, where null is the piano. What has not come in time is played by
 * the piano until it has, and drums that have not come are not heard until
 * they have. `lacking` says all of it while it is so. `manners` are the files
 * in which the same players play softly or hard: once everybody is there they
 * are waited for a little, and from then on whoever comes late joins in.
 */
export function withInstruments(
  players: readonly (Instrument | null)[],
  begin: () => { stop: () => void },
  /** For a piece with drums. */
  drums?: { isThere: () => boolean; fetch: () => Promise<void> },
  manners: readonly Recordings[] = [],
): { stop: () => void } {
  const names = [...new Set(players)].filter((one) => one !== null);
  wanted = new Set([...names, ...manners]);
  turn += 1;
  const mine = turn;
  const missing: Needed[] = names.filter((name) => !packs.has(name));
  if (drums && !drums.isThere()) missing.push('drums');
  const late = manners.filter((one) => !packs.has(one));
  const isAllThere = missing.length + late.length === 0;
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
  const others = Promise.allSettled(late.map(fetchInstrument));
  void Promise.allSettled(needsPiano ? [...all, fetchPiano()] : all).then(() => {
    if (late.length === 0) return start();
    window.clearTimeout(limit);
    limit = window.setTimeout(start, WAIT_LONGER_MS);
    void others.then(start);
  });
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
  /**
   * For a note that stands on a page: how many times its key was struck in its part before. The app
   * takes other recordings then than the last time. Where nothing is said, it is played by hand.
   */
  stroke?: number;
  /** For such a note, where somebody holds it: how it hangs together with the ones around it. */
  phrased?: Phrased;
  /** How loud the page wants it, in decibels against an ordinary note: that has been worked into `gain`, but it changes the tone as well. */
  loud?: number;
  /** Who plays it where everybody has a place of their own. */
  desks?: readonly Desk[];
  /** Which part of a breath it is, for a note that somebody sings alone. */
  sung?: Stretch;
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

/** The recordings of an instrument, or nothing where they are not there (yet): then they are asked for. */
function packOf(name: Recordings): Pack | null {
  const pack = packs.get(name);
  if (pack) {
    pack.usedAt = performance.now();
    return pack;
  }
  // (Not with every note of a piece that is played where there is no connection.)
  if (performance.now() - (failedAt.get(name) ?? -Infinity) > ASKS_AGAIN_AFTER_MS)
    void fetchInstrument(name).catch(() => undefined);
  return null;
}

/**
 * Nothing that plays by itself is turned up further than the piano is: an ear hears low tones
 * badly, but a sound card does not. In an orchestra the double basses need a little more.
 */
const MOST = 2.5;
const MOST_SEATED = 4;
const levelOf = (name: Played, { desks }: Sounded): number =>
  Math.min(
    !desks || desks.some(({ isAmongFew }) => isAmongFew) ? MOST : MOST_SEATED,
    LIST[name].level,
  );

/** Where a note goes that is as loud on the left as on the right, however many channels it was recorded in: a seat would take the one channel for less. */
function handInto(target: AudioNode): GainNode {
  const hand = target.context.createGain();
  hand.channelCount = 2;
  hand.channelCountMode = 'explicit';
  hand.connect(target);
  return hand;
}

/** How something makes way for what follows it, and how that comes: together they are as loud as one of them. */
const STEPS = 17;
const quarter = Array.from({ length: STEPS }, (_, i) => ((i / (STEPS - 1)) * Math.PI) / 2);
const COMES = new Float32Array(quarter.map(Math.sin));
const GOES = new Float32Array(quarter.map((x) => Math.max(0, Math.cos(x))));

/** How a note gets lighter by so many decibels, evenly to the ear, and in the last moment goes altogether. */
const LAST = 0.15;
const eased = new Map<number, Float32Array<ArrayBuffer>>();
function easesBy(decibels: number): Float32Array<ArrayBuffer> {
  const by = Math.round(decibels);
  const made = eased.get(by);
  if (made) return made;
  const curve = Float32Array.from({ length: 3 * STEPS }, (_, i) => {
    const done = i / (3 * STEPS - 1);
    const light = 10 ** ((-by * Math.min(1, done / (1 - LAST))) / 20);
    return light * Math.min(1, (1 - done) / LAST);
  });
  eased.set(by, curve);
  return curve;
}

/** How many times each key was struck by hand. */
const byHand = new Map<string, number>();
const countOf = (name: Instrument, key: number): number => {
  const id = `${name} ${Math.round(key)}`;
  const times = byHand.get(id) ?? 0;
  byHand.set(id, times + 1);
  return times;
};
/** Where every key was recorded, the ones beside a key can stand in for it: a string that is struck again is not the same recording again. */
const NEIGHBOURS = 1.3;

/** Begins a note. Gives back the way to let it go, which says until when it is heard, or nothing where there are no recordings of it (yet). */
function begin(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  how: Sounded,
  lasts?: number,
): ((at: number) => number) | null {
  const key = keyAt(hz);
  if (isSinger(name)) return sungBy(ctx, name, key, how);
  const pack = packOf(name);
  if (!pack) return null;
  const { kind, notes } = LIST[name];
  const near = notes
    .filter((one) => Math.abs(one.midi - key) <= FURTHEST)
    .sort((a, b) => Math.abs(a.midi - key) - Math.abs(b.midi - key));
  if (near.length === 0) return null;
  const takes = near.filter(
    (one, i) => i === 0 || (kind === 'struck' && Math.abs(one.midi - near[0]!.midi) < NEIGHBOURS),
  );
  // (Of two who play the same the second takes another recording than the first.)
  const stroke = (how.stroke ?? countOf(name, key)) + (how.desks?.[0]?.own ?? 0);
  const note = takes[stroke % takes.length]!;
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

  const loud = handInto(how.target);
  const full = levelOf(name, how) * how.gain;
  const fadeIn = joins ? TAKES_OVER : skipped > 0.002 ? FADE_IN : 0;
  if (fadeIn > 0) {
    loud.gain.setValueAtTime(0, start);
    loud.gain.linearRampToValueAtTime(full, start + fadeIn);
  } else loud.gain.setValueAtTime(full, start);
  if (kind === 'held')
    for (const { at, times } of how.swell ?? [])
      if (how.when + at > start + fadeIn)
        loud.gain.exponentialRampToValueAtTime(full * times, how.when + at);
  // Where its player's end of it is known, the tone makes way for that when it is let go.
  const tone = note.ends ? ctx.createGain() : null;
  if (tone) source.connect(tone).connect(loud);
  else source.connect(loud);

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
    if (tone && note.ends && lets < itsEnd) {
      tone.gain.setValueCurveAtTime(GOES, lets, HELD_FALL);
      source.stop(lets + HELD_FALL);
      // (A tone that had no time to speak has not much to end.)
      const grown = Math.min(1, (0.5 * (lets - start) * speed) / (note.rises ?? SPEAKS) + 0.2);
      const [at, long] = note.ends as [number, number];
      const end = { from: at, left: long, speed, begins: 0, comesIn: HELD_FALL, goesIn: 0 };
      return soundCut(ctx, pack, { ...end, loud: grown }, lets, loud);
    }
    loud.gain.setTargetAtTime(0, lets, fall);
    const until = Math.min(itsEnd, lets + 7 * fall);
    source.stop(until);
    return until;
  };
}

/** The recordings of a singer, or of the first one with this voice while those are on their way, or nothing. */
function singerFor(name: Singer, desks: readonly Desk[] = []) {
  const which = desks[0]?.own ?? 0;
  const file = thereOf<SungFile>(sungFileOf(name, which), name);
  const pack = packOf(file);
  return pack && { voice: name, which, file, track: pack.track };
}

/** Begins to sing, for as long as somebody holds a key. Gives back the way to stop. */
function sungBy(
  ctx: BaseAudioContext,
  name: Singer,
  key: number,
  { when, gain, target, desks, isJoined }: Sounded,
): ((at: number) => number) | null {
  const who = singerFor(name, desks);
  return who && singHeld(ctx, who, { key, gain, when, isJoined, into: handInto(target) });
}

/** By how much less two drift apart who pluck or strike: there an ear hears every bit of it. */
const PLUCKED = 0.5;

/** A finger that trills takes so many seconds to come down on the string. At once it would be a click. */
const FALLS_ON = 0.008;

/** Has a stretch of a file sound. `beat` is what it counts from, on the audio clock. Says until when it is heard. */
function soundCut(
  ctx: BaseAudioContext,
  { track, late }: Pack,
  cut: Cut,
  beat: number,
  into: AudioNode,
): number {
  const source = ctx.createBufferSource();
  source.buffer = track;
  source.playbackRate.value = cut.speed;
  const hand = ctx.createGain();
  const start = beat + cut.begins;
  if (cut.comesIn > 0) {
    const curve = cut.loud === 1 ? COMES : COMES.map((one) => one * cut.loud);
    hand.gain.setValueCurveAtTime(curve, start, cut.comesIn);
  } else hand.gain.setValueAtTime(cut.loud, start);
  let last = cut.speed;
  for (const { at, speed } of cut.speeds ?? []) {
    const moves = Math.max(start, beat + at);
    source.playbackRate.setValueAtTime(last, moves);
    source.playbackRate.linearRampToValueAtTime(speed, moves + FALLS_ON);
    last = speed;
  }
  source.connect(hand).connect(into);
  let until = start + cut.left / cut.speed;
  if (cut.turn) {
    source.loop = true;
    source.loopStart = late + cut.turn[0];
    source.loopEnd = late + cut.turn[1];
    source.start(start, late + cut.from);
    until = Infinity;
  } else source.start(start, late + cut.from, cut.left);
  if (cut.until === undefined) return until;
  const goes = Math.max(start + cut.comesIn, beat + cut.until);
  if (goes >= until) return until;
  if (cut.isRinging) hand.gain.setTargetAtTime(0, goes, cut.goesIn);
  else {
    const curve = cut.easesBy ? easesBy(cut.easesBy) : GOES;
    hand.gain.setValueCurveAtTime(
      cut.loud === 1 ? curve : curve.map((one) => one * cut.loud),
      goes,
      cut.goesIn,
    );
  }
  until = Math.min(until, goes + (cut.isRinging ? 6 : 1) * cut.goesIn);
  source.stop(until);
  return until;
}

/** Plays a note as somebody does who holds it and has the page before them (see engine/score/strokes). */
function strike(
  ctx: BaseAudioContext,
  name: Exclude<Instrument, Singer>,
  hz: number,
  how: Sounded & { dur: number; isSecond?: boolean },
): number | null {
  const file = thereOf(fileFor(name, how.loud, how.desks), name);
  const pack = packOf(file);
  const { notes, short = [] } = LIST[file];
  const { dur, phrased = {}, already = 0, isSecond = false, swell = [] } = how;
  const which = how.desks?.[0]?.own ?? 0;
  const { quick, cents } = ownOf(which);
  const key = keyAt(hz) + cents / 100;
  if (!pack || notes.every(({ midi }) => Math.abs(midi - key) > FURTHEST)) return null;
  // (Whoever has the same recordings as another takes the next one of them, or on the same key the two would be one.)
  const stroke = (how.stroke ?? 0) + (file === name ? which : 0);
  const holds = holdsOf(name)!;
  const wants = { ...phrased, key, lasts: dur, stroke, holds, isSecond, already, quick };
  const cuts = cutsFor({ notes, short }, wants);
  const first = Math.min(...cuts.map(({ begins }) => begins));
  // Nothing can begin before now. Where there is no time left for it, all of the note comes a moment later.
  const beat = Math.max(how.when, ctx.currentTime + 0.003 - first);
  const loud = handInto(how.target);
  const full = levelOf(file, how) * how.gain;
  loud.gain.setValueAtTime(full, beat + first);
  const isSingle = already === 0 && swell.length === 0 && !phrased.isJoined && !phrased.goesOver;
  const isBowed = holds === 'bows' || holds === 'bow';
  const dies = (isBowed || phrased.isDotted) && isSingle ? dying(wants) : null;
  if (dies) loud.gain.exponentialRampToValueAtTime(full * dies.to, beat + first + dies.over);
  for (const { at, times } of swell)
    loud.gain.exponentialRampToValueAtTime(full * times, beat + at);
  return Math.max(...cuts.map((cut) => soundCut(ctx, pack, cut, beat, loud)));
}

/** The seats on the way to somewhere: whoever plays from there goes through it. */
const seats = new WeakMap<AudioNode, Map<string, AudioNode>>();
function seatIn(target: AudioNode, name: Instrument, { pan, own }: Desk): AudioNode {
  const its = seats.get(target) ?? new Map<string, AudioNode>();
  seats.set(target, its);
  const id = `${name} ${pan} ${own}`;
  let seat = its.get(id);
  if (!seat) {
    if (own === undefined) {
      const made = target.context.createStereoPanner();
      made.pan.value = pan;
      made.connect(target);
      seat = made;
    } else seat = standIn(target, pan, name === 'violin' ? ownOf(own).wood : []);
    its.set(id, seat);
  }
  return seat;
}

/** What comes from the very side reaches the far ear so many seconds after the near one. */
const ROUND_A_HEAD = 0.0016;

/**
 * The place of somebody who plays alone. By its strength alone a sound is put on one side at the cost of the other
 * ear. A pair of microphones, or of ears, hears it on the near side a moment sooner as well, and that moment tells
 * more than the strength does: so three can be far from each other, and both ears have enough to hear.
 */
function standIn(target: AudioNode, pan: number, wood: Own['wood']): AudioNode {
  const ctx = target.context;
  const into = ctx.createGain();
  into.channelCount = 1;
  into.channelCountMode = 'explicit';
  let last: AudioNode = into;
  for (const [hz, decibels, narrow] of wood) {
    const hill = ctx.createBiquadFilter();
    hill.type = 'peaking';
    hill.frequency.value = hz;
    hill.gain.value = decibels;
    hill.Q.value = narrow;
    last.connect(hill);
    last = hill;
  }
  const ears = ctx.createChannelMerger(2);
  const turned = ((pan + 1) * Math.PI) / 4;
  [Math.cos(turned), Math.sin(turned)].forEach((times, side) => {
    const ear = ctx.createGain();
    // (In the middle both ears have all of it, as from any other seat.)
    ear.gain.value = times * Math.SQRT2;
    const way = ctx.createDelay(0.01);
    way.delayTime.value = Math.max(0, side === 0 ? pan : -pan) * ROUND_A_HEAD;
    last.connect(way).connect(ear).connect(ears, 0, side);
  });
  ears.connect(target);
  return into;
}

/** Sounds a note of a piece, for `dur` seconds. Says until when it is heard, or nothing where the piano has to play it. */
export function soundInstrument(
  ctx: BaseAudioContext,
  name: Instrument,
  hz: number,
  how: Sounded & { dur: number },
): number | null {
  const sound = (its: Sounded & { dur: number; isSecond?: boolean }): number | null => {
    if (isSinger(name)) {
      const who = singerFor(name, its.desks);
      return who && singNote(ctx, who, { ...its, key: keyAt(hz), into: handInto(its.target) });
    }
    if (its.phrased && holdsOf(name)) return strike(ctx, name, hz, its);
    const letGo = begin(ctx, name, hz, its, its.dur);
    return letGo ? letGo(its.when + its.dur) : null;
  };
  if (!how.desks) return sound(how);
  const all = how.desks.map((desk) => {
    const { times, isSecond = false, own = 0 } = desk;
    // (In a breath nothing moves by itself: whoever made it has seen to that. And fingers on strings are closer together than bows.)
    const drifts = how.sung ? 0 : isHeld(name) ? 1 : PLUCKED;
    const late = (at: number) => drifts * driftOf(own, at);
    const when = how.when + late(how.when);
    const dur = how.when + how.dur + late(how.when + how.dur) - when;
    const its = { ...how, when, dur, isSecond, desks: [desk] };
    return sound({ ...its, gain: how.gain * times, target: seatIn(how.target, name, desk) });
  });
  return all.reduce((last, one) => (one === null ? last : Math.max(last ?? 0, one)), null);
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
