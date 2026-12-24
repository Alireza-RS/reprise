// Words for what a voice did: how far from a note, how far from where it was
// asked for, how wide a jump.

import { plural } from '../../app/format';
import { intervalFor } from '../../engine/music/intervals';
import { noteName } from '../../engine/music/notes';
import { widthWords, type VoiceRange } from '../../engine/voice/range';
import type { SungOutcome } from '../../engine/voice/sung';

/** "C3 to G4, an octave and a half". */
export const rangeWords = ({ low, high }: VoiceRange): string =>
  `${noteName(low)} to ${noteName(high)}, ${widthWords(high - low)}`;

export const OUTCOME_WORDS: Readonly<Record<SungOutcome, string>> = {
  right: 'on the note',
  low: 'too low',
  high: 'too high',
  missing: 'not heard',
};

const about = (cents: number) => Math.round(Math.abs(cents));

/** "right on it", "30 cents low". */
export function offWords(cents: number, low = 'low', high = 'high'): string {
  if (Math.abs(cents) < 10) return 'right on it';
  return `${plural(about(cents), 'cent')} ${cents < 0 ? low : high}`;
}

/** "3 semitones lower": how far one height is from another. Less than a semitone is said in cents. */
export function awayWords(semitones: number): string {
  const way = semitones < 0 ? 'lower' : 'higher';
  const whole = Math.round(Math.abs(semitones));
  if (whole === 0) return `${plural(about(semitones * 100), 'cent')} ${way}`;
  if (whole === 12) return `an octave ${way}`;
  return `${plural(whole, 'semitone')} ${way}`;
}

/** "a perfect fifth up", "a minor third down". */
export function jumpWords(semitones: number): string {
  const { name } = intervalFor(semitones);
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name} ${semitones < 0 ? 'down' : 'up'}`;
}
