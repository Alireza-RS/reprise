// What a key does for as long as it is held, on an instrument whose player can
// make a note grow.

import { isSinger } from '../../engine/score/players';
import { RangeInput } from '../../ui/RangeInput';
import type { Playable } from './families';
import type { Growth } from './hands';
import { growth, isSwaying, letSway, within } from './live';

const GROWTHS: readonly [Growth, string][] = [
  ['stays', 'Stays as it is'],
  ['grows', 'Grows louder'],
  ['swells', 'Grows and fades'],
];

export function HeldKey({ of }: { of: Playable }) {
  const seconds = within.value;
  const sways = isSwaying(of);
  return (
    <div class="held-key" data-testid="held-key">
      <div class="family">
        <span class="family-name">A held key</span>
        <span class="row">
          {GROWTHS.map(([one, name]) => (
            <button
              type="button"
              key={one}
              class={`chip${one === growth.value ? ' on' : ''}`}
              aria-pressed={one === growth.value}
              onClick={() => (growth.value = one)}
              data-testid={`held-${one}`}
            >
              {name}
            </button>
          ))}
          {/* (A voice does that by itself.) */}
          {!isSinger(of) && (
            <button
              type="button"
              class={`chip${sways ? ' on' : ''}`}
              aria-pressed={sways}
              onClick={() => letSway(of, !sways)}
              data-testid="held-sways"
            >
              Sways after a moment
            </button>
          )}
        </span>
      </div>
      {growth.value !== 'stays' && (
        <label class="held-within">
          <span>within {seconds === 1 ? 'one second' : `${seconds} seconds`}</span>
          <RangeInput
            min={1}
            max={30}
            step={1}
            value={seconds}
            onInput={(event) => (within.value = Number((event.target as HTMLInputElement).value))}
            data-testid="held-within"
          />
        </label>
      )}
      <p class="small">
        On the keys above you can do it by hand: slide your finger up while it holds a key, and the
        note gets louder. Slide it down, and it gets softer.
      </p>
    </div>
  );
}
