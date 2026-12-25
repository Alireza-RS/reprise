// The whole recording in one row, and a window in it for the part that the
// picture shows. The window can be pulled along, or put somewhere by a tap.

import { useLayoutEffect, useRef } from 'preact/hooks';
import { useBoxSize } from '../../app/hooks';
import { clockText } from '../../app/format';
import { prefs } from '../../app/state';
import { isDark } from '../../app/theme';
import { columnAt, type Activity } from '../../engine/transcribe/net';
import { paintGlow } from './paint';

/** Seconds between two marks under the row, from which the first is taken that leaves room for its numbers. */
const MARKS = [5, 10, 30, 60, 120, 300, 600];
/** Seconds that an arrow key moves it, and a page key. */
const STEP = 5;
const PAGE = 30;

export function Strip(props: {
  activity: Activity | null;
  slower: number;
  drawn: number;
  range: readonly [number, number];
  length: number;
  at: number;
  /** While the picture is being filled there is nothing to choose yet. */
  isBusy: boolean;
  onMove: (at: number) => void;
}) {
  const { activity, slower, drawn, range, length, at, isBusy, onMove } = props;
  const [low, high] = range;
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { width, unit } = useBoxSize(box);
  useLayoutEffect(() => {
    if (width === 0) return;
    const to = columnAt(length * slower);
    paintGlow(canvas.current!, activity, { from: 0, to, low, high }, Math.round(width));
  }, [activity, drawn, length, slower, low, high, width, prefs.value, isDark.value]);

  const go = (to: number) => onMove(Math.max(0, Math.min(length, to)));
  const under = (event: PointerEvent & { currentTarget: HTMLElement }) => {
    const { left, width: wide } = event.currentTarget.getBoundingClientRect();
    go(((event.clientX - left) / wide) * length);
  };
  const apart = MARKS.find((seconds) => (seconds / length) * width > 4 * unit) ?? 1200;
  // (The last one is left out where its numbers would stick out.)
  const marks = Array.from({ length: Math.ceil(length / apart) }, (_, i) => i * apart).filter(
    (second) => width === 0 || (1 - second / length) * width > 2.6 * unit,
  );
  return (
    <div class="take-strip" ref={box}>
      <div
        class="take-strip-row"
        role="slider"
        tabIndex={isBusy ? -1 : 0}
        aria-label="Place in the recording"
        aria-valuemin={0}
        aria-valuemax={Math.round(length)}
        aria-valuenow={Math.round(at)}
        aria-valuetext={`${clockText(at)} of ${clockText(length)}`}
        aria-disabled={isBusy}
        data-testid="strip"
        onPointerDown={(event) => {
          if (isBusy || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          under(event);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) under(event);
        }}
        onKeyDown={(event) => {
          if (isBusy) return;
          const to = {
            ArrowRight: at + STEP,
            ArrowUp: at + STEP,
            ArrowLeft: at - STEP,
            ArrowDown: at - STEP,
            PageUp: at + PAGE,
            PageDown: at - PAGE,
            Home: 0,
            End: length,
          }[event.key];
          if (to === undefined) return;
          event.preventDefault();
          go(to);
        }}
      >
        <canvas ref={canvas} aria-hidden="true" />
        {!isBusy && length > 0 && (
          <span class="take-strip-here" style={{ left: `${(100 * at) / length}%` }} />
        )}
      </div>
      <div class="take-strip-marks" aria-hidden="true">
        {marks.map((second) => (
          <span style={{ left: `${(100 * second) / length}%` }}>{clockText(second)}</span>
        ))}
      </div>
    </div>
  );
}
