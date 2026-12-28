// How the notes of a voice show themselves. As long as it sounds, sand falls,
// always at the height where the voice is: so a heap grows wherever it stays or
// comes back to, and hardly a grain is left where it only passes. The lines
// across are the keys of a piano whose key is the home note.

import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';
import { signed } from '../../app/farsi';
import { within, type Span } from '../../engine/solo/phrases';
import { Figure, FIGURE_WIDTH } from '../../ui/demos/kit';
import { spoken } from '../../ui/farsi';
import type { Daramad } from './daramad';
import { Fetched, Listen, Missing } from './Passage';
import { pathOf, withEveryBeat } from './Picture';
import { useScrub } from './scrub';
import { useSounding } from './sounding';
import { useTake } from './takes';

/** A heap is so many cents wide. */
const HEAP = 20;
/** From one key to the next, and the room above the highest and below the lowest, in the units of a figure. */
const KEY = 24;
const EDGE = 14;
/** The line begins right of the names of the keys, and the heaps right of the line. */
const LEFT = 40;
const RIGHT = 252;
/** The heaps grow in steps of so many ms, and the largest becomes so long. */
const STEP = 40;
const LONGEST = FIGURE_WIDTH - RIGHT - 4;
/** Two points of the line further apart than this have a silence between them, in ms. */
const APART = 60;

/** How long the voice was at each height, in ms, after each step of the time. */
function heapsOf(points: readonly { ms: number; midi: number }[], home: number, long: number) {
  const steps = Math.ceil(long / STEP) + 1;
  const heaps = new Map<number, Float32Array>();
  points.forEach(({ ms, midi }, i) => {
    const since = ms - (points[i - 1]?.ms ?? ms);
    if (since <= 0 || since > APART) return;
    const heap = Math.round((100 * (midi - home)) / HEAP);
    let own = heaps.get(heap);
    if (!own) heaps.set(heap, (own = new Float32Array(steps)));
    own[Math.min(steps - 1, Math.ceil(ms / STEP))]! += since;
  });
  for (const own of heaps.values()) for (let i = 1; i < steps; i += 1) own[i]! += own[i - 1]!;
  return [...heaps].map(([heap, grown]) => ({ cents: heap * HEAP, grown }));
}

/** A passage as it is sung, and the sand that falls meanwhile, between two keys counted from the home note. */
export function Sand({ of, span, reach }: { of: Daramad; span: Span; reach: Span }) {
  const { take } = useTake(of);
  const voice = useSounding();
  const [low, high] = reach;
  const y = (cents: number) => EDGE + (high - cents / 100) * KEY;
  const long = (span[1] - span[0]) * 1000;
  const x = (ms: number) => LEFT + (ms / long) * (RIGHT - LEFT - 10);
  const drawn = useMemo(() => {
    if (!take) return null;
    const { line, home } = take.known;
    const points = within(line, span)
      .map((point) => ({ ...point, ms: point.ms - span[0] * 1000 }))
      .filter(({ midi }) => midi - home > low - 0.4 && midi - home < high + 0.4);
    const heaps = heapsOf(points, home, long);
    return {
      path: pathOf(points, x, (midi) => y(100 * (midi - home))),
      heaps,
      most: Math.max(1, ...heaps.map(({ grown }) => grown.at(-1)!)),
    };
  }, [take]);
  const seen = useRef<SVGRectElement>(null);
  const bars = useRef<SVGGElement>(null);
  const { at, isThere } = voice;
  const hear = (from?: number, isHeld?: boolean) => voice.play('it', of, span, { from, isHeld });
  const scrub = useScrub((share, isHeld) => hear(span[0] + share * (span[1] - span[0]), isHeld));
  useLayoutEffect(() => {
    if (!drawn) return;
    const { heaps, most } = drawn;
    /** All that has been sung up to a moment, in ms. */
    const draw = (now: number) => {
      seen.current?.setAttribute('width', Math.max(0, x(now) - LEFT + 1).toFixed(1));
      heaps.forEach(({ grown }, i) => {
        const sand = grown[Math.min(grown.length - 1, Math.max(0, Math.floor(now / STEP)))]!;
        bars.current?.children[i]?.setAttribute('width', ((sand / most) * LONGEST).toFixed(1));
      });
    };
    if (!isThere) return draw(long);
    return withEveryBeat((when) => draw(((at(when) ?? span[0]) - span[0]) * 1000));
  }, [drawn, isThere]);
  const keys = Array.from({ length: high - low + 1 }, (_, i) => low + i);
  return (
    <>
      {drawn && (
        <div class="sand">
          <Figure
            height={2 * EDGE + (high - low) * KEY}
            label={spoken([
              'سمت چپ نمودار صداست، و سمت راست اینکه روی هر نت چقدر مونده.',
              'On the left the graph of the voice, on the right how long it stayed on each note.',
            ])}
          >
            <clipPath id="sung-so-far">
              <rect ref={seen} x={LEFT - 1} y="0" height="100%" width="0" />
            </clipPath>
            {keys.map((key) => (
              <>
                <line
                  class={`f-line${key === 0 ? ' strong' : ''}`}
                  x1={LEFT}
                  x2={FIGURE_WIDTH}
                  y1={y(100 * key)}
                  y2={y(100 * key)}
                />
                <text class="f-text" x={LEFT - 8} y={y(100 * key) + 5} text-anchor="end">
                  {signed(key)}
                </text>
              </>
            ))}
            <path class="f-curve" d={drawn.path} clip-path="url(#sung-so-far)" />
            <g ref={bars}>
              {drawn.heaps.map(({ cents }) => (
                <rect
                  key={cents}
                  class="f-bar"
                  x={RIGHT}
                  y={y(cents + HEAP / 2)}
                  height={(HEAP / 100) * KEY}
                  width="0"
                />
              ))}
            </g>
            <rect
              class="is-pressed is-drawn"
              x={LEFT}
              width={x(long) - LEFT}
              height="100%"
              fill="transparent"
              {...scrub}
            />
          </Figure>
        </div>
      )}
      <Listen of={voice} hear={() => hear()} />
      <Missing of={voice} />
      <Fetched all={[of]} />
    </>
  );
}
