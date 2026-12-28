// One sign, and several strokes. A note with strokes through its stem is struck
// again and again, a trill on a piano is two keys in turn, and a wavy line
// before a chord has its notes one after the other. (Whoever holds a note with a
// bow or a breath trills inside it, on one tone: strokes.ts does that.)

import type { Asks } from './asks';
import { holdsOf } from './flow';
import { stepsOf } from './ornaments';
import type { Instrument } from './players';

/** One of the strokes that a note consists of. */
export interface Strike {
  /** In seconds from the beginning of the note, and how long it is until the next one. */
  at: number;
  lasts: number;
  /** So many keys beside the one that is written. */
  by: number;
  /** So many times as loud as the note is. */
  times: number;
}

/** No hand is quicker than this: so many seconds from stroke to stroke. The two sticks of a drummer are. */
const QUICKEST = 0.07;
const STICKS = 0.06;
/** Every other one of many equal strokes is a little lighter, and so are the notes inside a trill. */
const LIGHTER = 0.88;

/** The strokes of a note that has `lasts` seconds. */
export function strikesOf(
  { every, ornament }: Asks,
  lasts: number,
  who?: Instrument | null,
): Strike[] {
  const isDrum = who === 'kettledrums';
  // (A trill on a drum is a roll.)
  const each = every ?? (isDrum && ornament ? STICKS : 0);
  if (each > 0) {
    const count = Math.max(1, Math.round(lasts / Math.max(isDrum ? STICKS : QUICKEST, each)));
    return Array.from({ length: count }, (_, i) => ({
      at: (i * lasts) / count,
      lasts: lasts / count,
      by: 0,
      times: i % 2 === 0 ? 1 : LIGHTER,
    }));
  }
  if (!ornament || holdsOf(who)) return [{ at: 0, lasts, by: 0, times: 1 }];
  const steps = stepsOf(ornament, lasts);
  return steps.map(({ at, by }, i) => ({
    at,
    lasts: (steps[i + 1]?.at ?? lasts) - at,
    by,
    times: i === 0 ? 1 : LIGHTER,
  }));
}

/** From note to note of a rolled chord so many seconds, and all of it no more than this part of the chord. */
const ROLL = { each: 0.035, most: 0.4 };

/** A note on a page, in seconds, and whose it is: a pianist has two staves and rolls through both. */
interface Chorded {
  at: number;
  dur: number;
  midi: number;
  player: number;
  isRolled?: boolean | undefined;
}

/** How much later than its chord each note of a rolled one comes, or earlier: the middle of it is on the beat. */
export function rolledBy(notes: readonly Chorded[]): number[] {
  const out = notes.map(() => 0);
  const chords = new Map<string, number[]>();
  notes.forEach(({ at, player, isRolled }, i) => {
    if (!isRolled) return;
    const id = `${player} ${at.toFixed(3)}`;
    chords.set(id, [...(chords.get(id) ?? []), i]);
  });
  for (const chord of chords.values()) {
    const keys = [...new Set(chord.map((i) => notes[i]!.midi))].sort((a, b) => a - b);
    if (keys.length < 2) continue;
    const { at } = notes[chord[0]!]!;
    const shortest = Math.min(...chord.map((i) => notes[i]!.dur));
    const each = Math.min(ROLL.each, (ROLL.most * shortest) / (keys.length - 1));
    const before = Math.min(at, (each * (keys.length - 1)) / 2);
    for (const i of chord) out[i] = keys.indexOf(notes[i]!.midi) * each - before;
  }
  return out;
}
