// Why a note is called what it is called. A sign before it says so, or one that
// stood earlier in its bar and on its own line or space, or the signs at the
// front of the line, and a tie carries a sign over the bar line. Whoever reads
// has to ask for these in this order, and whoever teaches it has to say which
// of them it was.

import type { SpelledNote } from '../music/notes';
import type { Place } from './edit';
import { inForce, signed, type Sheet } from './sheet';

export type Reason =
  /** A sign stands right before it. */
  | 'sign'
  /** One stood before it in the same bar and the same place. */
  | 'bar'
  /** It is held over from the bar before, and the sign with it. */
  | 'tie'
  /** The signs at the front of the line. */
  | 'front'
  /** None of them, although there is a sign in the bar: that one stands an octave away. */
  | 'octave'
  /** None of them, although there was one in the bar before: it ended with that. */
  | 'over'
  | 'plain';

export interface Named {
  place: Place;
  note: SpelledNote;
  why: Reason;
}

/** The notes of the first voice, one after the other, and why each is called what it is called. */
export function namedIn(sheet: Sheet): Named[] {
  const holds = inForce(sheet);
  const out: Named[] = [];
  /** The signs of the bar before, and what is held over from it. */
  let before = new Map<string, number>();
  let tied: SpelledNote | undefined;
  const placeOf = ({ letter, octave }: SpelledNote) => `${letter}${octave}`;
  sheet.bars.forEach((bar, b) => {
    const front = signed(holds[b]!.key);
    const inBar = new Map<string, number>();
    (bar.voices[0] ?? []).forEach(({ pitches }, event) => {
      for (const pitch of pitches) {
        const { letter, alter, octave } = pitch;
        const [at, usual] = [placeOf(pitch), front.get(letter) ?? 0];
        const isHeld = tied && placeOf(tied) === at && tied.alter === alter;
        const why = ((): Reason => {
          if (isHeld && alter !== usual && !inBar.has(at)) return 'tie';
          if (alter !== (inBar.get(at) ?? usual)) return 'sign';
          if (inBar.has(at)) return 'bar';
          const isNear = [...inBar.keys()].some((other) => other.startsWith(letter));
          if (isNear) return 'octave';
          if (before.has(at) && before.get(at) !== usual) return 'over';
          return usual === 0 ? 'plain' : 'front';
        })();
        if (why === 'sign') inBar.set(at, alter);
        out.push({ place: { voice: 0, bar: b, event }, note: { letter, alter, octave }, why });
      }
      const held = pitches.find(({ tie }) => tie);
      tied = held && { letter: held.letter, alter: held.alter, octave: held.octave };
    });
    before = inBar;
  });
  return out;
}
