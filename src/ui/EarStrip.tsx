// What the microphone hears of the keys, as bars that stand over them. Every
// string sounds its overtones as well, so there is more to see than what was
// played: the small bars an octave or a twelfth higher are part of the sound.

import { isNatural } from '../engine/music/notes';
import { LOWEST_KEY } from '../engine/transcribe/net';
import { rem } from './rem';

/** One white key is so wide in the picture, and the bars are so high. */
const WIDE = 10;
const HIGH = 24;
/** From here on a key counts as heard, and below this there is nothing but the noise of the room. */
const THERE = 0.4;
const NOTHING = 0.1;

export function EarStrip(props: {
  low: number;
  high: number;
  /** How strongly each of the 88 keys sounds, from 0 to 1. */
  heard: readonly number[];
  /** The keys that ought to come. */
  asked: readonly number[];
}) {
  let { low, high } = props;
  while (!isNatural(low)) low -= 1;
  while (!isNatural(high)) high += 1;
  let whites = 0;
  const keys: { midi: number; x: number; value: number }[] = [];
  for (let midi = low; midi <= high; midi += 1) {
    if (isNatural(midi)) whites += 1;
    const x = isNatural(midi) ? (whites - 0.5) * WIDE : whites * WIDE;
    const value = props.heard[midi - LOWEST_KEY] ?? 0;
    keys.push({ midi, x, value: value < NOTHING ? 0 : value });
  }
  const there = keys.filter(({ value }) => value >= THERE).map(({ midi }) => midi);
  return (
    <svg
      class="ear-strip"
      viewBox={`0 0 ${whites * WIDE} ${HIGH + 5}`}
      preserveAspectRatio="none"
      style={{ width: `min(100%, ${rem(whites * 3.6)})` }}
      role="img"
      aria-label="How strongly the microphone hears each key"
      data-testid="ear-strip"
      data-heard={there.join(' ')}
    >
      {keys.map(({ midi, x, value }) => {
        const isAsked = props.asked.includes(midi);
        return (
          <g class={isAsked ? 'is-asked' : ''}>
            {isAsked && <rect class="ear-place" x={x - 3} y={0} width={6} height={HIGH} />}
            <rect
              class="ear-bar"
              x={x - 2.4}
              y={HIGH - HIGH * value}
              width={4.8}
              height={HIGH * value}
            />
          </g>
        );
      })}
      <path class="ear-floor" d={`M0 ${HIGH}H${whites * WIDE}`} />
    </svg>
  );
}
