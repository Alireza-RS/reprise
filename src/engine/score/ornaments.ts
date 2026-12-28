// The signs that stand for a few quick notes around one: a trill, a mordent, a
// turn. The page gives the note, its length and the sign. Which notes come and
// how fast is left to whoever plays, and from Bach's day to ours most of them do
// it in much the same way: quickly, in the scale of the piece, and so that the
// written note has the last word.

import { diatonicIndex, fromDiatonicIndex, spelledToMidi, type SpelledNote } from '../music/notes';

/** The figures, each by the names that it has in ABC writing. */
const NAMES = {
  trill: ['trill', 'trill('],
  /** The note, the one above and the note again. */
  upper: ['uppermordent', 'pralltriller'],
  lower: ['lowermordent', 'mordent'],
  /** Round the note, from above or from below. */
  turn: ['turn', 'turnx'],
  back: ['invertedturn', 'invertedturnx'],
} as const;
type Figure = keyof typeof NAMES;

/** A figure on a note, and by how many keys the notes beside it lie above and below. */
export interface Ornament {
  figure: Figure;
  above: number;
  below: number;
}

/** How many half steps a place on the staff is raised or lowered, by the key or by a sign before it in the bar. */
export type AlterOf = (place: Pick<SpelledNote, 'letter' | 'octave'>) => number;

/** By how many keys the next step of the scale lies beside a note, `way` up or down. Nothing goes further than a whole step there. */
function beside(note: SpelledNote, way: 1 | -1, alterOf: AlterOf): number {
  const next = fromDiatonicIndex(diatonicIndex(note) + way);
  const alter = alterOf(next);
  const far = way * (spelledToMidi({ ...next, alter }) - spelledToMidi(note));
  return Math.min(2, Math.max(1, far));
}

/** The figure that is asked for by one of the signs at a note, if there is any. */
export function ornamentOf(
  signs: readonly string[],
  note: SpelledNote,
  alterOf: AlterOf,
): Ornament | undefined {
  const figure = (Object.keys(NAMES) as Figure[]).find((one) =>
    signs.some((sign) => (NAMES[one] as readonly string[]).includes(sign)),
  );
  return figure && { figure, above: beside(note, 1, alterOf), below: beside(note, -1, alterOf) };
}

/** From a moment on, counted in seconds from its beginning, a note lies so many keys beside itself. */
export interface Step {
  at: number;
  by: number;
}

/** Notes of a trill in a second: a finger gets going, and then it runs. */
const TRILL = { slow: 12, fast: 15, within: 0.35 };
/** The notes of a short figure take so many seconds each, and no more than this share of their note. */
const SHORT = { each: 0.07, most: 0.22 };

/** At which moments a trill changes that is `quick` times as fast as others. It is made to fit its note. */
function changes(lasts: number, quick: number): number[] {
  const { slow, fast, within } = TRILL;
  // (The pace grows evenly from the slow one to the fast one, and stays there.)
  const gains = (fast - slow) / within;
  const inside = ((slow + fast) / 2) * within;
  const at = (i: number): number =>
    i < inside
      ? (Math.sqrt(slow * slow + 2 * gains * i) - slow) / gains
      : within + (i - inside) / fast;
  let count = 2;
  // Two by two: what begins above ends on the note itself.
  while (at(count + 2) / quick <= lasts) count += 2;
  return Array.from({ length: count }, (_, i) => (at(i) * lasts) / at(count));
}

/** Where a note with an ornament lies from moment to moment. */
export function stepsOf({ figure, above, below }: Ornament, lasts: number, quick = 1): Step[] {
  if (figure === 'trill')
    return changes(lasts, quick).map((at, i) => ({ at, by: i % 2 === 0 ? above : 0 }));
  const ways: Record<Exclude<Figure, 'trill'>, number[]> = {
    upper: [0, above, 0],
    lower: [0, -below, 0],
    turn: [above, 0, -below, 0],
    back: [-below, 0, above, 0],
  };
  const each = Math.min(SHORT.each, SHORT.most * lasts) / quick;
  return ways[figure].map((by, i) => ({ at: i * each, by }));
}
