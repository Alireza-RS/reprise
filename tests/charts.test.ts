// The chords of whole songs: the book of hits as it is, and what the app makes
// of a chart, checked with charts that were made up for it.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  asksOf,
  lacks,
  moveFor,
  nameOfPlain,
  plainOf,
  playable,
  whatOpens,
} from '../src/engine/charts/able';
import { bandPlays, nearestShape, type Stroke } from '../src/engine/charts/band';
import { chartOf, readBook } from '../src/engine/charts/book';
import {
  barLong,
  barsOf,
  beatOf,
  chartChord,
  chordIntervals,
  modeOn,
  spansOf,
  tempoOf,
  type Chart,
} from '../src/engine/charts/chart';
import { chordsUsed, farFromHome, goings, staysOf, walksOf } from '../src/engine/charts/journey';
import {
  capoFor,
  chartMoved,
  easiestOnKeys,
  keyMoved,
  plainChart,
  plainChord,
} from '../src/engine/charts/keys';
import { clockOf } from '../src/engine/charts/record';
import { readNumeral } from '../src/engine/music/degrees';
import type { Key } from '../src/engine/music/scales';

const BOOK = readBook(readFileSync('borrowed/billboard/charts.txt', 'utf8'));
const HITS = BOOK.map(chartOf);

/** A song from a few lines in the writing of the book. */
const song = (head: string, ...rows: string[]): Chart =>
  chartOf(readBook(`@1\t1970\tMade Up\tNobody\t${head}\n${rows.join('\n')}\n`)[0]!);
const major = (letter: Key['tonic']['letter'], alter = 0): Key => ({
  tonic: { letter, alter },
  mode: 'major',
});
const minor = (letter: Key['tonic']['letter'], alter = 0): Key => ({
  tonic: { letter, alter },
  mode: 'minor',
});
const symbols = (chart: Chart) => spansOf(barsOf(chart)).map(({ symbol }) => symbol);

describe('the book of hits', () => {
  it('has 742 songs, each under a number of its own', () => {
    expect(BOOK).toHaveLength(742);
    expect(new Set(BOOK.map(({ id }) => id)).size).toBe(742);
    for (const { title, by, year } of BOOK) {
      expect(title.trim() && by.trim()).toBeTruthy();
      expect(year).toBeGreaterThanOrEqual(1958);
      expect(year).toBeLessThanOrEqual(1991);
    }
  });

  it('is understood from the first chord to the last', () => {
    const wrong: string[] = [];
    for (const hit of HITS) {
      let clock = 0;
      const check = (isRight: boolean, what: string) => {
        if (!isRight) wrong.push(`${hit.title}: ${what}`);
      };
      for (const { lines } of hit.parts)
        for (const { at, bars } of lines) {
          check(at!.to > at!.from, 'a line that takes no time');
          check(at!.from >= clock - 1e-6, 'a line that begins before the last one ends');
          clock = at!.to;
          for (const { meter, chords } of bars) {
            check(
              chords.reduce((sum, { long }) => sum + long, 0) === barLong(meter),
              'a bar too long',
            );
            for (const { symbol, long } of chords) {
              check(Number.isInteger(long) && long > 0, `${symbol} for ${long} eighths`);
              check(symbol === null || chartChord(symbol) !== null, `${symbol} is no chord`);
            }
          }
        }
      check(hit.seconds! >= clock - 1e-6, 'a record that ends before its last line');
    }
    expect(wrong).toEqual([]);
  });

  it('goes at a speed that people play at, and nobody sings for less than a minute', () => {
    for (const hit of HITS) {
      const tempo = tempoOf(hit)!;
      expect(tempo, hit.title).toBeGreaterThan(40);
      expect(tempo, hit.title).toBeLessThan(330);
      expect(hit.seconds).toBeGreaterThan(60);
    }
  });
});

describe('a chart as it is written down', () => {
  const chart = song(
    'G\t4/4',
    '150\t*',
    '800\tA intro\tG|C D7|G . D .|-',
    '900\tB verse\tEm|. C|(2/4) D|~\tvoice, guitar',
    '700\t\tG1|G5|Gsus4|G/B\tguitar',
    '#\t3/4',
    '=\tA',
    "600\tB' verse\tA|E7 . A|Bm\t-",
    '40\t*',
  );
  const bars = barsOf(chart);

  it('shares a bar equally among its chords, and a point is one more share', () => {
    expect(chart.parts[0]!.lines[0]!.bars.map(({ chords }) => chords)).toEqual([
      [{ symbol: 'G', long: 8 }],
      [
        { symbol: 'C', long: 4 },
        { symbol: 'D7', long: 4 },
      ],
      [
        { symbol: 'G', long: 4 },
        { symbol: 'D', long: 4 },
      ],
      [{ symbol: null, long: 8 }],
    ]);
  });

  it('lets a chord go on into the next bar, and knows bars of another length', () => {
    const [, goesOn, short, waits] = chart.parts[1]!.lines[0]!.bars;
    expect(goesOn!.chords).toEqual([
      { symbol: 'Em', long: 4 },
      { symbol: 'C', long: 4 },
    ]);
    expect(short).toEqual({ meter: { num: 2, den: 4 }, chords: [{ symbol: 'D', long: 4 }] });
    expect(waits!.waits).toBe(true);
    // The bars after it are as long as before.
    expect(chart.parts[1]!.lines[1]!.bars[0]!.meter).toEqual({ num: 4, den: 4 });
  });

  it('counts the seconds of the record, with what comes before the first bar', () => {
    const lines = chart.parts.flatMap((part) => part.lines);
    expect(lines.map(({ at }) => [at!.from, at!.to].map((x) => Math.round(x * 100)))).toEqual([
      [150, 950],
      [950, 1850],
      [1850, 2550],
      [2550, 3150],
    ]);
    expect(chart.seconds).toBeCloseTo(31.9);
    // Between two of them the bars are equally fast.
    expect(bars[1]!.at!.from).toBeCloseTo(3.5);
    expect(bars[1]!.at!.to).toBeCloseTo(5.5);
  });

  it('knows who is in front, until somebody else is', () => {
    const lines = chart.parts.flatMap((part) => part.lines);
    expect(lines.map(({ leads }) => leads)).toEqual([[], ['voice', 'guitar'], ['guitar'], []]);
  });

  it('names its parts, and numbers those that come more than once', () => {
    expect(chart.parts.map(({ letter, name, count }) => [letter, name, count])).toEqual([
      ['A', 'intro', null],
      ['B', 'verse', 1],
      ["B'", 'verse', 2],
    ]);
  });

  it('goes on in another key and another beat from where they change', () => {
    expect(chart.key).toEqual(major('G'));
    expect(chart.meter).toEqual({ num: 4, den: 4 });
    const last = chart.parts[2]!.lines[0]!;
    expect(last.key).toEqual(major('A'));
    expect(last.bars[1]).toEqual({
      meter: { num: 3, den: 4 },
      chords: [
        { symbol: 'E7', long: 4 },
        { symbol: 'A', long: 2 },
      ],
    });
  });

  it('knows a note that sounds alone from a chord', () => {
    expect(chordIntervals('G1')).toEqual([0]);
    expect(chartChord('F#1/E')).toMatchObject({ root: 6, bass: 4, pitchClasses: [6] });
    expect(chordIntervals('G5')).toEqual([0, 7]);
    expect(chordIntervals('hello')).toBeNull();
  });

  it('counts beats as the music does: in 6/8 two of three eighths each', () => {
    expect(beatOf({ num: 4, den: 4 })).toBe(2);
    expect(beatOf({ num: 6, den: 8 })).toBe(3);
    expect(beatOf({ num: 12, den: 8 })).toBe(3);
    expect(beatOf({ num: 5, den: 8 })).toBe(1);
  });

  it('tells the speed from most of the lines, and not from one that slows down or waits', () => {
    // Four bars in eight seconds: a beat every half second.
    const steady = ['800\tA verse\tC|F|G|C', '800\t\tC|F|G|C', '1600\tB outro\tC|F|G|C'];
    expect(tempoOf(song('C\t4/4', ...steady))).toBeCloseTo(120);
    expect(tempoOf(song('C\t4/4', '800\tA verse\tC|F|G|C', '5000\t\tC|~|C|C'))).toBeCloseTo(120);
    // In 12/8 a bar has four beats as well.
    expect(tempoOf(song('C\t12/8', '1200\tA verse\tC|F|G|C'))).toBeCloseTo(80);
    // Of lines that are all differently fast it is the one in the middle, wherever that stands. A long
    // line counts for more than a short one, and one that only waits for nothing.
    const [fast, middle, slow] = ['800', '1000', '1600'].map((time) => `${time}\t\tC|C|C|C`);
    for (const rows of [
      [fast, middle, slow],
      [middle, fast, slow],
      [slow, fast, middle],
    ])
      expect(tempoOf(song('C\t4/4', '1\tA verse\t~', ...(rows as string[])))).toBeCloseTo(96);
    const long = ['400\tA verse\tC|C', '400\t\tC|C', '400\t\tC|C', '2400\t\tC|C|C|C|C|C|C|C'];
    expect(tempoOf(song('C\t4/4', ...long))).toBeCloseTo(80);
    expect(tempoOf(song('C\t4/4', '800\tA verse\tC|F|G|C', '9000\t\t~|~'))).toBeCloseTo(120);
    expect(tempoOf(song('C\t4/4', '9000\tA verse\t~|~'))).toBeNull();
  });

  it('tells major from minor by the home chord, and without one by the scale', () => {
    const of = (...names: string[]) => names.map((symbol) => ({ symbol, long: 8 }));
    const c = { letter: 'C', alter: 0 } as const;
    expect(modeOn(c, of('C', 'F', 'G7'))).toBe('major');
    expect(modeOn(c, of('Cm', 'Fm', 'G7', 'Ab'))).toBe('minor');
    // A blues has a seventh that is not in the scale and is in major all the same.
    expect(modeOn(c, of('C7', 'F7', 'G7'))).toBe('major');
    expect(modeOn(c, of('C5', 'Ab', 'Bb', 'Eb'))).toBe('minor');
    expect(modeOn(c, of('F', 'G', 'Em'))).toBe('major');
    // More of one than of the other decides.
    expect(modeOn(c, [...of('C'), { symbol: 'Cm', long: 40 }])).toBe('minor');
  });
});

describe('what the chords of a song do', () => {
  const at = (numeral: string, mode: Key['mode'] = 'major') => readNumeral(numeral, mode)!;

  it('tells how far each lies from home, in half steps that its notes have to go', () => {
    const c = major('C');
    // Counted by hand: G B D goes to G C C or G C E: 0 + 1 + 2.
    const far = { I: 0, iii: 1, vi: 2, IV: 3, V: 3, ii: 5, bVII: 5, iv: 2, viio: 4 };
    for (const [numeral, steps] of Object.entries(far))
      expect(farFromHome(at(numeral), c), numeral).toBe(steps);
    // The same in any key.
    expect(farFromHome(at('V'), major('F', 1))).toBe(3);
    // In A minor: E G# B goes to E A C, which are 0 + 1 + 1.
    expect(farFromHome(at('V', 'minor'), minor('A'))).toBe(2);
  });

  const chart = song(
    'C\t4/4',
    '800\tA verse\tC|Am F|C|G7 G',
    '800\t\tC|Am F|C|-',
    '=\tD',
    '400\t\tD|A|D',
  );
  const stays = staysOf(spansOf(barsOf(chart)));

  it('puts together what differs only by what is put on top, under the name it has most', () => {
    const used = chordsUsed(stays);
    expect(used[0]).toMatchObject({ numeral: 'I', symbol: 'C', job: 'home', times: 6 });
    // Seven of eleven bars hold a home chord: five of C, two of D. One bar of ten sounding has no chord.
    expect(used[0]!.share).toBeCloseTo(6 / 10);
    expect(used.map(({ numeral }) => numeral)).toEqual(['I', 'V', 'vi', 'IV']);
    expect(used.reduce((sum, { share }) => sum + share, 0)).toBeCloseTo(1);
    const [only] = chordsUsed(staysOf(spansOf(barsOf(song('C\t4/4', '300\tA verse\tC|C7|C7')))));
    expect(only).toMatchObject({ symbol: 'C7', times: 1, share: 1 });
  });

  it('counts the ways from chord to chord, and none through a silence or into another key', () => {
    const told = (its: ReturnType<typeof staysOf>) =>
      goings(its).map(({ from, to, times }) => `${from.at}>${to.at} ${times}`);
    expect(told(stays).sort()).toEqual(['0>7 2', '0>9 2', '5>0 2', '7>0 2', '9>5 2']);
    // The way it goes most often is told first.
    const round = song('C\t4/4', '800\tA verse\tC|F|C|G|C|G|C|G');
    expect(told(staysOf(spansOf(barsOf(round))))).toEqual(['0>7 3', '7>0 2', '0>5 1', '5>0 1']);
    expect(told([])).toEqual([]);
  });

  it('walks through each of its keys by itself', () => {
    const walks = walksOf(stays);
    expect(walks.map(({ key }) => key.tonic.letter)).toEqual(['C', 'D']);
    expect(walks.map(({ spans }) => spans.map(({ symbol }) => symbol))).toEqual([
      ['C', 'Am', 'F', 'C', 'G7', 'C', 'Am', 'F', 'C'],
      ['D', 'A', 'D'],
    ]);
    // Each letter of a walk has its chord.
    for (const { walk, spans } of walks) expect(walk.letters).toHaveLength(spans.length);
    // One chord alone goes nowhere.
    const short = song('C\t4/4', '400\tA verse\tC|F', '=\tD', '400\t\tD|D', '=\tC', '400\t\tG|C');
    expect(walksOf(staysOf(spansOf(barsOf(short)))).map(({ walk }) => walk.letters.length)).toEqual(
      [2, 2],
    );
  });
});

describe('a song in another key', () => {
  it('moves every chord and the key, and nothing else', () => {
    const chart = song('G\t4/4', '800\tA verse\tG|Bm7 C/E|D7sus4|-');
    const up = chartMoved(chart, 3);
    expect(up.key).toEqual(major('B', -1));
    expect(symbols(up)).toEqual(['Bb', 'Dm7', 'Eb/G', 'F7sus4', null]);
    expect(symbols(chartMoved(up, -3))).toEqual(symbols(chart));
    expect(barsOf(up).map(({ at, long }) => [at, long])).toEqual(
      barsOf(chart).map(({ at, long }) => [at, long]),
    );
    expect(chartMoved(chart, 0)).toBe(chart);
    expect(chartMoved(chart, 12)).toBe(chart);
    expect(symbols(chartMoved(song('C\t4/4', '100\tA verse\tC1/E|C'), 2))).toEqual(['D1/F#', 'D']);
  });

  it('moves all hits by any distance, and each chord stays the chord it was', () => {
    const wrong: string[] = [];
    HITS.forEach((hit, i) => {
      const by = (i % 11) + 1;
      const before = symbols(hit);
      const after = symbols(chartMoved(hit, by));
      expect(after).toHaveLength(before.length);
      after.forEach((symbol, k) => {
        const [a, b] = [before[k]!, symbol].map((one) => (one ? chartChord(one) : null));
        const isSame =
          a && b
            ? b.root === (a.root + by) % 12 &&
              b.bass === (a.bass + by) % 12 &&
              b.intervals.join() === a.intervals.join()
            : a === b;
        if (!isSame) wrong.push(`${hit.title}: ${before[k]} and ${by} more is ${symbol}`);
      });
    });
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('names a key by the name with fewer signs', () => {
    expect(keyMoved(major('C'), 1)).toEqual(major('D', -1));
    expect(keyMoved(minor('A'), -2)).toEqual(minor('G'));
    expect(keyMoved(major('B', -1), 2)).toEqual(major('C'));
  });

  it('leaves of a chord what a beginner needs: the root, and whether it is major or minor', () => {
    const c = major('C');
    expect(
      ['C7', 'Am7/G', 'Fmaj9', 'Bm7b5', 'Eaug', 'G9sus4', 'D5', 'A1'].map((one) =>
        plainChord(one, c),
      ),
    ).toEqual(['C', 'Am', 'F', 'Bdim', 'Eaug', 'G', 'Dm', 'Am']);
    expect(symbols(plainChart(song('C\t4/4', '100\tA verse\tC6|C|-|Dm9 G13')))).toEqual([
      'C',
      null,
      'Dm',
      'G',
    ]);
  });

  it('finds the key with the fewest black keys, and stays where none is easier', () => {
    expect(easiestOnKeys(song('C\t4/4', '100\tA verse\tC|F|G|C'))).toBe(0);
    expect(easiestOnKeys(song('Db\t4/4', '100\tA verse\tDb|Gb|Ab|Db'))).toBe(-1);
    expect(easiestOnKeys(song('E\t4/4', '100\tA verse\tE|A|B|E'))).toBe(-4);
    // Of the twelve keys it is always C that these three chords are white in, up or down, whichever is nearer.
    const ways = Object.entries({
      F: 'F|Bb|C',
      Eb: 'Eb|Ab|Bb',
      A: 'A|D|E',
      Ab: 'Ab|Db|Eb',
      G: 'G|C|D',
    });
    expect(
      ways.map(([key, bars]) => easiestOnKeys(song(`${key}\t4/4`, `100\tA verse\t${bars}`))),
    ).toEqual([-5, -3, 3, 4, 5]);
    // A minor has none, wherever the song was.
    expect(easiestOnKeys(song('C\t4/4', '100\tA verse\tCm|Fm|Gm|Cm'))).toBe(-3);
    // One black key less in a hundred bars is no reason to leave the key it is in.
    const long = `${'C#|'.repeat(60)}F#`;
    expect(easiestOnKeys(song('C#\t4/4', `100\tA verse\t${long}`))).toBe(-1);
    // Every key there is has its way to the white ones, and never by more than half an octave.
    const moves = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map((key) =>
      easiestOnKeys(song(`${key}\t4/4`, `100\tA verse\t${key}|-|${key}`)),
    );
    // (C, F and G alone have no black key, so each goes to the nearest of the three.)
    expect(moves).toEqual([0, -1, -2, 2, 1, 0, 1, 0, -1, -2, 2, 1]);
  });

  it('puts the capo where the chords become those with open strings, and not high up for a trifle', () => {
    expect(capoFor(song('G\t4/4', '100\tA verse\tG|C|D|Em'))).toBe(0);
    // B flat, E flat, F and G minor: with the capo at three they are G, C, D and E minor.
    expect(capoFor(song('Bb\t4/4', '100\tA verse\tBb|Eb|F|Gm'))).toBe(3);
    // G and B minor are C and E minor with the capo at seven. That is worth it for half of the song,
    // and not for a tenth of it.
    expect(capoFor(song('G\t4/4', '100\tA verse\tG|Bm'))).toBe(7);
    expect(capoFor(song('G\t4/4', '100\tA verse\tG|G|G|G|G|G|G|G|G|Bm'))).toBe(0);
    // All of these are open at the eighth fret, where there is hardly any string left.
    expect(capoFor(song('C\t4/4', '100\tA verse\tAb|Bb|C|C|Eb|F'))).toBe(3);
    // The chords that need no finger across all strings, one by one: where they sound the capo stays off.
    for (const open of [
      'C',
      'D',
      'E',
      'G',
      'A',
      'Dm',
      'Em',
      'Am',
      'C7',
      'D7',
      'E7',
      'G7',
      'A7',
      'B7',
    ])
      expect(capoFor(song('C\t4/4', `100\tA verse\t${open}|-|${open}`)), open).toBe(0);
    // The others are one of those with the capo at this fret.
    const barred = { F: 1, 'F#': 2, Ab: 1, Bb: 1, B: 2, Eb: 1, Fm: 1, Gm: 3, Bm: 2, Cm: 3, F7: 1 };
    for (const [chord, fret] of Object.entries(barred))
      expect(capoFor(song('C\t4/4', `100\tA verse\t${chord}|-|${chord}`)), chord).toBe(fret);
  });
});

describe('what the band plays', () => {
  const only = (strokes: readonly Stroke[], sound: Stroke['sound']) =>
    strokes.filter((one) => one.sound === sound).map(({ at }) => at);
  const plays = (head: string, bars: string) =>
    bandPlays(barsOf(song(head, `100\tA verse\t${bars}`)));

  it('has the first beat of every drummer in 4/4, and the beat of a waltz in 3/4', () => {
    const four = plays('C\t4/4', 'C|F');
    expect(only(four, 'kick')).toEqual([0, 4, 8, 12]);
    expect(only(four, 'snare')).toEqual([2, 6, 10, 14]);
    // An open hi-hat at the end of the part, and a closed one everywhere else.
    expect(only(four, 'hat')).toHaveLength(15);
    expect(only(four, 'open')).toEqual([15]);
    const three = plays('C\t3/4', 'C|F');
    expect(only(three, 'kick')).toEqual([0, 6]);
    expect(only(three, 'snare')).toEqual([2, 4, 8, 10]);
  });

  it('counts in threes where the beats do, and finds its way through odd bars', () => {
    const slow = plays('C\t12/8', 'C');
    expect(only(slow, 'kick')).toEqual([0, 6]);
    expect(only(slow, 'snare')).toEqual([3, 9]);
    expect(new Set(only(slow, 'piano')).size).toBe(12);
    const five = plays('C\t5/4', 'C');
    expect(only(five, 'kick')).toEqual([0, 4]);
    expect(only(five, 'snare')).toEqual([2, 6, 8]);

    expect(only(plays('C\t3/8', 'C|C'), 'kick')).toEqual([0, 3]);
    expect(only(plays('C\t3/8', 'C|C'), 'snare')).toEqual([]);
    expect(only(plays('C\t5/8', 'C'), 'kick')).toEqual([0]);
    expect(only(plays('C\t5/8', 'C'), 'snare')).toEqual([3]);
  });

  it('gives the bass the root, and halfway the fifth, but not over a bass note of its own', () => {
    const bass = (bars: string, head = 'C\t4/4') =>
      plays(head, bars)
        .filter(({ by }) => by === 'bass')
        .map(({ midi }) => midi);
    expect(bass('C')).toEqual([36, 31]);
    expect(bass('F G')).toEqual([29, 31]);
    expect(bass('C/E')).toEqual([28, 28]);
    expect(bass('Bdim')).toEqual([35, 29]);
    expect(bass('C1')).toEqual([36, 36]);
    // In a waltz root and fifth take turns, bar by bar.
    expect(bass('C|C|C|F', 'C\t3/4')).toEqual([36, 31, 36, 29]);
    expect(bass('C|C|C|C|C', 'C\t3/4')).toEqual([36, 31, 36, 31, 36]);
  });

  it('rests where no chord is and where the music waits', () => {
    const quiet = plays('C\t4/4', 'C|-|~|C');
    expect(quiet.filter(({ by, at }) => by !== 'drums' && at >= 8 && at < 24)).toEqual([]);
    expect(quiet.filter(({ at }) => at >= 16 && at < 24)).toEqual([]);
    expect(only(quiet, 'kick')).toEqual([0, 4, 8, 12, 24, 28]);
    // A note alone is the bass's.
    expect(only(plays('C\t4/4', 'C1'), 'piano')).toEqual([]);
  });

  it('lets the piano wait for the bass in a waltz, but not where a chord comes later in the bar', () => {
    const strikes = (bars: string) => [...new Set(only(plays('C\t3/4', bars), 'piano'))];
    expect(strikes('C')).toEqual([2, 4]);
    // The second chord comes on the third beat, or on the second.
    expect(strikes('C . F')).toEqual([2, 4]);
    expect(strikes('C F .')).toEqual([2, 4]);
    // Six chords in a bar: each is struck where it comes, off the beat as well.
    expect(strikes('C F C F C F')).toEqual([1, 2, 3, 4, 5]);
  });

  it('leaves out of a big chord what is missed least, and stays within reach', () => {
    const pcs = (name: string) =>
      nearestShape(chartChord(name)!, null)
        .map((key) => key % 12)
        .sort((a, b) => a - b);
    expect(pcs('C7')).toEqual([0, 4, 7, 10]);
    // Of five notes the root goes, which the bass has. Of six the fifth goes as well.
    expect(pcs('C9')).toEqual([2, 4, 7, 10]);
    expect(pcs('C13').slice(0, 4)).not.toContain(0);
    expect(pcs('C13')).not.toContain(7);
    // From one end of its range to the other it plays every chord there is, and never beyond.
    let [low, high] = [99, 0];
    for (let before = 40; before < 90; before += 1)
      for (const name of ['C', 'F#m7', 'Ab', 'Bb9', 'Edim']) {
        const shape = nearestShape(chartChord(name)!, [before, before + 4, before + 7]);
        low = Math.min(low, ...shape);
        high = Math.max(high, ...shape);
      }
    expect([low, high]).toEqual([53, 77]);
  });

  it('keeps the hand of the piano where it is, as far as the chords let it', () => {
    const c = nearestShape(chartChord('C')!, null);
    expect(nearestShape(chartChord('C')!, c)).toEqual(c);
    // From C to A minor one finger moves, and the other two stay.
    const am = nearestShape(chartChord('Am')!, c);
    expect(am.filter((key) => c.includes(key))).toHaveLength(2);
  });

  it('plays nothing but notes of the chord, in all of the hits, and never beyond a bar', () => {
    const wrong: string[] = [];
    for (const hit of HITS) {
      const bars = barsOf(hit);
      const all = bars.flatMap(({ spans }) => spans);
      let i = 0;
      for (const { at, long, by, midi, loud } of bandPlays(bars)) {
        while (all[i + 1] && all[i + 1]!.from <= at) i += 1;
        const { symbol, from, long: lasts } = all[i]!;
        const its = `${hit.title}, ${by}, ${symbol} at ${at}: ${midi}`;
        if (!(loud > 0 && loud <= 1)) wrong.push(`${its} has no loudness`);
        if (by === 'drums') continue;
        const chord = chartChord(symbol!)!;
        const [low, high] = by === 'bass' ? [28, 39] : [53, 77];
        if (midi < low || midi > high) wrong.push(`${its} is out of reach`);
        if (at + long > from + lasts) wrong.push(`${its} goes on too long`);
        if (!chord.pitchClasses.includes(midi % 12) && !(by === 'bass' && midi % 12 === chord.bass))
          wrong.push(`${its} is not in the chord`);
      }
    }
    // (One look at the end: asking after each of a million notes would take longer than playing them.)
    expect(wrong.slice(0, 5)).toEqual([]);
  });
});

describe('which songs a few chords are enough for', () => {
  const chords = (...names: string[]) =>
    new Set(
      names.map((name) => plainOf(chartChord(name)!.root, chartChord(name)!.quality === 'm')),
    );
  const asks = HITS.map(asksOf);

  it('asks for plain chords only', () => {
    const it_ = asksOf(song('C\t4/4', '100\tA verse\tC|Am7|F|G7|G9/B|Bdim'));
    expect([...it_.chords].sort()).toEqual(['0', '11dim', '5', '7', '9m']);
    expect(['0', '9m', '10', '6m'].map(nameOfPlain)).toEqual(['C', 'Am', 'Bb', 'F#m']);
    // What cannot be read is left out, and does not stop the rest.
    expect(asksOf(song('C\t4/4', '100\tA verse\tC|Xyz|F')).chords).toEqual(['0', '5']);
  });

  it('finds the key in which the song needs only those, the nearest one first', () => {
    const three = chords('C', 'F', 'G');
    expect(moveFor(asksOf(song('G\t4/4', '100\tA verse\tG|C|D7')), three)).toBe(5);
    expect(moveFor(asksOf(song('C\t4/4', '100\tA verse\tC|F|G')), three)).toBe(0);
    // Two chords a fourth apart fit twice: C and F, G and C.
    expect(moveFor(asksOf(song('A\t4/4', '100\tA verse\tA|D')), three)).toBe(-2);
    expect(moveFor(asksOf(song('A\t4/4', '100\tA verse\tA|D|Bm')), three)).toBeNull();
    expect(moveFor({ id: 'x', chords: [] }, three)).toBeNull();
  });

  it('opens seventy hits to three chords, and more to every other one', () => {
    const count = (...names: string[]) => playable(asks, chords(...names)).length;
    expect(count('C', 'F', 'G')).toBe(70);
    expect(count('C', 'F', 'G', 'Am')).toBe(115);
    expect(count('C', 'F', 'G', 'Am', 'Dm', 'Em')).toBe(199);
  });

  it('means it: moved and made plain, those songs hold no other chord', () => {
    const known = ['C', 'F', 'G', 'Am'];
    for (const { id, by } of playable(asks, chords(...known))) {
      const hit = HITS.find((one) => one.id === id)!;
      const need = new Set(symbols(plainChart(chartMoved(hit, by))).filter(Boolean));
      for (const symbol of need) expect(known, `${hit.title} by ${by}`).toContain(symbol);
    }
  });

  it('tells which chord to learn next, and counts right', () => {
    const known = chords('C', 'F', 'G');
    const [first, second] = whatOpens(asks, known);
    expect(first!.more).toBeGreaterThanOrEqual(second!.more);
    expect(playable(asks, new Set([...known, first!.chord])).length).toBe(70 + first!.more);
    expect(whatOpens(asks, known).some(({ chord }) => known.has(chord))).toBe(false);
    const names = whatOpens(asks, known).map(({ chord }) => chord);
    expect(new Set(names).size).toBe(names.length);
  });

  it('tells what a song lacks, in the key in which that is least, the nearest such key first', () => {
    const three = chords('C', 'F', 'G');
    const of = (bars: string) => lacks(asksOf(song('C\t4/4', `100\tA verse\t${bars}`)), three);
    expect(of('D|G|A')).toEqual({ by: -2, chords: [] });
    expect(of('D|G|A|Bm')).toEqual({ by: -2, chords: ['9m'] });
    // One of two is known in several keys: it stays where it is, or goes no further than it must.
    expect(of('C|Bb')).toEqual({ by: -5, chords: [] });
    expect(of('C|E')).toEqual({ by: 0, chords: ['4'] });
    expect(of('D|F#')).toEqual({ by: 1, chords: ['3'] });
  });
});

describe('a record that runs by itself', () => {
  it('is where it was said to be, and goes on from there', () => {
    const clock = clockOf([{ real: 100, at: 5 }]);
    expect(clock.at(100)).toBe(5);
    expect(clock.at(112.5)).toBe(17.5);
    expect(clock.rate).toBe(1);
  });

  it('follows the last tap while two are too near to say how fast it turns', () => {
    const clock = clockOf([
      { real: 0, at: 0 },
      { real: 10, at: 10.4 },
    ]);
    expect(clock.rate).toBe(1);
    expect(clock.at(10)).toBeCloseTo(10.4);
  });

  it('finds how fast the record turns from taps that lie apart', () => {
    // Three per cent too fast, and a hand that is a little late or early.
    const off = [0.05, -0.04, 0.03, -0.06, 0.02];
    const taps = off.map((late, i) => ({ real: 30 * i + late, at: 30 * i * 1.03 }));
    const clock = clockOf(taps);
    expect(clock.rate).toBeCloseTo(1.03, 2);
    expect(Math.abs(clock.at(180) - 180 * 1.03)).toBeLessThan(0.15);
  });

  it('begins anew when the needle was moved, and believes no record that runs far too fast', () => {
    const moved = clockOf([
      { real: 0, at: 0 },
      { real: 30, at: 30 },
      { real: 40, at: 95 },
    ]);
    expect(moved.at(41)).toBe(96);
    expect(moved.rate).toBe(1);
    const wild = clockOf([
      { real: 0, at: 0 },
      { real: 24, at: 26.4 },
    ]);
    expect(wild.rate).toBeLessThanOrEqual(1.06);
  });
});
