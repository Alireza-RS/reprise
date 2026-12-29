// All the notes of something, in a window that keeps its size. They scroll in a
// box of their own, and nothing else does: under them lies the player, and
// beside them whatever else there is to know and to do. So nobody has to get to
// the end of a long piece before they come to a button. In place of the notes
// the stage can be seen, with everybody who plays. Where there is no room for
// two things beside each other, all of them are pages to turn between.

import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isToScroll } from '../app/along';
import { listenToKeys } from '../app/host';
import { isOn, now, play } from '../app/player';
import { scrollBackTo, scrolledTo } from '../app/scroll';
import type { Piece } from '../engine/player/piece';
import { playersOn } from '../engine/player/stage';
import type { Tone } from './PageTop';
import { PlayerBar } from './PlayerBar';
import { Sheet } from './Sheet';
import { putAllBack, seatsOf, StagePicture } from './StagePicture';

/** What can be done on the stage, and once somebody has been moved there how to undo it. */
function StageRow({ piece }: { piece: Piece }) {
  const isMoved = seatsOf(piece).size > 0;
  return (
    <div class="stage-row">
      <span class={`small muted${isMoved ? ' is-done' : ''}`}>
        Drag a player, and you hear them from there. Press one to switch them off or on.
      </span>
      {isMoved && (
        <button type="button" onClick={() => putAllBack(piece)} data-testid="all-back">
          Put everyone back
        </button>
      )}
    </div>
  );
}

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
  /**
   * What stands beside them, under what name it is found where there is no room for that, and what is held at its
   * foot. Some of it is about the notes alone, and goes when they go.
   */
  beside?: {
    name: string;
    what: ComponentChildren;
    foot?: ComponentChildren;
    isOfNotes?: boolean;
  };
  /** It is opened to look at the stage. */
  isStageFirst?: boolean;
}) {
  const { beside, piece } = props;
  const [isBeside, setIsBeside] = useState(false);
  const [isStage, setIsStage] = useState(props.isStageFirst ?? false);
  const players = useMemo(() => (piece ? playersOn(piece.parts) : []), [piece?.parts]);
  const hasStage = players.length > 0;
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
  const way = (name: string, testId: string, isIt: boolean, turn: () => void) => (
    <button
      type="button"
      class={`chip${isIt ? ' on' : ''}`}
      aria-pressed={isIt}
      onClick={turn}
      data-testid={testId}
    >
      {name}
    </button>
  );
  const look = (at: 'notes' | 'stage' | 'other') => () => {
    setIsBeside(at === 'other');
    if (at !== 'other') setIsStage(at === 'stage');
  };
  const isSeen = hasStage && isStage;
  const kinds = [
    ...['reading', beside && 'has-two', isBeside && 'shows-other'],
    ...[isSeen && 'shows-stage', beside?.isOfNotes && 'is-of-notes'],
  ];
  return (
    <Sheet
      isFixed
      id={props.id}
      tone={props.tone}
      label={props.label}
      title={props.title}
      onClose={close}
      ways={
        hasStage && (
          <div class="reading-ways">
            {way('The notes', 'show-notes', !isStage, look('notes'))}
            {way('The stage', 'show-stage', isStage, look('stage'))}
          </div>
        )
      }
    >
      {(beside || hasStage) && (
        <div class="reading-pages">
          {way('The notes', 'to-notes', !isBeside && !isSeen, look('notes'))}
          {hasStage && way('The stage', 'to-stage', !isBeside && isSeen, look('stage'))}
          {beside && way(beside.name, 'to-other', isBeside, look('other'))}
        </div>
      )}
      <div class={kinds.filter(Boolean).join(' ')} ref={box}>
        <div class="reading-notes">
          {props.choice}
          {props.notes}
        </div>
        {isSeen && (
          <div class="reading-stage">
            <StageRow piece={piece!} />
            <StagePicture piece={piece!} players={players} />
          </div>
        )}
        {beside && (
          <div class="reading-beside">
            <div class="reading-what">{beside.what}</div>
            {beside.foot && <div class="reading-foot">{beside.foot}</div>}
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
