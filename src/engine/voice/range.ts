// The notes a voice sings with ease, found from what it held.
//
// Anybody can squeak higher or growl lower for a moment. What counts for
// choosing a key is a note that can be stayed on. So only a pitch that was
// held for half a second counts, and a slide, which passes through every
// pitch and stays on none, leaves nothing behind but the note it ended on.

import { middle, smoothed, stretches, type VoicePoint } from './line';

/** The lowest and the highest note sung with ease, as piano keys. */
export interface VoiceRange {
  low: number;
  high: number;
}

/** How long a pitch has to be held to count, in ms. */
export const HELD_MS = 500;
/** How far it may move meanwhile, from its lowest to its highest place, in semitones. */
const STRAY = 0.8;
/** A creak far below the voice's usual loudness is no note that a song could use. */
const FAINT = 0.2;

export interface HeldPitch {
  midi: number;
  /** When it began, and for how long it was held. */
  at: number;
  ms: number;
}

export function heldPitches(points: readonly VoicePoint[], least = HELD_MS): HeldPitch[] {
  const usual = middle(points.map((p) => p.level));
  const out: HeldPitch[] = [];
  for (const breath of stretches(points)) {
    const even = smoothed(breath);
    let i = 0;
    while (i < even.length) {
      let [low, high] = [even[i]!.midi, even[i]!.midi];
      let j = i + 1;
      for (; j < even.length; j += 1) {
        low = Math.min(low, even[j]!.midi);
        high = Math.max(high, even[j]!.midi);
        if (high - low > STRAY) break;
      }
      const held = even.slice(i, j);
      const ms = held.at(-1)!.ms - held[0]!.ms;
      if (ms < least) {
        i += 1;
        continue;
      }
      if (middle(held.map((p) => p.level)) >= usual * FAINT)
        out.push({ midi: middle(held.map((p) => p.midi)), at: held[0]!.ms, ms });
      i = j;
    }
  }
  return out;
}

/** The lowest or the highest pitch held in a line, as the nearest piano key. Null when none was. */
export function furthestHeld(points: readonly VoicePoint[], way: 'down' | 'up'): number | null {
  const held = heldPitches(points).map((h) => h.midi);
  if (held.length === 0) return null;
  return Math.round(way === 'down' ? Math.min(...held) : Math.max(...held));
}

/** A range narrower than this was most likely cut short: hardly any tune fits into it. In semitones. */
export const NARROW = 7;

/** "a fifth", "an octave", "an octave and a half": how wide a stretch is, in words, to the nearest half octave. */
export function widthWords(semitones: number): string {
  const halves = Math.round(semitones / 6);
  if (halves < 2) return halves === 1 ? 'half an octave' : 'a few semitones';
  const octaves = Math.floor(halves / 2);
  const count =
    octaves === 1 ? 'an octave' : `${['', '', 'two', 'three', 'four'][octaves]} octaves`;
  if (halves % 2 === 0) return count;
  return octaves === 1 ? 'an octave and a half' : count.replace(' octaves', ' and a half octaves');
}
