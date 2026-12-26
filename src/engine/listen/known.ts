// Whether a key that ought to be struck has been struck, by ear alone.
//
// The ear's picture (see transcribe/net.ts) says for every key and every
// hundredth of a second how sure it is that the key begins there, and how sure
// that it sounds. Somebody who writes down a recording knows nothing but this
// picture, and can call a note only what stands out clearly. Here it is
// different: the app knows what is on the page. The question is no longer
// "which of 88 keys is this?" but "is it this one?", and that is so much easier
// that several notes at once can be followed through a microphone.
//
// The answer is a number of points. A key gets them for beginning and for
// sounding on. It loses some where its neighbour sounds too, and where a key an
// octave, a twelfth or two octaves lower does: the overtones of a low string
// are the same tones as those higher keys. What each of these is worth was
// fitted on 30 made-up recordings of a piano, each as it is and in two rooms
// with noise, where it was known what had been played.
//
// How many points are enough is a choice between two mistakes. With few, a hand
// that forgot its key goes unnoticed. With many, somebody who played it is asked
// to play it again. The numbers below let 1 of 100 more be asked again than a
// rule that believes nearly everything, and that more than halves the first
// mistake.

import { KEYS, type Activity } from '../transcribe/net';

/** A beginning is the highest place for so many columns before it and after it, and no lower than this. */
const BEFORE = 4;
const AFTER = 9;
const LEAST = 0.1;
/** What is heard of the key once it has begun, and what was heard of it before, in columns from there on. */
const SOUNDS = { from: 3, to: 19 };
const EARLIER = { from: -10, to: -3 };
/** With less than so many columns of what follows nothing can be said yet. */
export const NEEDED = 11;

/** What counts, and how much. */
const POINTS = {
  begins: 5.9,
  sounds: 2.9,
  earlier: -1.34,
  beside: -0.39,
  below: -0.94,
  strength: -4.93,
};
const START = 0.2;
/** How strongly a key usually sounds in the picture, until some have been heard. */
export const USUAL = 0.5;

/** With so many points a key that ought to come is believed. */
export const ENOUGH = -2.5;
/** So many fewer, when it seems to have come a second time. */
export const LESS_AGAIN = 1;
/** More are needed where it may be no more than the shadow of another key, and that would matter. */
export const ENOUGH_SHADOW = -0.5;
/** What nobody asked for has to be this clear. */
export const CLEAR = 2.5;

/** The strongest overtones of a key are those an octave, a twelfth and two octaves above it. */
const LOWER = [12, 19, 24];
/**
 * A key that was struck throws shadows into the picture: there, and an octave below it as well, all
 * of whose overtones it has. A shadow begins at the same moment and less surely than the key itself.
 * That is so with 98 of 100 shadows, and with 3 of 10 keys that were struck together with such a one.
 */
export const SHADOWS: readonly number[] = [...LOWER.map((down) => -down), 12];
/** Two keys begin together when they do so within so many columns of each other. */
const TOGETHER = 4;
/** A key that was struck sounds at least this share as strongly as the one beside it. */
const BESIDE = 0.8;

const least = (value: number) => Math.log(Math.max(value, 0.02));

/** How strongly a key sounds on average, in columns counted from one of them. */
function average(
  { columns, sounds }: Activity,
  key: number,
  column: number,
  { from, to }: { from: number; to: number },
): number {
  if (key < 0 || key >= KEYS) return 0;
  const first = Math.max(0, column + from);
  const last = Math.min(columns - 1, column + to);
  let sum = 0;
  for (let at = first; at <= last; at += 1) sum += sounds[at * KEYS + key]!;
  return last < first ? 0 : sum / (last - first + 1);
}

/** How strongly a key sounds once it has begun at a column. */
export const strengthAt = (picture: Activity, key: number, column: number): number =>
  average(picture, key, column, SOUNDS);

/** Whether a key seems to begin at a column. */
export function beginsAt({ columns, begins }: Activity, key: number, column: number): boolean {
  const here = begins[column * KEYS + key]!;
  if (here < LEAST) return false;
  for (let away = 1; away <= BEFORE; away += 1)
    if (column >= away && begins[(column - away) * KEYS + key]! > here) return false;
  for (let away = 1; away <= AFTER; away += 1)
    if (column + away < columns && begins[(column + away) * KEYS + key]! >= here) return false;
  return true;
}

/** The points of a key, counted from 0 at the lowest one of a piano, that seems to begin at a column. */
export function pointsAt(picture: Activity, key: number, column: number, strength = USUAL): number {
  const at = (other: number) => strengthAt(picture, other, column);
  return (
    START +
    POINTS.begins * least(picture.begins[column * KEYS + key]!) +
    POINTS.sounds * least(at(key)) +
    POINTS.earlier * least(average(picture, key, column, EARLIER)) +
    POINTS.beside * least(Math.max(at(key - 1), at(key + 1))) +
    POINTS.below * least(Math.max(...LOWER.map((down) => at(key - down)))) +
    POINTS.strength * least(strength)
  );
}

/** How surely a key begins at about the same time as another one. */
function beginsNear({ columns, begins }: Activity, key: number, column: number): number {
  let most = 0;
  if (key < 0 || key >= KEYS) return most;
  const last = Math.min(columns - 1, column + TOGETHER);
  for (let at = Math.max(0, column - TOGETHER); at <= last; at += 1)
    most = Math.max(most, begins[at * KEYS + key]!);
  return most;
}

/** What is known besides the picture. */
export interface Known {
  /** How strongly the keys usually sound here. */
  strength?: number;
  /** Which keys ought to come together with it. */
  asked?: readonly number[];
  /** It has seemed to come once before. */
  isAgain?: boolean;
  /** Nothing else speaks for its hand, and it must not be mistaken for the shadow of the other one. */
  isStrict?: boolean;
}

/** Whether a key that ought to come has been struck, where it seems to begin. */
export function isStruck(
  picture: Activity,
  key: number,
  column: number,
  { strength = USUAL, asked = [], isAgain = false, isStrict = false }: Known = {},
): boolean {
  // A string makes the picture of the keys beside it tremble a little, too.
  const begins = picture.begins[column * KEYS + key]!;
  const sounds = strengthAt(picture, key, column);
  const isBeside = [key - 1, key + 1].some(
    (other) =>
      !asked.includes(other) &&
      beginsNear(picture, other, column) >= begins &&
      BESIDE * strengthAt(picture, other, column) > sounds,
  );
  if (isBeside) return false;
  const isShadow =
    isStrict && SHADOWS.some((away) => beginsNear(picture, key + away, column) > begins);
  const enough = isShadow ? ENOUGH_SHADOW : ENOUGH - (isAgain ? LESS_AGAIN : 0);
  return pointsAt(picture, key, column, strength) >= enough;
}
