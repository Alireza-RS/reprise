// Which key a tune is sung in.
//
// A tune is a shape: the distances between its notes. Moved up or down as a
// whole it is still the same tune. A voice has a stretch in which it works
// with ease. So the tune is slid along until it lies inside that stretch, with
// some air above its highest note, because the top is where a voice tires.
//
// Moving by an octave costs nothing: the notes keep their names, and singer
// and keyboard are still in the same key. Any other move is made only when it
// is needed, and then to the key with the fewest black keys that serves.

import { signatureMoved } from '../score/transpose';
import type { VoiceRange } from './range';

export interface TuneNote {
  midi: number;
  /** How long it lasts, in any unit. */
  length: number;
}

export interface Fitted {
  /** How far the tune is moved, in semitones. Down is negative. */
  shift: number;
  /** Lowest and highest note of the tune where it is now. */
  low: number;
  high: number;
  /** How far it reaches beyond the voice at either end, in semitones. */
  below: number;
  above: number;
}

/** Air left above the highest and below the lowest note, in semitones, where there is room for it. */
const AIR_ABOVE = 2;
const AIR_BELOW = 1;
/** The furthest a tune is moved. */
const FURTHEST = 36;

const beyond = (by: number) => Math.max(0, by);

/** The tune moved by `shift`, and where that leaves it in the voice. */
export function movedBy(
  notes: readonly TuneNote[],
  range: VoiceRange | null,
  shift: number,
): Fitted {
  const heights = notes.map((n) => n.midi + shift);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  return {
    shift,
    low,
    high,
    below: range ? beyond(range.low - low) : 0,
    above: range ? beyond(high - range.high) : 0,
  };
}

/**
 * The best place for a tune in a voice. `signature` is the tune's own number
 * of sharps (flats are negative).
 */
export function fitTune(notes: readonly TuneNote[], signature: number, range: VoiceRange): Fitted {
  const room = range.high - range.low;
  const span = movedBy(notes, range, 0);
  const spare = Math.max(0, room - (span.high - span.low));
  // With little room to spare the air is shared out in the same proportion.
  const share = Math.min(1, spare / (AIR_ABOVE + AIR_BELOW));
  const top = range.high - AIR_ABOVE * share;
  const bottom = range.low + AIR_BELOW * share;
  const middle = (range.low + range.high) / 2;
  const all = notes.reduce((sum, n) => sum + n.length, 0);
  let best = span;
  let least = Infinity;
  for (let shift = -FURTHEST; shift <= FURTHEST; shift += 1) {
    const at = movedBy(notes, range, shift);
    // A note out of reach costs by how far out it is and for how long it has to be sung.
    const outside = notes.reduce(
      (sum, { midi, length }) =>
        sum +
        (beyond(midi + shift - range.high) + beyond(range.low - midi - shift)) * (length / all),
      0,
    );
    const tight = beyond(at.high - top) + 0.5 * beyond(bottom - at.low);
    const isMoved = shift % 12 !== 0;
    const cost =
      20 * outside +
      3 * (at.above + at.below) +
      tight +
      (isMoved ? 2 + 0.25 * Math.abs(signatureMoved(signature, shift)) : 0) +
      0.08 * Math.abs((at.low + at.high) / 2 - middle);
    if (cost < least - 1e-9) [least, best] = [cost, at];
  }
  return best;
}
