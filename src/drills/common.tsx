import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { describeStaffStep } from '../engine/music/notes';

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
  right: boolean;
  children?: ComponentChildren;
  onNext: () => void;
  auto?: boolean;
  label?: string;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus();
    if (!(props.auto ?? props.right)) return;
    const id = window.setTimeout(props.onNext, 900);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div
      class={`note-box ${props.right ? 'good' : 'bad'}`}
      data-testid="outcome"
      data-right={props.right ? 'yes' : 'no'}
      style={{ textAlign: 'left', width: '100%', maxWidth: '34rem' }}
    >
      <div class="verdict">
        {/* A tick or a cross, so that right and wrong are not told by the colour of the bar alone. */}
        <span class="verdict-mark" aria-hidden="true">
          {props.right ? '✓' : '✗'}
        </span>
        <div>{props.children}</div>
      </div>
      <div class="row" style={{ marginTop: '0.5rem' }}>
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
