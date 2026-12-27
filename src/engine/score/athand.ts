// How a note of the guitar is played, where somebody wrote it down: on which
// string it lies, which finger of the left hand holds it, which one of the
// right hand plucks it. The same note can be had in up to five places on the
// neck, so this is worth keeping.
//
// The page does not print it. Like the drums and the changes of speed it
// stands in a line of the song's text that no reader of the notation minds.

import { HAIR } from './ticks';

export interface AtHand {
  /** Counted from the highest string, the thinnest: 1 to 6. */
  string?: number;
  /** The finger of the left hand, counted from the one beside the thumb: 1 to 4. An open string has 0. */
  left?: number;
  /** The finger of the right hand, counted from the thumb: 1 to 4. */
  right?: number;
}

/** What is said of a note at a place in its bar. The note is named by the key of the piano that sounds like it. */
export interface Taken extends AtHand {
  /** In ticks from the beginning of its bar. */
  at: number;
  midi: number;
}

const LINE = /^% reprise-at-hand (\[.*\])[ \t]*$/m;

/** The highest number that each of the three can have. */
const HIGHEST = [6, 4, 4] as const;

/** Keeps what makes sense: a string that exists, a finger that a hand has. */
export function atHand(string?: number, left?: number, right?: number): AtHand | undefined {
  const isRight = (value: number | undefined, i: 0 | 1 | 2): value is number =>
    value !== undefined &&
    Number.isInteger(value) &&
    value >= (i === 1 ? 0 : 1) &&
    value <= HIGHEST[i];
  const said = {
    ...(isRight(string, 0) ? { string } : {}),
    ...(isRight(left, 1) ? { left } : {}),
    ...(isRight(right, 2) ? { right } : {}),
  };
  return Object.keys(said).length > 0 ? said : undefined;
}

/** The line of a text that says it, bar by bar. Null where nobody wrote anything down. */
export function handLine(bars: readonly (readonly Taken[] | undefined)[]): string | null {
  const all = bars.flatMap((own = [], b) =>
    own.map(({ at, midi, string = null, left = null, right = null }) => {
      const said = [b, Math.round(at), midi, string, left, right];
      while (said.at(-1) === null) said.pop();
      return said;
    }),
  );
  return all.length > 0 ? `% reprise-at-hand ${JSON.stringify(all)}` : null;
}

/** What a text says of it, bar by bar. Nothing where its line is not what it should be. */
export function handIn(abc: string): (Taken[] | undefined)[] {
  const found = LINE.exec(abc);
  if (!found) return [];
  const byBar = new Map<number, Taken[]>();
  try {
    for (const one of JSON.parse(found[1]!) as unknown[]) {
      const [bar, at, midi, ...said] = one as unknown[];
      if (typeof bar !== 'number' || typeof at !== 'number' || typeof midi !== 'number') return [];
      if (!Number.isInteger(bar) || bar < 0 || bar > 1e5) return [];
      const [string, left, right] = said.map((v) => (typeof v === 'number' ? v : undefined));
      byBar.set(bar, [...(byBar.get(bar) ?? []), { at, midi, ...atHand(string, left, right) }]);
    }
  } catch {
    return [];
  }
  return Array.from({ length: Math.max(-1, ...byBar.keys()) + 1 }, (_, b) => byBar.get(b));
}

/** Takes what is said of a note out of what is said of its bar. */
export function takeFor(own: Taken[] | undefined, at: number, midi: number): AtHand | undefined {
  const i = own?.findIndex((one) => one.midi === midi && Math.abs(one.at - at) <= HAIR) ?? -1;
  if (i < 0) return undefined;
  const { at: _at, midi: _midi, ...said } = own!.splice(i, 1)[0]!;
  return said;
}
