// The picture of singing: notes as bars at their height, time running to the
// right, and the voice as a line across them. A bar is as high as what counts as
// on the note: usually one key of the piano, so that a line inside it is nearer
// to that key than to any other.
//
// There are two kinds. A passage has bars at their moments, and a mark moves
// along them. A single note, held for as long as one likes, is a band across
// the whole picture, and the voice runs under a mark that stands still.

import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { prefs } from '../../app/state';
import { noteName } from '../../engine/music/notes';
import type { VoicePoint } from '../../engine/voice/line';
import { octavesTo } from '../../engine/voice/octave';
import type { SungOutcome } from '../../engine/voice/sung';

export interface Bar {
  ms: number;
  lengthMs: number;
  midi: number;
  /** What it is called, where that depends on the key. */
  name?: string;
  /** The syllable sung on it. */
  word?: string;
}

export interface Band {
  midi: number;
  label: string;
}

export interface Mark {
  outcome: SungOutcome;
  /** What it says when pointed at. */
  title: string;
}

/** A silence longer than this breaks the line, in ms. */
const BREAK = 120;
/** Where the mark for now stands, as a share of the width: in a passage that moves along, and in one without bars. */
const NOW_AT = 0.35;
const NOW_AT_FREE = 0.86;

/** Never a colour alone: too high, too low, right and not heard have a sign each. */
export const SIGN: Record<SungOutcome, string> = {
  right: '✓',
  high: '▲',
  low: '▼',
  missing: '○',
};

const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);

/** The line as an SVG path. It only ever grows, so each picture adds what is new to it. */
class Trace {
  d = '';
  private source: readonly VoicePoint[] = [];
  private taken = 0;
  private last = -Infinity;
  constructor(
    private readonly x: (ms: number) => number,
    private readonly y: (midi: number) => number,
    readonly lift: number,
  ) {}

  take(points: readonly VoicePoint[]): string {
    if (points !== this.source || points.length < this.taken) {
      this.source = points;
      this.d = '';
      this.taken = 0;
      this.last = -Infinity;
    }
    for (; this.taken < points.length; this.taken += 1) {
      const { ms, midi } = points[this.taken]!;
      const at = `${this.x(ms).toFixed(1)} ${this.y(midi + this.lift).toFixed(1)}`;
      // The smallest of strokes, so that a point by itself is a dot.
      this.d += ms - this.last > BREAK ? `M${at}h.01` : `L${at}`;
      this.last = ms;
    }
    return this.d;
  }
}

export interface VoiceGraphProps {
  /** What it shows, for somebody who cannot see it. */
  label: string;
  bars?: readonly Bar[];
  /** One beat in ms, so that a passage is drawn wide enough to read. */
  beatMs?: number;
  /** Moments at which a bar of music begins, in ms. */
  strokes?: readonly number[];
  bands?: readonly Band[];
  /** The lowest and the highest key that have to be in the picture. */
  low: number;
  high: number;
  /** How far from a note counts as on it, in cents. Default: as the learner has it set. */
  within?: number;
  points: () => readonly VoicePoint[];
  /** The moment now, on the same clock as the points. Null while nothing runs. */
  now: () => number | null;
  isRunning: boolean;
  /** How much of the past a picture without bars shows, in ms. */
  past?: number | undefined;
  /** Which bar is being sung, or -1. */
  current?: number;
  marks?: readonly Mark[];
}

export function VoiceGraph(props: VoiceGraphProps) {
  const {
    bars = [],
    bands = [],
    strokes = [],
    marks,
    isRunning,
    current = -1,
    past = 6000,
  } = props;
  const { within = prefs.value.singWithin } = props;
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const line = useRef<SVGPathElement>(null);
  const moving = useRef<SVGGElement>(null);
  const mark = useRef<SVGLineElement>(null);
  const beyond = useRef<HTMLSpanElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const [{ width, unit }, setSize] = useState({ width: 0, unit: 17 });

  useLayoutEffect(() => {
    const host = box.current!;
    const measure = () => {
      const size = {
        width: host.clientWidth,
        unit: parseFloat(getComputedStyle(host).fontSize) || 17,
      };
      setSize((old) => (old.width === size.width && old.unit === size.unit ? old : size));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, []);

  const isFree = bars.length === 0;
  // At least an octave, so that a step looks like a step in every picture.
  const spare = Math.max(2, Math.ceil((12 - (props.high - props.low)) / 2));
  const low = Math.floor(props.low) - spare;
  const high = Math.ceil(props.high) + spare;
  const row = Math.max(0.5 * unit, Math.min(1.1 * unit, (13 * unit) / (high - low + 1)));
  const top = 0.4 * unit;
  const height = top + (high - low + 1) * row + (bars.some((b) => b.word) ? 1.5 : 0.4) * unit;
  const y = (midi: number) => top + (high + 0.5 - midi) * row;
  /** Half the height of what counts as on a note. */
  const half = (row * within) / 100;
  const last = bars.at(-1);
  const length = last ? last.ms + last.lengthMs : past;
  const edge = isFree ? 0 : 0.7 * unit;
  const perMs = isFree
    ? (width * NOW_AT_FREE) / past
    : Math.max((width - 2 * edge) / length, (3.2 * unit) / (props.beatMs ?? 1000));
  const full = isFree ? width : Math.max(width, length * perMs + 2 * edge);
  const x = (ms: number) => edge + ms * perMs;

  useLayoutEffect(() => {
    if (width === 0) return;
    // A picture without bars runs on for ever, and its places are counted from where it began.
    let origin: number | null = isFree ? null : 0;
    let trace: Trace | null = null;
    const noteAt = (ms: number) =>
      latest.current.bars?.find((b) => ms >= b.ms && ms < b.ms + b.lengthMs)?.midi ?? null;
    const draw = () => {
      const { points, now } = latest.current;
      const all = points();
      const at = now();
      origin ??= all[0]?.ms ?? at;
      const from = origin ?? 0;
      const lift = isFree
        ? 0
        : octavesTo(all.length > 400 ? all.filter((_, i) => i % 8 === 0) : all, noteAt);
      if (!trace || trace.lift !== lift) trace = new Trace((ms) => x(ms - from), y, lift);
      line.current?.setAttribute('d', trace.take(all));
      const newest = all.at(-1);
      const host = box.current;
      if (host) {
        host.dataset.points = String(all.length);
        host.dataset.lift = String(lift);
        host.dataset.at = newest ? (newest.midi + lift).toFixed(2) : '';
      }
      if (isFree) {
        if (at !== null)
          moving.current?.setAttribute(
            'transform',
            `translate(${(width * NOW_AT_FREE - x(at - from)).toFixed(1)} 0)`,
          );
        // The voice may be far from the notes at first. The line then leaves the picture, and an arrow says where it went.
        const isHeard = !!newest && at !== null && at - newest.ms < 300;
        const way = !isHeard
          ? ''
          : newest.midi > high + 0.5
            ? 'up'
            : newest.midi < low - 0.5
              ? 'down'
              : '';
        const arrow = beyond.current;
        if (arrow && arrow.dataset.way !== way) {
          arrow.dataset.way = way;
          arrow.textContent =
            way === 'up' ? '▲ you are up here' : way === 'down' ? '▼ you are down here' : '';
        }
        return;
      }
      const place = at === null ? null : x(Math.min(length, Math.max(0, at)));
      mark.current?.setAttribute('visibility', place === null ? 'hidden' : 'visible');
      if (place === null) return;
      mark.current?.setAttribute('x1', place.toFixed(1));
      mark.current?.setAttribute('x2', place.toFixed(1));
      if (scroller.current && full > width) scroller.current.scrollLeft = place - width * NOW_AT;
    };
    draw();
    if (!isRunning) {
      if (scroller.current) scroller.current.scrollLeft = 0;
      return;
    }
    // Frames are drawn by the window the app is seen in.
    const shown = viewWindow();
    let frame = 0;
    const step = () => {
      draw();
      frame = shown.requestAnimationFrame(step);
    };
    frame = shown.requestAnimationFrame(step);
    return () => shown.cancelAnimationFrame(frame);
  }, [isRunning, width, unit, low, high, length, marks]);

  const keys = Array.from({ length: high - low + 1 }, (_, i) => high - i);
  return (
    <div
      class="voice-graph"
      ref={box}
      role="img"
      aria-label={props.label}
      data-testid="voice-graph"
      data-low={low}
      data-high={high}
    >
      <div class="voice-scroll" ref={scroller}>
        {width > 0 && (
          <svg width={full} height={height} viewBox={`0 0 ${full} ${height}`}>
            {keys.map((midi) =>
              isBlack(midi) ? (
                <rect class="vg-black" x={0} width={full} y={y(midi) - row / 2} height={row} />
              ) : midi % 12 === 0 ? (
                <line class="vg-c" x1={0} x2={full} y1={y(midi) + row / 2} y2={y(midi) + row / 2} />
              ) : null,
            )}
            {strokes.map((ms) => (
              <line class="vg-stroke" x1={x(ms)} x2={x(ms)} y1={0} y2={height} />
            ))}
            {bands.map((band) => (
              <g class="vg-band" data-midi={band.midi}>
                <rect x={-2} width={full + 4} y={y(band.midi) - half} height={2 * half} />
                <text x={0.5 * unit} y={y(band.midi) - half - 0.3 * unit}>
                  {band.label}
                </text>
              </g>
            ))}
            {bars.map((bar, i) => {
              const done = marks?.[i];
              const state = done ? done.outcome : i === current ? 'now' : '';
              const left = x(bar.ms);
              const wide = Math.max(2, bar.lengthMs * perMs - 2);
              const name = bar.name ?? noteName(bar.midi);
              const letter = name.replace(/-?\d+$/, '');
              return (
                <g
                  class={`vg-bar ${state}`}
                  data-bar={i}
                  data-midi={bar.midi}
                  data-outcome={done?.outcome ?? ''}
                >
                  <title>{done?.title ?? name}</title>
                  <rect
                    x={left}
                    width={wide}
                    y={y(bar.midi) - half}
                    height={2 * half}
                    rx={Math.min(half, 0.18 * unit)}
                  />
                  {done ? (
                    // On the side where the voice was not, or the line would run through the sign.
                    <text
                      class="vg-sign"
                      x={left + wide / 2}
                      y={
                        y(bar.midi) +
                        (done.outcome === 'high' ? half + 0.95 * unit : -half - 0.25 * unit)
                      }
                    >
                      {SIGN[done.outcome]}
                    </text>
                  ) : (
                    wide > 0.9 * unit * letter.length && (
                      <text
                        class="vg-name"
                        x={left + wide / 2}
                        y={y(bar.midi) - half - 0.25 * unit}
                      >
                        {letter}
                      </text>
                    )
                  )}
                  {bar.word && (
                    <text class="vg-word" x={left} y={height - 0.5 * unit}>
                      {bar.word}
                    </text>
                  )}
                </g>
              );
            })}
            <g ref={moving}>
              <path class="vg-voice" ref={line} />
            </g>
            {isFree ? (
              <line
                class="vg-now"
                x1={width * NOW_AT_FREE}
                x2={width * NOW_AT_FREE}
                y1={0}
                y2={height}
              />
            ) : (
              <line class="vg-now" ref={mark} visibility="hidden" y1={0} y2={height} />
            )}
          </svg>
        )}
      </div>
      {isFree && <span class="voice-beyond" ref={beyond} data-way="" aria-hidden="true" />}
    </div>
  );
}
