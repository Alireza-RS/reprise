import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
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
  children: ComponentChildren;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useCover();
  // At once, not after the next frame: until then Escape would reach nothing.
  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div
      class="sheet-over"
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
        <PlayerBar onSheet />
      </div>
    </div>
  );
}
