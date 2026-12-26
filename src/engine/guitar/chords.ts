// The first chords of a guitar: where the fingers go, and what sounds.

import { openOf, STRINGS } from './strings';

export interface ChordShape {
  name: string;
  /** How it is said. */
  spoken: string;
  /** For the strings from the sixth to the first: the fret that is pressed, 0 for an open string, null for a string that is not played. */
  frets: readonly (number | null)[];
  /** The finger on each of them: 1 is the index finger, 4 the little finger, 0 no finger. */
  fingers: readonly number[];
}

const shape = (
  name: string,
  spoken: string,
  frets: readonly (number | null)[],
  fingers: readonly number[],
): ChordShape => ({ name, spoken, frets, fingers });

/** The eight chords that need no finger across several strings. */
export const CHORD_SHAPES: Readonly<Record<string, ChordShape>> = {
  Em: shape('Em', 'E minor', [0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0]),
  Am: shape('Am', 'A minor', [null, 0, 2, 2, 1, 0], [0, 0, 2, 3, 1, 0]),
  E: shape('E', 'E major', [0, 2, 2, 1, 0, 0], [0, 2, 3, 1, 0, 0]),
  A: shape('A', 'A major', [null, 0, 2, 2, 2, 0], [0, 0, 1, 2, 3, 0]),
  D: shape('D', 'D major', [null, null, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]),
  Dm: shape('Dm', 'D minor', [null, null, 0, 2, 3, 1], [0, 0, 0, 2, 3, 1]),
  G: shape('G', 'G major', [3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3]),
  C: shape('C', 'C major', [null, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]),
};

/** What each played string of a chord sounds, from the lowest: its string and its note. */
export function soundingOf({ frets }: ChordShape): { string: number; midi: number }[] {
  return STRINGS.flatMap((string, i) => {
    const fret = frets[i];
    return fret == null ? [] : [{ string, midi: openOf(string) + fret }];
  });
}

/** The strings that a chord leaves out. */
export const leftOut = ({ frets }: ChordShape): number[] =>
  STRINGS.filter((_, i) => frets[i] == null);

/** The lowest and the highest fret that a finger presses, or null where every string is open. */
export function fretsUsed({ frets }: ChordShape): { low: number; high: number } | null {
  const pressed = frets.filter((fret): fret is number => fret != null && fret > 0);
  return pressed.length ? { low: Math.min(...pressed), high: Math.max(...pressed) } : null;
}

/** The strings of a chord that give a note (C is 0), whatever its octave. */
export const stringsGiving = (shape: ChordShape, note: number): number[] =>
  soundingOf(shape)
    .filter(({ midi }) => midi % 12 === note)
    .map(({ string }) => string);

/**
 * Where a note that does not belong to a chord most likely came from. A string that the chord
 * leaves out and that sounds this note when open: it was strummed along (`frets` is null).
 * Otherwise the strings whose note lies nearest, a fret or two away: a finger sits that much too
 * high (plus) or too low (minus) on one of them.
 */
export function strayFrom(
  shape: ChordShape,
  note: number,
): { strings: number[]; frets: number | null } | null {
  const along = leftOut(shape).filter((string) => openOf(string) % 12 === note);
  if (along.length > 0) return { strings: along, frets: null };
  const near = soundingOf(shape)
    .map(({ string, midi }) => {
      const up = (((note - midi) % 12) + 12) % 12;
      return { string, frets: up > 6 ? up - 12 : up };
    })
    .filter(({ frets }) => Math.abs(frets) <= 2)
    .sort((a, b) => Math.abs(a.frets) - Math.abs(b.frets));
  const [first] = near;
  if (!first) return null;
  // (One fret too high on one string and one too low on another are two different stories.)
  const same = near.filter(({ frets }) => frets === first.frets);
  if (near.some(({ frets }) => frets === -first.frets)) return null;
  return { strings: same.map(({ string }) => string), frets: first.frets };
}
