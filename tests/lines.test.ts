import { describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { lineStartsAsWritten, relining } from '../src/engine/score/lines';
import { someBars, sounding } from '../src/engine/score/sheet';
import { madeUpSheet } from './helpers/sheets';

// A page is as wide as the screen it is shown on. Its lines are broken for
// that width, and what holds in a line is said at its beginning again.

const same = (count: number, width: number) => Array.from({ length: count }, () => width);

describe('a page that is being written', () => {
  it('holds as many bars on a line as fit, up to four', () => {
    expect(lineStartsAsWritten(same(9, 1), 400)).toEqual([0, 4, 8]);
    expect(lineStartsAsWritten([200, 200, 130, 130, 140, 400], 400)).toEqual([0, 2, 5]);
    // A bar that is too wide has a line to itself.
    expect(lineStartsAsWritten([100, 100, 900, 100, 100], 400)).toEqual([0, 2, 3]);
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
  it('changes nothing that sounds, whatever the page and wherever it is cut', () => {
    const at = dice(13);
    for (let seed = 1; seed <= 60; seed += 1) {
      const { abc } = writeSheet(madeUpSheet(seed));
      const starts = [0];
      const { bars } = readAbc(abc);
      for (let bar = 1; bar < bars.length; bar += 1) if (at() < 0.4) starts.push(bar);
      expect(sounding(readAbc(relining(abc).set(starts).abc)), `sheet ${seed}`).toEqual(
        sounding(readAbc(abc)),
      );
    }
  });

  it('says where the words over the notes are, in the order in which they are come to', () => {
    const abc =
      'X:1\nM:4/4\nL:1/4\n%%score 1 | 2\nK:C\nV:1\nV:2 clef=bass\n[V:1] C "^dolce"D E F | "^rit."G4 |]\n[V:2] "^con sordino"C,4 | C,4 |]\n';
    const { said } = relining(abc);
    expect(said.map(({ text }) => text)).toEqual(['con sordino', 'dolce', 'rit.']);
    expect(said.map(({ char }) => abc.slice(char).match(/"\^([^"]*)"/)![1])).toEqual(
      said.map(({ text }) => text),
    );
  });

  it('keeps a page without a name without one, and an open end open', () => {
    const { abc } = relining('X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G2 [|]\n').set([0, 1]);
    expect(abc).not.toMatch(/^T:/m);
    expect(abc.trimEnd().endsWith('[|]')).toBe(true);
  });

  it('ends some bars of a piece that goes on with the line that stands there', () => {
    const sheet = readAbc('X:1\nM:4/4\nL:1/4\nK:C\nC D E F | G4 || c4 :| E4 | C4 |]\n');
    const endOf = (bars: number, starts: readonly number[]) => {
      const some = someBars(sheet, 0, bars - 1);
      const written = writeSheet(some, { bare: true, goesOn: bars < sheet.bars.length });
      const { abc } = relining(written.abc).set(starts);
      return /\S+$/.exec(abc.trimEnd())![0];
    };
    expect([1, 2, 3, 4, 5].map((bars) => endOf(bars, [0]))).toEqual(['|', '||', ':|', '|', '|]']);
    expect(endOf(4, [0, 2])).toBe('|');
  });
});
