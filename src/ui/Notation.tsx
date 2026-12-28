import { effect } from '@preact/signals';
import type { ComponentChildren, RefObject } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { goAlong } from '../app/host';
import { allLights, isOn, useLights } from '../app/player';
import { prefs } from '../app/state';
import type { Mark } from '../engine/player/piece';
import type { Need } from '../engine/score/room';
import { draw, type Drawing } from './drawing';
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
  /** For a long piece: a box of limited height that scrolls to keep the current note in view. */
  follow?: boolean;
  /** The piece that lights up here while it plays: its name, and where in this text a place of it stands. */
  lit?: { piece: string; charOf: (mark: Mark) => number | null | undefined };
  /** Whoever wrote the text has broken its lines for the room there is. */
  asItStands?: boolean;
  /** For some bars of a piece: what all of it asks for, so that its notes keep one size wherever it is. */
  need?: Need;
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

/** How far from its edges a note may come before the box is scrolled, in pixels. */
const MARGIN = 48;

/**
 * Brings a note into the middle of its box where it has come too near to an edge, or gone out of it.
 * A box glides, and every note begins the gliding anew: quick notes would run away from it. So what is out
 * of sight is there at once.
 */
function keepInView(box: HTMLElement, mark: Element): void {
  keepBeside(box, mark);
  const seen = box.getBoundingClientRect();
  const at = mark.getBoundingClientRect();
  const margin = Math.min(MARGIN, seen.height / 4);
  if (at.top >= seen.top + margin && at.bottom <= seen.bottom - margin) return;
  const isOut = at.top < seen.top || at.bottom > seen.bottom;
  box.scrollBy({
    top: at.top + at.height / 2 - (seen.top + seen.height / 2),
    ...(isOut ? { behavior: 'instant' } : {}),
  });
}

/**
 * The same to both sides, for a bar that is wider than its box. Every line is seen from its beginning for as
 * long as that can be, and further on more of what comes than of what has been.
 */
function keepBeside(box: HTMLElement, mark: Element): void {
  if (box.scrollWidth <= box.clientWidth) return;
  const seen = box.getBoundingClientRect();
  const at = mark.getBoundingClientRect();
  const last = seen.width - Math.min(MARGIN, seen.width / 4);
  /** How far from the beginning of the line it stands. */
  const from = at.left - seen.left + box.scrollLeft;
  const isSeen = at.left >= seen.left && at.right <= seen.left + last;
  const left = from + at.width <= last ? 0 : isSeen ? box.scrollLeft : from - seen.width / 5;
  if (left !== box.scrollLeft) box.scrollTo({ left, behavior: 'instant' });
}

/** Lights up what sounds of a piece, in all voices, note by note. It touches the drawing itself, so that nothing is laid out anew. */
function Sounding(props: {
  charOf: (mark: Mark) => number | null | undefined;
  drawing: RefObject<Drawing | null>;
  box: HTMLElement | null;
  /** The box is scrolled to keep them in view. Otherwise the page goes along. */
  follow: boolean;
  /** Counts the drawings. */
  drawn: number;
  telling: Telling;
}) {
  const { drawing, charOf, box, follow, drawn, telling } = props;
  useLights();
  useEffect(() => {
    let on = new Set<Element>();
    /** The last that was lit. In between there may be a rest. */
    let last: Element | null = null;
    const end = effect(() => {
      const next = new Set<Element>();
      for (const light of allLights())
        for (const { mark } of light.value) {
          const char = mark === undefined ? null : charOf(mark);
          if (char !== null && char !== undefined)
            for (const node of drawing.current?.at(char) ?? []) next.add(node);
        }
      for (const node of on) if (!next.has(node)) node.classList.remove('n-lit');
      for (const node of next) if (!on.has(node)) node.classList.add('n-lit');
      on = next;
      const [first] = next;
      if (!first) return;
      telling.current?.(next);
      if (box && follow) keepInView(box, first);
      else {
        if (box) keepBeside(box, first);
        if (last && !first.closest('[role="dialog"]')) goAlong(last, first);
      }
      last = first;
    });
    return () => {
      end();
      for (const node of on) node.classList.remove('n-lit');
    };
  }, [charOf, box, follow, drawn]);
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
  const isCovered = props.over !== undefined;
  const isLit = props.lit !== undefined && isOn(props.lit.piece);

  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    const measure = () => {
      setWidth(Math.round(box.clientWidth / 40) * 40);
      // The drawing grows and shrinks with its box, and what lies over it has to follow.
      if (isCovered) setDrawn((n) => n + 1);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [isCovered]);

  useEffect(() => {
    const el = host.current;
    if (!el || width === 0) return;
    const scale = props.scale ?? (props.single ? 1.5 : 1.15);
    const hadWords = !!drawing.current?.said.length;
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
    sheet.current!.style.minWidth = wider > 1 ? `${100 * wider}%` : '';
    if (isCovered || props.lit || hadWords || said.length > 0) setDrawn((n) => n + 1);
  }, [props.abc, props.transpose, props.single, props.scale, props.need, size, width, isCovered]);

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
    const mark = props.follow && box ? el.querySelector('.n-current') : null;
    if (box && mark) keepInView(box, mark);
  });

  const { said = [] } = drawing.current ?? {};
  // The drawing library restyles the element it draws into, so it gets a plain inner element of its own.
  const music = (
    <div
      ref={frame}
      class={`notation${props.single ? ' single' : ''}${props.follow ? ' follow' : ''}`}
      {...(isCovered ? {} : { role: 'img', 'aria-label': props.label ?? 'Music notation' })}
      // One note is drawn to the width of its box, so there the box takes the size.
      {...(props.single && size !== 1 ? { style: { width: rem(15 * size) } } : {})}
    >
      <div ref={sheet} class="drawn">
        <div ref={host} />
        {isCovered && drawing.current && props.over!(drawing.current)}
      </div>
      {isLit && (
        <Sounding
          charOf={props.lit!.charOf}
          drawing={drawing}
          box={frame.current}
          follow={props.follow === true}
          drawn={drawn}
          telling={telling}
        />
      )}
    </div>
  );
  return (
    <>
      {music}
      {said.length > 0 && (
        <Said
          said={said}
          notes={frame.current}
          isListed={!isCovered && !props.asItStands}
          isLit={isLit}
          telling={telling}
        />
      )}
    </>
  );
}
