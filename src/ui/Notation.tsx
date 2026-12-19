import abcjs from 'abcjs';
import { useEffect, useRef, useState } from 'preact/hooks';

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
  /** For a long piece: a box of limited height that scrolls to keep the current note in view. */
  follow?: boolean;
}

type TuneObject = {
  getElementFromChar?: (char: number) => { abselem?: { elemset?: Element[] } } | null;
};

const MARKS = ['n-current', 'n-done', 'n-dim', 'n-wrong'] as const;

/** Width of staff, in the library's own units, that reads comfortably at a given scale. */
function staffWidthFor(boxWidth: number, scale: number): number {
  return Math.max(240, Math.min(760, Math.round(boxWidth / scale) - 30));
}

/** Draws ABC text as standard notation, and can mark single notes. */
export function Notation(props: NotationProps) {
  const host = useRef<HTMLDivElement>(null);
  const tune = useRef<TuneObject | null>(null);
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
        staffwidth: props.single ? 130 : staffWidthFor(width, scale),
        scale,
        paddingtop: 6,
        paddingbottom: 6,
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
  }, [props.abc, props.transpose, props.single, props.scale, width]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    for (const mark of MARKS)
      el.querySelectorAll(`.${mark}`).forEach((node) => node.classList.remove(mark));
    const apply = (chars: readonly number[] | undefined, mark: string) => {
      for (const char of chars ?? []) {
        const found = tune.current?.getElementFromChar?.(char);
        for (const node of found?.abselem?.elemset ?? []) node.classList.add(mark);
      }
    };
    apply(props.dim, 'n-dim');
    apply(props.done, 'n-done');
    apply(props.current, 'n-current');
    apply(props.wrong, 'n-wrong');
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
    >
      <div ref={host} />
    </div>
  );
}
