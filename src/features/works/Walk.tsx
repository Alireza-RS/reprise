// The card of a way through something in steps: which step it is, what it is
// called, and the ways back and on. And two things that every such step has:
// its paragraphs, and a button that ends what the page plays.

import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { now, stop } from '../../app/player';
import { Rich } from '../../ui/Rich';
import { SignButton } from '../../ui/Sign';

/** The paragraphs of a step. */
export function Texts({ texts }: { texts: readonly string[] }) {
  return (
    <>
      {texts.map((text) => (
        <p>
          <Rich text={text} />
        </p>
      ))}
    </>
  );
}

/** Ends what plays, while it is something of the page that plays. */
export function StopButton({ isMine }: { isMine: () => boolean }) {
  return isMine() && !now.value?.isPaused ? (
    <SignButton class="quiet" onClick={stop} sign="stop" says="Stop" data-testid="walk-stop" />
  ) : null;
}

const small = (title: string): string => title.charAt(0).toLowerCase() + title.slice(1);

export function WalkCard(props: {
  /** Which step is open, the first being 0, and what all of them are called. */
  at: number;
  titles: readonly string[];
  onGo: (to: number) => void;
  /** What stands at the last step where the way on would be. */
  end: ComponentChildren;
  children: ComponentChildren;
}) {
  const { at, titles } = props;
  const top = useRef<HTMLElement>(null);
  const go = (to: number) => {
    props.onGo(to);
    top.current?.focus({ preventScroll: false });
  };
  return (
    <section
      class="card walk-step"
      ref={top}
      tabIndex={-1}
      data-testid="walk-step"
      data-step={at + 1}
    >
      <p class="label">
        Step {at + 1} of {titles.length}
      </p>
      <h2>{titles[at]}</h2>
      {props.children}
      <div class="row spread walk-ways">
        {at > 0 ? (
          <button type="button" class="quiet" onClick={() => go(at - 1)} data-testid="walk-back">
            Back
          </button>
        ) : (
          <span />
        )}
        {at + 1 < titles.length ? (
          <button type="button" onClick={() => go(at + 1)} data-testid="walk-next">
            Next: {small(titles[at + 1]!)}
          </button>
        ) : (
          props.end
        )}
      </div>
    </section>
  );
}
