// Which note a song is at home on, found from its chords alone. No single sign
// is enough. Several of them together are right for 88 of 100 hits, and for
// most of the others the right one comes second or third, so these are offered
// as well. How much each sign counts was fitted to one half of the hits and
// tried on the other half.

import type { Chord } from '../music/chords';
import { LETTER_SEMITONES, parseNoteName } from '../music/notes';
import { scalePitchClasses, type Key, type Mode } from '../music/scales';
import { fifthsOf, keyWith } from '../score/sheet';
import { barsOf, chartChord, spansOf, type Chart } from './chart';

const mod12 = (n: number) => ((n % 12) + 12) % 12;

const isMinor = ({ intervals }: Chord) => intervals.includes(3) && !intervals.includes(4);
const isMajor = ({ intervals }: Chord) => intervals.includes(4);

/** What the chords of a song say, whatever its home is. */
interface Heard {
  /** One after the other, each with its share of the song. */
  chords: { chord: Chord; share: number }[];
  /** The first chord of each part. */
  begins: Chord[];
  /** The last chord of each line. */
  ends: Chord[];
}

function heardIn(chart: Chart): Heard {
  const bars = barsOf(chart);
  const spans = spansOf(bars).flatMap(({ symbol, long, part }) => {
    const chord = symbol === null ? null : chartChord(symbol);
    return chord ? [{ chord, long, part }] : [];
  });
  const all = spans.reduce((sum, { long }) => sum + long, 0);
  const ends = new Map<string, Chord>();
  for (const { part, line, spans: its } of bars)
    for (const { symbol } of its) {
      const chord = symbol === null ? null : chartChord(symbol);
      if (chord) ends.set(`${part} ${line}`, chord);
    }
  return {
    chords: spans.map(({ chord, long }) => ({ chord, share: long / all })),
    begins: spans.filter(({ part }, i) => part !== spans[i - 1]?.part).map(({ chord }) => chord),
    ends: [...ends.values()],
  };
}

/** How much each sign counts. */
const COUNTS = {
  /** The notes of the chords are notes of the scale. */
  inScale: 9.6,
  /** The home chord sounds for long. */
  isHome: 6.1,
  /** The song begins with it. */
  first: 0.9,
  /** The chord on the fifth note goes to it, or the one on the fourth. */
  fromFive: 3,
  fromFour: 3.5,
  /** The chord on the fourth note sounds for long. */
  isFour: 2.8,
  /** Parts begin with it. */
  begins: 2,
  /** Lines end on the fifth, which wants to go home. */
  endsOnFive: 1.6,
};

function worth({ chords, begins, ends }: Heard, tonic: number, mode: Mode): number {
  const scale = new Set(scalePitchClasses(tonic, mode));
  // In minor the seventh note is raised as often as not.
  if (mode === 'minor') scale.add(mod12(tonic + 11));
  const isHome = (chord: Chord) =>
    chord.root === tonic && (mode === 'minor' ? isMinor(chord) : !isMinor(chord));
  const isOn = (chord: Chord, steps: number) => chord.root === mod12(tonic + steps);
  let sum = 0;
  chords.forEach(({ chord, share }, i) => {
    const fitting = chord.pitchClasses.filter((pc) => scale.has(pc)).length;
    sum += COUNTS.inScale * share * (fitting / chord.pitchClasses.length);
    if (isHome(chord)) sum += COUNTS.isHome * share;
    if (isOn(chord, 5)) sum += COUNTS.isFour * share;
    const next = chords[i + 1]?.chord;
    if (!next || !isHome(next)) return;
    if (isOn(chord, 7) && isMajor(chord)) sum += COUNTS.fromFive / chords.length;
    if (isOn(chord, 5)) sum += COUNTS.fromFour / chords.length;
  });
  const share = (all: readonly Chord[], is: (chord: Chord) => boolean) =>
    all.filter(is).length / all.length;
  if (isHome(chords[0]!.chord)) sum += COUNTS.first;
  return (
    sum +
    COUNTS.begins * share(begins, isHome) +
    COUNTS.endsOnFive * share(ends, (chord) => isOn(chord, 7))
  );
}

/** The key on this note, called as the chords of the song are called: "Bb" where there is a "Bbm". */
function keyOn(tonic: number, mode: Mode, chords: Heard['chords']): Key {
  const its = chords.find(({ chord }) => chord.root === tonic);
  const name = its && parseNoteName(/^[A-G][b#]?/.exec(its.chord.symbol)![0]);
  if (name) {
    const signs = fifthsOf(name) - (mode === 'minor' ? 3 : 0);
    if (Math.abs(signs) <= 7) return { tonic: { letter: name.letter, alter: name.alter }, mode };
  }
  // The one with the fewest signs.
  const on = ({ letter, alter }: Key['tonic']) => mod12(LETTER_SEMITONES[letter] + alter);
  const signs = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6];
  const all = signs.map((one) => keyWith(one, mode).tonic);
  return { tonic: all.find((its) => on(its) === tonic)!, mode };
}

export interface Home {
  key: Key;
  /** Between 0 and 1. */
  sure: number;
}

/** The keys that a song may be in, the likeliest first. None for a song without chords. */
export function homesOf(chart: Chart): Home[] {
  const heard = heardIn(chart);
  if (heard.chords.length === 0) return [];
  const all = (['major', 'minor'] as const).flatMap((mode) =>
    Array.from({ length: 12 }, (_, tonic) => ({ tonic, mode, worth: worth(heard, tonic, mode) })),
  );
  all.sort((a, b) => b.worth - a.worth);
  const sum = all.reduce((so, one) => so + Math.exp(one.worth - all[0]!.worth), 0);
  return all.slice(0, 3).map(({ tonic, mode, worth: its }) => ({
    key: keyOn(tonic, mode, heard.chords),
    sure: Math.exp(its - all[0]!.worth) / sum,
  }));
}
