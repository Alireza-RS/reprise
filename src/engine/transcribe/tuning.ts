// How far a recording is out of tune with a piano, and how to put that right.
//
// The network knows the notes of a piano and nothing in between. But a guitar is
// tuned to itself, a record turns a little too fast, and an old orchestra had an
// A of its own. All notes are then too high or too low by the same amount. In
// the picture of the sound they lie between the rows of the keys, always at the
// same distance, and that distance can be measured and taken off again: played
// a little slower, everything sounds lower.

import { beginOf, stretchAt, stretchesOf } from './net';
import { COLUMNS, PER_OCTAVE, PictureMaker, ROWS, SAMPLES } from './picture';

/** Rows of the picture to a key, and cents to a key. */
const PER_KEY = PER_OCTAVE / 12;
const CENTS = 100;
/** The keys to look at: below them rows are blurred, above them lie mostly overtones. */
const LOWEST = 12 * PER_KEY;
const HIGHEST = Math.min(ROWS - 1, 62 * PER_KEY);
/** Only the strongest quarter of the range between faintest and loudest counts. */
const STRONG = 0.75;
/** So many stretches are looked at, spread over the recording. */
const LOOKS = 8;
/** Less than this nobody hears, and the network does not mind. */
const ENOUGH = 6;

/** Stretches with less than this part of the loudest one's power are not looked at (12 decibels less). */
const QUIET = 0.06;

/**
 * A few stretches, spread over the recording, by which its tuning can be told. Before the music begins there
 * may be hiss or hum, which has a tuning of its own: only what is about as loud as the music counts.
 */
export function looksAt(sound: Float32Array): Float32Array[] {
  const powers = Array.from({ length: stretchesOf(sound.length) }, (_, i) => {
    const from = beginOf(i);
    let sum = 0;
    // (Every eighth sample tells enough.)
    for (let at = Math.max(0, from); at < Math.min(sound.length, from + SAMPLES); at += 8)
      sum += sound[at]! ** 2;
    return sum;
  });
  const enough = QUIET * powers.reduce((most, one) => Math.max(most, one), 0);
  const loud = [...powers.keys()].filter((i) => powers[i]! >= enough);
  const looks = Math.min(LOOKS, loud.length);
  return Array.from({ length: looks }, (_, i) =>
    stretchAt(sound, loud[Math.floor(((i + 0.5) * loud.length) / looks)]!),
  );
}

/** By how many cents the notes lie above the keys of a piano, from -50 to 50. */
export function tuningOf(looks: readonly Float32Array[]): number {
  const maker = new PictureMaker();
  // Distances go round in a circle: 50 cents above one key is 50 below the next.
  let x = 0;
  let y = 0;
  for (const look of looks) {
    const picture = maker.make(look);
    for (let column = 0; column < COLUMNS; column += 4) {
      const at = (row: number) => picture[column * ROWS + row]!;
      for (let row = LOWEST; row < HIGHEST; row += 1) {
        const here = at(row);
        if (here < STRONG || here <= at(row - 1) || here < at(row + 1)) continue;
        // The top of the hill between three rows.
        const bend = at(row - 1) - 2 * here + at(row + 1);
        const top = row + (bend < 0 ? (0.5 * (at(row - 1) - at(row + 1))) / bend : 0);
        const angle = (2 * Math.PI * top) / PER_KEY;
        const weight = (here - STRONG) ** 2;
        x += weight * Math.cos(angle);
        y += weight * Math.sin(angle);
      }
    }
  }
  return x === 0 && y === 0 ? 0 : (Math.atan2(y, x) / (2 * Math.PI)) * CENTS;
}

/** How much slower a sound has to be read, so that all of it is lower by so many cents. */
export const slowerBy = (cents: number): number =>
  Math.abs(cents) < ENOUGH ? 1 : 2 ** (cents / 1200);
