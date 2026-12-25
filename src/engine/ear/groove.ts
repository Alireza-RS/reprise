// Music to tap along with, at a speed that is known exactly.

import type { Mode } from '../music/scales';
import { tapTempo, tempoRelation, type TapReading, type TempoRelation } from '../listen/tempo';
import type { Sounding } from './games';
import { mainChord, pick, type MainChord } from './phrase';

export interface Groove {
  bpm: number;
  piece: Sounding[];
  /** When the music stops, in seconds. From the last level on the learner carries on alone. */
  end: number;
  /** Whether the beat has to be kept up after the music has stopped. */
  goesOn: boolean;
}

/** A low note on every beat; then on every other one; then chords only at the beginning of a bar; then silence after two bars. */
export const GROOVES = { levels: 4, needed: 2 } as const;

/** Bars of the music, where it does not stop on purpose. */
const BARS = 8;
/** Beats of music before the learner has to carry on alone. */
const LEAD = 8;

const [SLOWEST, FASTEST] = [58, 144];

export function makeGroove(level: number, roll: () => number): Groove {
  // Even steps for the ear are factors: as many tunes from 60 to 80 as from 105 to 140.
  const bpm = Math.round(SLOWEST * (FASTEST / SLOWEST) ** roll());
  const beat = 60 / bpm;
  const home = 55 + Math.floor(roll() * 10);
  const mode: Mode = roll() < 0.65 ? 'major' : 'minor';
  const plan: MainChord[] = ['one', 'four', 'one', 'five', 'one', 'four', 'five', 'one'];
  const goesOn = level >= 4;
  const beats = goesOn ? LEAD : BARS * 4;
  const piece: Sounding[] = [];
  /** Whether the tune has a note between the last beat and this one. */
  let isFilled = false;
  for (let i = 0; i < beats; i += 1) {
    const { midi, bass } = mainChord(plan[Math.floor(i / 4) % plan.length]!, mode);
    const chord = midi.map((m) => home + m);
    const at = i * beat;
    const isFirst = i % 4 === 0;
    if (level === 1) {
      piece.push({ at, dur: beat * 0.8, midi: home + bass, voice: 'pluck', gain: 0.3 });
      piece.push({ at: at + beat / 2, dur: beat * 0.35, midi: chord, gain: 0.16 });
      continue;
    }
    if (level === 3) {
      if (isFirst) piece.push({ at, dur: beat * 3.8, midi: [home + bass, ...chord], gain: 0.26 });
    } else if (i % 2 === 0)
      piece.push({ at, dur: beat * 0.9, midi: home + bass, voice: 'pluck', gain: 0.3 });
    else piece.push({ at, dur: beat * 0.5, midi: chord, gain: 0.2 });
    // A tune over it: now one note to a beat, now two, and at the third level some come half a beat early.
    const early = level === 3 && !isFirst && roll() < 0.3;
    const note = () => 12 + pick(chord, roll);
    // Such a one takes the place of a note between the beats: the tune is a single voice.
    if (early && isFilled) piece.pop();
    piece.push({ at: early ? at - beat / 2 : at, dur: beat * 0.45, midi: note(), gain: 0.2 });
    isFilled = !early && roll() < 0.4;
    if (isFilled) piece.push({ at: at + beat / 2, dur: beat * 0.4, midi: note(), gain: 0.16 });
  }
  piece.sort((a, b) => a.at - b.at);
  return { bpm, piece, end: beats * beat, goesOn };
}

/** Taps that are read: so many gaps between them show a speed. */
export const TAPS = 9;

/** How far the tapped speed may be from the true one, as a share. */
export const CLOSE = 0.04;

export interface TapVerdict {
  /** Taps a minute, or null where there were too few of them. */
  bpm: number | null;
  relation: TempoRelation;
  /** Whether the taps came evenly enough to be read. */
  isEven: boolean;
  isRight: boolean;
}

/**
 * Holds taps against the music. Somebody who taps on every other beat, or
 * twice on each, has heard the beat as well: where it is counted from is a
 * choice, and there is no right one.
 */
export function judgeTaps(times: readonly number[], bpm: number): TapVerdict {
  const read: TapReading | null = tapTempo(times);
  if (!read) return { bpm: null, relation: 'different', isEven: false, isRight: false };
  const relation = tempoRelation(bpm, read.bpm, CLOSE);
  return {
    bpm: read.bpm,
    relation,
    isEven: read.steady,
    isRight: relation !== 'different' && read.steady,
  };
}
