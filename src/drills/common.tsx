import { createContext, type ComponentChildren } from 'preact';
import { useContext, useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { describeStaffStep } from '../engine/music/notes';
import { rem } from '../ui/rem';
import type { DrillResult } from './types';

/**
 * Told of a drill's result as soon as it is on the screen, before the learner
 * goes on. Whoever closes the app while reading what went wrong has still
 * made that try, and the log should say so.
 */
export const ResultShown = createContext<((result: DrillResult) => void) | null>(null);

/** "on the bottom line", "in the second space", "on one ledger line below the staff". */
export function staffPlace(step: number): string {
  const text = describeStaffStep(step);
  if (step >= 0 && step <= 8) return `${step % 2 === 0 ? 'on' : 'in'} ${text}`;
  if (step === -1 || step === 9) return `in ${text}`;
  return text;
}

/**
 * The strip under a finished drill: what happened, and the way on.
 * A right answer moves on by itself after a moment; a miss waits to be read.
 */
export function Outcome(props: {
  result: DrillResult;
  children?: ComponentChildren;
  onNext: () => void;
  auto?: boolean;
  label?: string;
  /** The drill brings it into view itself, together with something else that is to be seen with it. */
  isPlaced?: boolean;
}) {
  const right = props.result.correct;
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
      class={`note-box ${right ? 'good' : 'bad'}`}
      data-testid="outcome"
      data-right={right ? 'yes' : 'no'}
      style={{ textAlign: 'left', width: '100%', maxWidth: rem(34) }}
    >
      <div class="verdict">
        {/* A tick or a cross, so that right and wrong are not told by the colour of the bar alone. */}
        <span class="verdict-mark" aria-hidden="true">
          {right ? '✓' : '✗'}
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
          {props.label ?? 'Next'}
        </button>
      </div>
    </div>
  );
}
