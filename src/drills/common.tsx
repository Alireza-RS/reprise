import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Named } from '../ui/farsi';
import { rem } from '../ui/rem';
import type { DrillResult } from './types';

/**
 * Told of a drill's result as soon as it is on the screen, before the learner
 * goes on. Whoever closes the app while reading what went wrong has still
 * made that try, and the log should say so.
 */
export const ResultShown = createContext<((result: DrillResult) => void) | null>(null);

/**
 * The strip under a finished drill: what happened, and the way on.
 * A right answer moves on by itself after a moment; a miss waits to be read.
 */
export function Outcome(props: {
  result: DrillResult;
  children?: ComponentChildren;
  onNext: () => void;
  auto?: boolean;
  label?: ComponentChildren;
  /** The drill brings it into view itself, together with something else that is to be seen with it. */
  isPlaced?: boolean;
  /**
   * Neither right nor wrong, and not shown as either: a count that is still growing, such as
   * changes in a minute, or the right tune sung somewhere else.
   */
  isCount?: boolean;
}) {
  const right = props.result.correct;
  const tone = right ? 'good' : props.isCount ? '' : 'bad';
  const button = useRef<HTMLButtonElement>(null);
  const shown = useContext(ResultShown);
  // Before it is drawn: whoever sees the result and closes the app at once has made that try.
  useLayoutEffect(() => {
    shown?.(props.result);
  }, []);
  useEffect(() => {
    button.current?.focus({ preventScroll: props.isPlaced ?? false });
    if (!(props.auto ?? right)) return;
    const id = window.setTimeout(props.onNext, 900);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div
      class={`note-box ${tone}`}
      data-testid="outcome"
      data-right={right ? 'yes' : 'no'}
      style={{ textAlign: 'start', width: '100%', maxWidth: rem(34) }}
    >
      <div class="verdict">
        {/* A tick or a cross, so that right and wrong are not told by the colour of the bar alone. */}
        <span class="verdict-mark" aria-hidden="true">
          {right ? '✓' : props.isCount ? '·' : '✗'}
        </span>
        <div>{props.children}</div>
      </div>
      <div class="row" style={{ marginTop: rem(0.5) }}>
        <button
          type="button"
          class="primary"
          ref={button}
          onClick={props.onNext}
          data-testid="next"
        >
          {props.label ?? <Named of={['بعدی', 'Next']} />}
        </button>
      </div>
    </div>
  );
}
