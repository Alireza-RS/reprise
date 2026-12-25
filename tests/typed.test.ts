// ABC text while it is typed: what is read from it, what is said about it, and
// that the signs the app explains mean what it says they mean.

import { describe, expect, it } from 'vitest';
import { warningsIn } from '../src/engine/score/abc';
import { TICKS_PER_QUARTER } from '../src/engine/score/score';
import { sounding, type Sheet } from '../src/engine/score/sheet';
import { eventAt, LINES, readTyped, SIGNS, unevenness } from '../src/features/songs/typed';

/** The notes that sound, each with its key, when it begins and how long it is, counted in eighths. */
const notes = (sheet: Sheet | null) =>
  sounding(sheet!).map((note) => [
    note.midi,
    (2 * note.start) / TICKS_PER_QUARTER,
    (2 * note.dur) / TICKS_PER_QUARTER,
  ]);
const HEAD = 'X:1\nM:4/4\nL:1/8\nK:C\n';
const says = (text: string) => readTyped(text).remarks.map((remark) => remark.says);

describe('what is typed', () => {
  it('is a page of music as soon as there is a note in it', () => {
    const text = `${HEAD}C2 E2 G2 c2 | z4 "F"[FAc]4 |]`;
    const { sheet, remarks, places } = readTyped(text);
    expect(remarks).toEqual([]);
    expect(notes(sheet)).toEqual([
      [60, 0, 2],
      [64, 2, 2],
      [67, 4, 2],
      [72, 6, 2],
      [65, 12, 4],
      [69, 12, 4],
      [72, 12, 4],
    ]);
    expect(sheet!.bars[1]!.voices[0]![1]!.chord).toBe('F');
    // Where each of them stands in the text.
    const signs = places[0]!.map((bar) => bar.map((at) => text.slice(at).split(' ')[0]));
    expect(signs).toEqual([
      ['C2', 'E2', 'G2', 'c2'],
      ['z4', '"F"[FAc]4'],
    ]);
  });

  it('says what is missing while there is no music in it', () => {
    expect(readTyped('').sheet).toBeNull();
    expect(says('')).toEqual([
      'It has no key yet. The last line before the notes begins with K: and names it, like K:C.',
    ]);
    expect(says('C D E F')).toHaveLength(1);
    expect(says('X:1\nT:About K: and L:\nC D E F')[0]).toMatch(/^It has no key yet/);
    expect(says(HEAD)).toEqual(['There is no note in it yet.']);
    expect(readTyped(`${HEAD}z8 |`).sheet).toBeNull();
    // One thing at a time: a fault in the head is said beside the missing notes.
    expect(says(`X:1\nM:4/x\nK:C\n`)[0]).toBe('Line 2: A time is written like M:3/4.');
  });

  it('names what it cannot read by its line, once, and leads to it', () => {
    const text = `${HEAD}C2 ? E2 G2 c2 |\n"Am A8 | [CEG4 | {gab |`;
    const { remarks } = readTyped(text);
    expect(remarks[0]).toEqual({
      says: 'Line 5: “?” means nothing there and is left out.',
      at: text.indexOf('?'),
    });
    const [, quote, bracket, brace] = remarks;
    expect(quote!.says).toBe(
      'Line 6: A chord letter begins with " and needs a " after it as well.',
    );
    expect(text[quote!.at!]).toBe('"');
    expect(bracket!.says).toBe(
      'Line 6: Notes that sound together begin with [ and need a ] after them.',
    );
    expect(brace!.says).toBe(
      'Line 6: Small notes before a note begin with { and need a } after them.',
    );
    // The reader has three complaints about that brace.
    const spots = remarks.filter((remark) => remark.at === text.indexOf('{'));
    expect(warningsIn(text).length).toBeGreaterThan(4);
    expect(spots).toHaveLength(1);
    expect(says(`${HEAD}!wobble!C8 |`)).toEqual(['Line 5: There is no sign called “wobble”.']);
    // Whatever else it finds, no message is empty and none shows the reader’s own words for it.
    for (const strange of [
      '$',
      '%%nonsense 3\n',
      'V:1 stem=sideways\n',
      '(3',
      'K:H\n',
      '[r:x',
      '&&&',
    ])
      for (const one of says(`${HEAD}C8 | ${strange}`))
        expect(one).not.toMatch(/undefined|<|span|Unknown|Expected|Music Line/);
  });

  it('counts the bars, as the page does when it is finished', () => {
    const text = `${HEAD}C2 D2 E2 F2 | G2 A2 B2 | c2 d2 e2 f2 g2 | c8 |]`;
    const { remarks } = readTyped(text);
    expect(remarks).toEqual([
      { says: 'Bar 2 is one beat short.', at: text.indexOf('G2') },
      { says: 'Bar 3 has one beat too many.', at: text.indexOf('c2') },
    ]);
    // A short bar at the beginning is an upbeat, and the last one may be short because of it.
    expect(says(`${HEAD}G2 | C2 D2 E2 F2 | c6 |]`)).toEqual([]);
    expect([0.5, 1, 2, 1 / 3, -0.5, -1.5].map(unevenness)).toEqual([
      'has half a beat too many',
      'has one beat too many',
      'has 2 beats too many',
      'has 0.33 beats too many',
      'is half a beat short',
      'is 1.5 beats short',
    ]);
  });

  it('is told apart by the hands where there are two', () => {
    const text = `X:1\nM:2/4\nL:1/8\nK:C\nV:1\nV:2 clef=bass\n[V:1] c4 | e4 |]\n[V:2] C,2 E,2 | G,4 |]\n`;
    const { places } = readTyped(text);
    const at = (sign: string, behind = 0) => eventAt(places, text.indexOf(sign) + behind);
    expect(at('c4 |')).toEqual([0, 0, 0]);
    expect(at('e4')).toEqual([0, 1, 0]);
    expect(at('E,2')).toEqual([1, 0, 1]);
    // Behind a note, and before the next one, it is still that note.
    expect(at('E,2', 3)).toEqual([1, 0, 1]);
    expect(at('G,4', -1)).toEqual([1, 0, 1]);
    expect(eventAt(places, 9999)).toEqual([1, 1, 0]);
    // In the head there is none.
    expect(at('K:C')).toBeNull();
    expect(eventAt([], 5)).toBeNull();
  });
});

describe('the signs that are explained', () => {
  const read = (example: string) => notes(readTyped(`${HEAD}${example}`).sheet);
  const [C, D, E] = [60, 62, 64];
  /** What each example comes to, as key, beginning and length in eighths. */
  const MEANT: Record<string, number[][]> = {
    'C D E': [C, D, E].map((midi, i) => [midi, i, 1]),
    'c d e': [C, D, E].map((midi, i) => [midi + 12, i, 1]),
    'C, D, E,': [C, D, E].map((midi, i) => [midi - 12, i, 1]),
    '^F _B =B': [
      [66, 0, 1],
      [70, 1, 1],
      [71, 2, 1],
    ],
    'C C2 C3 C/': [
      [C, 0, 1],
      [C, 1, 2],
      [C, 3, 3],
      [C, 6, 0.5],
    ],
    'C4 | D4': [
      [C, 0, 4],
      [D, 4, 4],
    ],
    '"Am"A4': [[69, 0, 4]],
    '[CEG]4': [C, E, 67].map((midi) => [midi, 0, 4]),
    '(3CDE': [C, D, E].map((midi, i) => [midi, (2 * i) / 3, 2 / 3]),
    'C4- | C4': [[C, 0, 8]],
  };

  it('mean what is said of them', () => {
    for (const [example, meant] of Object.entries(MEANT)) {
      expect(SIGNS.map((sign) => sign.example)).toContain(example);
      const found = read(example);
      expect(found, example).toHaveLength(meant.length);
      found.forEach((note, i) =>
        note.forEach((n, k) => expect(n, example).toBeCloseTo(meant[i]![k]!, 5)),
      );
    }
    expect(readTyped(`${HEAD}"Am"A4`).sheet!.bars[0]!.voices[0]![0]!.chord).toBe('Am');
    // A rest has no sound, and takes its time.
    expect(read('z z2 C')).toEqual([[C, 3, 1]]);
    const twice = readTyped(`${HEAD}|: C4 :|`).sheet!.bars[0]!;
    expect([twice.opens, twice.closes]).toEqual([true, true]);
    // One octave higher still, as the words beside c d e say.
    expect(read("c' d' e'").map(([midi]) => midi)).toEqual([84, 86, 88]);
  });

  it('every one of them is checked here, and none of them is found fault with', () => {
    const others = ['z z2', '|: C4 :|'];
    expect(SIGNS.map((sign) => sign.example).sort()).toEqual(
      [...Object.keys(MEANT), ...others].sort(),
    );
    for (const { example } of SIGNS) expect(warningsIn(`${HEAD}${example}`), example).toEqual([]);
  });

  it('so do the lines of the head', () => {
    expect(LINES.map((line) => line.example)).toEqual([
      'M:3/4',
      'L:1/8',
      'Q:1/4=90',
      'K:G',
      'w: hel-lo',
    ]);
    const { sheet, remarks } = readTyped('X:1\nM:3/4\nL:1/8\nQ:1/4=90\nK:G\nF3 G3 |]\nw: hel-lo\n');
    expect(remarks).toEqual([]);
    expect(sheet).toMatchObject({ meter: { num: 3, den: 4 }, tempo: 90 });
    // The key makes the F sharp.
    expect(notes(sheet)).toEqual([
      [66, 0, 3],
      [67, 3, 3],
    ]);
    expect(sheet!.bars[0]!.voices[0]!.map((event) => event.word)).toEqual(['hel', 'lo']);
    expect(readTyped('X:1\nK:Gm\nB').sheet!.key.mode).toBe('minor');
    expect(notes(readTyped('X:1\nL:1/8\nK:Gm\nB').sheet)).toEqual([[70, 0, 1]]);
  });
});
