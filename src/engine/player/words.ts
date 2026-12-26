// The words of a piece laid out in time: rows of bars, with every syllable at
// the place in its bar where it begins. How many bars go into a row hangs on
// how much room there is, for the words are to be read.

import type { Piece, SungSpot } from './piece';

export interface WordRow {
  /** Seconds from the beginning of the piece. */
  from: number;
  to: number;
  /** The number of its first bar. A row that begins in the middle of one has none. */
  number: number | null;
  /** Where its bars begin, and where each beat falls, with the number it is counted by. */
  bars: number[];
  beats: { at: number; count: number }[];
  words: SungSpot[];
}

export interface Laid {
  rows: WordRow[];
  /** How many seconds a row stands for. */
  long: number;
}

type Sung = Pick<Piece, 'bars' | 'seconds' | 'words'>;

/**
 * The rows, with so many bars in each, or half a bar. Of a single line of a song what leads into its
 * first full bar stands in the row of that bar, and not in one of its own.
 */
export function rowsOf({ bars, seconds, words = [] }: Sung, count: number, isLine = false): Laid {
  const cells = bars.flatMap(({ at, number, beats }, b) => {
    const each = ((bars[b + 1]?.at ?? seconds) - at) / beats;
    // The notes before the first full bar are counted as the end of one. They need not begin on a beat.
    const before = b === 0 ? Math.max(0, (bars[1]?.beats ?? 0) - beats) : 0;
    const first = Math.ceil(before - 0.01);
    const counted = Array.from({ length: Math.ceil(before + beats - 0.01) - first }, (_, i) => ({
      at: at + (first + i - before) * each,
      count: first + i + 1,
    }));
    const whole = { from: at, number: number as number | null, bar: [at], beats: counted };
    const half = beats / 2;
    // (Three beats have no middle that anybody counts by.)
    if (count >= 1 || beats < 4 || !Number.isInteger(half)) return [whole];
    return [
      { ...whole, beats: counted.slice(0, half) },
      { from: at + half * each, number: null, bar: [], beats: counted.slice(half) },
    ];
  });
  const [lead, next] = cells;
  if (isLine && lead && next && lead.beats.length <= next.beats.length / 2)
    cells.splice(0, 2, {
      ...lead,
      bar: [...lead.bar, ...next.bar],
      beats: [...lead.beats, ...next.beats],
    });
  const many = Math.max(1, count);
  const rows = Array.from({ length: Math.ceil(cells.length / many) }, (_, r): WordRow => {
    const its = cells.slice(r * many, (r + 1) * many);
    return {
      from: its[0]!.from,
      to: cells[(r + 1) * many]?.from ?? seconds,
      number: its[0]!.number,
      bars: its.flatMap(({ bar }) => bar),
      beats: its.flatMap(({ beats }) => beats),
      words: [],
    };
  });
  let r = 0;
  for (const word of words) {
    while (r + 1 < rows.length && rows[r + 1]!.from <= word.at + 1e-6) r += 1;
    rows[r]?.words.push(word);
  }
  // The bar before the first full one is shorter, and the last ones may be slower: neither is to set the scale.
  const longs = rows.map(({ from, to }) => to - from).sort((a, b) => a - b);
  return { rows, long: longs[longs.length >> 1] ?? 1 };
}

/** A block has a little room to the left and right of its letters, in letters. */
const AROUND = 1.1;
/** How many letters wide a syllable is, with the hyphen after it and the sign of its rhyme. */
const lettersOf = ({ word, joined, rhyme }: SungSpot): number =>
  word.length + (joined ? 1 : 0) + (rhyme ? 1 : 0) + AROUND;
/** Written smaller than this, as a share of the full size, no word can be read. */
const SMALLEST = 0.5;

/** How much of its full size each syllable of a row can have before it runs into the next one, where so many letters fit into a row. */
export function sizesIn({ from, to, words }: WordRow, long: number, letters: number): number[] {
  const wide = Math.max(long, to - from);
  return words.map((one, i) => {
    const room = (((words[i + 1]?.at ?? to) - one.at) / wide) * letters;
    return Math.max(SMALLEST, Math.min(1, room / lettersOf(one)));
  });
}

/** How much of the width its time may take up in every row, so that none has a last word that stands out of it. */
export function filledBy({ rows, long }: Laid, letters: number): number {
  let filled = 1;
  if (letters === 0) return filled;
  for (const row of rows) {
    const wide = Math.max(long, row.to - row.from);
    const sizes = sizesIn(row, long, letters);
    row.words.forEach((one, i) => {
      const place = (one.at - row.from) / wide;
      const left = 1 - (sizes[i]! * lettersOf(one)) / letters;
      if (place * filled > left) filled = Math.max(0.5, left / place);
    });
  }
  return filled;
}

/** One syllable in so many may be written smaller. */
const SMALLER = 0.12;
/** What is hardly smaller does not count. */
const NEARLY = 0.88;

/** As many bars in a row as can be read there: four, two, one, or half of one. */
export function laidFor(piece: Sung, letters: number, isLine = false): Laid {
  for (const count of [4, 2, 1]) {
    const laid = rowsOf(piece, count, isLine);
    const sizes = laid.rows.flatMap((row) => sizesIn(row, laid.long, letters));
    if (sizes.filter((size) => size < NEARLY).length <= SMALLER * sizes.length) return laid;
  }
  return rowsOf(piece, 0.5, isLine);
}

/** Which row a moment falls into. */
export function rowAt(rows: readonly WordRow[], at: number): number {
  return Math.max(
    0,
    rows.findLastIndex(({ from }) => from <= at + 1e-6),
  );
}
