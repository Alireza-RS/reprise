// Which octave a voice is shown in.
//
// A deep and a high voice sing the same tune in different octaves, and both
// are right. So a voice is drawn in the octave of the notes it is singing
// after. Where that changes in the middle of a slide the line would leap from
// the top of the picture to the bottom, so an octave once taken is kept until
// another is clearly nearer.

import { middle, type VoicePoint } from './line';

/** An octave is kept while the voice is no further than this from the notes, in semitones. Half an octave would be the nearest. */
const KEPT = 8;

export class Octave {
  private lift = 0;

  /** `about` is the height around which the notes lie. */
  constructor(readonly about: number) {}

  /** The same note in the octave shown. */
  shown(midi: number): number {
    if (Math.abs(midi + this.lift - this.about) > KEPT)
      this.lift = 12 * Math.round((this.about - midi) / 12);
    return midi + this.lift;
  }
}

/** A whole line in the octave shown. */
export function inOctaveOf(about: number, points: readonly VoicePoint[]): VoicePoint[] {
  const octave = new Octave(about);
  return points.map((p) => ({ ...p, midi: octave.shown(p.midi) }));
}

/**
 * How far to lift a line to lie on notes that go up and down, in semitones:
 * always whole octaves. `noteAt` tells the note written at a moment.
 */
export function octavesTo(
  points: readonly VoicePoint[],
  noteAt: (ms: number) => number | null,
): number {
  const away = points.flatMap((p) => {
    const note = noteAt(p.ms);
    return note === null ? [] : [note - p.midi];
  });
  return away.length ? 12 * Math.round(middle(away) / 12) || 0 : 0;
}
