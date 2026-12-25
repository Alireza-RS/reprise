// The same song in another key: higher or lower for a voice, or where the
// hands find it easier.

import { chordKind, degreeOf } from '../music/degrees';
import type { Key } from '../music/scales';
import { fifthsOf, keyWith, signatureOf } from '../score/sheet';
import { chordMoved, signatureMoved } from '../score/transpose';
import { barsOf, chartChord, spansOf, type Chart } from './chart';

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** What a chord of the song is called so many fifths away. */
function named(symbol: string, fifths: number): string {
  // "C1" is a C alone.
  const alone = /^([A-G][b#]?)1((?:\/.*)?)$/.exec(symbol);
  if (!alone) return chordMoved(symbol, fifths);
  const [, root = '', bass = ''] = alone;
  return chordMoved(`${root}5${bass}`, fifths).replace('5', '1');
}

export function keyMoved(key: Key, semitones: number): Key {
  if (mod12(semitones) === 0) return key;
  const { tonic } = keyWith(signatureMoved(signatureOf(key), semitones), key.mode);
  return { tonic, mode: key.mode };
}

/** A song so many half steps higher, or lower when the number is negative. */
export function chartMoved(chart: Chart, semitones: number): Chart {
  if (mod12(semitones) === 0) return chart;
  // Lines that share a key go on sharing it: what follows compares them.
  const keys = new Map<Key, { key: Key; fifths: number }>();
  const wayOf = (from: Key) => {
    let way = keys.get(from);
    if (!way) {
      const key = keyMoved(from, semitones);
      way = { key, fifths: fifthsOf(key.tonic) - fifthsOf(from.tonic) };
      keys.set(from, way);
    }
    return way;
  };
  return {
    ...chart,
    key: wayOf(chart.key).key,
    parts: chart.parts.map((part) => ({
      ...part,
      lines: part.lines.map((line) => {
        const { key, fifths } = wayOf(line.key);
        return {
          ...line,
          key,
          bars: line.bars.map((bar) => ({
            ...bar,
            chords: bar.chords.map(({ symbol, long }) => ({
              symbol: symbol === null ? null : named(symbol, fifths),
              long,
            })),
          })),
        };
      }),
    })),
  };
}

const TAILS = { major: '', minor: 'm', dim: 'dim', aug: 'aug' } as const;

/** What is left of a chord for somebody who begins: its root, and whether it is major or minor. */
export function plainChord(symbol: string, key: Key): string {
  const chord = chartChord(symbol);
  // Of a chord without a third the key says which one it would have.
  return chord ? `${chord.rootName}${TAILS[degreeOf(chord, key).kind]}` : symbol;
}

export function plainChart(chart: Chart): Chart {
  return {
    ...chart,
    parts: chart.parts.map((part) => ({
      ...part,
      lines: part.lines.map((line) => ({
        ...line,
        bars: line.bars.map((bar) => ({
          ...bar,
          chords: bar.chords.map(({ symbol, long }) => ({
            symbol: symbol === null ? null : plainChord(symbol, line.key),
            long,
          })),
        })),
      })),
    })),
  };
}

/** How long each chord of a song sounds, by its root and its kind. */
function weights(chart: Chart): { root: number; kind: string; tones: number[]; long: number }[] {
  const found = new Map<string, { root: number; kind: string; tones: number[]; long: number }>();
  for (const { symbol, long } of spansOf(barsOf(chart))) {
    const chord = symbol === null ? null : chartChord(symbol);
    if (!chord) continue;
    const kind = chordKind(chord.intervals) ?? 'major';
    const seventh = kind === 'major' && chord.intervals.includes(10) ? 'seventh' : kind;
    const name = `${chord.root} ${seventh}`;
    const one = found.get(name) ?? { root: chord.root, kind: seventh, tones: [], long: 0 };
    one.tones = chord.pitchClasses;
    one.long += long;
    found.set(name, one);
  }
  return [...found.values()];
}

const BLACK = [1, 3, 6, 8, 10];

/**
 * By how many half steps the song has to move for its chords to need the fewest black keys. Of two that
 * are as easy, the nearer one. 0 where nothing is easier than where it is.
 */
export function easiestOnKeys(chart: Chart): number {
  const chords = weights(chart);
  const cost = (by: number) =>
    chords.reduce(
      (sum, { tones, long }) =>
        sum + long * tones.filter((tone) => BLACK.includes(mod12(tone + by))).length,
      0,
    );
  return nearest(cost, [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]);
}

/** The chords a guitar plays with open strings, which need no finger across all of them. */
const OPEN: Readonly<Record<string, readonly number[]>> = {
  major: [0, 2, 4, 7, 9],
  seventh: [0, 2, 4, 7, 9, 11],
  minor: [2, 4, 9],
};
/** As far up the neck as a capo is of use. */
const HIGHEST_CAPO = 7;
/** What each fret of it costs, as a share of the song: the higher it sits, the thinner the guitar sounds. */
const PER_FRET = 0.03;

/**
 * Where on the neck of a guitar a capo makes the most of the chords easy ones. With it at the second
 * fret everything sounds two half steps higher than it is fingered.
 */
export function capoFor(chart: Chart): number {
  const chords = weights(chart);
  const all = chords.reduce((sum, { long }) => sum + long, 0);
  const cost = (capo: number) =>
    chords.reduce(
      (sum, { root, kind, long }) => sum + (OPEN[kind]?.includes(mod12(root - capo)) ? 0 : long),
      PER_FRET * capo * all,
    );
  return nearest(
    cost,
    Array.from({ length: HIGHEST_CAPO + 1 }, (_, i) => i),
  );
}

/** The first of these that costs least, and never one that is hardly better than the one before it. */
function nearest(cost: (by: number) => number, among: readonly number[]): number {
  let best = among[0]!;
  let least = cost(best);
  const clearly = 0.02 * least;
  for (const by of among.slice(1)) {
    const its = cost(by);
    if (its < least - clearly) [best, least] = [by, its];
  }
  return best;
}
