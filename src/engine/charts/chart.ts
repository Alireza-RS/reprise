// The chords of a whole song, bar by bar: what a band has on its stand when it
// knows the song and only needs to be told where it goes. There is no tune in
// it. Where somebody has written down on which second of the record each line
// begins, a chart can run along with the record.
//
// Lengths are counted in eighth notes, because a quarter of 4/4 has two of them
// and a beat of 6/8 has three.

import { parseChord, type Chord } from '../music/chords';
import { LETTER_SEMITONES } from '../music/notes';
import { scalePitchClasses, type Key, type Mode } from '../music/scales';
import type { Meter } from '../score/sheet';

export interface ChartChord {
  /** As a lead sheet prints it: "Am7". Null while no chord sounds. */
  symbol: string | null;
  /** In eighth notes. */
  long: number;
}

export interface ChartBar {
  meter: Meter;
  chords: readonly ChartChord[];
  /** The music stands still here for as long as it likes, and nobody counts. */
  waits?: boolean;
}

/** Some bars that belong together, as a singer breathes. */
export interface ChartLine {
  bars: readonly ChartBar[];
  key: Key;
  /** Where it is on the record, in seconds. */
  at?: { from: number; to: number };
  /** Who is in front: "voice", "guitar". */
  leads: readonly string[];
  /** What is sung, where the chart has the words itself. */
  words?: string;
}

export interface ChartPart {
  /** Parts with the same letter have the same chords, or nearly. */
  letter: string;
  /** "verse", "chorus". */
  name: string;
  /** Which of its name it is, where there are several: 1, 2, 3. */
  count: number | null;
  lines: readonly ChartLine[];
}

export interface Chart {
  id: string;
  title: string;
  by: string;
  /** When it was a hit. */
  year?: number;
  meter: Meter;
  key: Key;
  parts: readonly ChartPart[];
  /** How long the record lasts, in seconds. */
  seconds?: number;
}

/** The notes of a chord as semitones above its root. "C1" is its root alone. Null for what is no chord. */
export function chordIntervals(symbol: string): number[] | null {
  return chartChord(symbol)?.intervals ?? null;
}

const read = new Map<string, Chord | null>();

/** What a chart prints as a chord: all that a lead sheet does, and "C1" for a C that sounds alone. */
export function chartChord(symbol: string): Chord | null {
  let chord = read.get(symbol);
  if (chord === undefined) {
    const [, root, bass = ''] = /^([A-G][b#]?)1(\/[A-G][b#]?)?$/.exec(symbol) ?? [];
    chord = parseChord(root ? `${root}(no3,no5)${bass}` : symbol);
    if (chord && root) chord = { ...chord, symbol, quality: '1' };
    read.set(symbol, chord);
  }
  return chord;
}

// ---- time ---------------------------------------------------------------------------

/** How long a beat is, in eighth notes: three where the beats of a bar fall into threes. */
export const beatOf = ({ num, den }: Meter): number =>
  den === 8 ? (num % 3 === 0 ? 3 : 1) : 8 / den;

export const barLong = ({ num, den }: Meter): number => (num * 8) / den;

/** A chord with where it is in the song. */
export interface Span extends ChartChord {
  /** In eighth notes from the beginning of the song. */
  from: number;
  /** Which bar of the song, counted from 0. */
  bar: number;
  part: number;
  key: Key;
}

export interface BarSpan {
  bar: ChartBar;
  /** In eighth notes from the beginning of the song. */
  from: number;
  long: number;
  part: number;
  line: number;
  /** On the record, in seconds. */
  at?: { from: number; to: number };
  spans: Span[];
}

/** Every bar of a song in its order. Between two seconds that are known the bars are taken to be equally fast. */
export function barsOf(chart: Chart): BarSpan[] {
  const out: BarSpan[] = [];
  let from = 0;
  let count = 0;
  chart.parts.forEach((part, p) =>
    part.lines.forEach((line, l) => {
      const all = line.bars.reduce((sum, { meter }) => sum + barLong(meter), 0);
      const begun = from;
      const when = (eighth: number) =>
        line.at && line.at.from + ((eighth - begun) / all) * (line.at.to - line.at.from);

      for (const bar of line.bars) {
        const long = barLong(bar.meter);
        const spans: Span[] = [];
        let at = from;
        for (const chord of bar.chords) {
          spans.push({
            ...chord,
            from: at,
            bar: count,
            part: p,
            key: line.key,
          });
          at += chord.long;
        }
        const its = line.at ? { at: { from: when(from)!, to: when(from + long)! } } : {};
        out.push({ bar, from, long, part: p, line: l, ...its, spans });
        from += long;
        count += 1;
      }
    }),
  );
  return out;
}

/** The chords one after the other, each as long as it lasts: one that goes on into the next bar is one. */
export function spansOf(bars: readonly BarSpan[]): Span[] {
  const out: Span[] = [];
  for (const { spans } of bars)
    for (const span of spans) {
      const last = out.at(-1);
      if (last && last.symbol === span.symbol && last.part === span.part && last.key === span.key) {
        last.long += span.long;
      } else out.push({ ...span });
    }
  return out;
}

/**
 * How fast the record goes, in beats a minute, from the lines whose seconds are known. The one in the
 * middle is taken: a line that slows down at the end of the song says nothing about the rest.
 */
export function tempoOf(chart: Chart): number | null {
  const lines: { pace: number; long: number }[] = [];
  for (const { lines: all } of chart.parts)
    for (const { bars, at } of all) {
      if (!at || at.to <= at.from || bars.some((bar) => bar.waits)) continue;
      const long = bars.reduce((sum, { meter }) => sum + barLong(meter), 0);
      lines.push({ pace: (at.to - at.from) / long, long });
    }
  if (lines.length === 0) return null;
  lines.sort((a, b) => a.pace - b.pace);
  const half = lines.reduce((sum, { long }) => sum + long, 0) / 2;
  let sum = 0;
  const { pace } = lines.find(({ long }) => (sum += long) >= half)!;
  return 60 / (pace * beatOf(chart.meter));
}

// ---- the key ------------------------------------------------------------------------

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/**
 * Whether a song that rests on this note is in major or in minor. Its home chord says so, by its
 * third. Where that is not heard, the scale does that holds more of what sounds.
 */
export function modeOn(tonic: Key['tonic'], chords: readonly ChartChord[]): Mode {
  const home = mod12(LETTER_SEMITONES[tonic.letter] + tonic.alter);
  const major = scalePitchClasses(home, 'major');
  const minor = scalePitchClasses(home, 'minor');
  let [third, scale] = [0, 0];
  for (const { symbol, long } of chords) {
    const chord = symbol === null ? null : chartChord(symbol);
    if (!chord) continue;
    if (chord.root === home)
      third += long * (Number(chord.intervals.includes(4)) - Number(chord.intervals.includes(3)));
    for (const pc of chord.pitchClasses)
      scale += long * (Number(major.includes(pc)) - Number(minor.includes(pc)));
  }
  return (third || scale) < 0 ? 'minor' : 'major';
}
