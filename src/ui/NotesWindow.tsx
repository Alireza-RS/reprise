// All the notes of something, in a window that keeps its size. They scroll in a
// box of their own, and nothing else does: under them lies the player, and
// beside them whatever else there is to know and to do. So nobody has to get to
// the end of a long piece before they come to a button. Where there is no room
// for two things beside each other, they are two pages to turn between.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isToScroll } from '../app/along';
import { listenToKeys } from '../app/host';
import { isOn, now, play } from '../app/player';
import { scrollBackTo, scrolledTo } from '../app/scroll';
import type { Piece } from '../engine/player/piece';
import type { Tone } from './PageTop';
import { PlayerBar } from './PlayerBar';
import { Sheet } from './Sheet';

export function NotesWindow(props: {
  id: string;
  tone: Tone;
  label: string;
  title: string;
  onClose: () => void;
  /** What they are the notes of. It waits in the player for as long as nothing plays. */
  piece?: Piece;
  /** Stands over the notes: whose they are. */
  choice?: ComponentChildren;
  /** The notes: a `Notation` that `fills`. */
  notes: ComponentChildren;
  /** What stands beside them, under what name it is found where there is no room for that, and what is held at its foot. */
  beside?: { name: string; what: ComponentChildren; foot: ComponentChildren };
}) {
  const { beside, piece } = props;
  const [isBeside, setIsBeside] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  /** Where the page behind it was. Something on it may have become shorter meanwhile: closing puts it back there. */
  const from = useRef(scrolledTo());
  const close = () => {
    props.onClose();
    scrollBackTo(from.current);
  };
  const latest = useRef(close);
  latest.current = close;
  // The keys that scroll a page scroll the notes, and Escape closes the window, also after something has been pressed
  // that is gone since, and took the focus with it.
  useEffect(() => {
    const toNotes = () =>
      box.current!.querySelector<HTMLElement>('.notation')?.focus({ preventScroll: true });
    toNotes();
    return listenToKeys((event) => {
      const at = event.composedPath()[0] as Partial<Element> | undefined;
      if (event.key === 'Escape') latest.current();
      else if (isToScroll(event) && !at?.closest?.('.reading-beside')) toNotes();
    }, 'left over');
  }, []);
  const turn = (to: boolean, name: string) => (
    <button
      type="button"
      class={`chip${isBeside === to ? ' on' : ''}`}
      aria-pressed={isBeside === to}
      onClick={() => setIsBeside(to)}
      data-testid={to ? 'to-other' : 'to-notes'}
    >
      {name}
    </button>
  );
  return (
    <Sheet
      isFixed
      id={props.id}
      tone={props.tone}
      label={props.label}
      title={props.title}
      onClose={close}
    >
      {beside && (
        <div class="reading-pages">
          {turn(false, 'The notes')}
          {turn(true, beside.name)}
        </div>
      )}
      <div class={`reading${beside ? ' has-two' : ''}${isBeside ? ' shows-other' : ''}`} ref={box}>
        <div class="reading-notes">
          {props.choice}
          {props.notes}
        </div>
        {beside && (
          <div class="reading-beside">
            <div class="reading-what">{beside.what}</div>
            <div class="reading-foot">{beside.foot}</div>
          </div>
        )}
        <div class="reading-player">
          {piece && now.value && !isOn(piece.name) && (
            <button type="button" onClick={() => play(piece)} data-testid="hear-this">
              Hear these notes instead
            </button>
          )}
          <PlayerBar onSheet {...(piece ? { waits: piece } : {})} />
        </div>
      </div>
    </Sheet>
  );
}
