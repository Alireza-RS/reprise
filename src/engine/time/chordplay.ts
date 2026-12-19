// Reads left-hand chords from the keyboard cable.
//
// A home keyboard can make a chord three ways, and the app accepts all of
// them:
//
//  - Fingered: the left hand plays the chord's own notes (C, E and G for C).
//  - Single finger: one key names the chord and the keyboard fills it in.
//    The usual convention is: the key alone is the major chord; the key with
//    a black key to its left is the minor chord; with a white key to its
//    left, the seventh; with both, the minor seventh.
//  - The keyboard's own backing: with automatic accompaniment switched on,
//    the bass and chord parts it generates are sent down the cable on their
//    own channels, and the chord can be read from those notes.
//
// The left hand is taken to be everything below the tune's lowest note.

import { chordMatchScore, parseChord, type Chord } from '../music/chords';
import { isNatural } from '../music/notes';
import type { Grade } from '../schedule/scheduler';
import { gradeRun } from '../session/grade';
import type { ChordSpot } from './timeline';

export type ChordFamily = 'major' | 'minor' | 'seventh' | 'minor-seventh' | 'other';

export function chordFamily(chord: Chord): ChordFamily {
  switch (chord.quality) {
    case '':
    case 'maj':
    case 'M':
      return 'major';
    case 'm':
    case 'min':
    case '-':
      return 'minor';
    case '7':
      return 'seventh';
    case 'm7':
    case 'min7':
    case '-7':
      return 'minor-seventh';
    default:
      return 'other';
  }
}

const pc = (midi: number) => ((Math.round(midi) % 12) + 12) % 12;
const ROOT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const FAMILY_SUFFIX: Record<ChordFamily, string> = {
  major: '',
  minor: 'm',
  seventh: '7',
  'minor-seventh': 'm7',
  other: '',
};

/** Reads one to three keys by the single-finger convention. Null when they do not fit it. */
export function singleFinger(
  keys: readonly number[],
): { root: number; family: ChordFamily } | null {
  const distinct = [...new Set(keys.map((k) => Math.round(k)))].sort((a, b) => a - b);
  if (distinct.length === 0 || distinct.length > 3) return null;
  const top = distinct[distinct.length - 1]!;
  const below = distinct.slice(0, -1);
  const black = below.some((k) => !isNatural(k));
  const white = below.some((k) => isNatural(k));
  if (below.length === 2 && !(black && white)) return null;
  const family: ChordFamily =
    black && white ? 'minor-seventh' : black ? 'minor' : white ? 'seventh' : 'major';
  return { root: pc(top), family };
}

/** The plainest chord name that fits a set of notes, or the note names when none fits well. */
export function nameChord(midis: readonly number[]): string {
  const pcs = [...new Set(midis.map(pc))];
  if (pcs.length === 0) return 'nothing';
  let best = { symbol: '', score: 0 };
  for (const suffix of ['', 'm', '7', 'm7']) {
    for (let root = 0; root < 12; root += 1) {
      const chord = parseChord(`${ROOT_NAMES[root]}${suffix}`);
      if (!chord) continue;
      const score = chordMatchScore(pcs, chord);
      if (score > best.score + 1e-9) best = { symbol: chord.symbol, score };
    }
  }
  if (best.score >= 0.6) return best.symbol;
  return pcs
    .sort((a, b) => a - b)
    .map((p) => ROOT_NAMES[p]!)
    .join(' ');
}

export interface ChordKey {
  /** When the key went down, in milliseconds from the passage's first bar line, with the input's offset already taken off. */
  ms: number;
  midi: number;
  /** MIDI channel, 1 to 16. */
  channel: number;
}

export interface ChordSpotResult {
  spot: number;
  outcome: 'right' | 'wrong' | 'missed';
  /** How the chord was read. */
  by?: 'single-finger' | 'fingered' | 'backing';
  /** What was heard, for a wrong chord. */
  got?: string;
  /** Milliseconds early (negative) or late, for a chord played by hand. */
  error?: number;
}

export interface ChordJudgeOptions {
  windowMs: number;
  beatMs: number;
  /** The channel the learner's own keys arrive on. */
  playedChannel: number;
  /** Keys below this are the left hand. */
  split: number;
}

function readHand(
  expected: Chord,
  keys: readonly number[],
): Pick<ChordSpotResult, 'outcome' | 'by' | 'got'> {
  const pcs = [...new Set(keys.map(pc))];
  const tones = new Set(expected.pitchClasses);
  const family = chordFamily(expected);
  // A full shape: three or more different notes.
  if (pcs.length >= 3) {
    return chordMatchScore(pcs, expected) >= 0.6
      ? { outcome: 'right', by: 'fingered' }
      : { outcome: 'wrong', by: 'fingered', got: nameChord(keys) };
  }
  const single = singleFinger(keys);
  if (single && single.root === expected.root && (family === 'other' || single.family === family))
    return { outcome: 'right', by: 'single-finger' };
  // Two notes of the chord with its root among them: a thin but honest shape.
  if (pcs.length === 2 && pcs.every((p) => tones.has(p)) && pcs.includes(expected.root))
    return { outcome: 'right', by: 'fingered' };
  const got = single
    ? `${ROOT_NAMES[single.root]}${FAMILY_SUFFIX[single.family]}`
    : nameChord(keys);
  return { outcome: 'wrong', by: single ? 'single-finger' : 'fingered', got };
}

/** Judges each chord change of a passage from what came down the cable. */
export function judgeChords(
  spots: readonly ChordSpot[],
  keys: readonly ChordKey[],
  options: ChordJudgeOptions,
): ChordSpotResult[] {
  const { windowMs, beatMs, playedChannel, split } = options;
  return spots.map((spot, index) => {
    const hand = keys.filter(
      (k) => k.channel === playedChannel && k.midi < split && Math.abs(k.ms - spot.ms) <= windowMs,
    );
    if (hand.length > 0) {
      const first = Math.min(...hand.map((k) => k.ms));
      return {
        spot: index,
        ...readHand(
          spot.chord,
          hand.map((k) => k.midi),
        ),
        error: first - spot.ms,
      };
    }
    // The keyboard's own backing: every channel but the learner's and the drums (10).
    const backing = keys.filter(
      (k) =>
        k.channel !== playedChannel &&
        k.channel !== 10 &&
        k.ms >= spot.ms - windowMs &&
        k.ms <= spot.ms + beatMs,
    );
    if (backing.length === 0) return { spot: index, outcome: 'missed' as const };
    const pcs = [...new Set(backing.map((k) => pc(k.midi)))];
    const tones = new Set(spot.chord.pitchClasses);
    const fits = chordMatchScore(pcs, spot.chord) >= 0.5 || pcs.every((p) => tones.has(p));
    return fits
      ? { spot: index, outcome: 'right' as const, by: 'backing' as const }
      : {
          spot: index,
          outcome: 'wrong' as const,
          by: 'backing' as const,
          got: nameChord(backing.map((k) => k.midi)),
        };
  });
}

/**
 * The mark for a passage played with chords. Each hand has to pass on its own.
 * Counted in one pile, a long tune would hide the chords: with eight chords
 * under forty notes, seven of the eight could be left out and the run would
 * still count as nearly all right. The numbers reported are both hands together.
 */
export function gradeWithChords(
  melody: { wrong: number; total: number },
  chords: readonly ChordSpotResult[],
): { correct: boolean; grade: Grade; wrong: number; total: number; chordsWrong: number } {
  const chordsWrong = chords.filter((c) => c.outcome !== 'right').length;
  const wrong = melody.wrong + chordsWrong;
  const total = melody.total + chords.length;
  const correct =
    gradeRun(melody.wrong, melody.total).correct && gradeRun(chordsWrong, chords.length).correct;
  return { correct, grade: !correct ? 1 : wrong === 0 ? 3 : 2, wrong, total, chordsWrong };
}
