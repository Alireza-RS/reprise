// Which notes sound, and when each begins, read from a picture of the sound.
//
// The picture shows more than notes. A string that sounds one note also sounds
// a whole ladder of overtones above it, so one note is many bright lines, and
// two notes share some of them. Telling the notes from their overtones by a
// fixed rule works badly. Here it is done by a small network that Spotify's
// audio group trained on some hours of recordings whose notes are known
// (Bittner and others, "A Lightweight Instrument-Agnostic Model for
// Polyphonic Note Transcription and Multipitch Estimation", 2022). Its name is
// Basic Pitch, and its 16,702 numbers are in borrowed/basic-pitch, with its
// licence.
//
// What such a network does is simple arithmetic. At every point of the picture
// it looks at a small patch around it, multiplies each value in the patch by a
// weight, and adds up. The weights decide what the patch is compared with: an
// edge, a line, a line with overtones above it. A few such steps follow each
// other, and the last one gives a number between 0 and 1: how sure it is that
// this note sounds here. One trick makes it small: before the first step, eight
// copies of the picture are laid on top of each other, each moved down by one
// overtone, so that a note and its overtones lie at the same place and even a
// small patch sees them all.
//
// This file does that arithmetic by itself. The originals run on TensorFlow,
// which is some hundred times bigger than the network.

import { COLUMNS, HOP, PER_OCTAVE, PictureMaker, RATE, ROWS, SAMPLES } from './picture';
import { AT_ONCE, fastSums, plainSums, type Sums } from './sums';

/** The keys of a piano, from the lowest: the notes that are told apart. */
export const KEYS = 88;
export const LOWEST_KEY = 21;
/** Rows of the picture that the network looks at: three to a key. */
const LINES = 3 * KEYS;
/** Which overtones are laid on top of each other, as parts of the note's own frequency. */
const LADDER = [0.5, 1, 2, 3, 4, 5, 6, 7];
const SHIFTS = LADDER.map((h) => Math.round(PER_OCTAVE * Math.log2(h)));

/** Columns at each edge of a stretch that know too little of what comes before or after, and are thrown away. */
const EDGE = 15;
/** Columns that each stretch adds, and the samples from one stretch to the next. */
export const KEPT = COLUMNS - 2 * EDGE;
const STEP = KEPT * HOP;
/** Where a stretch begins, as a sample of the whole. The first one begins before there is any sound. */
export const beginOf = (index: number) => index * STEP - EDGE * HOP;

/** How sure the network is of each key at each moment, `KEYS` numbers to a column. */
export interface Activity {
  columns: number;
  /** Whether the key sounds. */
  sounds: Float32Array;
  /** Whether it is struck just now. */
  begins: Float32Array;
}

/** The time of a column, in seconds. */
export const secondsAt = (column: number) => (column * HOP) / RATE;
/** The column nearest to a time. */
export const columnAt = (seconds: number) => Math.round((seconds * RATE) / HOP);

/** One step of the network: a patch of weights for each pair of a layer in and a layer out. */
interface Patch {
  high: number;
  wide: number;
  from: number;
  to: number;
  /** For each layer out, its weights by layer in, column of the patch, and row of the patch. */
  weights: Float32Array[];
  start: number[];
}

interface Numbers {
  scale: number;
  offset: number;
  lines: Patch;
  strength: Patch;
  toKeys: Patch;
  sounds: Patch;
  strikes: Patch;
  begins: Patch;
}

/** Sorts the trained numbers into their steps. They come in the order in which TensorFlow keeps them. */
function sorted(raw: Float32Array, sums: Sums): Numbers {
  let at = 0;
  const next = () => raw[at++]!;
  const patch = (high: number, wide: number, from: number, to: number): Patch => {
    const weights = Array.from({ length: to }, () => sums.room(from * high * wide));
    for (let h = 0; h < high; h += 1)
      for (let w = 0; w < wide; w += 1)
        for (let i = 0; i < from; i += 1)
          for (let o = 0; o < to; o += 1) weights[o]![(i * high + h) * wide + w] = next();
    return { high, wide, from, to, weights, start: Array.from({ length: to }, next) };
  };
  const numbers = {
    scale: next(),
    offset: next(),
    lines: patch(3, 39, 8, 8),
    strength: patch(5, 5, 8, 1),
    toKeys: patch(7, 7, 1, 32),
    sounds: patch(7, 3, 32, 1),
    strikes: patch(5, 5, 8, 32),
    begins: patch(3, 3, 33, 1),
  };
  if (at !== raw.length) throw new Error(`The network has ${at} numbers, not ${raw.length}`);
  return numbers;
}

/**
 * Layers of one picture, each with a rim of nothing around it that patches may reach into. Where patches are
 * laid on every third row only, the rows of a column are kept in three heaps: every first of three, every
 * second, every third. Then what neighbouring patches need lies side by side.
 */
class Layers {
  readonly values: Float32Array;
  private readonly heap: number;
  private readonly columnLength: number;
  private readonly layerLength: number;

  constructor(
    sums: Sums,
    count: number,
    readonly rows: number,
    private readonly rimAcross: number,
    private readonly rimAlong: number,
    readonly heaps: 1 | 3 = 1,
  ) {
    this.heap = Math.ceil((rows + 2 * rimAlong) / heaps);
    this.columnLength = this.heap * heaps;
    this.layerLength = (COLUMNS + 2 * rimAcross) * this.columnLength;
    // (The last sums reach a little further than they have to.)
    this.values = sums.room(count * this.layerLength + AT_ONCE);
  }

  /** Where a column of a layer begins. */
  column(layer: number, column: number): number {
    return layer * this.layerLength + (column + this.rimAcross) * this.columnLength;
  }
  /** Where in its column a row lies. */
  row(row: number): number {
    const at = row + this.rimAlong;
    return this.heaps === 1 ? at : (at % 3) * this.heap + Math.floor(at / 3);
  }
}

/** One step, ready to be done as often as there are stretches: from some layers to others. */
class Step {
  private readonly places: Int32Array;
  private readonly found: Float32Array;

  constructor(
    private readonly sums: Sums,
    private readonly patch: Patch,
    private readonly given: Layers,
    private readonly out: Layers,
    /**
     * What becomes of a sum. Either nothing below nothing: what does not fit the patch at all counts as not
     * there. Or a share between 0 and 1, however large it is.
     */
    private readonly ends: 'not below 0' | 'as a share',
    private readonly firstOut = 0,
  ) {
    const { high, wide, from } = patch;
    // The patches lie evenly over the rows that there are.
    const along = Math.floor(((out.rows - 1) * given.heaps + wide - given.rows) / 2);
    const across = (high - 1) / 2;
    this.places = sums.places(from * high * wide);
    for (let i = 0; i < from; i += 1)
      for (let h = 0; h < high; h += 1)
        for (let w = 0; w < wide; w += 1)
          this.places[(i * high + h) * wide + w] =
            4 * (given.column(i, h - across) - given.column(0, 0) + given.row(w - along));
    this.found = sums.room(out.rows + AT_ONCE);
  }

  do(): void {
    const { sums, places, found, given, out, firstOut } = this;
    const { to, weights, start } = this.patch;
    const isShare = this.ends === 'as a share';
    for (let column = 0; column < COLUMNS; column += 1) {
      const from = given.column(0, column);
      for (let o = 0; o < to; o += 1) {
        sums.add(found, out.rows, given.values, from, places, weights[o]!, start[o]!);
        const at = out.column(firstOut + o, column);
        for (let r = 0; r < out.rows; r += 1) {
          const sum = found[r]!;
          out.values[at + out.row(r)] = isShare ? 1 / (1 + Math.exp(-sum)) : sum > 0 ? sum : 0;
        }
      }
    }
  }
}

/** So many parts of a stretch are compared to tell whether it is loud and soft by turns. */
const PARTS = 20;
/** The loudest part has at most this many times the power of the softest: four decibels. */
const STEADY = 2.5;
/** Less than this the brightest rows of a column stand out from its middle one. */
const FLAT = 0.25;

/**
 * Whether there is only hiss: as loud at every moment, and no pitch that stands out. Each picture uses the
 * whole range from dark to bright, however soft the sound is. So the hiss of a microphone before anybody
 * plays is as bright as music, and the network, which was never shown any, takes it for a low G.
 */
function isHiss(sound: Float32Array, picture: Float32Array): boolean {
  const length = Math.floor(sound.length / PARTS);
  const powers = Array.from({ length: PARTS }, (_, part) => {
    let sum = 0;
    for (let i = part * length; i < (part + 1) * length; i += 1) sum += sound[i]! ** 2;
    return sum;
  })
    // (Before the recording begins and after its end there is nothing at all.)
    .filter((power) => power > 0)
    .sort((a, b) => a - b);
  // The part in which it begins or ends may be only half full.
  if (powers.length < PARTS / 2 || powers.at(-1)! > STEADY * powers[1]!) return false;
  let standOut = 0;
  for (let part = 0; part < PARTS; part += 1) {
    const from = EDGE + Math.floor((part * KEPT) / PARTS);
    const column = picture.slice(from * ROWS, (from + 1) * ROWS).sort();
    standOut += (column.at(-3)! - column[ROWS >> 1]!) / PARTS;
  }
  return standOut < FLAT;
}

/** What has less than this part of the loudest moment's power is not music any more: 50 decibels less. */
const FAINT = 1e-5;
/** So many samples make a moment here, about a tenth of a second. */
const MOMENT = 2048;

/** The power of the moment that begins with this sample. (Every fourth sample tells enough.) */
function powerAt(sound: Float32Array, from: number): number {
  const to = Math.min(sound.length, from + MOMENT);
  let sum = 0;
  for (let at = from; at < to; at += 4) sum += sound[at]! ** 2;
  return sum;
}

/** The power of the loudest moment of a sound. */
export function loudestIn(sound: Float32Array): number {
  let most = 0;
  for (let from = 0; from < sound.length; from += MOMENT / 2)
    most = Math.max(most, powerAt(sound, from));
  return most;
}

/**
 * Forgets what the network says about moments that are far too faint for music. When the last note of a
 * recording has died away only its hiss is left. The network is shown every stretch as bright as it can be,
 * and may well find a pattern in that.
 */
function forgetFaint(sound: Float32Array, loudest: number, answers: readonly Float32Array[]): void {
  const enough = FAINT * Math.max(loudest, loudestIn(sound));
  for (let column = 0; column < COLUMNS; column += 1)
    if (powerAt(sound, column * HOP) <= enough)
      for (const answer of answers) answer.fill(0, column * KEYS, (column + 1) * KEYS);
}

/** Bytes that everything below needs together. */
const ROOM = 9_500_000;

export class Net {
  private readonly picture = new PictureMaker();
  private readonly numbers: Numbers;
  /** The copies of the picture on top of each other, once for the steps to every row and once for every third. */
  private readonly ladders: Layers[];
  private readonly keys: { sounds: Layers; strikes: Layers; begins: Layers };
  private readonly steps: { first: Step[]; last: Step[] };

  constructor(raw: Float32Array, sums: Sums = fastSums(ROOM) ?? plainSums()) {
    const numbers = sorted(raw, sums);
    const every = new Layers(sums, LADDER.length, LINES, 2, 19);
    const third = new Layers(sums, LADDER.length, LINES, 2, 2, 3);
    const lines = new Layers(sums, 8, LINES, 2, 2);
    const strength = new Layers(sums, 1, LINES, 3, 3, 3);
    const keys = new Layers(sums, 32, KEYS, 3, 1);
    const sounds = new Layers(sums, 1, KEYS, 0, 0);
    // The first of these layers is the answer whether a key sounds; the others find strikes.
    const strikes = new Layers(sums, 33, KEYS, 1, 1);
    const begins = new Layers(sums, 1, KEYS, 0, 0);
    this.numbers = numbers;
    this.ladders = [every, third];
    this.keys = { sounds, strikes, begins };
    this.steps = {
      first: [
        new Step(sums, numbers.lines, every, lines, 'not below 0'),
        new Step(sums, numbers.strength, lines, strength, 'as a share'),
        new Step(sums, numbers.toKeys, strength, keys, 'not below 0'),
        new Step(sums, numbers.sounds, keys, sounds, 'as a share'),
      ],
      last: [
        new Step(sums, numbers.strikes, third, strikes, 'not below 0', 1),
        new Step(sums, numbers.begins, strikes, begins, 'as a share'),
      ],
    };
  }

  /**
   * Reads one stretch of `SAMPLES` samples. The answers hold until the next one is read. `loudest` is the
   * power of the loudest moment of the whole recording, as far as it is known (see `loudestIn`).
   */
  read(sound: Float32Array, loudest = 0): { sounds: Float32Array; begins: Float32Array } {
    const { scale, offset } = this.numbers;
    const { sounds, strikes, begins } = this.keys;
    const picture = this.picture.make(sound);
    if (isHiss(sound, picture)) {
      sounds.values.fill(0);
      begins.values.fill(0);
      return { sounds: sounds.values, begins: begins.values };
    }
    for (const ladder of this.ladders)
      SHIFTS.forEach((shift, layer) => {
        for (let column = 0; column < COLUMNS; column += 1) {
          const at = ladder.column(layer, column);
          for (let line = 0; line < LINES; line += 1) {
            const row = line + shift;
            ladder.values[at + ladder.row(line)] =
              row >= 0 && row < ROWS ? picture[column * ROWS + row]! * scale + offset : 0;
          }
        }
      });
    for (const step of this.steps.first) step.do();
    for (let column = 0; column < COLUMNS; column += 1) {
      const from = sounds.column(0, column);
      strikes.values.set(
        sounds.values.subarray(from, from + KEYS),
        strikes.column(0, column) + strikes.row(0),
      );
    }
    for (const step of this.steps.last) step.do();
    forgetFaint(sound, loudest, [sounds.values, begins.values]);
    return { sounds: sounds.values, begins: begins.values };
  }
}

/** Into how many stretches a sound of so many samples is cut. `slower` as below. */
export const stretchesOf = (samples: number, slower = 1) =>
  Math.max(1, Math.ceil((samples * slower) / STEP));

/**
 * The samples of one stretch. The stretches overlap, for the edges of each are thrown away. The sound may be
 * read a little slower or faster than it is (1.01 is one part in a hundred slower), which makes everything in
 * it lower or higher.
 */
export function stretchAt(sound: Float32Array, index: number, slower = 1): Float32Array {
  const from = beginOf(index);
  const out = new Float32Array(SAMPLES);
  if (slower === 1) {
    out.set(sound.subarray(Math.max(0, from), Math.max(0, from + SAMPLES)), Math.max(0, -from));
    return out;
  }
  const read = (i: number) => sound[i] ?? 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const at = (from + i) / slower;
    const k = Math.floor(at);
    const t = at - k;
    // A smooth curve through the four samples around the place (Catmull and Rom).
    const [a, b, c, d] = [read(k - 1), read(k), read(k + 1), read(k + 2)];
    out[i] = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }
  return out;
}

/** Some columns out of the answers for a stretch. Without saying which: those that are not on its edges. */
export const columnsOf = (
  { sounds, begins }: Pick<Activity, 'sounds' | 'begins'>,
  from = EDGE,
  to = EDGE + KEPT,
) => ({
  sounds: sounds.slice(from * KEYS, to * KEYS),
  begins: begins.slice(from * KEYS, to * KEYS),
});

/** Puts the answers of all stretches one behind the other. */
export class Gathered implements Activity {
  readonly columns: number;
  readonly sounds: Float32Array;
  readonly begins: Float32Array;

  constructor(samples: number, slower = 1) {
    this.columns = Math.ceil((samples * slower) / HOP);
    this.sounds = new Float32Array(this.columns * KEYS);
    this.begins = new Float32Array(this.columns * KEYS);
  }

  /** Puts in what was kept of one stretch. */
  put(index: number, { sounds, begins }: Pick<Activity, 'sounds' | 'begins'>): void {
    const from = index * KEPT * KEYS;
    const count = Math.min(sounds.length, this.sounds.length - from);
    this.sounds.set(sounds.subarray(0, count), from);
    this.begins.set(begins.subarray(0, count), from);
  }
}
