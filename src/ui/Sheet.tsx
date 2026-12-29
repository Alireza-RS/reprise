import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { holdPage } from '../app/scroll';
import type { Tone } from './PageTop';
import { PlayerBar, useCover } from './PlayerBar';
import { Title } from './Title';

/** A sheet that lies over the page until it is closed: by its button, with Escape, or by pressing beside it. */
export function Sheet(props: {
  id: string;
  tone: Tone;
  label: string;
  title: string;
  onClose: () => void;
  /** What the button that closes it says. */
  closing?: string;
  /** It is as large as there is room and stays so, and does not scroll itself: that is left to what is in it. */
  isFixed?: boolean;
  /** Buttons between its name and the one that closes it. */
  ways?: ComponentChildren;
  children: ComponentChildren;
}) {
  const { isFixed = false } = props;
  const panel = useRef<HTMLDivElement>(null);
  useCover();
  // (Whoever turns a wheel beside what scrolls in it would otherwise move the page behind it.)
  useLayoutEffect(() => (isFixed ? holdPage() : undefined), [isFixed]);
  // At once, not after the next frame: until then Escape would reach nothing.
  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div
      class={`sheet-over${isFixed ? ' is-fixed' : ''}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) props.onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        props.onClose();
      }}
    >
      <div
        class={`sheet tone-${props.tone}`}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        tabIndex={-1}
        ref={panel}
        data-testid={`sheet-${props.id}`}
      >
        <header>
          <div class="page-name">
            <p class="label">{props.label}</p>
            <Title text={props.title} />
          </div>
          {props.ways}
          <button
            type="button"
            class="sheet-close"
            onClick={props.onClose}
            data-testid="sheet-close"
          >
            {props.closing ?? 'Close'}
          </button>
        </header>
        {props.children}
        {!isFixed && <PlayerBar onSheet />}
      </div>
    </div>
  );
}
