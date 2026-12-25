// The keys of a chord on a small piece of keyboard, only to look at.

import { chartChord } from '../../engine/charts/chart';
import { chordVoicing } from '../../engine/music/chords';
import { isNatural } from '../../engine/music/notes';

/** Two octaves from the C below middle C: every chord fits in there with its root at the bottom. */
const LOW = 48;
const WHITES = 14;
const KEY = 10;
const HIGH = 34;

const keys = Array.from({ length: 24 }, (_, i) => LOW + i);
/** How many white keys lie to its left. */
const whitesBelow = (midi: number) => keys.filter((key) => key < midi && isNatural(key)).length;

/** Which keys a chord is played with here: its root at the bottom, and what is on top within the picture. */
export function keysOf(symbol: string): number[] {
  const chord = chartChord(symbol);
  if (!chord) return [];
  const root = LOW + ((((chord.root - LOW) % 12) + 12) % 12);
  return chordVoicing({ ...chord, root: chord.root }, root).map((key) =>
    key >= LOW + 24 ? key - 12 : key,
  );
}

export function ChordKeys({ symbol }: { symbol: string }) {
  const played = new Set(keysOf(symbol));
  return (
    <svg class="chord-keys" viewBox={`0 0 ${WHITES * KEY} ${HIGH}`} aria-hidden="true">
      {keys.filter(isNatural).map((midi, i) => (
        <rect
          class={`white${played.has(midi) ? ' played' : ''}`}
          x={i * KEY + 0.5}
          y={0.5}
          width={KEY - 1}
          height={HIGH - 1}
          rx={1.5}
        />
      ))}
      {keys
        .filter((midi) => !isNatural(midi))
        .map((midi) => (
          <rect
            class={`black${played.has(midi) ? ' played' : ''}`}
            x={whitesBelow(midi) * KEY - 3}
            y={0.5}
            width={6}
            height={HIGH * 0.6}
            rx={1}
          />
        ))}
    </svg>
  );
}
