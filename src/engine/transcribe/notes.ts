// From "how sure is the network, key by key and moment by moment" to a list of
// notes: this key, from here to there.
//
// First, every note there might be. A note begins where the network says so, or
// where a key suddenly sounds that did not before. It lasts until the key has
// been silent for a moment. Notes are taken from the back of the recording to
// its front, and each takes its sound away with it, so that a key struck twice
// gives two notes and not one long one. What still sounds after that, although
// nobody noticed its beginning, becomes a note as well when it is plain enough.
// This much is the procedure of Spotify's Basic Pitch (note_creation.py, Apache
// License 2.0; see borrowed/basic-pitch), written anew here.
//
// Then a second look at each of them, for about one in three is not there. Most
// of these are overtones: a string that sounds a C also sounds the C above it,
// the G above that, and so on, and the network takes some of them for notes.
// What gives them away is that a stronger note begins at the same moment just
// that far below. How much each such sign counts was fitted to made-up
// recordings whose notes are known. On other recordings of that kind the second
// look leaves nine notes out of ten right, instead of two out of three.

import { KEYS, LOWEST_KEY, secondsAt, type Activity } from './net';

/** A note as it was heard, in seconds. */
export interface HeardNote {
  midi: number;
  from: number;
  to: number;
  /** How likely it is that this note was played, from 0 to 1. */
  sure: number;
  /** How plainly it sounded while it lasted, from 0 to 1. */
  loud: number;
}

/** From here on a note is taken to be there. Below that it may still help to find a tune. */
export const THERE = 0.42;
/** What is less likely than this is not worth keeping. */
const HARDLY = 0.12;

/** A beginning counts from here on. */
const BEGINS = 0.6;
/** A key sounds from here on. */
const SOUNDS = 0.3;
/** A key silent for so many columns has ended, about a tenth of a second. */
const SILENT = 8;
/** Notes of no more columns than these are left out, about a tenth of a second. */
const SHORTEST = 8;

/** A key and the columns in which it sounds. */
interface Found {
  key: number;
  from: number;
  to: number;
  loud: number;
}

/** How much more each key sounds than one and two columns before, and how sure a beginning is that this is one. */
function beginnings({ columns, sounds, begins }: Activity): Float32Array {
  const grown = new Float32Array(sounds.length);
  let mostGrown = 0;
  let mostSure = 0;
  for (let i = 0; i < sounds.length; i += 1) {
    mostSure = Math.max(mostSure, begins[i]!);
    if (i < 2 * KEYS) continue;
    const by = sounds[i]! - Math.max(sounds[i - KEYS]!, sounds[i - 2 * KEYS]!);
    if (by > 0) grown[i] = by;
    mostGrown = Math.max(mostGrown, by);
  }
  const scale = mostGrown > 0 ? mostSure / mostGrown : 0;
  for (let i = 0; i < columns * KEYS; i += 1) grown[i] = Math.max(begins[i]!, grown[i]! * scale);
  return grown;
}

/** Every note there might be. */
function found(activity: Activity): Found[] {
  const { columns, sounds } = activity;
  const begins = beginnings(activity);
  /** What no note has taken yet. */
  const left = Float32Array.from(sounds);
  const out: Found[] = [];
  const at = (column: number, key: number) => column * KEYS + key;

  const take = (key: number, from: number, to: number) => {
    let sum = 0;
    for (let c = from; c < to; c += 1) sum += sounds[at(c, key)]!;
    out.push({ key, from, to, loud: sum / (to - from) });
  };
  /** A key and its two neighbours are spent: a loud note is heard a little on the keys beside it too. */
  const spend = (column: number, key: number) => {
    for (let k = Math.max(0, key - 1); k <= Math.min(KEYS - 1, key + 1); k += 1)
      left[at(column, k)] = 0;
  };

  for (let column = columns - 2; column > 0; column -= 1) {
    for (let key = KEYS - 1; key >= 0; key -= 1) {
      const sure = begins[at(column, key)]!;
      if (sure <= BEGINS) continue;
      if (sure <= begins[at(column - 1, key)]! || sure <= begins[at(column + 1, key)]!) continue;
      let to = column + 1;
      let silent = 0;
      while (to < columns - 1 && silent < SILENT) {
        silent = left[at(to, key)]! < SOUNDS ? silent + 1 : 0;
        to += 1;
      }
      to -= silent;
      if (to - column <= SHORTEST) continue;
      for (let c = column; c < to; c += 1) spend(c, key);
      take(key, column, to);
    }
  }

  // The plainest of what is left first, and from there forwards and backwards.
  const rest: number[] = [];
  for (let i = 0; i < left.length; i += 1) if (left[i]! > SOUNDS) rest.push(i);
  rest.sort((a, b) => left[b]! - left[a]!);
  for (const i of rest) {
    if (left[i]! <= SOUNDS) continue;
    const middle = Math.floor(i / KEYS);
    const key = i % KEYS;
    const reach = (step: 1 | -1) => {
      let column = middle + step;
      let silent = 0;
      while (column > 0 && column < columns - 1 && silent < SILENT) {
        silent = left[at(column, key)]! < SOUNDS ? silent + 1 : 0;
        spend(column, key);
        column += step;
      }
      return column - step * (1 + silent);
    };
    const to = reach(1);
    const from = reach(-1);
    left[i] = 0;
    if (to - from > SHORTEST) take(key, from, to);
  }
  return out;
}

/** How many keys the strongest overtones lie above a note: an octave, an octave and a fifth, two octaves, and on. */
const OVERTONES = [12, 19, 24, 28, 31, 34, 36];
/** So many columns apart, and two notes still begin together: a twentieth of a second. */
const TOGETHER = 4;

/** The notes of each key, in the order in which they begin. No two of one key sound at once. */
class ByKey {
  private readonly keys: Found[][] = Array.from({ length: KEYS }, () => []);

  constructor(all: readonly Found[]) {
    for (const note of all) this.keys[note.key]!.push(note);
    for (const its of this.keys) its.sort((a, b) => a.from - b.from);
  }

  /** The last note of a key that begins before a column. */
  before(key: number, column: number): Found | undefined {
    const its = this.keys[key];
    if (!its) return undefined;
    let [low, high] = [0, its.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (its[middle]!.from < column) low = middle + 1;
      else high = middle;
    }
    return its[low - 1];
  }
}

/** The signs by which a note is judged, most of them from 0 to 1. */
function signsOf(note: Found, all: ByKey, { columns, sounds, begins }: Activity) {
  const { key, from, to, loud } = note;
  const read = (what: Float32Array, column: number) =>
    what[Math.max(0, Math.min(columns - 1, column)) * KEYS + key]!;
  const most = (what: Float32Array, ...columnsFrom: number[]) =>
    Math.max(...columnsFrom.map((c) => read(what, from + c)));
  const before = most(sounds, -4, -3);
  const last = (distance: number) => all.before(key + distance, from + TOGETHER);
  const isWithIt = (other: Found) => Math.abs(other.from - from) < TOGETHER;
  const below = OVERTONES.map((up) => last(-up)).filter(
    (o): o is Found => o !== undefined && o.to > from + TOGETHER,
  );
  const parent = Math.max(0, ...below.map((o) => o.loud));
  const isTogether = below.some(isWithIt);
  const hasChild = OVERTONES.some((up) => {
    const above = last(up);
    return above !== undefined && isWithIt(above);
  });
  return [
    loud,
    // How sure the network is that it is struck here.
    most(begins, -2, -1, 0, 1, 2),
    Math.min(1, secondsAt(to - from)),
    // What sounded already before, and how much more it is now.
    before,
    most(sounds, 2, 4, 6) - before,
    // It may be an overtone of a note below, all the more when both begin together.
    parent,
    isTogether ? parent : 0,
    // It has overtones of its own that were taken for notes.
    hasChild ? 1 : 0,
    // Very high and very low notes are rare, and often mistakes.
    Math.max(0, key + LOWEST_KEY - 72) / 24,
    Math.max(0, 48 - key - LOWEST_KEY) / 24,
  ];
}

/** How much each sign speaks for a note. Fitted, see above. */
const WEIGHTS = [3.31, 6.89, 1.94, -2.2, 4.62, -1.11, -1.14, -0.61, -1.88, -0.98];
const BASE = -6.03;

/**
 * A key that goes on sounding while others are struck is often taken for a key
 * struck again. Where the second look finds no strike, what was one note
 * becomes one note again. The strike that it doubts stays in the list all the
 * same, as a note that is hardly there: it may be one of the tune after all.
 */
function whole(notes: readonly HeardNote[]): HeardNote[] {
  const out: HeardNote[] = [];
  const last = new Map<number, HeardNote>();
  for (const note of notes) {
    const before = last.get(note.midi);
    if (before && note.sure <= THERE && note.from - before.to < secondsAt(TOGETHER)) {
      before.to = Math.max(before.to, note.to);
    }
    const own = { ...note };
    out.push(own);
    if (note.sure > THERE) last.set(note.midi, own);
  }
  return out;
}

/** The notes of a recording, in the order in which they begin. */
export function notesIn(activity: Activity): HeardNote[] {
  const all = found(activity);
  const byKey = new ByKey(all);
  const judged = all
    .map((note): HeardNote => {
      const speaks = signsOf(note, byKey, activity).reduce(
        (sum, sign, i) => sum + sign * WEIGHTS[i]!,
        BASE,
      );
      return {
        midi: note.key + LOWEST_KEY,
        from: secondsAt(note.from),
        to: secondsAt(note.to),
        sure: 1 / (1 + Math.exp(-speaks)),
        loud: note.loud,
      };
    })
    .sort((a, b) => a.from - b.from || a.midi - b.midi);
  return whole(judged).filter((note) => note.sure > HARDLY);
}
