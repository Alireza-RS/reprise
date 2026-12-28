// The page the editor works on: the notes as they are drawn, with the pen on
// them. A note is picked by tapping it, or anywhere near it, and moved up and
// down by the handle under it, or with a mouse by the note itself.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { isOn } from '../../app/player';
import { moveTo, placeOf } from '../../app/scroll';
import type { Mark } from '../../engine/player/piece';
import type { Place } from '../../engine/score/edit';
import { eventAt } from '../../engine/score/edit';
import type { Pen } from '../../engine/score/pen';
import type { Drawing, Spot } from '../../ui/drawing';
import { Notation } from '../../ui/Notation';
import { ToMusic } from '../../ui/PlayerBar';
import { pageView } from './page';

/** As far from a note as a tap may be to mean it, in pixels. */
const REACH = 44;

interface Drag {
  /** Where it began, how far one line or space is, and how many of them it has gone. */
  y: number;
  step: number;
  gone: number;
}

const samePlace = (a: Place, b: Place) =>
  a.voice === b.voice && a.bar === b.bar && a.event === b.event;

export interface SheetViewProps {
  pen: Pen;
  /** The first bar that is shown. */
  from: number;
  /** What the page is called while it plays. */
  piece: string;
  onPick: (at: Place, index: number | undefined) => void;
  /** The picked note is being moved: so many lines and spaces from where it was, and whether it has been let go. */
  onMove: (steps: number, isOver: boolean) => void;
}

export function SheetView({ pen, from, piece, onPick, onMove }: SheetViewProps) {
  const frame = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing | null>(null);
  const drag = useRef<Drag | null>(null);
  const view = useMemo(() => pageView(pen, from), [pen, from]);
  const charOf = (at: Place) => view.notes.find((note) => samePlace(note.at, at))?.char;
  const lit = useCallback((at: Mark) => (typeof at === 'number' ? null : charOf(at)), [view]);
  const picked = pen.writes ? undefined : charOf(pen.at);

  /** Where the drawing's own corner is on the screen. */
  const corner = () => frame.current!.querySelector('.drawn')!.getBoundingClientRect();

  /** The note that lies nearest to a place on the screen, and which one of a chord. */
  const nearest = (event: PointerEvent | MouseEvent, reach = REACH) => {
    const zero = corner();
    const [x, y] = [event.clientX - zero.left, event.clientY - zero.top];
    let best: { at: Place; spot: Spot; far: number } | null = null;
    for (const { at, char } of view.notes) {
      const spot = drawing.current?.spot(char);
      if (!spot) continue;
      const beside = Math.max(spot.left - x, 0, x - spot.right);
      const [top, bottom] = [
        Math.min(spot.top, spot.staff.top),
        Math.max(spot.bottom, spot.staff.bottom),
      ];
      const above = Math.max(top - y, 0, y - bottom);
      if (beside > reach || above > reach) continue;
      // Two voices on one staff stand one over the other: then the nearer head counts.
      const heads = spot.heads.length ? spot.heads.map((head) => Math.abs(head.y - y)) : [0];
      const far = beside + 2 * above + Math.min(...heads) / 10;
      if (!best || far < best.far) best = { at, spot, far };
    }
    if (!best) return null;
    const { at, spot } = best;
    const heads = spot.heads.map((head) => Math.abs(head.y - y));
    const index = heads.length > 1 ? heads.indexOf(Math.min(...heads)) : undefined;
    return { at, index, spot };
  };

  const begin = (event: PointerEvent, spot: Spot) => {
    drag.current = { y: event.clientY, step: (spot.staff.bottom - spot.staff.top) / 8, gone: 0 };
  };
  const goOn = (event: PointerEvent) => {
    const { current } = drag;
    if (!current) return;
    const gone = Math.round((current.y - event.clientY) / current.step);
    if (gone === current.gone) return;
    current.gone = gone;
    onMove(gone, false);
  };
  const end = (isKept: boolean) => {
    const { current } = drag;
    drag.current = null;
    if (current) onMove(isKept ? current.gone : 0, true);
  };

  // While something is dragged, the finger or the mouse may go anywhere.
  useEffect(() => {
    const page = frame.current!.ownerDocument;
    const up = () => end(true);
    const cancel = () => end(false);
    page.addEventListener('pointermove', goOn);
    page.addEventListener('pointerup', up);
    page.addEventListener('pointercancel', cancel);
    return () => {
      page.removeEventListener('pointermove', goOn);
      page.removeEventListener('pointerup', up);
      page.removeEventListener('pointercancel', cancel);
    };
  });

  /** A mouse picks a note as it goes down, and may move it at once. A finger may be about to scroll, so there it is the tap that counts. */
  const mouseDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    if ((event.target as Element).closest?.('button')) return;
    const found = nearest(event);
    if (!found) return;
    event.preventDefault();
    onPick(found.at, found.index);
    if (eventAt(pen.sheet, found.at)?.pitches.length) begin(event, found.spot);
  };
  const tapped = (event: MouseEvent) => {
    if ((event as PointerEvent).pointerType === 'mouse') return;
    if ((event.target as Element).closest?.('button')) return;
    const found = nearest(event);
    if (found) onPick(found.at, found.index);
  };

  // The pen is kept in sight as it goes along. (While a note is dragged nothing moves but the note,
  // and while the page plays it goes along with the music.)
  const follow = (mark: HTMLElement) => {
    const box = frame.current!.querySelector<HTMLElement>('.notation');
    if (!box || drag.current || isOn(piece)) return;
    const [seen, at] = [box.getBoundingClientRect(), mark.getBoundingClientRect()];
    let { top, left } = placeOf(box);
    if (at.top < seen.top || at.bottom > seen.bottom)
      // In the middle, or as much of it as there is room for, from the staff's upper edge on.
      top +=
        at.height < seen.height
          ? (at.top + at.bottom - seen.top - seen.bottom) / 2
          : at.top - seen.top;
    if (at.left < seen.left || at.right > seen.right)
      left += (at.left + at.right - seen.left - seen.right) / 2;
    moveTo(box, { top, left }, true);
  };

  return (
    <div
      ref={frame}
      class="sheet-view"
      data-testid="page"
      data-bars={`${view.from}-${view.to}`}
      onPointerDown={mouseDown}
      onClick={tapped}
    >
      <Notation
        abc={view.abc}
        lit={{ piece, charOf: lit }}
        follow
        over={(drawn) => {
          drawing.current = drawn;
          return (
            <>
              {view.caret && (
                <Caret
                  spot={drawn.spot(view.caret.char)}
                  side={view.caret.side}
                  pen={pen}
                  onPlaced={follow}
                />
              )}
              {picked !== undefined && (
                <Picked
                  spot={drawn.spot(picked)}
                  index={pen.index}
                  canMove={!!eventAt(pen.sheet, pen.at)?.pitches.length}
                  pen={pen}
                  onPlaced={follow}
                  onDown={begin}
                  onStep={(steps) => onMove(steps, true)}
                />
              )}
            </>
          );
        }}
      />
      <ToMusic />
    </div>
  );
}

const px = (n: number) => `${n.toFixed(1)}px`;

/** The room that the handle under a note takes, with a little air. */
const HANDLE = 56;

/** The pen, and whom to tell once its mark has a place: the page is drawn a moment after it has changed. */
interface Placed {
  pen: Pen;
  onPlaced: (mark: HTMLElement) => void;
}

/** What has to be in sight while something is done to a note: all of its staff, and `below` it. */
function Sight(props: Placed & { spot: Spot; x: number; below: number }) {
  const { spot, x } = props;
  const mark = useRef<HTMLSpanElement>(null);
  const top = Math.min(spot.top, spot.staff.top) - 10;
  const bottom = spot.under + props.below;
  useLayoutEffect(() => props.onPlaced(mark.current!), [props.pen, x, top, bottom]);
  return (
    <span
      ref={mark}
      class="pen-sight"
      style={{ left: px(x - 8), top: px(top), height: px(bottom - top) }}
    />
  );
}

/** Where the next note goes: a line through the staff with a foot. */
function Caret({
  spot,
  side,
  ...placed
}: Placed & { spot: Spot | null; side: 'before' | 'behind' }) {
  if (!spot) return null;
  const { staff } = spot;
  const x = side === 'behind' ? spot.right + 7 : spot.left - 5;
  return (
    <>
      <Sight {...placed} spot={spot} x={x} below={18} />
      <span
        class="pen-caret"
        style={{ left: px(x), top: px(staff.top - 6), height: px(staff.bottom - staff.top + 12) }}
        data-testid="caret"
      />
    </>
  );
}

/** The note that is being changed: a frame around it, and the handle to move it by. */
function Picked(
  props: Placed & {
    spot: Spot | null;
    index: number | undefined;
    canMove: boolean;
    onDown: (event: PointerEvent, spot: Spot) => void;
    onStep: (steps: number) => void;
  },
) {
  const { spot, index, canMove, pen, onPlaced } = props;
  if (!spot) return null;
  const head = index === undefined ? undefined : spot.heads[index];
  const middle = head?.x ?? spot.heads.at(-1)?.x ?? (spot.left + spot.right) / 2;
  return (
    <>
      <Sight {...{ pen, onPlaced, spot }} x={middle} below={canMove ? HANDLE : 10} />
      <span
        class="pen-frame"
        style={{
          left: px(spot.left - 5),
          top: px(spot.top - 5),
          width: px(spot.right - spot.left + 10),
          height: px(spot.bottom - spot.top + 10),
        }}
        data-testid="picked"
      />
      {head && (
        <span class="pen-head" style={{ left: px(head.x), top: px(head.y) }} aria-hidden="true" />
      )}
      {canMove && (
        <button
          type="button"
          class="pen-handle"
          style={{ left: px(middle), top: px(spot.under + 8) }}
          aria-label="Drag the note up or down. Or use the arrow keys."
          title="Drag up or down"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            // (Everything that follows goes to the page, which a finger would otherwise scroll.)
            (event.currentTarget as Element).releasePointerCapture?.(event.pointerId);
            props.onDown(event, spot);
          }}
          onKeyDown={(event) => {
            const steps = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (!steps) return;
            event.preventDefault();
            event.stopPropagation();
            props.onStep(steps);
          }}
          data-testid="handle"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m7 9 5-5 5 5M12 4.5v15M7 15l5 5 5-5" />
          </svg>
        </button>
      )}
    </>
  );
}
