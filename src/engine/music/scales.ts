// Scales and keys, built from the step patterns the plan teaches:
// major is 2 2 1 2 2 2 1 semitones, natural minor is 2 1 2 2 1 2 2.

import { LETTERS, LETTER_SEMITONES, type Letter, type SpelledNote } from './notes';

export type Mode = 'major' | 'minor';

export const SCALE_STEPS: Readonly<Record<Mode, readonly number[]>> = {
  major: [2, 2, 1, 2, 2, 2, 1],
  minor: [2, 1, 2, 2, 1, 2, 2],
};

/** Semitone offsets of the seven scale degrees above the tonic. */
export function scaleOffsets(mode: Mode): number[] {
  const out = [0];
  for (const step of SCALE_STEPS[mode].slice(0, 6)) out.push(out[out.length - 1]! + step);
  return out;
}

/** The pitch classes (0..11) of a scale. */
export function scalePitchClasses(tonicPc: number, mode: Mode): number[] {
  return scaleOffsets(mode).map((o) => (((tonicPc + o) % 12) + 12) % 12);
}

export interface Key {
  tonic: { letter: Letter; alter: number };
  mode: Mode;
}

/**
 * Spells the seven notes of a key so that each letter is used exactly once,
 * which is how key signatures work: D major is D E F♯ G A B C♯, never D E G♭.
 */
export function spellScale(key: Key): { letter: Letter; alter: number }[] {
  const offsets = scaleOffsets(key.mode);
  const tonicPc = LETTER_SEMITONES[key.tonic.letter] + key.tonic.alter;
  const startIndex = LETTERS.indexOf(key.tonic.letter);
  return offsets.map((offset, degree) => {
    const letter = LETTERS[(startIndex + degree) % 7]!;
    const wanted = tonicPc + offset;
    let alter = (wanted - LETTER_SEMITONES[letter]) % 12;
    if (alter > 6) alter -= 12;
    if (alter < -6) alter += 12;
    return { letter, alter };
  });
}

/**
 * The key signature of a key: positive for sharps, negative for flats.
 * C major and A minor are 0; G major is 1; F major is -1.
 */
export function keySignature(key: Key): number {
  const altered = spellScale(key).filter((n) => n.alter !== 0);
  if (altered.length === 0) return 0;
  return altered[0]!.alter > 0 ? altered.length : -altered.length;
}

/** The letters a key signature alters, in the order they are written on the staff. */
export function signatureLetters(signature: number): Letter[] {
  const sharps: Letter[] = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
  const flats: Letter[] = ['B', 'E', 'A', 'D', 'G', 'C', 'F'];
  return signature >= 0 ? sharps.slice(0, signature) : flats.slice(0, -signature);
}

/** Major key names by signature, -7 (seven flats) to +7 (seven sharps). */
const MAJOR_BY_SIGNATURE = [
  'Cb',
  'Gb',
  'Db',
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
] as const;
const MINOR_BY_SIGNATURE = [
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
  'G#',
  'D#',
  'A#',
] as const;

/** Name of the key with a given signature: keyNameForSignature(1, 'major') is "G". */
export function keyNameForSignature(signature: number, mode: Mode): string {
  const table = mode === 'major' ? MAJOR_BY_SIGNATURE : MINOR_BY_SIGNATURE;
  return table[signature + 7] ?? 'C';
}

/** The key with the same notes and the other mode: C major pairs with A minor. */
export function relativeKey(key: Key): Key {
  const scale = spellScale(key);
  const partner = key.mode === 'major' ? scale[5]! : scale[2]!;
  return { tonic: partner, mode: key.mode === 'major' ? 'minor' : 'major' };
}

/** Whether a spelled note belongs to the key as written. */
export function inKey(note: Pick<SpelledNote, 'letter' | 'alter'>, key: Key): boolean {
  return spellScale(key).some((n) => n.letter === note.letter && n.alter === note.alter);
}

/** Scale degree 1..7 of a pitch class in a key, or null when it is outside the scale. */
export function scaleDegree(pc: number, key: Key): number | null {
  const tonicPc = LETTER_SEMITONES[key.tonic.letter] + key.tonic.alter;
  const index = scalePitchClasses(tonicPc, key.mode).indexOf(((pc % 12) + 12) % 12);
  return index < 0 ? null : index + 1;
}
