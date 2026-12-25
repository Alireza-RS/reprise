// Short tunes thrown together by dice, in a key that is known for certain.
//
// A key is set up here the way most songs do it: with the chord on its home
// note, the chord on the fourth note and the chord on the fifth. Each of them
// lends the tune two beats of notes. The last one holds the note that lies one
// key under the home note and leans on it, so a tune that stops there asks for
// one note more.

import { noteWeights, rankKeys } from '../listen/keyfind';
import type { Mode } from '../music/scales';

export interface Tone {
  /** Seconds from the beginning. */
  at: number;
  dur: number;
  midi: number;
}

export interface Struck {
  at: number;
  dur: number;
  midi: number[];
  /** The lowest note of it, an octave further down. */
  bass: number;
}

export interface Phrase {
  /** The home note, 0 for C to 11 for B. */
  home: number;
  mode: Mode;
  tune: Tone[];
  /** The chords that lie under it. Whoever plays the tune may leave them out. */
  chords: Struck[];
  /** The home note nearest to where the tune stops. */
  rest: number;
  /** When it is over, in seconds. */
  end: number;
}

export type MainChord = 'one' | 'four' | 'five';

/** Semitones above the home note. In minor the seventh note is raised, as songs do it, so that it leans on the home note. */
const SCALE: Readonly<Record<Mode, readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 11],
};

/**
 * The notes of the scale that a tune takes from each chord, counted from 0. The
 * chord on the fifth note always comes last, and lends only the two notes that
 * lie next to the home note.
 */
const LENT: Readonly<Record<MainChord, readonly number[]>> = {
  one: [0, 2, 4],
  four: [3, 5, 0],
  five: [6, 1],
};

const ROOT: Readonly<Record<MainChord, number>> = { one: 0, four: 5, five: 7 };

/** A main chord of a key, as semitones above the home note, laid so that the hand hardly moves from one to the next. */
export function mainChord(which: MainChord, mode: Mode): { midi: number[]; bass: number } {
  const [third, sixth] = mode === 'major' ? [4, 9] : [3, 8];
  const midi = { one: [0, third, 7], four: [0, 5, sixth], five: [-1, 2, 7] }[which];
  return { midi, bass: ROOT[which] - 12 };
}

/** How the two beats over a chord are filled, in beats. */
const FILLINGS: readonly (readonly number[])[] = [
  [1, 1],
  [1, 0.5, 0.5],
  [0.5, 0.5, 1],
];

const PLANS: readonly (readonly MainChord[])[] = [
  ['one', 'four', 'five'],
  ['one', 'four', 'one', 'five'],
];

/** The lowest and the highest place the tune goes to, in steps of the scale from the home note. */
const [LOWEST, HIGHEST] = [-3, 9];

export const pick = <T>(from: readonly T[], roll: () => number): T =>
  from[Math.floor(roll() * from.length)]!;

const degree = (step: number) => ((step % 7) + 7) % 7;
const heightOf = (step: number, mode: Mode) =>
  12 * Math.floor(step / 7) + SCALE[mode][degree(step)]!;

/** In minor the way from the sixth note to the raised seventh is a gap of three keys: no place for a step. */
const isAwkward = (a: number, b: number, mode: Mode) =>
  mode === 'minor' && Math.abs(a - b) === 1 && [a, b].map(degree).sort().join() === '5,6';

/** One tune over some chords, as steps of the scale with their lengths in beats. */
function wander(
  plan: readonly MainChord[],
  mode: Mode,
  roll: () => number,
): { step: number; beats: number }[] {
  const out: { step: number; beats: number }[] = [];
  let last = pick([0, 2, 4, 7], roll);
  plan.forEach((chord, i) => {
    const isLast = i === plan.length - 1;
    let beat = 0;
    for (const beats of isLast ? [2] : pick(FILLINGS, roll)) {
      // On the beat a note of the chord, between two beats whatever lies next to the last one.
      const isBetween = beat % 1 !== 0;
      const fits = (step: number) =>
        isBetween
          ? Math.abs(step - last) === 1
          : LENT[chord].includes(degree(step)) && Math.abs(step - last) <= 4;
      const open = Array.from({ length: HIGHEST - LOWEST + 1 }, (_, k) => LOWEST + k).filter(
        (step) => fits(step) && step !== last && !isAwkward(last, step, mode),
      );
      if (out.length > 0 || isBetween) last = open.length > 0 ? pick(open, roll) : last;
      out.push({ step: last, beats });
      beat += beats;
    }
  });
  return out;
}

/** How far the key of a tune must be ahead of every other one, by the measure of the key finder. */
const CLEARLY = 0.08;

/** Whether the notes alone say which key it is: to a listener who hears no chords as well. */
function isPlain(tune: readonly { midi: number; length: number }[], pc: number, mode: Mode) {
  const [first, second] = rankKeys(noteWeights(tune));
  return first!.pc === pc && first!.mode === mode && first!.fit - second!.fit >= CLEARLY;
}

/**
 * A tune of three or four chords. It stops on a note that leans on the home
 * note, unless it `closes`: then the home note comes after it.
 */
export function makePhrase(mode: Mode, roll: () => number, closes = false): Phrase {
  const beat = 60 / (96 + 28 * roll());
  for (;;) {
    const home = 57 + Math.floor(roll() * 12);
    const plan = pick(PLANS, roll);
    const steps = wander(plan, mode, roll);
    const last = steps.at(-1)!.step;
    const rest = home + 12 * Math.round(last / 7);
    if (closes) steps.push({ step: 7 * Math.round(last / 7), beats: 2 });
    const heights = steps.map(({ step, beats }) => ({
      midi: home + heightOf(step, mode),
      length: Math.min(beats, 1),
    }));
    if (!isPlain(heights, home % 12, mode)) continue;
    let at = 0;
    const tune = steps.map(({ beats }, i): Tone => {
      const tone = { at: at * beat, dur: beats * beat * 0.95, midi: heights[i]!.midi };
      at += beats;
      return tone;
    });
    const chords = [...plan, ...(closes ? (['one'] as const) : [])].map((which, i): Struck => {
      const { midi, bass } = mainChord(which, mode);
      // Under the tune, and out of its way.
      return {
        at: i * 2 * beat,
        dur: 1.9 * beat,
        midi: midi.map((m) => home - 12 + m),
        bass: home - 12 + bass,
      };
    });
    return { home: home % 12, mode, tune, chords, rest, end: at * beat };
  }
}
