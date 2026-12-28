// People who sing alone (borrowed/singers). There is no recording of a note of
// theirs that could be played: each note is a stretch of a breath, and is made
// out of the singer's single waves shortly before it is due (see
// engine/score/singer). Where the stretches of two notes meet they are the same
// voice at the same moment, so nothing is heard of the seam.

import list from '../../borrowed/singers/notes.json';
import type { Singer } from '../engine/score/players';
import type { Swell } from '../engine/score/playing';
import {
  lineOf,
  personOf,
  sing,
  type Breath,
  type Held,
  type Line,
  type Recording,
  type Stretch,
} from '../engine/score/singer';

/** The files, one for each of them. */
export type SungFile = keyof typeof list;
const LIST: Readonly<Record<SungFile, Pick<Recording, 'turned'> & { tones: readonly Tone[] }>> =
  list;
interface Tone extends Omit<Held, 'samples'> {
  /** At which sample of the file it begins. */
  at: number;
}
export const isSungFile = (file: string): file is SungFile => file in LIST;
/** Every wave of a file has a whole number of samples, so that nothing may be changed about them. */
export const SUNG_RATE = 44_100;

/** The file of the first, second, third … singer with this voice. */
export const sungFileOf = (voice: Singer, which = 0): SungFile =>
  `${voice}${personOf(voice, which).file}` as SungFile;

/** Makes an ordinary note as loud to the ear as one of the choir, or of the flute. */
const LEVEL = 1.07;

/** Two stretches that meet are both heard for so many seconds, and this is how fast somebody stops who is let go. */
const SEAM = 0.01;
const LETS_GO = 0.08;
/** What is made now can be heard so many seconds later at the soonest. */
const SOON = 0.004;
/** Shorter than this nothing is worth to be begun, in seconds. */
const NOTHING = 0.02;

const lines = new WeakMap<Breath, Line>();
const recordings = new WeakMap<AudioBuffer, Recording>();
function recordingOf(file: SungFile, track: AudioBuffer): Recording {
  const made = recordings.get(track);
  if (made) return made;
  const samples = track.getChannelData(0);
  const { tones, turned } = LIST[file];
  const own = {
    turned,
    tones: tones.map(({ at, period, count, key }) => ({
      ...{ key, period, count },
      samples: samples.subarray(at, at + period * count),
    })),
  };
  recordings.set(track, own);
  return own;
}

export interface Singing {
  voice: Singer;
  /** Which it is of several with this voice. */
  which: number;
  file: SungFile;
  track: AudioBuffer;
}

/** Makes a stretch of a breath, counted in samples from the breath's beginning, with a soft edge where it says so. */
function made(
  ctx: BaseAudioContext,
  { voice, which, file, track }: Singing,
  breath: Breath,
  { from, to, comes, goes }: { from: number; to: number; comes: number; goes: number },
): AudioBuffer {
  const person = personOf(voice, which);
  let line = lines.get(breath);
  if (!line) lines.set(breath, (line = lineOf(breath, person)));
  const rate = ctx.sampleRate;
  // (Where the recordings of this very person are not there yet, the first one sings, in another head.)
  const bright = file === `${voice}${person.file}` ? person.bright : personOf(voice, 4).bright;
  const its = recordingOf(file, track);
  const samples = sing(line, its, { from, to, rate, seed: breath.seed, bright });
  const [up, down] = [comes, goes].map((s) => Math.min(samples.length, Math.round(s * rate)));
  for (let i = 0; i < up!; i += 1) samples[i]! *= i / up!;
  for (let i = 1; i <= down!; i += 1) samples[samples.length - i]! *= (i - 1) / down!;
  const buffer = ctx.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  return buffer;
}

/** What is asked of a singer for a note: as for any other instrument (see instruments.ts). */
interface Note {
  key: number;
  when: number;
  dur: number;
  gain: number;
  already?: number;
  sung?: Stretch;
  /** For a note that somebody plays by hand: how it grows, and whether the voice comes over to it from the one before. */
  swell?: Swell;
  isJoined?: boolean;
  into: AudioNode;
}

/** Sings a note of a piece. Says until when it is heard. */
export function singNote(ctx: BaseAudioContext, who: Singing, note: Note): number {
  const { when, dur, gain, already = 0, into } = note;
  const { breath, from, to }: Stretch = note.sung ?? alone(already + dur, note);
  const rate = ctx.sampleRate;
  const frame = (seconds: number) => Math.round(seconds * rate);
  const end = breath.notes.reduce((last, { at, lasts }) => Math.max(last, at + lasts), 0);
  /** The sample on the audio clock at which the breath begins: the same for all of its notes. */
  const zero = frame(when - already - from);
  const soonest = Math.ceil((ctx.currentTime + SOON) * rate) - zero;
  const first = Math.max(frame(from + already), soonest);
  const isCut = from + already + dur < to - NOTHING;
  const isLast = to > end - NOTHING;
  const last = isCut ? frame(from + already + dur) : isLast ? frame(end) : frame(to + SEAM);
  if (last - first < NOTHING * rate) return when;
  const buffer = made(ctx, who, breath, {
    ...{ from: first, to: last },
    comes: first > 0 ? SEAM : 0,
    goes: isCut ? LETS_GO : isLast ? 0 : SEAM,
  });
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const loud = ctx.createGain();
  loud.gain.value = LEVEL * gain;
  source.connect(loud).connect(into);
  source.start((zero + first) / rate);
  return (zero + last) / rate;
}

/** A voice that comes over from another note was there for so long, in seconds, and from this much before the end of it on it is heard. */
const THERE = 0.4;
const ON_ITS_WAY = 0.05;
/** One note by itself, or one that goes on from the last of them in the same breath. */
let sungAlone = 0;
let lastKey: number | null = null;
function alone(
  lasts: number,
  { key, swell, isJoined = false }: Pick<Note, 'key' | 'swell' | 'isJoined'>,
): Stretch {
  sungAlone += 1;
  const before = isJoined ? lastKey : null;
  lastKey = key;
  const its = { key, loud: 0, ...(swell ? { swell } : {}) };
  if (before === null) {
    const notes = [{ ...its, at: 0, lasts, isNew: true }];
    return { breath: { notes, seed: sungAlone }, from: 0, to: lasts };
  }
  const left = lasts - ON_ITS_WAY;
  const notes = [
    { at: 0, lasts: THERE, key: before, loud: 0, isNew: true },
    { ...its, at: THERE, lasts: left, isNew: false },
  ];
  return { breath: { notes, seed: sungAlone }, from: THERE - ON_ITS_WAY, to: THERE + left };
}

/** Nobody has breath for longer than this, in seconds. */
const BREATH = 20;
/** So much of it is made at once, and the next stretch this much before the last one is over. */
const PIECES = 1.5;
const AHEAD = 0.7;

/** Somebody holds a key: the voice begins now, and is let go at some moment. Gives back how, which says until when it is heard. */
export function singHeld(
  ctx: BaseAudioContext,
  who: Singing,
  { gain, when, into, ...note }: Pick<Note, 'key' | 'gain' | 'when' | 'into' | 'isJoined'>,
): (at: number) => number {
  const { breath, from: begins, to } = alone(BREATH, note);
  const loud = ctx.createGain();
  loud.gain.value = LEVEL * gain;
  loud.connect(into);
  const rate = ctx.sampleRate;
  const starts = Math.ceil(Math.max(when, ctx.currentTime + SOON) * rate);
  const zero = starts - Math.round(begins * rate);
  const sources: AudioBufferSourceNode[] = [];
  let isOver = false;
  const goOn = (from: number) => {
    if (isOver || from >= to) return;
    const until = Math.min(to, from + PIECES);
    const isLast = until >= to;
    const source = ctx.createBufferSource();
    source.buffer = made(ctx, who, breath, {
      from: Math.round(from * rate),
      to: Math.round((until + (isLast ? 0 : SEAM)) * rate),
      comes: from > 0 ? SEAM : 0,
      goes: isLast ? 0 : SEAM,
    });
    source.connect(loud);
    source.start((zero + Math.round(from * rate)) / rate);
    sources.push(source);
    const waits = zero / rate + until - AHEAD - ctx.currentTime;
    if (!isLast) window.setTimeout(() => goOn(until), Math.max(0, 1000 * waits));
  };
  goOn(begins);
  return (at) => {
    isOver = true;
    const goes = Math.max(at, starts / rate);
    loud.gain.setTargetAtTime(0, goes, LETS_GO / 2);
    for (const source of sources) source.stop(goes + 4 * LETS_GO);
    return goes + 4 * LETS_GO;
  };
}
