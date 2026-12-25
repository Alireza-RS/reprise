// Chord sheets of the learner's own: when their lines are sung, how long their
// chords last, where they are at home, and what stays known when the text is
// changed. All words are made up.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chartOf, readBook } from '../src/engine/charts/book';
import { barLong, barsOf, beatOf, type Chart } from '../src/engine/charts/chart';
import { homesOf } from '../src/engine/charts/home';
import { barFrom, lengthsOf, whenOf, type When } from '../src/engine/charts/lengths';
import {
  asOwnSheet,
  knownIn,
  linesOf,
  nameOf,
  openSheet,
  type OwnSheet,
} from '../src/engine/charts/own';
import { readSheet, type SheetLine } from '../src/engine/charts/sheet';
import { isSameSong, secondAt, whenSung, type Sung } from '../src/engine/lyrics/align';
import type { Key } from '../src/engine/music/scales';
import { pairUp } from '../src/engine/pairs';
import { dieOf, sheetOf } from './helpers/chord-sheets';

/** Where nobody knows when a line is sung. */
const none = (lines: readonly SheetLine[]): When[] =>
  lines.map(({ chords }) => ({ from: null, chords: chords.map(() => null) }));
const HITS = readBook(
  readFileSync(new URL('../borrowed/billboard/charts.txt', import.meta.url), 'utf8'),
).map(chartOf);

const linesIn = (text: string) => linesOf(readSheet(text)).map(({ line }) => line);
const FOUR = { num: 4, den: 4 };
const own = (text: string, more: Partial<OwnSheet> = {}): OwnSheet => ({
  title: 'A song',
  by: 'Nobody',
  text,
  lines: [],
  added: '2026-12-25',
  ...more,
});
const keyName = ({ tonic, mode }: Key) =>
  tonic.letter +
  '#'.repeat(Math.max(0, tonic.alter)) +
  'b'.repeat(Math.max(0, -tonic.alter)) +
  (mode === 'minor' ? 'm' : '');
/** "G . C D | G . . .": what each beat of each bar has. */
const beats = (chart: Chart) =>
  barsOf(chart).map(({ spans, from, long }) => {
    const out: string[] = [];
    for (let at = from; at < from + long; at += 2) {
      const span = spans.findLast((one) => one.from <= at)!;
      out.push(span.from === at ? (span.symbol ?? '-') : '.');
    }
    return out.join(' ');
  });

describe('two lists side by side', () => {
  const pairs = (a: string, b: string) =>
    pairUp(a.length, b.length, (i, k) => (a[i] === b[k] ? 1 : 0))
      .map(([i, k]) => `${a[i]}${i}${k}`)
      .join(' ');
  it('are paired in their order, with as many pairs as there can be', () => {
    expect(pairs('abcd', 'abcd')).toBe('a00 b11 c22 d33');
    expect(pairs('axbycz', 'abc')).toBe('a00 b21 c42');
    expect(pairs('abc', 'xaxbxc')).toBe('a01 b13 c25');
    expect(pairs('ba', 'ab')).toMatch(/^(a10|b01)$/);
    expect(pairs('', 'ab')).toBe('');
    expect(pairs('ab', '')).toBe('');
    expect(pairs('ab', 'cd')).toBe('');
  });
  it('are paired early where several ways are equally good', () => {
    expect(pairs('a', 'aaa')).toBe('a00');
    expect(pairs('aaa', 'a')).toBe('a00');
  });
});

describe('when each word is sung', () => {
  const timed = [
    { at: 10, words: 'Typed on a table' },
    { at: 14, words: 'nobody heard it' },
    { at: 18, words: '' },
    { at: 30, words: 'Typed on a table' },
    { at: 34, words: 'nobody cared' },
  ];
  const begins = ({ lines }: Sung) => lines.map((line) => line[0]?.second ?? null);

  it('is told by a text whose lines have seconds', () => {
    expect(begins(whenSung(['Typed on a table', 'nobody heard it'], timed))).toEqual([10, 14]);
    // Between the beginnings of two lines the words are spread by their syllables.
    const [first] = whenSung(['Typed on a table'], timed).lines;
    expect(first!.map(({ letter }) => letter)).toEqual([0, 6, 9, 11]);
    const seconds = first!.map(({ second }) => second);
    expect(seconds).toEqual([...seconds].sort((a, b) => a - b));
    expect(seconds.at(-1)!).toBeGreaterThan(11);
    expect(seconds.at(-1)!).toBeLessThan(14);
  });
  it('is not told where there is nothing to compare', () => {
    expect(whenSung(['', '(...)'], timed)).toEqual({ lines: [[], []], same: 0 });
    expect(whenSung(['Typed on a table'], [])).toEqual({ lines: [[]], same: 0 });
    expect(whenSung([], timed)).toEqual({ lines: [], same: 0 });
  });
  it('does not matter where the lines are broken, or how they are written', () => {
    const all = whenSung(['typed ON a', 'Table, nobody', '(heard it!)'], timed).lines;
    expect(all.map((line) => line.length)).toEqual([3, 2, 2]);
    expect(all[1]![1]!.second).toBe(14);
    // A wrong letter, a lost end, an accent.
    const wrong = whenSung(['Typd on a tablé', 'nobodys herd it'], timed).lines;
    expect(wrong.map((line) => line.length)).toEqual([4, 3]);
    // One word for the other: so much may differ, and no more.
    const isFound = (mine: string, theirs: string) =>
      whenSung([mine], [{ at: 3, words: theirs }]).lines[0]!.length > 0;
    for (const [mine, theirs] of [
      ['walk', 'walked'],
      ['talking', 'talkin'],
      ['man', 'men'],
      ['colour', 'color'],
    ] as const)
      expect([isFound(mine, theirs), isFound(theirs, mine)], mine).toEqual([true, true]);
    for (const [mine, theirs] of [
      ['walk', 'walking'],
      ['is', 'it'],
      ['table', 'tall'],
      ['shine', 'spider'],
    ] as const)
      expect([isFound(mine, theirs), isFound(theirs, mine)], mine).toEqual([false, false]);
  });
  it('is not told for a line that nobody has written down, and the others keep their seconds', () => {
    const all = whenSung(['Typed on a table', 'zig zag zug', 'nobody heard it'], timed);
    expect(begins(all)).toEqual([10, null, 14]);
    expect(begins(whenSung(['zig zag'], timed))).toEqual([null]);
    expect(begins(whenSung(['Typed'], []))).toEqual([null]);
    expect(begins(whenSung(['', '…'], timed))).toEqual([null, null]);
  });
  it('is the first time for words that come twice, unless what follows says otherwise', () => {
    expect(begins(whenSung(['Typed on a table'], timed))).toEqual([10]);
    expect(begins(whenSung(['Typed on a table', 'nobody cared'], timed))).toEqual([30, 34]);
  });
  it('is moved as a whole', () => {
    expect(begins(whenSung(['Typed on a table'], timed, 1.5))).toEqual([11.5]);
  });
  it('is not taken from a word that is in every song', () => {
    const sung = whenSung(['and four words more', 'and so on', 'on a table'], timed);
    // Of the first line only one word in four was found, of the second one in three.
    const [first, second, third] = sung.lines;
    expect(first).toEqual([]);
    expect(second!.length + third!.length).toBeGreaterThan(2);
    const and = [{ at: 3, words: 'and' }];
    expect(whenSung(['and four words more'], and).lines).toEqual([[]]);
    expect(whenSung(['and so on'], and).lines).toEqual([[{ letter: 0, second: 3 }]]);
  });
  it('is not believed where the text belongs to another song', () => {
    const song = [
      'the kettle and the spoon',
      'I wash them in the sink',
      'and you put them on the shelf',
      'the kettle and the spoon',
    ];
    const other = [
      { at: 1, words: 'I walk the hill and you' },
      { at: 5, words: 'walk the other way' },
      { at: 9, words: 'and then I turn on the light' },
    ];
    // Some of its words are found, for they are everywhere. But no three of them in a row.
    const found = whenSung(song, other);
    expect(found.lines.flat().length).toBeGreaterThan(3);
    expect(found.same).toBe(0);
    expect(isSameSong(found)).toBe(false);
    // Somebody has written down only one line of it, and that not quite: that is enough.
    const part = whenSung(song, [{ at: 4, words: 'I wash them in a sink' }]);
    expect(part.same).toBeCloseTo(4 / 23, 2);
    expect(isSameSong(part)).toBe(true);
    expect(
      whenSung(
        song,
        song.map((words, i) => ({ at: 4 * i, words })),
      ).same,
    ).toBe(1);
    expect(isSameSong(whenSung(song, []))).toBe(false);
    expect(isSameSong(whenSung([''], other))).toBe(false);
  });
  it('can be asked for any letter of a line', () => {
    const words = [
      { letter: 4, second: 10 },
      { letter: 14, second: 12 },
    ];
    expect(secondAt(words, 4)).toBe(10);
    expect(secondAt(words, 9)).toBe(11);
    expect(secondAt(words, 14)).toBe(12);
    expect(secondAt(words, 0)).toBeCloseTo(9.2);
    expect(secondAt(words, 19)).toBe(13);
    expect(secondAt([{ letter: 5, second: 7 }], 5)).toBe(7);
    expect(secondAt([{ letter: 5, second: 7 }], 10)!).toBeGreaterThan(7);
    expect(secondAt([], 3)).toBeNull();
  });
});

describe('when a line begins', () => {
  const words = [
    { letter: 0, second: 20 },
    { letter: 20, second: 24 },
  ];
  const line = (chords: [string, number][]): SheetLine => ({
    words: 'typed on a table here',
    chords: chords.map(([symbol, at]) => ({ symbol, at })),
    bars: null,
    beats: null,
  });
  it('is when its first chord is struck', () => {
    expect(
      whenOf(
        line([
          ['G', 0],
          ['C', 10],
        ]),
        words,
      ),
    ).toEqual({ from: 20, chords: [20, 22] });
    // A few words may lead into it.
    expect(
      whenOf(
        line([
          ['G', 4],
          ['C', 10],
        ]),
        words,
      ).from,
    ).toBeCloseTo(20.8);
  });
  it('is when the first word is sung, where the chord before still sounds', () => {
    expect(whenOf(line([['G', 10]]), words)).toEqual({ from: 20, chords: [22] });
    expect(whenOf(line([]), words)).toEqual({ from: 20, chords: [] });
  });
  it('is before the first word, where the chord stands before it', () => {
    const { from, chords } = whenOf(
      line([
        ['G', -3],
        ['C', 0],
      ]),
      words,
    );
    expect(from!).toBeLessThan(20);
    expect(from!).toBeGreaterThan(18);
    expect(chords).toEqual([from, 20]);
  });
  it('is not known for what comes after the words, or without any', () => {
    expect(
      whenOf(
        line([
          ['G', 0],
          ['C', 24],
        ]),
        words,
      ).chords,
    ).toEqual([20, null]);
    expect(whenOf(line([['G', 0]]), [])).toEqual({ from: null, chords: [null] });
  });
});

describe('how long a bar lasts', () => {
  const at = (...seconds: (number | null)[]): When[] =>
    seconds.map((from) => ({ from, chords: [from] }));
  it('comes out of the times between the lines', () => {
    const bar = barFrom(at(5, 13, 21, 29, 33, 41, 49, 57));
    expect(bar!).toBeCloseTo(2, 1);
    // Four and two bars of 2.4 seconds, sung a little early and late.
    const uneven = barFrom(at(7, 16.7, 26.3, 35.7, 45.5, 50.1, 59.9, 69.5, 78.9));
    expect(uneven!).toBeGreaterThan(2.34);
    expect(uneven!).toBeLessThan(2.46);
  });
  it('is not guessed from a few lines, nor across a gap', () => {
    expect(barFrom(at(5, 13, 21))).toBeNull();
    // Four times between lines are too few, and five are enough.
    expect(barFrom(at(5, 13, 21, 29, 37))).toBeNull();
    expect(barFrom(at(5, 13, 21, 29, 37, 45))!).toBeCloseTo(2, 1);
    expect(barFrom([])).toBeNull();
    expect(barFrom(at(5, null, 21, null, 37, null, 53, null, 69))).toBeNull();
  });
});

describe('how long the chords last', () => {
  const by = (text: string, meter = FOUR) => {
    const lines = linesIn(text);
    return lengthsOf(lines, none(lines), meter, null);
  };
  it('is as the sheet says, where it says so', () => {
    expect(by('| G | C D | % | G . . D |')).toEqual([
      { bars: 4, begins: [0, 4, 6, 8, 10, 12, 15] },
    ]);
    expect(by('G / / / C / D /')).toEqual([{ bars: 2, begins: [0, 4, 6] }]);
    // Three to a bar of four: the first has two beats.
    expect(by('| G C D | G |')).toEqual([{ bars: 2, begins: [0, 2, 3, 4] }]);
    expect(by('| G C D | G |', { num: 3, den: 4 })).toEqual([{ bars: 2, begins: [0, 1, 2, 3] }]);
    expect(by('| G C | G |', { num: 6, den: 8 })).toEqual([{ bars: 2, begins: [0, 1, 2] }]);
  });
  it('is one bar each for four chords, and two bars for a line with one or two', () => {
    expect(by('G   D   Em   C')).toEqual([{ bars: 4, begins: [0, 4, 8, 12] }]);
    expect(by('G        D\ntyped on a table')).toEqual([{ bars: 2, begins: [0, 4] }]);
    expect(by('G\ntyped on a table')).toEqual([{ bars: 2, begins: [0] }]);
    expect(by('G D G D G D G D G D')[0]!.bars).toBe(8);
  });
  it('is told by where they stand over the words, when nothing else is known', () => {
    expect(by('G       D      C\ntyped typed typed typed')).toEqual([
      { bars: 4, begins: [0, 4, 8] },
    ]);
    expect(by('G    D             C\ntyped typed typed typed')[0]!.begins).toEqual([0, 4, 12]);
  });
  it('is shared evenly by more chords than there are beats', () => {
    const [line] = by('| G | C |\nG D A E G D A E G D A E G D A E G D A E');
    expect(line!.begins).toEqual([0, 4]);
    const lines = linesIn('G D A E G D A E');
    expect(
      lengthsOf(lines, [{ from: 0, chords: [] }], FOUR, 2, [{ bars: 1, begins: [] }])[0]!.begins,
    ).toEqual([]);
    const said = lengthsOf(
      linesIn('typed\n| A |\nG D A E G D A E\ntyped'),
      none(linesIn('typed\n| A |\nG D A E G D A E\ntyped')),
      { num: 1, den: 4 },
      null,
    );
    for (const { begins, bars } of said)
      for (const [i, at] of begins.entries()) {
        expect(at).toBeGreaterThanOrEqual(i === 0 ? 0 : begins[i - 1]!);
        expect(at).toBeLessThan(bars);
      }
  });
  const known = (text: string, ...from: (number | null)[]) => {
    const lines = linesIn(text);
    return lengthsOf(
      lines,
      lines.map((_, i) => ({ from: from[i] ?? null, chords: [] })),
      FOUR,
      2,
    ).map(({ bars }) => bars);
  };
  it('comes out of the seconds of the lines, where these are known', () => {
    const verse = 'G\nla la la\nC\nlo lo lo\nD\nli li li';
    expect(known(verse, 10, 18.2, 22.1).slice(0, 2)).toEqual([4, 2]);
    // What is played between two lines that are sung gets the bars that are left.
    const played = 'G\nla la la\nD   A\nG\nla la la';
    expect(known(played, 10, null, 26).slice(0, 2)).toEqual([4, 4]);
    expect(known(played, 10, null, 22).slice(0, 2)).toEqual([2, 4]);
  });
  it('is the same for lines with the same chords, though one of them seems to be off', () => {
    const line = 'G      C\nla la la la\n';
    expect(known(line.repeat(5), 10, 18, 26.9, 34, 42)).toEqual([4, 4, 4, 4, 4]);
    // Unless it is off by too much: then something else is played after it.
    expect(known(line.repeat(5), 10, 18, 26, 38, 46)).toEqual([4, 4, 6, 4, 4]);
  });
  it('is what is usual in the song, for a line that nobody knows the second of', () => {
    // As long as the others with its chords, though six beats fewer than most songs have.
    const three = 'G      C\nla la la la\n';
    expect(known(three.repeat(5), 10, 16, 22, 28)).toEqual([3, 3, 3, 3, 3]);
    // With chords of its own it has as many bars as most of those that are sung. What is played has its own number.
    const short = three.repeat(5);
    const times = [10, 14, 18, 22, 26];
    expect(known(`${short}Am    B7    E\nlo lo lo lo`, ...times).slice(0, 4)).toEqual([2, 2, 2, 2]);
    expect(known(`${short}Am    B7    E\nlo lo lo lo`, ...times).at(-1)).toBe(2);
    expect(known(`${short}\n[Solo]\nAm    B7    E`, ...times).at(-1)).toBe(4);
  });
  it('is one beat for each of two chords in a bar of two', () => {
    const lines = linesIn('G      C\nla la la la\n'.repeat(3));
    const whens = lines.map((_, i) => ({ from: 10 + i, chords: [10 + i, 10.5 + i] }));
    expect(lengthsOf(lines, whens, { num: 2, den: 4 }, 1).slice(0, 2)).toEqual([
      { bars: 1, begins: [0, 1] },
      { bars: 1, begins: [0, 1] },
    ]);
  });
  it('puts a chord on the beat that is likely near the word it stands over', () => {
    const place = (...chords: (number | null)[]) =>
      lengthsOf(
        linesIn(`${chords.map((_, i) => 'GCDA'[i]).join('    ')}\nla la la la la la la la`),
        [{ from: 10, chords }],
        FOUR,
        2,
      )[0]!;
    const one = place(10, 14.3, 16.2);
    expect(one.bars).toBe(4);
    expect(one.begins).toEqual([0, 8, 12]);
    // In the middle of a bar, where there are two in it.
    expect(place(10, 12, 13.1, 14).begins).toEqual([0, 4, 6, 8]);
    // Where the first chord comes late, the one before goes on.
    expect(place(12, 14, 16).begins).toEqual([4, 8, 12]);
    // After the last word, where nobody knows when, they lie as chords mostly do.
    const after = linesIn('G   C   D   A\nla la');
    expect(
      lengthsOf(after, [{ from: 10, chords: [10, 12, null, null] }], FOUR, 2)[0]!.begins,
    ).toEqual([0, 4, 8, 12]);
  });
  it('is as somebody has said, before all else', () => {
    const lines = linesIn('| G | C |\nG   D   Em   C');
    const said = [
      { bars: 3, begins: [0, 8] },
      { bars: 2, begins: [0, 2, 4, 6] },
    ];
    expect(lengthsOf(lines, none(lines), FOUR, null, said)).toEqual(said);
    expect(lengthsOf(lines, none(lines), FOUR, null, [undefined, said[1]])[0]!.bars).toBe(2);
  });
});

describe('where a song is at home', () => {
  const homes = (text: string) => homesOf(openSheet('own-1', own(text)).chart);
  const first = (text: string) => keyName(homes(text)[0]!.key);
  it('is found from its chords', () => {
    expect(first('| C | F | G7 | C |')).toBe('C');
    expect(first('| Am | Dm | E7 | Am |')).toBe('Am');
    expect(first('| D | A | Bm | G | D | A | D |')).toBe('D');
    expect(first('| Cm | Fm | G7 | Cm |')).toBe('Cm');
  });
  it('is called as the chords are called, and with few signs', () => {
    expect(first('| Bb | Eb | F7 | Bb |')).toBe('Bb');
    expect(first('| A# | D# | F7 | A# |')).toBe('Bb');
    expect(first('| C#m | F#m | G#7 | C#m |')).toBe('C#m');
    expect(first('| Ebm | Abm | Bb7 | Ebm |')).toBe('Ebm');
    expect(first('| F# | B | C#7 | F# |')).toBe('F#');
    // Seven signs can still be written down, eight cannot.
    expect(first('| C# | F# | G#7 | C# |')).toBe('C#');
    expect(first('| G# | C# | D#7 | G# |')).toBe('Ab');
    expect(first('| Abm | Dbm | Eb7 | Abm |')).toBe('Abm');
  });
  it('is found and called rightly even where its own chord is never played', () => {
    // Only the chords on the fourth and the fifth note, which lean on it.
    for (const [four, five, home] of [
      ['F', 'G7', 'C'],
      ['Gb', 'Ab7', 'Db'],
      ['G', 'A7', 'D'],
      ['Ab', 'Bb7', 'Eb'],
      ['A', 'B7', 'E'],
      ['Bb', 'C7', 'F'],
      ['B', 'C#7', 'F#'],
      ['C', 'D7', 'G'],
      ['Db', 'Eb7', 'Ab'],
      ['D', 'E7', 'A'],
      ['Eb', 'F7', 'Bb'],
      ['E', 'F#7', 'B'],
    ] as const) {
      const names = homes(`| ${four} | ${five} | ${four} | ${five} |`).map(({ key }) =>
        keyName(key),
      );
      expect(names, home).toContain(home);
    }
  });
  it('is major where a chord has both thirds, as in the blues', () => {
    expect(first('| E7#9 | A7 | B7 | E7#9 |')).toBe('E');
  });
  it('comes with others that it might be, and how sure each of them is', () => {
    const all = homes('| C | F | G7 | C |');
    expect(all).toHaveLength(3);
    expect(all[0]!.sure).toBeGreaterThan(0.8);
    expect(all.map(({ sure }) => sure)).toEqual(all.map(({ sure }) => sure).sort((a, b) => b - a));
    // These four go round in countless songs, in G as well as in E minor.
    const round = homes('| Em | C | G | D | Em | C | G | D |');
    expect(
      round
        .slice(0, 2)
        .map(({ key }) => keyName(key))
        .sort(),
    ).toEqual(['Em', 'G']);
    expect(round[0]!.sure).toBeLessThan(0.9);
    expect(homesOf({ ...openSheet('own-1', own('| C |')).chart, parts: [] })).toEqual([]);
  });
  it('is right for nearly nine of ten hits, and for nearly all of those it is sure about', () => {
    let [all, right, sure, surely, among] = [0, 0, 0, 0, 0];
    for (const hit of HITS) {
      if (hit.parts.some(({ lines }) => lines.some(({ key }) => key !== hit.key))) continue;
      const its = homesOf(hit);
      const isRight = keyName(its[0]!.key) === keyName(hit.key);
      all += 1;
      right += Number(isRight);
      among += Number(its.some(({ key }) => keyName(key) === keyName(hit.key)));
      if (its[0]!.sure < 0.8) continue;
      sure += 1;
      surely += Number(isRight);
    }
    // The charts never change, so whatever changes one of the signs shows here.
    expect({ all, right, among, sure, surely }).toEqual({
      all: 674,
      right: 592,
      among: 657,
      sure: 492,
      surely: 476,
    });
  });
});

describe('the chart of a sheet', () => {
  it('has whole bars, and a line that begins without a chord goes on with the last one', () => {
    const { chart } = openSheet(
      'own-1',
      own('[Verse]\nG        C\nla la la la\n         D\nla la la la'),
    );
    expect(chart.parts).toHaveLength(1);
    expect(beats(chart)).toEqual(['G . . .', 'C . . .', 'C . . .', 'D . . .']);
    expect(chart.parts[0]!.lines.map(({ words }) => words)).toEqual(['la la la la', 'la la la la']);
    expect(chart.parts[0]!.lines.map(({ leads }) => leads)).toEqual([['voice'], ['voice']]);
  });
  it('is played at a usual speed where nobody knows the right one', () => {
    const { chart, tempo } = openSheet('own-1', own('| G | C |'));
    expect(tempo).toBeNull();
    // A hundred beats a minute.
    expect(chart.seconds).toBeCloseTo(4.8);
    expect(openSheet('own-1', own('')).chart.seconds).toBe(0);
  });
  it('names its parts, counts them, and gives the same letter to the same music', () => {
    const { chart } = openSheet(
      'own-1',
      own(
        '[Intro]\nG C\n[Verse 1]\nG\nla la\n[Chorus]\nC D\nlo lo\n[Verse 2]\nG\nli li\n[Chorus]\n[Outro]\nG C',
      ),
    );
    expect(chart.parts.map(({ letter, name, count }) => `${letter} ${name} ${count}`)).toEqual([
      'A intro null',
      'B verse 1',
      'C chorus 1',
      'B verse 2',
      'C chorus 2',
      'A outro null',
    ]);
    // A sheet without any names.
    const bare = openSheet('own-1', own('G C\nla la\nC\nla\n\nD G\nlo lo\nG\nlo')).chart;
    expect(bare.parts.map(({ name }) => name)).toEqual(['part', 'part']);
  });
  it('sounds as with the capo, whatever key the text names', () => {
    const text = 'G     C     D     G\nla la la la la la la';
    const of = (head: string) => openSheet('own-1', own(`${head}\n${text}`));
    expect(keyName(of('').chart.key)).toBe('G');
    expect(beats(of('Capo 3').chart)[1]).toBe('Eb . . .');
    expect(keyName(of('Capo 3').chart.key)).toBe('Bb');
    expect(of('Capo 3').capo).toBe(3);
    // Some name the key of the chords, others the one that is heard.
    expect(keyName(of('Capo 3  Key: G').chart.key)).toBe('Bb');
    expect(keyName(of('Capo 3  Key: Bb').chart.key)).toBe('Bb');
  });
  it('believes the text about its key where the chords allow it, and the learner always', () => {
    const text = '| Em | C | G | D | Em | C | G | D |';
    const key = (head: string, more: Partial<OwnSheet> = {}) =>
      keyName(openSheet('own-1', own(`${head}\n${text}`, more)).chart.key);
    expect(key('Key: G')).toBe('G');
    expect(key('Key: Em')).toBe('Em');
    // No chord of the text fits to this one.
    expect(['G', 'Em']).toContain(key('Key: Ab'));
    expect(key('Key: G', { home: 'Em' })).toBe('Em');
    expect(key('', { home: 'F#m' })).toBe('F#m');
    expect(key('', { home: 'nonsense' })).not.toBe('');
  });
  it('goes as fast as the learner says, or the text, or as the seconds say', () => {
    const text = 'G   C\nla la la la\n'.repeat(8);
    const seconds = Array.from({ length: 8 }, (_, i) => 10 + i * 8);
    const lines = linesIn(text).map((line, i) => ({
      of: nameOf(line),
      when: { from: seconds[i]!, chords: [] },
    }));
    const tempo = (head: string, more: Partial<OwnSheet> = {}) =>
      openSheet('own-1', own(`${head}\n${text}`, more)).tempo;
    expect(tempo('')).toBeNull();
    expect(tempo('90 bpm')).toBeCloseTo(90);
    expect(tempo('90 bpm', { tempo: 70 })).toBeCloseTo(70);
    expect(tempo('', { lines })!).toBeCloseTo(120, 0);
    expect(tempo('', { lines, meter: { num: 3, den: 4 } })!).toBeCloseTo(90, 0);
  });
  it('knows where each line is on the record, also those between two that are known', () => {
    const text = 'C  D\nG   C\nla la la la\nG   C\nlo lo lo lo\nD  G\nG   C\nli li li li\nD  G';
    const lines = linesIn(text);
    const when = [null, 12, 20, null, 36, null];
    const { chart } = openSheet(
      'own-1',
      own(text, {
        tempo: 120,
        lines: lines.map((line, i) => ({
          of: nameOf(line),
          when: { from: when[i]!, chords: [] },
        })),
      }),
    );
    const its = chart.parts.flatMap((part) => part.lines);
    expect(its.map(({ bars }) => bars.length)).toEqual([4, 4, 4, 4, 4, 4]);
    expect(its.map(({ at }) => at)).toEqual([
      { from: 4, to: 12 },
      { from: 12, to: 20 },
      { from: 20, to: 28 },
      { from: 28, to: 36 },
      { from: 36, to: 44 },
      { from: 44, to: 52 },
    ]);
    expect(chart.seconds).toBe(52);
    // Where the first word comes too soon for all that is played before it.
    const soon = openSheet(
      'own-1',
      own(text, {
        tempo: 120,
        lines: lines.map((line, i) => ({
          of: nameOf(line),
          when: { from: i === 1 ? 3 : null, chords: [] },
        })),
      }),
    ).chart.parts.flatMap((part) => part.lines);
    expect(soon[0]!.at).toEqual({ from: 0, to: 3 });
  });
});

describe('what is known about a line', () => {
  const text = 'G  C\none one one\nD  G\ntwo two two\nG  C\nsix six six';
  const known = linesIn(text).map((line, i) => ({
    of: nameOf(line),
    when: { from: 10 * (i + 1), chords: [10 * (i + 1), null] },
    ...(i === 1 && { said: { bars: 3, begins: [0, 8] } }),
  }));
  const after = (changed: string) =>
    knownIn(linesIn(changed), known).map((one) => one && [one.when?.from, one.said?.bars]);
  it('stays with it when lines come before it, go, or are moved apart', () => {
    expect(after(text)).toEqual([
      [10, undefined],
      [20, 3],
      [30, undefined],
    ]);
    expect(after(`Em\nnew new new\n${text}`)).toEqual([
      undefined,
      [10, undefined],
      [20, 3],
      [30, undefined],
    ]);
    expect(after('D  G\ntwo two two\nG  C\nsix six six')).toEqual([
      [20, 3],
      [30, undefined],
    ]);
  });
  it('stays when only its chords or only its words are put right, but for what these say', () => {
    const [, second] = knownIn(linesIn(text.replace('D  G', 'D7  Em')), known);
    expect(second!.when).toEqual({ from: 20, chords: [20, null] });
    expect(second!.said).toEqual({ bars: 3, begins: [0, 8] });
    // Another number of chords: the line is still sung at the same time.
    const [, fewer] = knownIn(linesIn(text.replace('D  G', 'D')), known);
    expect(fewer!.when).toEqual({ from: 20, chords: [] });
    expect(fewer!.said).toBeUndefined();
    const [, words] = knownIn(linesIn(text.replace('two two two', 'too too')), known);
    expect(words!.when!.from).toBe(20);
    expect(words!.said!.bars).toBe(3);
  });
  it('goes to the line with its chords where two have the same words', () => {
    const [one, two] = ['G  C\nla la la', 'G  D\nla la la'];
    const both = linesIn(`${one}\n${two}`).map((line, i) => ({
      of: nameOf(line),
      when: { from: i + 1, chords: [] },
    }));
    expect(knownIn(linesIn(one), both)[0]!.when!.from).toBe(1);
    expect(knownIn(linesIn(two), both)[0]!.when!.from).toBe(2);
  });
  it('is kept for a second time as for the first', () => {
    const now = knownIn(linesIn(text), known).map((one) => one!);
    expect(knownIn(linesIn(text), now)).toEqual(now);
  });
});

// Neither the hits nor the die that makes sheets of them ever changes. So the figures below are exact, and
// whatever changes one of the rules shows in them.
describe('sheets of whole songs, made up from the hits', () => {
  const roll = dieOf(5);
  const made = HITS.flatMap((hit) => {
    const its = sheetOf(hit, roll);
    return its ? [{ hit, ...its }] : [];
  });
  /** What the app makes of each of them, once it has the seconds. */
  const opened = made.map(({ hit, text, timed, bar, truth }) => {
    const lines = linesIn(text);
    const sung = whenSung(
      lines.map(({ words }) => words),
      timed,
    );
    const whens = lines.map((line, i) => whenOf(line, sung.lines[i]!));
    return { hit, text, lines, whens, bar, truth };
  });
  let bars: (number | null)[] | undefined;
  /** The length of a bar in each song, as it follows from the seconds. */
  const barsFound = () => (bars ??= opened.map(({ whens }) => barFrom(whens)));
  it('are enough of them, some of them long', () => {
    expect(made).toHaveLength(644);
    expect(made.filter(({ hit }) => hit.seconds! >= 360)).toHaveLength(16);
  });
  it('give a chart with whole bars and seconds that never go back, for every song', () => {
    const wrong: string[] = [];
    for (const { hit, text, lines, whens } of opened) {
      const { chart } = openSheet(
        'own-1',
        own(text, { lines: lines.map((line, i) => ({ of: nameOf(line), when: whens[i]! })) }),
      );
      let clock = 0;
      for (const { spans, long, at } of barsOf(chart)) {
        const sum = spans.reduce((all, span) => all + span.long, 0);
        if (Math.abs(sum - long) > 1e-6) wrong.push(`${hit.id}: a bar of ${sum}`);
        if (!at || at.from < clock - 1e-6 || at.to < at.from) wrong.push(`${hit.id}: its clock`);
        clock = at?.from ?? clock;
        if (spans.some((span) => span.long <= 0)) wrong.push(`${hit.id}: a chord of nothing`);
      }
    }
    expect(wrong).toEqual([]);
  });
  it('get the length of a bar from the words in eight of ten songs, and nearly always up to a factor of two', () => {
    const found = { right: 0, half: 0, twice: 0 };
    barsFound().forEach((its, i) => {
      const ratio = (its ?? 0) / opened[i]!.bar;
      const near = (to: number) => Math.abs(ratio / to - 1) < 0.05;
      if (near(1)) found.right += 1;
      if (near(0.5)) found.half += 1;
      if (near(2)) found.twice += 1;
    });
    expect(found).toEqual({ right: 506, half: 77, twice: 25 });
  });
  /** How many lines have as many bars as they should, and how many chords begin on their beat, or one beside it. */
  const rightOf = (barOf: (song: number) => number | null, isKnown = true) => {
    const found = { lines: 0, sung: 0, played: 0, chords: 0, exact: 0, near: 0 };
    opened.forEach(({ hit, lines, whens, truth }, song) => {
      if (lines.length !== truth.length) return;
      const all = lengthsOf(lines, isKnown ? whens : none(lines), hit.meter, barOf(song));
      const long = barLong(hit.meter);
      const count = beatOf(hit.meter);
      truth.forEach((row, i) => {
        found.lines += 1;
        if (all[i]!.bars * long === row.long) found[row.isSung ? 'sung' : 'played'] += 1;
        row.chords.forEach((at, k) => {
          const off = Math.abs(all[i]!.begins[k]! * count - at);
          found.chords += 1;
          found.exact += Number(off < 0.1);
          found.near += Number(off <= count);
        });
      });
    });
    return found;
  };
  /** 18,807 of these lines are sung. */
  const OF_ALL = { lines: 23068, chords: 68311 };
  it('get the right number of bars for most lines, once the speed is known', () => {
    expect(rightOf((song) => opened[song]!.bar)).toEqual({
      ...OF_ALL,
      sung: 17697,
      played: 3079,
      exact: 52947,
      near: 56933,
    });
  });
  it('get it for fewer lines where the speed is worked out as well', () => {
    expect(rightOf((song) => barsFound()[song]!)).toEqual({
      ...OF_ALL,
      sung: 14597,
      played: 2812,
      exact: 47303,
      near: 50858,
    });
  });
  it('get what is usual where nobody knows when a line is sung', () => {
    expect(rightOf(() => null, false)).toEqual({
      ...OF_ALL,
      sung: 10806,
      played: 2942,
      exact: 40912,
      near: 42730,
    });
  });
});

describe('a sheet as it was kept', () => {
  const whole: OwnSheet = {
    title: 'A song',
    by: 'Somebody',
    text: 'G  D\nla la\nEm  C\nlo lo',
    lines: [
      {
        of: 'G D\nla la',
        when: { from: 1.5, chords: [1.5, null] },
        said: { bars: 2, begins: [0, 4] },
      },
      { of: 'Em C\nlo lo' },
    ],
    meter: { num: 6, den: 8 },
    tempo: 90,
    home: 'Em',
    capo: 3,
    seconds: 200,
    timesFrom: 'taps',
    added: '2026-12-25',
  };
  const written = (sheet: unknown): unknown => JSON.parse(JSON.stringify(sheet));

  it('comes back as it was', () => {
    expect(asOwnSheet(written(whole))).toEqual(whole);
    const { title, by, text, added } = whole;
    const least = { title, by, text, lines: [], added };
    expect(asOwnSheet(written(least))).toEqual(least);
    for (const [num, den] of [
      [2, 2],
      [3, 4],
      [12, 8],
      [15, 16],
    ] as const) {
      const other = { ...whole, meter: { num, den } };
      expect(asOwnSheet(written(other))).toEqual(other);
    }
    for (const capo of [0, 11]) expect(asOwnSheet({ ...whole, capo })!.capo).toBe(capo);
  });
  it('is none without a text', () => {
    for (const none of [undefined, null, 7, 'G D', [], {}, { ...whole, text: 7 }])
      expect(asOwnSheet(none)).toBeNull();
  });
  it('loses only what somebody has spoiled in it', () => {
    const spoiled: [keyof OwnSheet, unknown][] = [
      ['meter', { num: 6 }],
      ['meter', { num: 3.5, den: 4 }],
      ['meter', { num: 3, den: 5 }],
      ['meter', 'waltz'],
      ['tempo', 0],
      ['tempo', '90'],
      ['tempo', 1e9],
      ['home', 5],
      ['capo', 12],
      ['capo', -1],
      ['capo', 1.5],
      ['seconds', 0],
      ['seconds', null],
      ['timesFrom', 'somewhere'],
    ];
    for (const [key, wrong] of spoiled) {
      const { [key]: _, ...rest } = whole;
      expect(asOwnSheet({ ...whole, [key]: wrong }), `${key} ${String(wrong)}`).toEqual(rest);
    }
    expect(asOwnSheet({ ...whole, title: 5, by: null, added: {}, lines: 'none' })).toEqual({
      ...whole,
      title: '',
      by: '',
      added: '',
      lines: [],
    });
    const of = 'G D\nla la';
    const lines = [
      null,
      { of: 5 },
      { of, when: { from: 'now', chords: [] }, said: { bars: 2, begins: [0, 4] } },
      { of, when: { from: null, chords: [3, 'x'] }, said: { bars: 0, begins: [] } },
      { of, when: { from: 2, chords: [2, null] }, said: { bars: 2, begins: [0, -4] } },
      { of, when: { from: 2 }, said: { bars: 1.5, begins: [0, 4] } },
    ];
    expect(asOwnSheet({ ...whole, lines })!.lines).toEqual([
      { of, said: { bars: 2, begins: [0, 4] } },
      { of },
      { of, when: { from: 2, chords: [2, null] } },
      { of },
    ]);
  });
  it('opens whatever has become of it', () => {
    const roll = dieOf(77);
    const pick = <T>(all: readonly T[]): T => all[Math.floor(roll() * all.length)]!;
    const odd = [null, -1, 0, 1e12, '', 'x', [], {}, [null], true, 0.5];
    /** Somewhere in it something else. */
    const spoil = (it: unknown): unknown => {
      if (typeof it !== 'object' || it === null || roll() < 0.25) return pick(odd);
      const key = pick(Object.keys(it));
      if (key === undefined) return pick(odd);
      const its = it as Record<string, unknown>;
      if (Array.isArray(it)) return it.map((one, i) => (String(i) === key ? spoil(one) : one));
      return { ...its, [key]: spoil(its[key]) };
    };
    let opened = 0;
    for (let i = 0; i < 3000; i += 1) {
      const sheet = asOwnSheet(spoil(spoil(written(whole))));
      if (!sheet) continue;
      opened += 1;
      const { chart } = openSheet('own-1', sheet);
      for (const { at } of barsOf(chart)) expect(at!.to).toBeGreaterThanOrEqual(at!.from);
    }
    expect(opened).toBeGreaterThan(1000);
  });
});
