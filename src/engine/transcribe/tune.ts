// Which of the notes are the tune.
//
// People hear at once what the tune of a piece is, and say about it: it lies on
// top, it goes in small steps, and it is a little louder than the rest. Each of
// these is a gain or a price here. A tune is a row of notes, one after the
// other, and the row with the most to gain is taken for it.
//
// There are more rows than anybody could try. But the best row that ends with
// this note is the best row that ends with some note before it, plus this one.
// Working forwards like that finds the best of them all (dynamic programming,
// as in beats.ts).
//
// Then two more looks. The first row tells in which range the tune lies, and a
// second search makes notes far away from there dearer. And the end is looked at
// by itself. In the middle of a piece a row that has gone down to the chords has
// to come up again, and pays for it. At the end nothing calls it back, so it
// would leave the last long note for the chords that are struck beneath it.
//
// The prices were fitted to made-up recordings of half of 60 old songs. What long
// notes gain, the second look and the look at the end came later and were chosen
// on all of them; they help in both halves. Nearly nine notes of ten are right
// where one instrument plays the tune, by itself or with quiet chords, and seven
// of ten with a whole band. The last note was the right one in 65 of 71 endings
// that were made for this alone, and in 35 before the end had its own look.

import { KEYS, LOWEST_KEY, columnAt, type Activity } from './net';
import { hasChords } from './harmony';
import { THERE, type HeardNote } from './notes';

/** What a leap of an octave costs, a smaller one a part of it, and what is added for all beyond a fifth. */
const LEAP = 1.1;
const FAR = 2.9;
const FIFTH = 7;
/** What a note gains by having all others below it, and loses by having them above. */
const ON_TOP = 3.6;
/** A note that begins later than this one counts for so much of one that sounds with it from the beginning. */
const LATER = 0.3;
/** What a note gains by being louder than the usual, for each part of it. */
const LOUD = 5;
const USUAL = 0.6;
/** What a note gains for each second that it is held with nothing above it, up to so many seconds. */
const LONG = 1.5;
const LONG_ENOUGH = 1.5;
/** Of that much higher sound a note can still be said to have nothing above it. */
const NOTHING = 0.2;
/** What it costs to leave a note that still sounds for a lower one. That one belongs to what goes along. */
const BENEATH = 1;
/** Of a note that is held so much is left at least when the next one begins. */
const HELD = 0.66;
/** Notes that begin so close together begin at once, and only one of them can be the tune. */
const AT_ONCE = 0.05;
/** After so many seconds of silence a tune begins anew. */
const PAUSE = 6;
/** So sure of a note, and it counts as one of the others that sound. */
const SURE = 0.4;
/** The range of a tune: without this part of its notes at the bottom, and as many at the top. */
const RANGE = 0.25;
/** What it costs at the second look to lie an octave outside of it. */
const OUTSIDE = 2;
/** So many notes are needed to speak of a range. */
const ENOUGH = 8;
/** The end of a piece, in seconds before its last note begins. */
const END = 8;
/** So long the last note is held at least, if it is one that others are struck beneath, and so long over them. */
const LASTS = 0.5;
const OVER = 0.2;

const within = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Whether a note is still held when another begins, from 0 to 1. A string that
 * was let go fades, and a room goes on sounding for a while. Neither is a note
 * that is held.
 */
function holds(note: HeardNote, at: number, { columns, sounds }: Activity): number {
  const read = (time: number) =>
    sounds[Math.max(0, Math.min(columns - 1, columnAt(time))) * KEYS + note.midi - LOWEST_KEY]!;
  const before = Math.max(read(at - 0.1), read(at - 0.06), read(at - 0.03));
  const after = (read(at + 0.08) + read(at + 0.12) + read(at + 0.16)) / 3;
  return before > 0 ? within((after / before - HELD) / (1 - HELD)) : 0;
}

/** What each note is worth by itself. They come in the order in which they begin. */
function worthOf(sorted: readonly HeardNote[], activity: Activity): number[] {
  const longest = Math.max(...sorted.map((n) => n.to - n.from));
  return sorted.map((note, i) => {
    let above = 0;
    let below = 0;
    const meet = (other: HeardNote) => {
      if (other.sure < SURE || other.to <= note.from) return;
      const share =
        other.from < note.from - AT_ONCE
          ? holds(other, note.from, activity)
          : other.from > note.from + AT_ONCE
            ? LATER
            : 1;
      if (other.midi < note.midi) below += share;
      else above += share;
    };
    for (let k = i - 1; k >= 0 && sorted[k]!.from > note.from - longest; k -= 1) meet(sorted[k]!);
    for (let k = i + 1; k < sorted.length && sorted[k]!.from < note.to; k += 1) meet(sorted[k]!);
    return (
      ON_TOP * ((below + 1) / (above + below + 1) - 0.5) +
      LOUD * (note.loud - USUAL) +
      (above < NOTHING ? LONG * Math.min(LONG_ENOUGH, note.to - note.from) : 0)
    );
  });
}

/** The row of notes with the most to gain. */
function bestRow(
  sorted: readonly HeardNote[],
  worth: readonly number[],
  activity: Activity,
): HeardNote[] {
  const best = Float64Array.from(worth);
  const came = new Int32Array(sorted.length).fill(-1);
  sorted.forEach((note, i) => {
    for (let k = i - 1; k >= 0; k -= 1) {
      const last = sorted[k]!;
      const gap = note.from - last.from;
      if (gap > PAUSE) break;
      if (gap < AT_ONCE) continue;
      const over = last.to - note.from;
      const leap = Math.abs(note.midi - last.midi);
      const price =
        (LEAP * leap + FAR * Math.max(0, leap - FIFTH)) / 12 +
        (over > 0.1 && note.midi < last.midi
          ? BENEATH * holds(last, note.from, activity) * Math.min(1, over / 0.3)
          : 0);
      const sum = best[k]! - price + worth[i]!;
      if (sum > best[i]!) {
        best[i] = sum;
        came[i] = k;
      }
    }
  });
  const row: HeardNote[] = [];
  let last = 0;
  for (let i = 1; i < best.length; i += 1) if (best[i]! > best[last]!) last = i;
  for (let i = last; i >= 0; i = came[i]!) row.unshift(sorted[i]!);
  return row;
}

/**
 * The row with its end put right. A long note at the end with nothing above it,
 * and beneath it a chord that is struck again and again: then the long note is
 * the last one of the tune, and the row has no business with the chord. That is
 * so when the row has nothing after the long note but notes that were struck
 * beneath it.
 */
function withItsEnd(row: HeardNote[], sorted: readonly HeardNote[]): HeardNote[] {
  const end = row.at(-1)!.from - END;
  const late = sorted.filter((note) => note.to >= end);
  for (const held of late) {
    if (held.to - held.from < LASTS || (held.sure < SURE && !row.includes(held))) continue;
    const at = row.findIndex((n) => n !== held && n.from >= held.from - AT_ONCE);
    if (at < 0) continue;
    const beneath = new Set(
      late
        .filter((n) => n.midi < held.midi)
        .filter((n) => n.from >= held.from - AT_ONCE && n.from < held.to - OVER)
        .map((n) => n.midi),
    );
    const covered = late.some(
      (n) => n.midi > held.midi && n.sure >= SURE && n.from < held.to && n.to > held.from + AT_ONCE,
    );
    // The row went down while the long note still sounded, or after it to the whole chord again. (A single
    // note after it may well be the tune, going on.)
    const after = row.slice(at);
    const isAlone = (n: HeardNote) =>
      !late.some(
        (o) => beneath.has(o.midi) && o.midi !== n.midi && Math.abs(o.from - n.from) < AT_ONCE,
      );
    const wentDown = after[0]!.from < held.to - OVER || !after.some(isAlone);
    if (covered || !wentDown || !after.every((n) => beneath.has(n.midi))) continue;
    return [...row.slice(0, at).filter((n) => n.from <= held.from - AT_ONCE), held];
  }
  return row;
}

/** The notes of the tune, one after the other. */
export function tuneIn(notes: readonly HeardNote[], activity: Activity): HeardNote[] {
  if (notes.length === 0) return [];
  // Where one note sounds at a time there is nothing to choose from.
  const there = notes.filter((n) => n.sure > THERE).sort((a, b) => a.from - b.from);
  if (there.length > 0 && !hasChords(there)) return there;
  const sorted = [...notes].sort((a, b) => a.from - b.from || a.midi - b.midi);
  const worth = worthOf(sorted, activity);
  let row = bestRow(sorted, worth, activity);
  if (row.length >= ENOUGH) {
    const heights = row.map((n) => n.midi).sort((a, b) => a - b);
    const low = heights[Math.floor(RANGE * heights.length)]!;
    const high = heights[Math.floor((1 - RANGE) * heights.length)]!;
    const nearer = sorted.map(
      ({ midi }, i) => worth[i]! - (OUTSIDE * Math.max(0, low - midi, midi - high)) / 12,
    );
    row = bestRow(sorted, nearer, activity);
  }
  return withItsEnd(row, sorted);
}
