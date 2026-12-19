// The distance between two notes, named the way musicians name it.

export interface IntervalInfo {
  semitones: number;
  /** Short label: "M3", "P5". */
  short: string;
  /** Spoken name: "major third". */
  name: string;
  /** How many letter names the interval spans: a third spans three (C, D, E). */
  number: number;
}

export const INTERVALS: readonly IntervalInfo[] = [
  { semitones: 0, short: 'P1', name: 'unison', number: 1 },
  { semitones: 1, short: 'm2', name: 'minor second', number: 2 },
  { semitones: 2, short: 'M2', name: 'major second', number: 2 },
  { semitones: 3, short: 'm3', name: 'minor third', number: 3 },
  { semitones: 4, short: 'M3', name: 'major third', number: 3 },
  { semitones: 5, short: 'P4', name: 'perfect fourth', number: 4 },
  { semitones: 6, short: 'TT', name: 'tritone', number: 4 },
  { semitones: 7, short: 'P5', name: 'perfect fifth', number: 5 },
  { semitones: 8, short: 'm6', name: 'minor sixth', number: 6 },
  { semitones: 9, short: 'M6', name: 'major sixth', number: 6 },
  { semitones: 10, short: 'm7', name: 'minor seventh', number: 7 },
  { semitones: 11, short: 'M7', name: 'major seventh', number: 7 },
  { semitones: 12, short: 'P8', name: 'octave', number: 8 },
];

/** Interval for a semitone count 0..12; larger distances are folded into one octave. */
export function intervalFor(semitones: number): IntervalInfo {
  const abs = Math.abs(Math.round(semitones));
  const folded = abs > 12 ? ((abs - 1) % 12) + 1 : abs;
  return INTERVALS[folded]!;
}

/**
 * How a melody moves between two notes in plain words: a repeat, a step to
 * the neighbouring note, or a jump (skip) over at least one note.
 */
export function motionKind(semitones: number): 'repeat' | 'step' | 'jump' {
  const abs = Math.abs(semitones);
  if (abs === 0) return 'repeat';
  return abs <= 2 ? 'step' : 'jump';
}

/** The frequency ratio of an equal-tempered interval: 7 semitones is about 1.498. */
export function intervalRatio(semitones: number): number {
  return 2 ** (semitones / 12);
}
