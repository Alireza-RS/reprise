// Which keys fit while a piece plays, for somebody who plays along without
// notes. The notes of the chord that sounds fit best: they are in the air
// already. The others of the key pass by without hurting. And five of the
// seven notes of a key never clash with any of its chords for long: those are
// the ones that songs all over the world are made of, and on a piano the five
// black keys are such a row, only in another key.

import { scalePitchClasses } from '../music/scales';
import { parseChord } from '../music/chords';
import type { Harmony, Home, Piece, PieceBar } from '../player/piece';
import { namedChords } from '../transcribe/draft';
import { chordsIn, hasChords } from '../transcribe/harmony';
import type { HeardNote } from '../transcribe/notes';
import { keyOf, type Reading } from '../transcribe/reading';
import { lengthsOf, type Plan } from './plan';

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Every note of a piece of which it is known which one it is. */
const notesOf = ({ parts }: Pick<Piece, 'parts'>): HeardNote[] =>
  parts
    .filter(
      ({ role, shape, isUnpitched, isUnheard }) =>
        role !== 'drums' && !shape && !isUnpitched && !isUnheard,
    )
    .flatMap(({ spots }) =>
      spots.map(({ at, dur, high }) => ({ midi: high, from: at, to: at + dur, sure: 1, loud: 1 })),
    )
    .sort((a, b) => a.from - b.from);

/** When each beat falls, and how the bars are counted. */
function beatsOf(piece: Pick<Piece, 'bars' | 'seconds' | 'isRound'>) {
  const long = lengthsOf(piece);
  const many = ({ beats }: PieceBar) => Math.max(1, Math.round(beats));
  const at = piece.bars.flatMap((bar, i) =>
    Array.from({ length: many(bar) }, (_, k) => bar.at + (k * long[i]!) / many(bar)),
  );
  at.push(piece.bars.at(-1)!.at + long.at(-1)!);
  const counts = piece.bars.map(many);
  const usual = counts.toSorted((a, b) => a - b)[counts.length >> 1]!;
  const full = Math.max(0, counts.indexOf(usual));
  const first = counts.slice(0, full).reduce((sum, count) => sum + count, 0) % usual;
  const bpm = (60 * (at.length - 1)) / Math.max(0.1, at.at(-1)! - at[0]!);
  return { beats: { at, bpm, parts: 'two', likely: 0 } as const, count: { beats: usual, first } };
}

/** Fewer notes than these say nothing about a key. */
const FEW = 12;

/** The key and the chords of a piece: as they were written down, or else as its notes tell. */
export function harmonyOf(
  piece: Pick<Piece, 'parts' | 'bars' | 'seconds' | 'isRound' | 'harmony'>,
): Harmony {
  const { key: said, chords: written } = piece.harmony ?? {};
  const notes = notesOf(piece);
  if ((said !== undefined && written) || notes.length < FEW || piece.bars.length === 0)
    return { key: said ?? null, chords: written ?? [] };
  const key = said ? { ...said, fit: 1 } : keyOf(notes);
  if (written || !hasChords(notes)) return { key, chords: written ?? [] };
  const { beats, count } = beatsOf(piece);
  const reading: Reading = {
    notes,
    tune: [],
    beats: { ...beats, at: [...beats.at] },
    count,
    key,
    chords: chordsIn(notes, beats.at, count, key),
  };
  return {
    key,
    chords: namedChords(reading).flatMap(({ at, name }) => {
      const chord = parseChord(name);
      return chord ? [{ at, symbol: name, tones: chord.pitchClasses }] : [];
    }),
  };
}

/**
 * The key around some place of a piece: many wander off into another one for a
 * while. Where too little is played there, it is the one of the whole piece.
 */
export function keyAround(
  piece: Pick<Piece, 'parts' | 'harmony'>,
  whole: Harmony,
  stretches: readonly { from: number; long: number }[],
): Home | null {
  const written = stretches[0] && chordAt(whole, stretches[0].from)?.key;
  if (written || piece.harmony?.key !== undefined) return written ?? whole.key;
  const near = notesOf(piece).filter(({ from: at }) =>
    stretches.some(({ from, long }) => at >= from && at < from + long),
  );
  return near.length < 2 * FEW ? whole.key : keyOf(near);
}

/** The chord that sounds at a second of the piece. One that comes in a moment counts already: a hand needs that long. */
export const chordAt = ({ chords }: Harmony, second: number): Harmony['chords'][number] | null =>
  chords.findLast(({ at }) => at <= second + 0.08) ?? null;

/** The chords as they come in a plan, one after the other, each from its second on. Null where none sounds, or nobody knows which. */
export function changesIn(
  { legs, bars, seconds }: Plan,
  harmony: Harmony,
  /** How long the piece is that goes round, where it does. */
  round = Infinity,
): { at: number; chord: Harmony['chords'][number] | null }[] {
  const out: ReturnType<typeof changesIn> = [];
  const add = (at: number, chord: Harmony['chords'][number] | null) => {
    const heard = chord && chord.tones.length > 0 ? chord : null;
    if (out.length === 0 || out.at(-1)!.chord?.symbol !== heard?.symbol)
      out.push({ at, chord: heard });
  };
  for (const { at, long, empty } of bars) {
    if (empty) {
      add(at, null);
      continue;
    }
    const leg = legs.findLast((one) => one.at <= at + 1e-6);
    // (The bars of a leg follow each other, and each brings the chords that begin in it.)
    if (!leg || leg.who === 'drums') {
      add(at, null);
      continue;
    }
    const from = (leg.from + at - leg.at) % round;
    add(at, chordAt(harmony, from));
    for (const chord of harmony.chords)
      if (chord.at > from + 0.08 && chord.at < from + long - 0.08) add(at + chord.at - from, chord);
  }
  return out.filter(({ at }) => at < seconds);
}

/** The note on which the five safe ones of a key begin: its home in major, and the third note in minor. */
const firstSafe = ({ pc, mode }: Home): number => mod12(mode === 'major' ? pc : pc + 3);

/** Five notes of the key that go with nearly everything in it, by their names. */
export const safeIn = (key: Home): number[] =>
  [0, 2, 4, 7, 9].map((above) => mod12(firstSafe(key) + above));

/** The first of the black keys that make such a row: F sharp. */
const BLACK = 6;

/** By how many keys everything has to be shifted for the five black ones to sound as those five: at most half an octave. */
export const shiftFor = (key: Home): number => mod12(firstSafe(key) - BLACK + 5) - 5;

/** How well a note fits, by its name: best, well enough, or not. */
export type Fit = 'best' | 'good' | null;

/** Says of every note how well it fits just now. Where no chord is known, the five safe ones fit best. */
export function fitsIn(key: Home | null, tones: readonly number[] | null): (midi: number) => Fit {
  const best = new Set(tones ?? (key ? safeIn(key) : []));
  const good = new Set(key ? scalePitchClasses(key.pc, key.mode) : []);
  return (midi) => {
    const name = mod12(midi);
    return best.has(name) ? 'best' : good.has(name) ? 'good' : null;
  };
}
