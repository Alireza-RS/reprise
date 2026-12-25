// The picture of a recording. Time goes from left to right, and the keys of a
// piano stand at the edge, low ones at the bottom. Behind everything glows what
// the app hears; on top of it lie the notes that it takes from that. The music
// runs under a line that stands still, like a tape under its reading head.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { useBoxSize } from '../../app/hooks';
import { prefs } from '../../app/state';
import { isDark } from '../../app/theme';
import { isNatural, noteName } from '../../engine/music/notes';
import { columnAt, type Activity } from '../../engine/transcribe/net';
import { THERE, type HeardNote } from '../../engine/transcribe/notes';
import { paintGlow } from './paint';

/** A beat, and the number of the bar where one begins with it. */
export interface RollBeat {
  at: number;
  bar: number | null;
}

/** Where a chord begins. */
export interface RollChord {
  at: number;
  name: string;
}

export interface RollProps {
  activity: Activity | null;
  /** Its times are those of the recording multiplied by this. */
  slower: number;
  /** Counts up when there is more in it. */
  drawn: number;
  notes: readonly HeardNote[];
  tune: ReadonlySet<HeardNote>;
  /** Up to this second the notes will not change any more. */
  certain: number;
  beats: readonly RollBeat[];
  chords: readonly RollChord[];
  /** The lowest and the highest key to show. */
  range: readonly [number, number];
  /** The name of a key, as it is written in this piece. */
  nameOf: (midi: number) => string;
  /** How long the recording is, in seconds. */
  length: number;
  /** The second that is under the line. */
  at: number;
  /** Where it is just now, while it runs by itself. Null while it stands still. */
  running: (() => number) | null;
  /** The line stands near the right edge: what comes after it does not exist yet. */
  isLive: boolean;
  onMove: (at: number) => void;
  onNote: (note: HeardNote) => void;
  label: string;
}

/** Everything is measured in the size of a letter: the picture's height, on a wide page and on a narrow one. */
const HIGH = 23;
const LOW = 18;
const NARROW = 30;
/** The rows above the keys: the numbers of the bars and the names of the chords. */
const ABOVE = 2.6;
/** The keyboard at the edge. */
const KEYS_WIDE = 2.7;
/** How far apart two seconds are. */
export const ZOOMS = [2.2, 4.2, 8] as const;
/** Where the line stands, as a share of the width. */
const LINE = 0.28;
const LINE_LIVE = 0.8;
/** A finger that moved less than this, in points, did not mean to move the picture. */
const STILL = 5;

export function Roll(props: RollProps & { zoom: number }) {
  const { range, at, running, isLive, length, zoom, onMove } = props;
  const [low, high] = range;
  const box = useRef<HTMLDivElement>(null);
  const tape = useRef<HTMLDivElement>(null);
  const { width, unit } = useBoxSize(box);
  const edge = KEYS_WIDE * unit;
  const wide = Math.max(1, width - edge);
  const each = ZOOMS[zoom]! * unit;
  const above = ABOVE * unit;
  const tall = (width / unit < NARROW ? LOW : HIGH) * unit;
  const row = (tall - above) / (high - low + 1);
  const line = wide * (isLive ? LINE_LIVE : LINE);

  // What is drawn: the part around the line, and as much again on both sides. A new part is drawn only
  // when the line leaves the middle of it. Until then the drawing is moved, which costs nothing.
  const span = Math.max(3, wide / each);
  const [part, setPart] = useState(0);
  const place = useRef(at);
  const [under, setUnder] = useState('');

  const latest = useRef(props);
  latest.current = props;
  const show = (now: number) => {
    place.current = now;
    if (tape.current)
      tape.current.style.transform = `translateX(${(line - now * each).toFixed(1)}px)`;
    setPart(Math.floor(now / span));
    // The keys that sound under the line light up.
    const { notes, isLive: isNow } = latest.current;
    const from = now - (isNow ? 0.35 : 0);
    const keys = new Set<number>();
    for (const note of notes) {
      if (note.from > now) break;
      if (note.sure > THERE && note.to > from) keys.add(note.midi);
    }
    setUnder([...keys].join(' '));
  };
  useLayoutEffect(() => {
    if (!running) show(at);
  }, [at, running, line, each, props.notes]);
  useEffect(() => {
    if (!running) return;
    const view = viewWindow();
    let frame = 0;
    const next = () => {
      show(Math.min(latest.current.length, running()));
      frame = view.requestAnimationFrame(next);
    };
    next();
    return () => view.cancelAnimationFrame(frame);
  }, [running, line, each]);

  // The picture is taken by a finger and pulled along.
  const held = useRef<{ x: number; at: number; moved: boolean } | null>(null);
  const letGo = () => (held.current = null);

  const [from, to] = [Math.max(0, part - 1) * span, (part + 2) * span];
  return (
    <div
      class={`roll${isLive ? ' is-live' : ''}`}
      ref={box}
      style={{ height: `${tall}px` }}
      role="img"
      aria-label={props.label}
      data-testid="roll"
      data-notes={props.notes.length}
      data-under={under}
    >
      <div
        class="roll-view"
        style={{ left: `${edge}px` }}
        onPointerDown={(event) => {
          if (event.button !== 0 || isLive) return;
          held.current = { x: event.clientX, at: place.current, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const start = held.current;
          if (!start) return;
          const by = event.clientX - start.x;
          if (!start.moved && Math.abs(by) < STILL) return;
          start.moved = true;
          onMove(Math.max(0, Math.min(length, start.at - by / each)));
        }}
        onPointerUp={(event) => {
          const start = held.current;
          letGo();
          if (!start || start.moved) return;
          // It was only touched: which note is there?
          const { left, top } = event.currentTarget.getBoundingClientRect();
          const second = place.current + (event.clientX - left - line) / each;
          const midi = high - Math.floor((event.clientY - top - above) / row);
          const one = props.notes.findLast(
            (note) => note.midi === midi && note.from <= second + 0.03 && note.to >= second - 0.03,
          );
          if (one) props.onNote(one);
        }}
        onPointerCancel={letGo}
        onWheel={(event) => {
          if (isLive || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
          event.preventDefault();
          onMove(Math.max(0, Math.min(length, place.current + event.deltaX / each)));
        }}
      >
        <Rows low={low} high={high} above={above} row={row} />
        <div class="roll-tape" ref={tape}>
          <Glow {...props} from={from} to={to} each={each} above={above} row={row} />
          <Notes {...props} from={from} to={to} each={each} above={above} row={row} unit={unit} />
        </div>
        <div class="roll-line" style={{ left: `${line}px` }} />
      </div>
      <Keys low={low} high={high} above={above} row={row} wide={edge} under={under} />
    </div>
  );
}

interface Placing {
  low: number;
  high: number;
  above: number;
  row: number;
}

/** The rows of the black keys are a little darker, and a line lies under each C. */
function Rows({ low, high, above, row }: Placing) {
  return useMemo(
    () => (
      <svg class="roll-rows" width="100%" height="100%" aria-hidden="true">
        {Array.from({ length: high - low + 1 }, (_, i) => high - i).map((midi, i) => {
          const y = above + i * row;
          return (
            <>
              {!isNatural(midi) && <rect class="is-black" x="0" y={y} width="100%" height={row} />}
              {midi % 12 === 0 && <line class="is-c" x1="0" x2="100%" y1={y + row} y2={y + row} />}
            </>
          );
        })}
      </svg>
    ),
    [low, high, above, row],
  );
}

/** The keyboard at the edge. Every C has its name, and what sounds is lit. */
function Keys({ low, high, above, row, wide, under }: Placing & { wide: number; under: string }) {
  return useMemo(() => {
    const lit = new Set(under.split(' ').filter(Boolean).map(Number));
    const all = Array.from({ length: high - low + 1 }, (_, i) => high - i);
    const y = (midi: number) => above + (high - midi) * row;
    /** The name of the lowest key still has to fit in above the edge. */
    const middle = (midi: number) => Math.min(y(midi) + row / 2, y(low) + row - 7);
    /** A white key reaches to the middle of the black ones beside it. */
    const reach = (midi: number, step: 1 | -1) => (isNatural(midi + step) ? 0 : 0.5);
    return (
      <svg class="roll-keys" width={wide} height="100%" aria-hidden="true">
        {all
          .filter((midi) => isNatural(midi))
          .map((midi) => {
            const top = Math.max(above, y(midi) - reach(midi, 1) * row);
            const bottom = y(midi) + (1 + (midi > low ? reach(midi, -1) : 0)) * row;
            return (
              <>
                <rect
                  class={`is-white${lit.has(midi) ? ' lit' : ''}`}
                  x="0"
                  y={top}
                  width={wide}
                  height={bottom - top}
                />
                {midi % 12 === 0 && (
                  <text x={wide - 3} y={middle(midi)} text-anchor="end">
                    {noteName(midi)}
                  </text>
                )}
              </>
            );
          })}
        {all
          .filter((midi) => !isNatural(midi))
          .map((midi) => (
            <rect
              class={`is-black${lit.has(midi) ? ' lit' : ''}`}
              x="0"
              y={y(midi)}
              width={wide * 0.58}
              height={row}
            />
          ))}
      </svg>
    );
  }, [low, high, above, row, wide, under]);
}

interface Drawn extends RollProps {
  from: number;
  to: number;
  each: number;
  above: number;
  row: number;
}

/** What the app hears, before anything is made of it. */
function Glow({ activity, slower, drawn, range: [low, high], from, to, each, above, row }: Drawn) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [first, last] = [columnAt(from * slower), columnAt(to * slower)];
  useLayoutEffect(() => {
    paintGlow(canvas.current!, activity, { from: first, to: last, low, high }, last - first);
  }, [activity, drawn, first, last, low, high, prefs.value, isDark.value]);
  return (
    <canvas
      class="roll-glow"
      ref={canvas}
      style={{
        left: `${from * each}px`,
        top: `${above}px`,
        width: `${(to - from) * each}px`,
        height: `${(high - low + 1) * row}px`,
      }}
    />
  );
}

/** Notes shorter than this, in points, would not be seen. */
const SHORTEST = 4;

function Notes(props: Drawn & { unit: number }) {
  const { notes, tune, certain, beats, chords, range, nameOf, isLive } = props;
  const { from, to, each, above, row, unit } = props;
  const [low, high] = range;
  return useMemo(() => {
    const x = (second: number) => (second - from) * each;
    const isIn = (a: number, b = a) => b >= from && a <= to;
    const bottom = above + (high - low + 1) * row;
    const bars = beats.filter((beat) => beat.bar !== null);
    /** Where the numbers of the bars would run into each other, only some are written. */
    const apart = bars.length > 1 ? (bars.at(-1)!.at - bars[0]!.at) / (bars.length - 1) : 1;
    const every = [1, 2, 4, 8].find((n) => n * apart * each > 2.2 * unit) ?? 16;
    return (
      <svg
        class="roll-notes"
        style={{ left: `${from * each}px`, width: `${(to - from) * each}px` }}
        height={bottom}
        aria-hidden="true"
      >
        {beats
          .filter(({ at }) => isIn(at))
          .map(({ at, bar }) => (
            <>
              <line
                class={bar === null ? 'is-beat' : 'is-bar'}
                x1={x(at)}
                x2={x(at)}
                y1={bar === null ? above : 0}
                y2={bottom}
              />
              {bar !== null && bar > 0 && (bar - 1) % every === 0 && (
                <text class="bar-number" x={x(at) + 4} y={unit * 0.85}>
                  {bar}
                </text>
              )}
            </>
          ))}
        {chords
          .filter(({ at }) => isIn(at))
          .map(({ at, name }) => (
            <text class="chord-name" x={x(at) + 4} y={above - unit * 0.45}>
              {name}
            </text>
          ))}
        {notes
          .filter((note) => isIn(note.from, note.to))
          // (The tune lies on top of everything else.)
          .sort((a, b) => Number(tune.has(a)) - Number(tune.has(b)))
          .map((note) => {
            // (What is the tune can only be told from the whole.)
            const isTune = isLive || tune.has(note);
            const isThere = note.sure > THERE;
            if (!isThere && !tune.has(note)) return null;
            const wide = Math.max(SHORTEST, (note.to - note.from) * each - 1);
            const y = above + (high - note.midi) * row;
            const looks = [isTune ? 'is-tune' : 'is-other'];
            if (note.from >= certain) looks.push('is-guess');
            const name = nameOf(note.midi);
            return (
              <>
                <rect
                  class={looks.join(' ')}
                  x={x(note.from)}
                  y={y + 0.5}
                  width={wide}
                  height={Math.max(2, row - 1)}
                  rx={Math.min(3, row / 3)}
                />
                {isTune && row > 0.62 * unit && wide > 0.75 * unit * name.length && (
                  <text
                    class="note-name"
                    x={x(note.from) + 3}
                    y={y + row / 2}
                    font-size={Math.min(0.8 * unit, row * 0.95)}
                  >
                    {name}
                  </text>
                )}
              </>
            );
          })}
      </svg>
    );
  }, [notes, tune, certain, beats, chords, low, high, nameOf, from, to, each, above, row, unit]);
}
