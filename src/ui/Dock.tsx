import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { showAbove } from '../app/scroll';

/**
 * What is pressed in a drill: the buttons that start it, the keys, the pad.
 * Where the drill is longer than the screen it stays at the bottom of the
 * screen, and the rest goes by behind it (.dock in base.css). Once the learner
 * is `playing`, the notes are brought into the room above it, or the picture of
 * the voice where they sing, or that of the two hands.
 */
export function Dock(props: { playing: boolean; children: ComponentChildren }) {
  const dock = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const notes = dock.current?.parentElement?.querySelector<HTMLElement>(
      '.words.is-line, .voice-graph, .hands-view, .notation',
    );
    if (props.playing && notes) showAbove(notes, dock.current!);
  }, [props.playing]);
  return (
    <div class="dock" ref={dock}>
      {props.children}
    </div>
  );
}
