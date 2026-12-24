import abcjs from 'abcjs';
import { useEffect, useRef, useState } from 'preact/hooks';
import { prefs } from '../app/state';
import { rem } from './rem';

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
}

type TuneObject = {
  getElementFromChar?: (char: number) => { abselem?: { elemset?: Element[] } } | null;
};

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

/** Width of staff, in the library's own units, that fills a box and reads comfortably at a given scale and size. */
function staffWidthFor(boxWidth: number, scale: number, size: number): number {
  const fits = Math.round(boxWidth / (scale * size)) - 30;
  return Math.round(Math.max(240 / Math.max(1, size), Math.min(760 / Math.min(1, size), fits)));
}

/** Draws ABC text as standard notation, and can mark single notes. */
export function Notation(props: NotationProps) {
  const host = useRef<HTMLDivElement>(null);
  const tune = useRef<TuneObject | null>(null);
  const size = props.size ?? prefs.value.notationSize / 100;
  // The width of the space available, in steps, so that a phone gets fewer bars per line instead of smaller notes.
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const box = host.current?.parentElement;
    if (!box) return;
    const measure = () => setWidth(Math.round(box.clientWidth / 40) * 40);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el || width === 0) return;
    const scale = props.scale ?? (props.single ? 1.5 : 1.15);
    try {
      const rendered = abcjs.renderAbc(el, props.abc, {
        add_classes: true,
        responsive: 'resize',
        staffwidth: props.single ? 130 : staffWidthFor(width, scale, size),
        scale,
        paddingtop: 6,
        // Room under the lowest note for the pointer that marks the note to play.
        paddingbottom: props.single ? 6 : 20,
        paddingleft: 4,
        paddingright: 4,
        selectTypes: false,
        // Lines are refilled to the width at hand; the line breaks in the text are only a suggestion.
        ...(props.single
          ? {}
          : { wrap: { minSpacing: 1.5, maxSpacing: 2.6, preferredMeasuresPerLine: 4 } }),
        ...(props.transpose ? { visualTranspose: props.transpose } : {}),
      } as never);
      tune.current = (rendered[0] as unknown as TuneObject) ?? null;
    } catch {
      tune.current = null;
      el.textContent = 'This notation could not be drawn.';
    }
  }, [props.abc, props.transpose, props.single, props.scale, size, width]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    for (const mark of MARKS)
      el.querySelectorAll(`.${mark}`).forEach((node) => node.classList.remove(mark));
    const apply = (chars: readonly number[] | undefined, mark: string): Element[][] => {
      const marked: Element[][] = [];
      for (const char of chars ?? []) {
        const found = tune.current?.getElementFromChar?.(char);
        const nodes = found?.abselem?.elemset ?? [];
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
    const box = el.parentElement;
    const mark = props.follow && box ? el.querySelector('.n-current') : null;
    if (box && mark) {
      const frame = box.getBoundingClientRect();
      const at = mark.getBoundingClientRect();
      const margin = Math.min(48, frame.height / 4);
      if (at.top < frame.top + margin || at.bottom > frame.bottom - margin) {
        box.scrollTop += at.top + at.height / 2 - (frame.top + frame.height / 2);
      }
    }
  });

  // The drawing library restyles the element it draws into, so it gets a plain inner element of its own.
  return (
    <div
      class={`notation${props.single ? ' single' : ''}${props.follow ? ' follow' : ''}`}
      role="img"
      aria-label={props.label ?? 'Music notation'}
      // One note is drawn to the width of its box, so there the box takes the size.
      {...(props.single && size !== 1 ? { style: { width: rem(15 * size) } } : {})}
    >
      <div ref={host} />
    </div>
  );
}
