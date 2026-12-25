// The pages of the hits: how a song is cut into rows and pieces, where the
// light stands, and what stands on the hills. The songs are made up.

import { describe, expect, it } from 'vitest';
import { lacks, plainOf } from '../src/engine/charts/able';
import { chartOf, readBook } from '../src/engine/charts/book';
import { barsOf, type Chart } from '../src/engine/charts/chart';
import { piecesOf } from '../src/features/charts/Dock';
import { hillsOf, songHills } from '../src/features/charts/hills';
import { keysOf } from '../src/features/charts/ChordKeys';
import { placed } from '../src/features/charts/Landscape';
import { placeAt, placeOnRecord } from '../src/features/charts/running';
import { spotOf } from '../src/features/charts/SongMap';
import {
  barSpoken,
  chordText,
  crowded,
  meterWords,
  partName,
  roomFor,
  wideBeside,
} from '../src/features/charts/words';

const song = (head: string, ...rows: string[]): Chart =>
  chartOf(readBook(`@1\t1970\tMade Up\tNobody\t${head}\n${rows.join('\n')}\n`)[0]!);
const placedOf = (chart: Chart) => placed(barsOf(chart));

describe('how the pages put things', () => {
  it('writes chords as songbooks do, and says when a note is alone', () => {
    expect(['F#m7', 'Bb/D', 'E1', 'Ab1/C'].map(chordText)).toEqual([
      'F♯m7',
      'B♭/D',
      'E alone',
      'A♭/C alone',
    ]);
    expect(chordText(null)).toBe('–');
  });

  it('counts beats and parts in words', () => {
    expect(meterWords({ num: 4, den: 4 })).toBe('4 beats to a bar');
    expect(meterWords({ num: 12, den: 8 })).toBe('4 beats to a bar, and each falls into three');
    expect(partName({ name: 'chorus', count: 2 })).toBe('Chorus 2');
    expect(partName({ name: 'intro', count: null })).toBe('Intro');
  });

  it('says a bar aloud', () => {
    const [bar, rest] = placedOf(song('G\t4/4', '400\tA verse\tC D|-'));
    expect(barSpoken(11, bar!.stays)).toBe(
      'Bar 12: C, IV, away from home; then D, V, leans on home',
    );
    expect(barSpoken(12, rest!.stays)).toBe('Bar 13: no chord');
  });
});

describe('how much room the names of the chords need', () => {
  const level = (bars: string) =>
    crowded(placedOf(song('C\t4/4', `400\tA verse\t${bars}`)).map(({ stays }) => stays));

  it('is little for one or two chords in a bar, and more for four, or for long names', () => {
    expect(level('C|F|G|C')).toBe(0);
    expect(level('C Am|F G')).toBe(0);
    expect(level('C Am F G|C')).toBe(1);
    expect(level('Fmaj7/A Bbmaj7/D Gm7/D C7sus4|C')).toBe(2);
    // Half as many bars in a row have twice as much room, and no more than that.
    expect(level('C Am7 Dm7 G7|C')).toBe(1);
    expect(level('Cmaj7 Am7 Dm7 G7|C')).toBe(2);
    // A chord that goes on needs its name once.
    expect(level('Fmaj7 . . .|Fmaj7')).toBe(0);
    expect(level('C C C C')).toBe(level('C . . .'));
    // The numeral under a short name can be wider than the name.
    const room = (key: string, bars: string) =>
      roomFor(placedOf(song(`${key}\t4/4`, `400\tA verse\t${bars}`))[0]!.stays);
    expect(room('F#', 'E')).toBeGreaterThan(room('C', 'G'));
    // A chord that has a quarter of the bar needs a bar four times as wide.
    expect(room('C', 'C Am F G')).toBeCloseTo(4 * room('C', 'Am'));
    expect(room('C', 'C . . G')).toBeCloseTo(4 * room('C', 'G'));
    // With something beside it a name needs room for both, and for the gap between them.
    expect(wideBeside('C', 'vii')).toBeCloseTo(wideBeside('Cmaj', ''));
    expect(wideBeside('C', 'vii')).toBeGreaterThan(wideBeside('C', 'IV'));
  });
});

describe('the pieces that are shown while a song runs', () => {
  const pieces = (...rows: string[]) => {
    const chart = song('C\t4/4', ...rows);
    return piecesOf(chart, placedOf(chart)).map(({ from, to, line, room }) => [
      from,
      to,
      line,
      room,
    ]);
  };

  it('are four bars long, and end where a line ends', () => {
    expect(pieces('800\tA verse\tC|F|G|C|C|F|G|C', '200\t\tC|F')).toEqual([
      [0, 3, 0, 1],
      [4, 7, 0, 1],
      [8, 9, 8, 1],
    ]);
  });

  it('take in one bar that would be left over', () => {
    expect(pieces('500\tA verse\tC|F|G|C|C')).toEqual([[0, 4, 0, 1]]);
    expect(pieces('900\tA verse\tC|F|G|C|C|F|G|C|C')).toEqual([
      [0, 3, 0, 1],
      [4, 8, 0, 1],
    ]);
  });

  it('are shorter where the chords stand close', () => {
    expect(pieces('300\tA verse\tC Am F G|C|F')).toEqual([
      [0, 1, 0, 2],
      [2, 2, 0, 2],
    ]);
  });
});

describe('where the light stands', () => {
  const chart = song('C\t4/4', '150\t*', '800\tA verse\tC|F G|C|-', '300\t*', '400\t\tAm|(2/4) G');
  const bars = barsOf(chart);

  it('goes from chord to chord and from beat to beat while the band plays', () => {
    expect(placeAt(bars, 0)).toEqual({ bar: 0, chord: 0, beat: 0 });
    expect(placeAt(bars, 7.9)).toEqual({ bar: 0, chord: 0, beat: 3 });
    expect(placeAt(bars, 11.9)).toEqual({ bar: 1, chord: 0, beat: 1 });
    expect(placeAt(bars, 12)).toEqual({ bar: 1, chord: 1, beat: 2 });
    expect(placeAt(bars, 43.9)).toEqual({ bar: 5, chord: 0, beat: 1 });
    expect(placeAt(bars, 44)).toBeNull();
    expect(placeAt(bars, -0.1)).toBeNull();
  });

  it('goes by the seconds of a record, and is out where no bars are counted', () => {
    expect(placeOnRecord(bars, 1)).toBeNull();
    expect(placeOnRecord(bars, 1.5)).toEqual({ bar: 0, chord: 0, beat: 0 });
    // The second bar runs from 3.5 to 5.5, and its second chord comes in the middle.
    expect(placeOnRecord(bars, 4.6)).toEqual({ bar: 1, chord: 1, beat: 2 });
    // The line is over at 9.5, and the next one begins at 12.5.
    expect(placeOnRecord(bars, 11)).toBeNull();
    // Its two bars share its four seconds as they are long: the first one has two thirds of them.
    expect(placeOnRecord(bars, 12.5 + 2.6)).toMatchObject({ bar: 4 });
    expect(placeOnRecord(bars, 12.5 + 2.7)).toMatchObject({ bar: 5, beat: 0 });
    expect(placeOnRecord(bars, 16.6)).toBeNull();
  });
});

describe('the pictures', () => {
  it('draw each chord as high as it is far from home, and nothing where there is none', () => {
    const chart = song('C\t4/4', '400\tA verse\tC G|-', '400\tB chorus\tF|C');
    const bars = placedOf(chart);
    // Home stands at the height of the ground, G three half steps above it.
    expect(hillsOf(bars.slice(0, 2))).toBe('M0 8v-1.2h4v1.2zM4 8v-4.2h4v4.2z');
    expect(songHills(chart).map(({ letter, from, long }) => [letter, from, long])).toEqual([
      ['A', 0, 16],
      ['B', 16, 16],
    ]);
    // Each part begins at its own zero.
    expect(songHills(chart)[1]!.hills).toMatch(/^M0 8v-4\.2h8/);
  });

  it('stand home at the top of the map, and its neighbours beside it', () => {
    const at = (steps: number, kind: 'major' | 'minor') => {
      const { x, y } = spotOf({ at: steps, kind }, 'major');
      return [Math.round(x), Math.round(y)];
    };
    expect(at(0, 'major')).toEqual([160, 36]);
    // A fifth up lies to the right, a fifth down to the left, and the chord with the same notes further in.
    expect(at(7, 'major')).toEqual([222, 53]);
    expect(at(5, 'major')).toEqual([98, 53]);
    expect(at(9, 'minor')).toEqual([160, 82]);
    // In minor it is the minor chord that stands at the top.
    const home = spotOf({ at: 0, kind: 'minor' }, 'minor');
    expect([home.x, home.y]).toEqual([160, 82]);
  });

  it('show the keys of a chord with its root at the bottom', () => {
    expect(keysOf('C')).toEqual([48, 52, 55]);
    expect(keysOf('Am')).toEqual([57, 60, 64]);
    // What would lie beyond the two octaves of the picture is played an octave lower.
    for (const symbol of ['Bmaj7', 'Bb9', 'A13', 'G#m7'])
      for (const key of keysOf(symbol)) expect(key).toBeLessThan(72);
    expect(keysOf('nonsense')).toEqual([]);
  });
});

describe('what is missing for a song', () => {
  const known = new Set([plainOf(0, false), plainOf(5, false), plainOf(7, false)]);

  it('is named in the key in which least is missing', () => {
    // E, A, B and C sharp minor: four half steps lower they are C, F, G and A minor.
    const asks = { id: 'x', chords: ['4', '9', '11', '1m'] };
    expect(lacks(asks, known)).toEqual({ by: -4, chords: ['9m'] });
    expect(lacks({ id: 'x', chords: ['0', '5'] }, known)).toEqual({ by: 0, chords: [] });
    expect(lacks({ id: 'x', chords: ['11dim'] }, known).chords).toHaveLength(1);
  });
});
