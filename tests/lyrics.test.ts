// The words of a song with their times, as people write them down, and how
// they find the line of the chart in which they are sung. All words are made up.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartOf, readBook } from '../src/engine/charts/book';
import { bestShift, readTimed, wordsIn, type Stretch } from '../src/engine/lyrics/timed';
import { byFit, type FoundWords } from '../src/features/charts/lyrics';

const BOOK = readBook(readFileSync('borrowed/billboard/charts.txt', 'utf8'));
/** So near is near enough, in seconds. */
const NEAR = 1.25;

describe('words with times', () => {
  it('are read line by line, and what is said about them is left out', () => {
    const text = `[ar:Nobody]
[ti: Made up]
[length: 02:10]
[00:09.50]First we row
[00:12.345]  then   we   rest
[00:15.2]
[1:02:05] and row again
and this row has no time`;
    expect(readTimed(text)).toEqual([
      { at: 9.5, words: 'First we row' },
      { at: 12.345, words: 'then we rest' },
      { at: 15.2, words: '' },
      { at: 62.05, words: 'and row again' },
    ]);
  });

  it('may stand there once for all the times they are sung, or with a time before every word', () => {
    expect(readTimed('[00:40.00][00:10.00]Row the boat')).toEqual([
      { at: 10, words: 'Row the boat' },
      { at: 40, words: 'Row the boat' },
    ]);
    expect(readTimed('[00:10.00]<00:10.00>Row <00:10.60>the <00:11.00>boat')).toEqual([
      { at: 10, words: 'Row the boat' },
    ]);
  });

  it('come earlier by what the text says itself, and never before the beginning', () => {
    expect(readTimed('[offset:+500]\n[00:10.00]Row\n[00:00.20]Oh').map(({ at }) => at)).toEqual([
      0, 9.5,
    ]);
    expect(readTimed('[offset:-250]\r\n[00:10.00]Row')[0]!.at).toBe(10.25);
  });

  it('are none where nothing has a time', () => {
    expect(readTimed('Row the boat\nand rest')).toEqual([]);
    expect(readTimed('')).toEqual([]);
  });
});

/** Lines of a chart that are so many seconds long, one after the other. */
const lines = (...long: number[]): Stretch[] => {
  let from = 0;
  return long.map((seconds) => {
    const at = { from, to: from + seconds };
    from = at.to;
    return at;
  });
};
const sung = (...at: number[]) => at.map((when, i) => ({ at: when, words: `line ${i + 1}` }));

describe('the line of the chart in which they are sung', () => {
  it('is the one that runs then, or the next one when it is about to begin', () => {
    const chart = lines(8, 8, 8);
    expect(wordsIn(chart, sung(0.4, 4, 9, 14.6, 20))).toEqual([
      ['line 1', 'line 2'],
      ['line 3'],
      // (14.6 is less than a second and a half before the third line begins: somebody comes in early.)
      ['line 4', 'line 5'],
    ]);
  });

  it('is none where nothing is sung, before the music and after it', () => {
    const chart = [undefined, ...lines(8)];
    expect(wordsIn(chart, [{ at: 3, words: '' }, ...sung(9.5)])).toEqual([[], []]);
    expect(wordsIn([{ from: 10, to: 18 }], sung(2, 8.2, 11))).toEqual([['line 3']]);
  });

  it('begin early by a part of the line, but never by much', () => {
    // A line of three seconds: half a second before it is still the line before.
    const short = lines(3, 3);
    expect(wordsIn(short, sung(short[1]!.from - 0.5))).toEqual([[], ['line 1']]);
    expect(wordsIn(short, sung(short[1]!.from - 0.8))).toEqual([['line 1'], []]);
    // One of twenty seconds: a second and a half at most.
    const long = lines(20, 20);
    expect(wordsIn(long, sung(long[1]!.from - 1.4))).toEqual([[], ['line 1']]);
    expect(wordsIn(long, sung(long[1]!.from - 1.6))).toEqual([['line 1'], []]);
  });

  it('moves with all of the words', () => {
    expect(wordsIn(lines(8, 8), sung(4), 6)).toEqual([[], ['line 1']]);
    expect(wordsIn(lines(8, 8), sung(12), -6)).toEqual([['line 1'], []]);
  });
});

describe('words that were made for another copy of the record', () => {
  // Sung in the second, third and fifth of six lines.
  const parts = lines(8, 8, 8, 8, 8, 8);
  const voice = [parts[1]!, parts[2]!, parts[4]!];
  const right = sung(9, 13, 17, 21, 33, 37);

  const by = (off: number) => right.map(({ at, words }) => ({ at: at + off, words }));

  it('stay where they are for the same record, and where they fit', () => {
    // As long as the record of the chart: whatever the lines say, it is the same one.
    expect(bestShift(voice, by(3), 0)).toBe(0);
    expect(bestShift(voice, by(3), 1.2)).toBe(0);
    // Longer or shorter, but at its end: the words fit.
    for (const apart of [-20, -4, 4, 20]) expect(bestShift(voice, right, apart)).toBe(0);
    expect(bestShift([], right, 5)).toBe(0);
    expect(bestShift(voice, [], 5)).toBe(0);
  });

  it('are moved for a copy with more or less silence at its beginning', () => {
    for (const off of [-6, -4, -2.5, 2.5, 4, 6, 9]) {
      const late = bestShift(voice, by(off), off);
      expect(Math.abs(late + off), `off by ${off}`).toBeLessThanOrEqual(1);
    }
    // They are moved towards where they came from and never by more than the copies differ.
    // (By a second more, because nobody stops a clock that exactly.)
    expect(bestShift(voice, by(6), 3)).toBeGreaterThanOrEqual(-4);
    expect(bestShift(voice, by(5.3), 4)).toBeLessThan(-4);
    expect(bestShift(voice, by(6), -6)).toBeGreaterThanOrEqual(0);
  });

  it('find their place on nearly every hit, and hardly ever leave it', () => {
    // For each hit a text is made up as people write them: one or two lines of words to a line of the
    // chart, begun a little early or late, some left out, and some where the chart knows of no singing.
    let seed = 11;
    const roll = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const made = BOOK.flatMap((entry) => {
      const lag = -0.5 + 1.5 * roll();
      const isTwo = roll() < 0.5;
      const its = chartOf(entry)
        .parts.flatMap(({ lines: all }) => all)
        .flatMap(({ at, leads }) =>
          at && at.to > at.from ? [{ at, isSung: leads.includes('voice') }] : [],
        );
      const times = its.flatMap(({ at: { from, to }, isSung }) => {
        if (isSung ? roll() < 0.1 : roll() > 0.06) return [];
        const begin = () => lag + 0.8 * (roll() - 0.5);
        return isTwo && to - from > 5
          ? [from + begin(), from + (to - from) / 2 + begin()]
          : [from + begin()];
      });
      const where = its.filter(({ isSung }) => isSung).map(({ at }) => at);
      return times.length > 5 && where.length > 3 ? [{ where, times }] : [];
    });
    expect(made.length).toBeGreaterThan(690);
    const shares = [0, 2, 3, -3, 5, -5, 9].map((off) => {
      const right = made.filter(({ where, times }) => {
        // Where the words are right, the copy is longer or shorter at its end.
        const apart = off || (roll() < 0.5 ? -1 : 1) * (2 + 18 * roll());
        const words = sung(...times.map((at) => at + off).filter((at) => at > 0));
        return Math.abs(bestShift(where, words, apart) + off) <= NEAR;
      });
      return { off, share: right.length / made.length };
    });
    for (const { off, share } of shares)
      expect(share, `off by ${off}`).toBeGreaterThan(off === 0 ? 0.95 : 0.83);
  });
});

describe('which of several answers comes first', () => {
  const one = (id: string, seconds: number, isTimed: boolean): FoundWords => ({
    id,
    title: 'Made Up',
    by: 'Nobody',
    album: '',
    seconds,
    lines: isTimed ? sung(1) : [],
    text: 'la',
  });

  it('is the one with times, for a record that is as long', () => {
    const all = [one('plain', 180, false), one('long', 240, true), one('fits', 181, true)];
    expect(byFit(all, 180).map(({ id }) => id)).toEqual(['fits', 'long', 'plain']);
    // Nothing is known about the length: they stay in the order in which they came.
    expect(byFit(all, undefined).map(({ id }) => id)).toEqual(['long', 'fits', 'plain']);
  });
});
