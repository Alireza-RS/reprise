// Along with the record a learner taps once for every line of the song. From
// these taps the app knows when each line comes, and how long its chords last.

import { useEffect, useRef, useState } from 'preact/hooks';
import type { SheetLine } from '../../engine/charts/sheet';
import { chordText } from './words';

export function TapAlong(props: {
  lines: readonly SheetLine[];
  /** With the second of each line that was tapped, or null for a line that was left out. Null when nothing is to be kept. */
  onDone: (seconds: readonly (number | null)[] | null) => void;
}) {
  const { lines, onDone } = props;
  /** On the clock of the page, in milliseconds. */
  const [begun, setBegun] = useState<number | null>(null);
  const [taps, setTaps] = useState<readonly (number | null)[]>([]);
  const card = useRef<HTMLElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    card.current?.scrollIntoView({ block: 'start' });
  }, []);

  const next = lines[taps.length];
  const tap = (event: Event) => {
    // The moment of the touch, not that at which the page gets to it.
    const at = event.timeStamp;
    if (begun === null) setBegun(at);
    else setTaps([...taps, (at - begun) / 1000]);
  };
  const count = taps.filter((one) => one !== null).length;
  return (
    <section class="card tap-along" ref={card} data-testid="tap-page" data-done={taps.length}>
      <h2>Tap along with the record</h2>
      {/* All that will stand here lies in one place, one over the other, and only what counts now is seen.
          So the button under it stays under the finger, however long the next line is. */}
      <div class="tap-lines">
        <p class={begun === null ? 'is' : ''}>
          Put the record on, and press with its very first sound. Then press at the first beat of
          every line, when its first chord comes.
        </p>
        {lines.map((line, i) => (
          <div class={begun !== null && taps.length === i ? 'is' : ''}>
            <p class="small muted">Press when this line begins:</p>
            <p class="tap-now">
              <b>{line.chords.map(({ symbol }) => chordText(symbol)).join('  ') || '…'}</b>
              <span>{line.words}</span>
            </p>
            <p class="small muted">{lines[i + 1]?.words ?? ''}</p>
          </div>
        ))}
        <p class={begun !== null && !next ? 'is' : ''}>That was the last line.</p>
      </div>
      {(begun === null || next) && (
        <button
          type="button"
          class="primary tap-button"
          ref={button}
          // (With the finger or the key going down: a click comes only when it is lifted.)
          onPointerDown={tap}
          onKeyDown={(event) => {
            if (event.repeat || (event.key !== ' ' && event.key !== 'Enter')) return;
            event.preventDefault();
            tap(event);
          }}
          data-testid="tap-line"
        >
          {begun === null ? 'The record begins' : `Line ${taps.length + 1} of ${lines.length}`}
        </button>
      )}
      <div class="row left">
        {begun !== null && next && (
          <button type="button" onClick={() => setTaps([...taps, null])} data-testid="tap-skip">
            It leaves this line out
          </button>
        )}
        {taps.length > 0 && (
          <button type="button" onClick={() => setTaps(taps.slice(0, -1))} data-testid="tap-back">
            One back
          </button>
        )}
        {count > 0 && (
          <button
            type="button"
            class={next ? '' : 'primary'}
            onClick={() => onDone(lines.map((_, i) => taps[i] ?? null))}
            data-testid="tap-done"
          >
            {next ? 'That is enough, keep them' : 'Keep them'}
          </button>
        )}
        <button type="button" class="quiet" onClick={() => onDone(null)} data-testid="tap-stop">
          Not now
        </button>
      </div>
    </section>
  );
}
