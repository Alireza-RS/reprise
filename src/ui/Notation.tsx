import { effect } from '@preact/signals';
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { canScroll, depthOf, keepAlong, keepInBox, keepSeen, rise } from '../app/along';
import { allLights, barSeen, isOn, sought, useLights } from '../app/player';
import { prefs } from '../app/state';
import type { Mark } from '../engine/player/piece';
import type { Need } from '../engine/score/room';
import { draw, type Drawing } from './drawing';
import { More } from './More';
import { NotesWindow } from './NotesWindow';
import { Over } from './Over';
import { rem } from './rem';
import { Said, type Telling } from './Said';

export interface NotationProps {
  abc: string;
  /** Notes to mark, by where they start in the text. */
  current?: readonly number[];
  done?: readonly number[];
  dim?: readonly number[];
  wrong?: readonly number[];
  /** Shift what is shown by this many semitones. */
  transpose?: number;
  /** True for a single note on a short staff. */
  single?: boolean;
  label?: string;
  scale?: number;
  /** Size of the drawing against its usual one. Default: what the learner has chosen. */
  size?: number;
  /**
   * For a long piece: a box of limited height, in which the app keeps the current note in view. Nobody else can
   * scroll it, so that it does not catch the wheel of whoever goes on down the page, and a button shows all of it.
   */
  follow?: boolean;
  /** Its notes go by in time just now, and take the box along. Nobody asks for all of them meanwhile. */
  isTimed?: boolean;
  /** For all the notes in a window of their own (see NotesWindow): a box that fills it, and that the reader scrolls. */
  fills?: boolean;
  /** Stands right under the notes, where they end: the button that shows more of them. */
  more?: ComponentChildren;
  /**
   * The piece that lights up here while it plays: its name, and where in this text a place of it stands. Where all
   * of it is seen, also where each of its bars begins.
   */
  lit?: { piece: string; charOf: CharOf; charOfBar?: (bar: number) => number | null | undefined };
  /** Whoever wrote the text has broken its lines for the room there is. */
  asItStands?: boolean;
  /** These are bars from the middle of a piece, and its time signature stands at its beginning. */
  isLater?: boolean;
  /** What its words mean is not said under it: that is explained elsewhere, or is just what is asked. */
  untold?: boolean;
  /** Takes the list of what they mean, where it is to stand somewhere else than under the notes. */
  saidIn?: (said: ComponentChildren) => void;
  /** For some bars of a piece: what all of it asks for, so that its notes keep one size wherever it is. */
  need?: Need;
  /** Is told how long the lines are, in the units of the drawing library, before anything is drawn on them. */
  onLong?: (staffWidth: number) => void;
  /** What lies over the drawing, such as a mark on the note that is being changed. It is asked for whenever the drawing has changed. */
  over?: (drawing: Drawing) => ComponentChildren;
}

const MARKS = ['n-current', 'n-done', 'n-dim', 'n-wrong'] as const;
const SVG = 'http://www.w3.org/2000/svg';

/**
 * Draws a shape beside each marked note, so that the mark does not rest on
 * colour alone: a pointer under the note to play now, a cross over a note
 * played wrong. The shapes are drawn inside the drawing itself, in its own
 * units, so they stay with their notes when the page resizes the drawing.
 */
function drawCues(host: HTMLElement, current: Element[][], wrong: Element[][]): void {
  const svg = host.querySelector('svg');
  if (!svg) return;
  svg.querySelector('.n-cues')?.remove();
  if (current.length === 0 && wrong.length === 0) return;
  const layer = document.createElementNS(SVG, 'g');
  layer.setAttribute('class', 'n-cues');
  layer.setAttribute('aria-hidden', 'true');
  svg.append(layer);
  // From where things are on the screen back to the drawing's own units.
  const toDrawing = layer.getScreenCTM()?.inverse();
  if (!toDrawing) return;
  const boxOf = (nodes: Element[]) => {
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const node of nodes) {
      const r = node.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const a = new DOMPoint(r.left, r.top).matrixTransform(toDrawing);
      const b = new DOMPoint(r.right, r.bottom).matrixTransform(toDrawing);
      left = Math.min(left, a.x, b.x);
      right = Math.max(right, a.x, b.x);
      top = Math.min(top, a.y, b.y);
      bottom = Math.max(bottom, a.y, b.y);
    }
    return Number.isFinite(left)
      ? { x: (left + right) / 2, top, bottom, width: right - left }
      : null;
  };
  const add = (kind: string, d: string) => {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('class', kind);
    path.setAttribute('d', d);
    layer.append(path);
  };
  const n = (v: number) => v.toFixed(1);
  for (const nodes of current) {
    const box = boxOf(nodes);
    if (!box) continue;
    // As wide as the note's own head, so that it is seen at a glance and not searched for.
    const half = Math.min(9, Math.max(5, box.width * 0.55));
    const y = box.bottom + 3;
    add(
      'n-cue-current',
      `M${n(box.x)} ${n(y)}L${n(box.x + half)} ${n(y + half * 1.5)}L${n(box.x - half)} ${n(y + half * 1.5)}Z`,
    );
  }
  for (const nodes of wrong) {
    const box = boxOf(nodes);
    if (!box) continue;
    const arm = Math.min(7, Math.max(4, box.width * 0.45));
    const y = box.top - arm - 3;
    add(
      'n-cue-wrong',
      `M${n(box.x - arm)} ${n(y - arm)}L${n(box.x + arm)} ${n(y + arm)}M${n(box.x + arm)} ${n(y - arm)}L${n(box.x - arm)} ${n(y + arm)}`,
    );
  }
}

type Lit = NonNullable<NotationProps['lit']>;
type CharOf = (mark: Mark) => number | null | undefined;

/**
 * How soon a note is brought into sight, in ms. It may be about to stand elsewhere: where only a few lines of a
 * piece are seen they are drawn anew when it comes to the next one.
 */
const SOON = 60;

/** Lights up what sounds of a piece, in all voices, note by note. It touches the drawing itself, so that nothing is laid out anew. */
function Sounding(props: {
  /** For the text that the drawing was made of. */
  lit: RefObject<Lit | undefined>;
  drawing: RefObject<Drawing | null>;
  box: HTMLElement | null;
  /** Counts the drawings. */
  drawn: number;
  telling: Telling;
}) {
  const { drawing, lit, box, drawn, telling } = props;
  useLights();
  /** What began to sound last. */
  const last = useRef<Element | null>(null);
  /** The same by its place in the piece, and how far down its line stood. */
  const stood = useRef<{ mark: Mark; depth: number } | null>(null);
  useEffect(() => (box ? keepAlong({ box, last: () => last.current }) : undefined), [box]);
  useEffect(() => {
    let on = new Set<Element>();
    const nodesAt = (char: number | null | undefined): Element[] =>
      typeof char === 'number' ? (drawing.current?.at(char) ?? []) : [];
    const nodesOf = (mark: Mark) => nodesAt(lit.current?.charOf(mark));
    const view = box?.ownerDocument.defaultView ?? window;
    let soon = 0;
    const show = () => {
      soon = 0;
      if (box && last.current?.isConnected) keepSeen(box, last.current);
    };
    const before = stood.current;
    let isFirst = true;
    const end = effect(() => {
      const next = new Map<Element, Mark>();
      for (const light of allLights())
        for (const { mark } of light.value)
          if (mark !== undefined) for (const node of nodesOf(mark)) next.set(node, mark);
      for (const node of on) if (!next.has(node)) node.classList.remove('n-lit');
      const fresh = [...next.keys()].filter((node) => !on.has(node));
      for (const node of fresh) node.classList.add('n-lit');
      on = new Set(next.keys());
      if (!fresh[0]) return;
      telling.current?.(on);
      // (Somebody is looking for another place just now.)
      if (sought.peek() !== null) return;
      last.current = fresh[0];
      if (!box) return;
      stood.current = { mark: next.get(fresh[0])!, depth: depthOf(box, fresh[0]) };
      if (isFirst) show();
      else if (!soon) soon = view.setTimeout(show, SOON);
    });
    isFirst = false;
    // Where all of it is seen it goes by the bars as well: through a long rest, and to where somebody moves the knob
    // of the player.
    const endBars = effect(() => {
      const [first] = nodesAt(lit.current?.charOfBar?.(barSeen.value));
      if (!box || !first) return;
      last.current = first;
      show();
    });
    // Where the lines above it have gone since, it rises to its new place.
    const [again] = before ? nodesOf(before.mark) : [];
    if (box && again) rise(box, before!.depth - depthOf(box, again));
    return () => {
      end();
      endBars();
      view.clearTimeout(soon);
      for (const node of on) node.classList.remove('n-lit');
    };
  }, [box, drawn]);
  return null;
}

/** Width of staff, in the library's own units, that fills a box and reads comfortably at a given scale and size. */
function staffWidthFor(boxWidth: number, scale: number, size: number): number {
  const fits = Math.round(boxWidth / (scale * size)) - 30;
  return Math.round(Math.max(240 / Math.max(1, size), Math.min(760 / Math.min(1, size), fits)));
}

/** Draws ABC text as standard notation, and can mark single notes. */
export function Notation(props: NotationProps) {
  const host = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drawing = useRef<Drawing | null>(null);
  const telling: Telling = useRef(null);
  const size = props.size ?? prefs.value.notationSize / 100;
  // The width of the space available, in steps, so that a phone gets fewer bars per line instead of smaller notes.
  const [width, setWidth] = useState(0);
  /** Counts the drawings, so that what lies over one, or lights up in it, is laid anew with it. */
  const [drawn, setDrawn] = useState(0);
  const scale = props.scale ?? (props.single ? 1.5 : 1.15);
  const isCovered = props.over !== undefined;
  /** Whether only a part of the notes may be seen. (A page that is being written fills the desk, and scrolls in it.) */
  const isCut = !!props.follow && !isCovered;
  /** Whether there is more of them than the box shows. */
  const [isLonger, setIsLonger] = useState(false);
  /** Whether all of them are seen, in a window of their own. */
  const [showsAll, setShowsAll] = useState(false);
  const isLit = props.lit !== undefined && isOn(props.lit.piece);

  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const measure = () => {
      const wide = Math.round(box.clientWidth / 40) * 40;
      setWidth(wide);
      if (isCut) setIsLonger(canScroll(box));
      if (wide > 0) props.onLong?.(staffWidthFor(wide, scale, size));
      // The drawing grows and shrinks with its box, and what lies over it has to follow.
      if (isCovered) setDrawn((n) => n + 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [isCovered, scale, size, isCut]);

  useEffect(() => {
    const el = host.current;
    if (!el || width === 0) return;
    const hadWords = !!drawing.current?.said.length;
    // (For a moment nothing is there. The page may not come together meanwhile.)
    const { style } = sheet.current!;
    style.minHeight = `${sheet.current!.offsetHeight}px`;
    drawing.current = draw(el, props.abc, {
      staffWidth: props.single ? 130 : staffWidthFor(width, scale, size),
      scale,
      ...(props.single ? { single: true } : {}),
      ...(props.transpose ? { transpose: props.transpose } : {}),
      ...(isCovered ? { isWritten: true } : {}),
      ...(props.asItStands ? { asItStands: true } : {}),
      ...(props.need ? { need: props.need } : {}),
    });
    const { wider, said } = drawing.current;
    style.minHeight = '';
    style.minWidth = wider > 1 ? `${100 * wider}%` : '';
    if (isCut) setIsLonger(canScroll(frame.current!));
    if (isCovered || props.lit || hadWords || said.length > 0) setDrawn((n) => n + 1);
  }, [props.abc, props.transpose, props.single, scale, props.need, size, width, isCovered]);
  // (Not before the drawing is there that it is about.)
  const lit = useRef<Lit>(undefined);
  useEffect(() => void (lit.current = props.lit), [props.lit]);

  // As soon as somebody plays, they look at the page again.
  const [playedNow] = props.current ?? [];
  useEffect(() => setShowsAll(false), [playedNow, props.isTimed]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    for (const mark of MARKS)
      el.querySelectorAll(`.${mark}`).forEach((node) => node.classList.remove(mark));
    const apply = (chars: readonly number[] | undefined, mark: string): Element[][] => {
      const marked: Element[][] = [];
      for (const char of chars ?? []) {
        const nodes = drawing.current?.at(char) ?? [];
        for (const node of nodes) node.classList.add(mark);
        if (nodes.length > 0) marked.push(nodes);
      }
      return marked;
    };
    apply(props.dim, 'n-dim');
    apply(props.done, 'n-done');
    const current = apply(props.current, 'n-current');
    const wrong = apply(props.wrong, 'n-wrong');
    drawCues(el, current, wrong);
    const box = frame.current;
    const mark = (props.follow || props.fills) && box ? el.querySelector('.n-current') : null;
    if (box && mark) keepInBox(box, mark);
  });

  const { said = [] } = drawing.current ?? {};
  const kinds = [
    ...['notation', props.single && 'single', props.follow && 'follow'],
    ...[props.fills && 'fills', props.isLater && 'is-later'],
  ];
  // The drawing library restyles the element it draws into, so it gets a plain inner element of its own.
  const music = (
    <div
      ref={frame}
      class={kinds.filter(Boolean).join(' ')}
      {...(isCovered ? {} : { role: 'img', 'aria-label': props.label ?? 'Music notation' })}
      {...(props.fills ? { tabIndex: 0 } : {})}
      // One note is drawn to the width of its box, so there the box takes the size.
      {...(props.single && size !== 1 ? { style: { width: rem(15 * size) } } : {})}
    >
      <div ref={sheet} class="drawn">
        <div ref={host} />
        {isCovered && drawing.current && props.over!(drawing.current)}
      </div>
      {isLit && (
        <Sounding lit={lit} drawing={drawing} box={frame.current} drawn={drawn} telling={telling} />
      )}
    </div>
  );
  const list = said.length > 0 && !props.untold && (
    <Said
      said={said}
      notes={frame.current}
      isListed={!isCovered && !props.asItStands}
      isLit={isLit}
      telling={telling}
    />
  );
  const { saidIn } = props;
  useLayoutEffect(() => saidIn?.(list), [saidIn, drawn, isLit]);
  return (
    <>
      {music}
      {props.more}
      {isCut && !props.isTimed && isLonger && (
        <More isWindow onMore={() => setShowsAll(true)} testId="all-notes">
          Show all the notes
        </More>
      )}
      {!saidIn && list}
      {isCut && showsAll && (
        <Over>
          <NotesWindow
            id="notes"
            tone="main"
            label="To look at"
            title="All the notes"
            onClose={() => setShowsAll(false)}
            notes={<Notation {...props} follow={false} fills />}
          />
        </Over>
      )}
    </>
  );
}
