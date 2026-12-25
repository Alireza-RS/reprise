// A beat as a picture: a line for each thing that sounds in it, sixteen steps
// to a bar, and on it a mark for every stroke. How high a mark is says how
// loud it is, and where it stands says when: what comes late stands a little
// to the right of its step. The bass and the keys are drawn as notes, higher
// ones higher up, for as long as they last.

import {
  ROUND,
  STEPS,
  strokesOf,
  swung,
  type Feel,
  type Groove,
  type Lane,
  type Row,
  type Tone,
} from '../../engine/flow/grooves';

export interface Mark {
  /** From which step on it is lit, and until which: steps of the whole round. */
  step: number;
  until: number;
  /** Where it stands, in steps of its bar, and how wide it is. */
  x: number;
  wide: number;
  /** From the bottom of the line up, as shares of its height. */
  low: number;
  high: number;
  /** Where it ends, if it slides. */
  to?: number;
}

export interface Line {
  lane: Lane;
  /** Struck, or held. */
  kind: 'strokes' | 'notes';
  bars: Mark[][];
}

const barOf = (step: number) => Math.min(ROUND - 1, Math.floor(step / STEPS));

function byBar(marks: readonly Mark[]): Mark[][] {
  const bars: Mark[][] = Array.from({ length: ROUND }, () => []);
  for (const mark of marks) bars[barOf(mark.step)]!.push(mark);
  return bars;
}

/** A thing that is late by so many milliseconds is late by this much of a step. */
const inSteps = (ms: number, bpm: number) => ms / (60_000 / bpm / 4);

function strokes(row: Row, feel: Feel, bpm: number): Mark[] {
  const all = strokesOf(row, feel);
  return all.map((stroke): Mark => {
    const step = Math.floor(stroke.step);
    const together = all.filter((other) => Math.floor(other.step) === step).length;
    return {
      step,
      until: step + 1,
      x: stroke.at + inSteps(row.late ?? 0, bpm) - barOf(stroke.step) * STEPS,
      wide: together > 1 ? 0.8 / together : 0.56,
      low: 0,
      high: 0.24 + 0.76 * stroke.loud,
    };
  });
}

function notes(tones: readonly Tone[], feel: Feel): Mark[] {
  const all = tones.flatMap(({ midi, to }) => (to === undefined ? [midi] : [midi, to]));
  const [lowest, highest] = [Math.min(...all), Math.max(...all)];
  // Room is left above and below, and one note alone lies in the middle.
  const height = (midi: number) =>
    highest === lowest ? 0.5 : 0.12 + (0.76 * (midi - lowest)) / (highest - lowest);
  return tones.map((tone): Mark => {
    const at = swung(tone.at, feel);
    const y = height(tone.midi);
    return {
      step: tone.at,
      until: tone.at + tone.long,
      x: at - barOf(tone.at) * STEPS,
      wide: swung(tone.at + tone.long, feel) - at - 0.16,
      low: y,
      high: y,
      ...(tone.to === undefined ? {} : { to: height(tone.to) }),
    };
  });
}

/** Every line of a beat, from the hi-hats down to the bass and the keys. What is left out of it has a line without a mark. */
export function pictureOf(groove: Groove, whole: Groove, feel: Feel): Line[] {
  const { bpm } = groove;
  return [
    ...whole.rows.map((row): Line => {
      const its = groove.rows.find(({ called }) => called === row.called);
      return {
        lane: row.called,
        kind: 'strokes',
        bars: byBar(its ? strokes(its, feel, bpm) : []),
      };
    }),
    { lane: 'Bass', kind: 'notes', bars: byBar(notes(groove.bass.tones, feel)) },
    {
      lane: 'Keys',
      kind: 'notes',
      bars: byBar(
        notes(
          groove.keys.flatMap(({ tones }) => tones),
          feel,
        ),
      ),
    },
  ];
}

/** Whether a mark is lit at a step of the round. */
export const isLit = (mark: Mark, at: number | null): boolean =>
  at !== null && at >= mark.step && at < mark.until;
