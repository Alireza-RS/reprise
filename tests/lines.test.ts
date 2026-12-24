import { describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { readAbc, readPlaced, writeSheet } from '../src/engine/score/abc';
import { lineStarts, lineStartsAsWritten, relining, wrapsWell } from '../src/engine/score/lines';
import { sounding } from '../src/engine/score/sheet';
import { madeUpSheet } from './helpers/sheets';

// A page is as wide as the screen it is shown on. Its lines are broken for
// that width, and what holds in a line is said at its beginning again.

const same = (count: number, width: number) => Array.from({ length: count }, () => width);

describe('where the lines of a page begin', () => {
  it('is every four bars, where four have room', () => {
    expect(lineStarts(same(10, 100), 400)).toEqual([0, 4, 8]);
    expect(lineStarts([], 400)).toEqual([]);
    expect(lineStarts([999], 400)).toEqual([0]);
  });

  it('is as even as can be, where they have not', () => {
    // Three would fit, but one bar by itself in the last line is not pretty.
    expect(lineStarts(same(4, 130), 400)).toEqual([0, 2]);
    expect(lineStarts(same(8, 190), 400)).toEqual([0, 2, 4, 6]);
    expect(lineStarts(same(6, 130), 400)).toEqual([0, 3]);
  });

  it('is never more than four bars on, however much room there is', () => {
    expect(lineStarts(same(9, 1), 400)).toEqual([0, 4, 8]);
    expect(lineStartsAsWritten(same(9, 1), 400)).toEqual([0, 4, 8]);
    // Also where a wide bar comes first, and the others are set as they fit.
    expect(lineStarts([390, 100, ...same(7, 1)], 400)).toEqual([0, 1, 5]);
  });

  it('may fill a line to its last bit', () => {
    expect(lineStarts([200, 200, 130, 130, 140, 400], 400)).toEqual([0, 2, 5]);
    expect(lineStartsAsWritten([200, 200, 130, 130, 140, 400], 400)).toEqual([0, 2, 5]);
  });

  it('gives a bar that is too wide a line to itself', () => {
    expect(lineStarts([100, 100, 900, 100, 100], 400)).toEqual([0, 2, 3]);
  });

  it('never puts more on a line than it holds, and wastes less than filling them one by one', () => {
    const at = dice(11);
    const waste = (widths: number[], starts: number[], room: number) =>
      starts.reduce((sum, from, i) => {
        const line = widths.slice(from, starts[i + 1] ?? widths.length);
        const used = line.reduce((all, one) => all + one, 0);
        expect(line.length === 1 || used <= room).toBe(true);
        expect(line.length).toBeLessThanOrEqual(4);
        const share = i < starts.length - 1 ? 1 : line.length > 1 ? 0.3 : 0.6;
        return sum + share * (1 - Math.min(1, used / room)) ** 2;
      }, 0);
    for (let round = 0; round < 300; round += 1) {
      const widths = Array.from({ length: 1 + Math.floor(at() * 24) }, () => 60 + at() * 260);
      const even = lineStarts(widths, 400);
      const asTheyCome = lineStartsAsWritten(widths, 400);
      for (const starts of [even, asTheyCome]) {
        expect(starts[0]).toBe(0);
        expect(starts).toEqual([...starts].sort((a, b) => a - b));
      }
      const best = waste(widths, even, 400);
      const first = waste(widths, asTheyCome, 400);
      if (even.some((from, i) => from !== 4 * i)) expect(best).toBeLessThanOrEqual(first + 1e-9);
    }
  });

  it('stays as it is in the lines above while the last one is being written', () => {
    const at = dice(12);
    const widths: number[] = [];
    let before: number[] = [];
    for (let bar = 0; bar < 60; bar += 1) {
      widths.push(60 + at() * 200);
      const starts = lineStartsAsWritten(widths, 400);
      // A new bar begins a line or does not. Nothing before it moves.
      expect(starts.slice(0, before.length)).toEqual(before);
      expect(starts.length - before.length).toBeLessThanOrEqual(1);
      before = starts;
    }
  });
});

describe('breaking a text anew', () => {
  const PLAIN =
    'X:1\nT:Plain\nM:4/4\nL:1/4\nK:G\n"G"G A B c | d4 | "C"c B A G | G4 |]\nw: a b c d | e\n';
  const TWO =
    'X:1\nT:Two\nM:3/4\nL:1/4\n%%score 1 | 2\nK:G\nV:1\nV:2 clef=bass\n[V:1] G A B | c3 | [K:D] d e f | d3 |]\n[V:2] G,3 | C3 | [K:D] D,3 | D,3 |]\n';

  // Two lines of text for each voice, so that the notes of one do not stand together.
  const LONG = `${TWO.replace(/^\[V.*\n/gm, '').replace(/ \|\]/g, ' |')}[V:1] G A B | c3 | d e f | d3 |
[V:2] G,3 | C3 | D,3 | D,3 |
[V:1] G B d | "Am"c2 B | A3 | G3 |]
[V:2] G,3 | A,3 | D,3 | G,3 |]
`;

  it('is left to the drawing library only where it does that well', () => {
    expect(wrapsWell(PLAIN)).toBe(true);
    expect(wrapsWell(TWO)).toBe(false);
    expect(wrapsWell('X:1\nM:4/4\nK:C\nC4 | [M:3/4] C3 |]\n')).toBe(false);
    expect(wrapsWell('X:1\nM:4/4\nK:C\nC4 |\nK:G\nG4 |]\n')).toBe(false);
  });

  it('puts each note where it was told, and knows where it stands now', () => {
    for (const text of [PLAIN, TWO, LONG]) {
      const { places } = readPlaced(text);
      const cut = relining(text);
      const { abc, charAt } = cut([0, 1, 3]);
      const lines = abc.split('\n').filter((line) => /^(\[V:1\]|["A-Ga-g])/.test(line));
      expect(lines).toHaveLength(3);
      const now = readPlaced(abc).places;
      // (The library counts the blank and the chord letter before a note as part of it.)
      const head = (char: number) => char + /^ *("[^"]*")?/.exec(abc.slice(char))![0].length;
      places.forEach((voice, v) =>
        voice.forEach((bar, b) =>
          bar.forEach((char, e) => {
            expect(head(charAt(char)!)).toBe(head(now[v]![b]![e]!));
            expect(charAt(char + 1)).toBe(charAt(char));
          }),
        ),
      );
      expect(charAt(0)).toBeNull();
    }
  });

  it('changes nothing that sounds, whatever the page and wherever it is cut', () => {
    const at = dice(13);
    for (let seed = 1; seed <= 60; seed += 1) {
      const { abc } = writeSheet(madeUpSheet(seed));
      const starts = [0];
      const { bars } = readAbc(abc);
      for (let bar = 1; bar < bars.length; bar += 1) if (at() < 0.4) starts.push(bar);
      expect(sounding(readAbc(relining(abc)(starts).abc)), `sheet ${seed}`).toEqual(
        sounding(readAbc(abc)),
      );
    }
  });

  it('keeps a page without a name without one, and an open end open', () => {
    const { abc } = relining('X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G2 [|]\n')([0, 1]);
    expect(abc).not.toMatch(/^T:/m);
    expect(abc.trimEnd().endsWith('[|]')).toBe(true);
  });
});
