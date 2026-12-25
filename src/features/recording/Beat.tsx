// Where the beat lies, and what a listener can say about it. Nothing in the
// sound says how it is counted, so this is the part that a pair of ears puts
// right in a few seconds: by tapping along.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { Reading, Wishes } from '../../engine/transcribe/reading';
import { TapPad } from '../../ui/TapPad';

/** So many taps are asked for. */
export const TAPS = 8;

const IN_A_BAR = [2, 3, 4, 5, 6, 7];

/** While the learner taps along: how many are there, and a pad. `startsAt` is when the recording began, on the page's clock. */
export function Tapping(props: { count: number; startsAt: number; onCancel: () => void }) {
  const { count } = props;
  const box = useRef<HTMLElement>(null);
  useEffect(() => box.current?.scrollIntoView({ block: 'nearest' }), []);
  return (
    <section
      class="card tapping"
      ref={box}
      data-testid="tapping"
      data-count={count}
      data-start={props.startsAt}
    >
      <p role="status">
        {count === 0
          ? 'Tap your foot first, and then the button, or the space bar: once on every beat.'
          : count < TAPS
            ? `${TAPS - count} more.`
            : 'That is enough.'}
      </p>
      <ol class="tap-dots" aria-hidden="true">
        {Array.from({ length: TAPS }, (_, i) => (
          <li class={i < count ? 'is-there' : ''} />
        ))}
      </ol>
      <TapPad label="Tap" />
      <button type="button" class="quiet" onClick={props.onCancel} data-testid="tap-cancel">
        Leave it as it was
      </button>
    </section>
  );
}

export function BeatCard(props: {
  reading: Reading;
  wishes: Wishes;
  isBusy: boolean;
  onWish: (wishes: Wishes) => void;
  onTap: () => void;
}) {
  const { reading, wishes, isBusy, onWish, onTap } = props;
  const { beats, count } = reading;
  const bpm = Math.round(beats.bpm);
  const [typed, setTyped] = useState('');
  /** Another pace: the bars are counted anew from there, but how many beats they have was not in question. */
  const pace = (perMinute: number) => {
    const { bar, parts } = wishes;
    onWish({ pace: perMinute, ...(bar ? { bar } : {}), ...(parts ? { parts } : {}) });
  };
  const known = Number(typed);
  const isPace = known >= 30 && known <= 250;
  return (
    <section class="card beat-card" data-testid="beat-card" aria-busy={isBusy}>
      <h2>Is the beat right?</h2>
      <p>
        Play it with the clicks on. They should fall where your foot does, and the high click on the
        first beat of the bar. If they do not, the page cannot be right either, and this puts it
        right:
      </p>
      <div class="row">
        <button type="button" class="primary" onClick={onTap} data-testid="tap-beat">
          Tap {TAPS} beats along with it
        </button>
        <button
          type="button"
          disabled={bpm * 2 > 230}
          onClick={() => pace(beats.bpm * 2)}
          data-testid="twice"
        >
          Twice as fast
        </button>
        <button
          type="button"
          disabled={bpm / 2 < 38}
          onClick={() => pace(beats.bpm / 2)}
          data-testid="half"
        >
          Half as fast
        </button>
      </div>
      <form
        class="known-pace"
        onSubmit={(event) => {
          event.preventDefault();
          if (isPace) pace(known);
        }}
      >
        <label>
          <span>Beats a minute, if you know them</span>
          <input
            type="number"
            inputMode="decimal"
            min={30}
            max={250}
            step="any"
            placeholder={`${bpm}`}
            value={typed}
            onInput={(event) => setTyped(event.currentTarget.value)}
            data-testid="known-pace"
          />
        </label>
        <button type="submit" disabled={!isPace} data-testid="use-pace">
          Use it
        </button>
        <span class="small muted">Tidal and other services show them beside a song.</span>
      </form>
      <fieldset class="beat-choice">
        <legend>Beats in a bar</legend>
        {IN_A_BAR.map((bar) => (
          <button
            type="button"
            class={`chip${count.beats === bar ? ' on' : ''}`}
            aria-pressed={count.beats === bar}
            onClick={() => onWish({ ...wishes, bar, later: 0 })}
            data-testid={`bar-of-${bar}`}
          >
            {bar}
          </button>
        ))}
      </fieldset>
      <fieldset class="beat-choice">
        <legend>The bar begins</legend>
        <button
          type="button"
          class="chip"
          onClick={() => onWish({ ...wishes, later: (wishes.later ?? 0) - 1 })}
          data-testid="bar-earlier"
        >
          a beat earlier
        </button>
        <button
          type="button"
          class="chip"
          onClick={() => onWish({ ...wishes, later: (wishes.later ?? 0) + 1 })}
          data-testid="bar-later"
        >
          a beat later
        </button>
      </fieldset>
      <fieldset class="beat-choice">
        <legend>Between two beats you count</legend>
        {(['two', 'three'] as const).map((parts) => (
          <button
            type="button"
            class={`chip${beats.parts === parts ? ' on' : ''}`}
            aria-pressed={beats.parts === parts}
            onClick={() => onWish({ ...wishes, pace: beats.bpm, parts })}
            data-testid={`parts-${parts}`}
          >
            {parts === 'two' ? '1 and 2 and' : '1 and a 2 and a'}
          </button>
        ))}
      </fieldset>
    </section>
  );
}
