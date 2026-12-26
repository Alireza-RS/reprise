import { describe, expect, it } from 'vitest';
import type { Piece, SungSpot } from '../src/engine/player/piece';
import { filledBy, laidFor, rowAt, rowsOf, sizesIn } from '../src/engine/player/words';

const word = (at: number, text = 'la'): SungSpot => ({ at, dur: 0.5, high: 60, word: text });
/** A bar of one beat before the first full one, then bars of four, half a second to a beat. */
const piece = (
  words: SungSpot[],
  bars = 8,
  lead = 1,
): Pick<Piece, 'bars' | 'seconds' | 'words'> => ({
  bars: Array.from({ length: bars }, (_, b) => ({
    at: b === 0 ? 0 : (lead + 4 * (b - 1)) / 2,
    number: b,
    beats: b === 0 ? lead : 4,
  })),
  seconds: (lead + 4 * (bars - 1)) / 2,
  words,
});

describe('the picture of the words', () => {
  it('has every syllable in its row, and counts the beats of the bar', () => {
    const { rows, long } = rowsOf(piece([word(0), word(0.5), word(4.5), word(14)]), 2);
    expect(rows.map(({ number }) => number)).toEqual([0, 2, 4, 6]);
    expect(rows.map(({ words }) => words.length)).toEqual([2, 1, 0, 1]);
    expect(long).toBe(4);
    // The one note before the first full bar is its fourth beat.
    const beats = (lead: number) =>
      rowsOf(piece([word(0)], 3, lead), 1).rows[0]!.beats.map(({ at, count }) => [at, count]);
    expect(beats(1)).toEqual([[0, 4]]);
    // It may begin beside the beat.
    expect([beats(0.5), beats(1.5)]).toEqual([[], [[0.25, 4]]]);
    // Of a line by itself it stands in the row of the bar that it leads into.
    const line = rowsOf(piece([word(0), word(0.5)], 3), 2, true).rows;
    expect(line.map(({ from, to, bars }) => [from, to, bars])).toEqual([[0, 4.5, [0, 0.5, 2.5]]]);
    expect(rowAt(rows, 2.5)).toBe(1);
    expect(rowAt(rows, 99)).toBe(3);
  });

  it('has as many bars in a row as can be read there', () => {
    const quick = piece(Array.from({ length: 56 }, (_, i) => word(0.5 + i / 4, 'strength')));
    const slow = piece(Array.from({ length: 7 }, (_, i) => word(0.5 + 2 * i, 'strength')));
    const bars = (of: typeof quick, letters: number) => laidFor(of, letters).long / 2;
    expect([bars(slow, 40), bars(slow, 20), bars(quick, 80), bars(quick, 40)]).toEqual([
      4, 2, 1, 0.5,
    ]);
    // Half a bar begins in the middle of one, and has no number.
    expect(
      laidFor(quick, 40)
        .rows.slice(0, 3)
        .map(({ number }) => number),
    ).toEqual([0, 1, null]);
  });

  it('has no last word that stands out of its row', () => {
    // Four letters on the last sixteenth of a bar, where half a bar is as wide as sixteen letters.
    const late = piece([word(0.5), word(2.375, 'that')], 2);
    const letters = 16;
    const laid = rowsOf(late, 0.5);
    const row = laid.rows.at(-1)!;
    const wide = (row.to - row.from) / filledBy(laid, letters);
    const [size] = sizesIn(row, laid.long, letters);
    const end = (row.words[0]!.at - row.from) / wide + (size! * (4 + 1.1)) / letters;
    expect(end).toBeCloseTo(1, 6);
    // Where there is room the row is as wide as its time.
    expect(filledBy(rowsOf(piece([word(0.5)]), 1), 80)).toBe(1);
  });
});
