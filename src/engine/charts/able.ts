// Which songs somebody can play who knows a few chords. A song counts when all
// of its chords are among them, in the key it is in or in any other one: with a
// transpose button, or a capo, it sounds as on the record all the same. Every
// chord is taken in its plain form, G7 as G, because that fits wherever G7 does.

import { chordIn, type Degree } from '../music/degrees';
import { barsOf, chartChord, spansOf, type Chart } from './chart';
import { plainChord } from './keys';

/** A plain chord by its root, counted from C, and its kind: "0" is C and "9m" is Am. */
export type Plain = string;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** The two kinds that beginners learn, on every root. What is neither (B dim) needs somebody who knows more. */
export const plainOf = (root: number, isMinor: boolean): Plain =>
  `${mod12(root)}${isMinor ? 'm' : ''}`;

/** "Am" for "9m", by the names they have in C major. */
export function nameOfPlain(plain: Plain): string {
  const degree: Degree = { at: parseInt(plain, 10), kind: plain.endsWith('m') ? 'minor' : 'major' };
  return chordIn(degree, { tonic: { letter: 'C', alter: 0 }, mode: 'major' }).symbol;
}

/** What a song asks for: each of its plain chords, as roots counted from C. */
export interface Asks {
  id: string;
  chords: readonly Plain[];
}

export function asksOf(chart: Chart): Asks {
  const chords = new Set<Plain>();
  for (const { symbol, key } of spansOf(barsOf(chart))) {
    if (symbol === null) continue;
    const plain = plainChord(symbol, key);
    const chord = chartChord(plain);
    if (!chord) continue;
    chords.add(`${chord.root}${chord.quality}`);
  }
  return { id: chart.id, chords: [...chords] };
}

const moved = (plain: Plain, by: number): Plain => {
  const root = parseInt(plain, 10);
  return `${mod12(root + by)}${plain.slice(String(root).length)}`;
};

/** The nearest first: a voice that is asked for less goes along more easily. */
const MOVES = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6];

/** By how many half steps a song has to move to need only these chords. Null when no key does it. */
export function moveFor({ chords }: Asks, known: ReadonlySet<Plain>): number | null {
  if (chords.length === 0 || chords.length > known.size) return null;
  return MOVES.find((by) => chords.every((chord) => known.has(moved(chord, by)))) ?? null;
}

/** What is missing for a song, in the key in which least is. Nothing, when it can be played there. */
export function lacks(
  { chords }: Asks,
  known: ReadonlySet<Plain>,
): { by: number; chords: Plain[] } {
  let best: { by: number; chords: Plain[] } | null = null;
  for (const by of MOVES) {
    const missing = chords.map((chord) => moved(chord, by)).filter((chord) => !known.has(chord));
    if (!best || missing.length < best.chords.length) best = { by, chords: missing };
  }
  return best!;
}

export interface Playable {
  id: string;
  by: number;
}

export const playable = (songs: readonly Asks[], known: ReadonlySet<Plain>): Playable[] =>
  songs.flatMap((song) => {
    const by = moveFor(song, known);
    return by === null ? [] : [{ id: song.id, by }];
  });

/** For each chord that is not known yet: how many more songs could be played with it. The most rewarding first. */
export function whatOpens(
  songs: readonly Asks[],
  known: ReadonlySet<Plain>,
): { chord: Plain; more: number }[] {
  const now = new Set(playable(songs, known).map(({ id }) => id));
  const rest = songs.filter(({ id }) => !now.has(id));
  const out: { chord: Plain; more: number }[] = [];
  for (let root = 0; root < 12; root += 1)
    for (const isMinor of [false, true]) {
      const chord = plainOf(root, isMinor);
      if (known.has(chord)) continue;
      out.push({ chord, more: playable(rest, new Set([...known, chord])).length });
    }
  return out.filter(({ more }) => more > 0).sort((a, b) => b.more - a.more);
}
