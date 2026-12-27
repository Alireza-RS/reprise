// Who plays in a piece: a row for each, with a switch and a strip in which its
// notes light up as they sound. One that is switched off is silent at once. It
// keeps its row, dimmed, and lights up no more, so that it is seen what is left
// out. The strips show some bars at a time and are turned like pages.

import { useComputed } from '@preact/signals';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useInStep } from '../app/hooks';
import { isOn, lightOf, now, position, setSilent, silent, toggle, useLights } from '../app/player';
import {
  barAt,
  blocksOf,
  HIGH,
  hillsOf,
  reachOfSpots,
  stretchAt,
  WIDE,
  type Piece,
  type PiecePart,
  type Stretch,
} from '../engine/player/piece';

/** The least room that a bar gets while the piece plays, in pixels, and the least time that a page stands, in seconds. */
const BAR_ROOM = 110;
const PAGE_TIME = 4;
/** A piece of no more bars is shown whole until it plays, so that it is seen who comes in late. */
const SHORT = 16;
/** With so many parts it is worth a button to switch all of them. */
const MANY = 5;
/** With more than so many their rows are lower. */
const CROWDED = 6;

/** How many bars are shown at a time, where there is so much room. */
function barsAtOnce({ bars, seconds }: Pick<Piece, 'bars' | 'seconds'>, room: number): number {
  let count = [8, 4, 2].find((many) => room / many >= BAR_ROOM) ?? 1;
  const each = seconds / Math.max(1, bars.length);
  while (count * each < PAGE_TIME && count < bars.length) count *= 2;
  return count;
}

const BOX = `0 0 ${WIDE} ${HIGH}`;

/** The lines of the bars, and fainter those of their beats. */
function Lines({ stretch: { bars, from, to } }: { stretch: Stretch }) {
  const [wide, thin] = useMemo(() => {
    const each = WIDE / (to - from);
    const line = (at: number) => `M${((at - from) * each).toFixed(1)} 0V${HIGH}`;
    return [
      bars.map(({ at }) => line(at)).join(''),
      bars
        .flatMap(({ at, beats }, i) => {
          const long = (bars[i + 1]?.at ?? to) - at;
          const inner = Math.max(0, Math.round(beats) - 1);
          return Array.from({ length: inner }, (_, k) => line(at + ((k + 1) * long) / beats));
        })
        .join(''),
    ];
  }, [bars, from, to]);
  return (
    <>
      <path class="part-beats" d={thin} />
      <path class="part-bars" d={wide} />
    </>
  );
}

/** What sounds of a part just now, over its picture. Only this is drawn anew at every note. */
function Lit({ part, stretch, reach }: { part: PiecePart; stretch: Stretch; reach: Reach }) {
  const spots = lightOf(part.id).value;
  if (spots.length === 0) return null;
  const { shape } = part;
  const lit = shape
    ? spots.map(({ at, dur }) => hillsOf(shape, stretch, { from: at, to: at + dur })).join('')
    : blocksOf(spots, stretch, reach);
  return <path class="part-lit" d={lit} data-testid="lit" />;
}
type Reach = ReturnType<typeof reachOfSpots>;

function Strip({ part, stretch, isLive }: { part: PiecePart; stretch: Stretch; isLive: boolean }) {
  const reach = useMemo(() => reachOfSpots(part.spots), [part]);
  const picture = useMemo(
    () => (part.shape ? hillsOf(part.shape, stretch) : blocksOf(part.spots, stretch, reach)),
    [part, stretch.from, stretch.to],
  );
  return (
    <svg class="part-strip" viewBox={BOX} preserveAspectRatio="none" aria-hidden="true">
      <Lines stretch={stretch} />
      <path class="part-notes" d={picture} />
      {isLive && <Lit part={part} stretch={stretch} reach={reach} />}
    </svg>
  );
}

/** The line that runs over all strips. */
function Now({ stretch }: { stretch: Stretch }) {
  const line = useRef<HTMLElement>(null);
  const { from, to } = stretch;
  useInStep(() => {
    const share = (position.value - from) / (to - from);
    if (line.current) line.current.style.transform = `translateX(${(share * 100).toFixed(2)}%)`;
  }, [from, to]);
  return (
    <div class="rows-now" aria-hidden="true">
      <i ref={line} />
    </div>
  );
}

export function PartRows({ piece }: { piece: Piece }) {
  const isLive = isOn(piece.name);
  useLights();
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const strip = box.current?.querySelector('.part-strip');
    if (!strip) return;
    const measure = () => setRoom(strip.getBoundingClientRect().width);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [piece]);
  const long = piece.bars.length;
  const count = !isLive && long > 0 && long <= SHORT ? long : barsAtOnce(piece, room);
  // (Only when a page is turned is anything drawn anew.)
  const page = useComputed(() =>
    now.value?.piece.name === piece.name
      ? Math.floor(barAt(piece.bars, position.value) / count)
      : 0,
  ).value;
  const stretch = useMemo(
    () => stretchAt(piece, piece.bars[page * count]?.at ?? 0, count),
    [piece, page, count],
  );
  const quiet: ReadonlySet<string> = isLive ? silent.value : new Set(piece.silent?.() ?? []);
  const heard = piece.parts.filter(({ isUnheard }) => !isUnheard);
  const all = (ids: readonly string[]) => (isLive ? setSilent(ids) : piece.onSwitch?.(ids));
  const turn = (id: string) => {
    if (isLive) return toggle(id);
    piece.onSwitch?.(quiet.has(id) ? [...quiet].filter((one) => one !== id) : [...quiet, id]);
  };
  return (
    <div
      class={`part-rows${piece.parts.length > CROWDED ? ' many' : ''}`}
      ref={box}
      data-testid="part-rows"
      data-live={isLive ? 'yes' : 'no'}
    >
      {heard.length >= MANY && (
        <div class="row rows-all">
          <button
            type="button"
            class="quiet"
            disabled={quiet.size === 0}
            onClick={() => all([])}
            data-testid="parts-all"
          >
            All on
          </button>
          <button
            type="button"
            class="quiet"
            disabled={heard.every(({ id }) => quiet.has(id))}
            onClick={() => all(heard.map(({ id }) => id))}
            data-testid="parts-none"
          >
            All off
          </button>
        </div>
      )}
      <div class="rows-box">
        <div class="rows-in">
          {piece.parts.map((part) => {
            const isQuiet = quiet.has(part.id);
            return (
              <div class={`part-row${isQuiet ? ' is-off' : ''}`} key={part.id}>
                {part.isUnheard ? (
                  <span class="part-called small muted">{part.name}</span>
                ) : (
                  <button
                    type="button"
                    class={`quiet part-switch${isQuiet ? '' : ' on'}`}
                    aria-pressed={!isQuiet}
                    onClick={() => turn(part.id)}
                    title={part.name}
                    data-testid={`part-${part.id}`}
                  >
                    <i aria-hidden="true" />
                    <span>{part.name}</span>
                  </button>
                )}
                <Strip part={part} stretch={stretch} isLive={isLive} />
              </div>
            );
          })}
          {isLive && <Now stretch={stretch} />}
        </div>
      </div>
    </div>
  );
}
