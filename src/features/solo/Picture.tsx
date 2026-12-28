// A phrase as a picture: the singer's line on the singer's own rungs, and the
// learner's laid over it. There are no piano keys in it, and no numbers. The
// lines across are the heights at which this singer holds notes. Only the one
// of the home note has its name on it.

import { useLayoutEffect, useRef } from 'preact/hooks';
import { useBoxSize } from '../../app/hooks';
import { viewWindow } from '../../app/host';
import type { Met } from '../../engine/solo/answer';
import type { Rung } from '../../engine/solo/heights';
import type { Phrase } from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { useFarsi, useSpoken } from '../../ui/farsi';
import { SIGN } from '../voice/Graph';
import { aboutPicture, leapsIn, shortOf } from './words';

/** A silence longer than this breaks a line, in ms. */
const BREAK = 60;
/** The learner's line is stretched where the singer took longer, and must not fall apart there. */
const STRETCHED = 105;
/** So many letters wide is a second at the least, or a flip could not be seen. */
const SECOND = 5;
/** And so many where a whole breath is to be seen at once, if there is room for it. */
const SMALL_SECOND = 2.6;
/** Where the mark for now stands in a picture that is wider than the page, as a share of the page. */
const NOW_AT = 0.4;
/** Every so many of the points one is drawn. */
const EVERY = 2;
/**
 * What is drawn now is seen a little later: the picture is put together, and then the screen shows it with
 * its next beat but one. So the mark is drawn where the sound will be by then. A beat of the screen is
 * measured, and lies between these two, in ms.
 */
const BEATS_AHEAD = 2;
const BEAT = [4, 25] as const;

/** Draws with every beat of the screen, and says at which moment of the page's clock that will be seen. Gives back what ends it. */
export function withEveryBeat(draw: (seen: number) => void): () => void {
  const shown = viewWindow();
  let frame = 0;
  let last = 0;
  const step = (time: number) => {
    const beat = Math.min(BEAT[1], Math.max(BEAT[0], time - last));
    last = time;
    // (A window of its own has a clock of its own, and the sound does not go by that one.)
    draw(performance.now() + BEATS_AHEAD * beat);
    frame = shown.requestAnimationFrame(step);
  };
  frame = shown.requestAnimationFrame(step);
  return () => shown.cancelAnimationFrame(frame);
}

/** A line as the path of a pen. */
export function pathOf(
  points: readonly VoicePoint[],
  x: (ms: number) => number,
  y: (midi: number) => number,
  every = EVERY,
  most = BREAK,
): string {
  let d = '';
  let last = -Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const { ms, midi } = points[i]!;
    const isNew = ms - last > most;
    last = ms;
    // (The first point after a silence is always drawn, and the smallest of strokes makes a dot of it.)
    if (!isNew && i % every !== 0) continue;
    const at = `${x(ms).toFixed(1)} ${y(midi).toFixed(1)}`;
    d += isNew ? `M${at}h.01` : `L${at}`;
  }
  return d;
}

const OUTCOME = { met: 'right', low: 'low', high: 'high', missing: 'missing' } as const;

export function PhrasePicture(props: {
  phrase: Phrase;
  rungs: readonly Rung[];
  home: number;
  /** The learner's line at the singer's times and heights: all of it once it was judged, or as it grows. */
  mine: () => readonly VoicePoint[];
  marks?: readonly Met[] | undefined;
  /** How far the sound will have come at a moment of the page's clock, in ms of the phrase. */
  at: (when: number) => number | null;
  isRunning: boolean;
  /** It is there to be looked at as a whole, and not to be sung after note by note. */
  isWhole?: boolean;
}) {
  const { phrase, rungs, home, marks, isRunning, isWhole = false } = props;
  const isFarsi = useFarsi();
  const spoken = useSpoken();
  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const voice = useRef<SVGPathElement>(null);
  const mark = useRef<SVGLineElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const { width, unit } = useBoxSize(box);

  const { line, notes, flips, seconds } = phrase;
  const tops = flips.map(({ ms, up }) => {
    const under = notes.find(({ from, to }) => ms >= from && ms <= to) ?? notes[0];
    return (under?.midi ?? home) + up;
  });
  const sorted = line.map(({ midi }) => midi).sort((a, b) => a - b);
  const share = (part: number) => sorted[Math.floor(part * (sorted.length - 1))] ?? home;
  const low = Math.min(share(0.02), ...notes.map(({ midi }) => midi)) - 1.2;
  const high = Math.max(share(0.98), ...notes.map(({ midi }) => midi), ...tops) + 1.2;
  const row = Math.max(0.55 * unit, Math.min(1.3 * unit, (17 * unit) / (high - low)));
  const top = 1.1 * unit;
  const height = top + (high - low) * row + 0.5 * unit;
  /** (What goes out of the picture is drawn at its edge.) */
  const y = (midi: number) => top + (high - Math.min(high, Math.max(low, midi))) * row;
  const isHomeIn = home > low && home < high;
  const names = isHomeIn ? 3.6 * unit : 0;
  const room = Math.max(0, width - names);
  const least = isWhole ? SMALL_SECOND : SECOND;
  const perMs = Math.max(room / (seconds * 1000), (least * unit) / 1000);
  const full = seconds * 1000 * perMs;
  const x = (ms: number) => ms * perMs;
  const across = rungs.filter(({ midi }) => midi > low && midi < high);
  const lines = across.some(({ midi }) => Math.abs(midi - home) < 0.05)
    ? across
    : isHomeIn
      ? [...across, { midi: home }]
      : across;

  useLayoutEffect(() => {
    if (width === 0) return;
    const draw = (seen: number) => {
      const { mine, at } = latest.current;
      const points = mine();
      voice.current?.setAttribute('d', pathOf(points, x, y, 1, STRETCHED));
      const now = at(seen);
      const place = now === null ? null : x(Math.min(seconds * 1000, Math.max(0, now)));
      mark.current?.setAttribute('visibility', place === null ? 'hidden' : 'visible');
      if (place !== null) {
        mark.current?.setAttribute('x1', place.toFixed(1));
        mark.current?.setAttribute('x2', place.toFixed(1));
      }
      // Where nothing sounds, the learner's own line is what is watched.
      if (isRunning) show(place ?? x(points.at(-1)?.ms ?? 0));
    };
    const show = (place: number) => {
      if (scroller.current && full > room) scroller.current.scrollLeft = place - room * NOW_AT;
    };
    draw(performance.now());
    // Of a try the first note that was not met is what matters.
    const wrong = marks?.findIndex(({ outcome }) => outcome !== 'met') ?? -1;
    if (marks) show(wrong < 0 ? 0 : x(notes[wrong]!.from));
    if (isRunning) return withEveryBeat(draw);
  }, [isRunning, width, unit, phrase, marks]);

  return (
    <div
      class="voice-graph solo-graph"
      ref={box}
      role="img"
      aria-label={spoken(
        aboutPicture(notes.length, isFarsi && leapsIn(flips) > 0, seconds, !!marks),
      )}
      data-testid="solo-graph"
      data-notes={notes.length}
      data-flips={flips.length}
    >
      {width > 0 && (
        <>
          {isHomeIn && (
            <svg class="solo-names" width={names} height={height}>
              <text x={names - 0.35 * unit} y={y(home) + 0.28 * unit}>
                {shortOf(0, isFarsi)}
              </text>
            </svg>
          )}
          <div class="voice-scroll" ref={scroller}>
            <svg width={full} height={height}>
              {lines.map(({ midi }) => (
                <line
                  class={Math.abs(midi - home) < 0.05 ? 'sg-home' : 'sg-rung'}
                  x1={0}
                  x2={full}
                  y1={y(midi)}
                  y2={y(midi)}
                />
              ))}
              {notes.map(({ from, to, midi }, i) => {
                const done = marks?.[i];
                const wide = Math.max(3, x(to) - x(from));
                return (
                  <g
                    class={`sg-note ${done ? OUTCOME[done.outcome] : ''}`}
                    data-outcome={done?.outcome ?? ''}
                  >
                    <rect
                      x={x(from)}
                      width={wide}
                      y={y(midi) - 0.32 * unit}
                      height={0.64 * unit}
                      rx={0.32 * unit}
                    />
                    {done && (
                      <text
                        class="vg-sign"
                        x={x(from) + wide / 2}
                        y={y(midi) + (done.outcome === 'high' ? 1.35 : -0.55) * unit}
                      >
                        {SIGN[OUTCOME[done.outcome]]}
                      </text>
                    )}
                  </g>
                );
              })}
              <path class="sg-line" d={pathOf(line, x, y)} />
              <path class="vg-voice" ref={voice} />
              <line class="vg-now" ref={mark} visibility="hidden" y1={0} y2={height} />
            </svg>
          </div>
        </>
      )}
    </div>
  );
}

/** One phrase as a small line in a list of them, on the same scale as all the others. */
export function SmallLine(props: {
  points: readonly VoicePoint[];
  seconds: number;
  /** The longest of the phrases, in seconds, and the lowest and the highest place of the whole solo. */
  longest: number;
  low: number;
  high: number;
  /** The home note, where its line is to be drawn. */
  home?: number;
}) {
  const { points, seconds, longest, low, high, home } = props;
  const [wide, tall] = [300, 40];
  const y = (midi: number) =>
    3 + ((high - Math.min(high, Math.max(low, midi))) / (high - low)) * (tall - 6);
  const d = pathOf(points, (ms) => (ms / 1000 / longest) * wide, y, 3);
  return (
    <svg
      class="solo-small"
      viewBox={`0 0 ${wide} ${tall}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {home !== undefined && (
        <line
          class="sg-home"
          x2={wide}
          y1={y(home)}
          y2={y(home)}
          style={{ vectorEffect: 'non-scaling-stroke' }}
        />
      )}
      <path
        d={d}
        style={{ vectorEffect: 'non-scaling-stroke' }}
        data-seconds={seconds.toFixed(1)}
      />
    </svg>
  );
}
