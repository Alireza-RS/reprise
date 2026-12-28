// Liked songs beside the others in one thing that can be measured: every song
// is a mark, the liked ones in one row and the others in the row beneath.

import { useRef, useState } from 'preact/hooks';
import { useBoxSize } from '../../app/hooks';
import type { Comparison, Mark } from '../../engine/taste/judge';
import { Fold } from '../../ui/Fold';

const ROWS = [
  { side: 'liked', name: 'liked' },
  { side: 'not', name: 'not liked' },
] as const;

const n = (x: number) => x.toFixed(1);

/** Round numbers between two others, about as many as asked for. */
export function ticks(from: number, to: number, about = 4): number[] {
  const rough = (to - from) / about;
  if (!(rough > 0)) return [from];
  const ten = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((x) => x * ten).find((x) => x >= rough * 0.999)!;
  const out: number[] = [];
  for (let i = Math.ceil(from / step - 1e-9); i * step <= to + step * 1e-9; i += 1)
    out.push(Number((i * step).toPrecision(12)));
  return out;
}

/** How many steps up or down each mark moves so that it does not lie on another. */
export function spread(xs: readonly number[], apart: number): number[] {
  const steps = [0, -1, 1, -2, 2];
  const lastAt = steps.map(() => -Infinity);
  const out = xs.map(() => 0);
  for (const i of xs.map((_, i) => i).sort((a, b) => xs[a]! - xs[b]!)) {
    const free = steps.findIndex((_, s) => xs[i]! - lastAt[s]! >= apart);
    // Where there is no room at all, the row whose last mark is furthest away.
    const s = free >= 0 ? free : lastAt.indexOf(Math.min(...lastAt));
    lastAt[s] = xs[i]!;
    out[i] = steps[s]!;
  }
  return out;
}

interface Place {
  mark: Mark;
  side: 'liked' | 'not';
  x: number;
  y: number;
}

export function Strip({ comparison }: { comparison: Comparison }) {
  const { feature, liked, not, middle } = comparison;
  const { per = 1 } = feature;
  const box = useRef<HTMLDivElement>(null);
  const { width, unit } = useBoxSize(box);
  const [picked, setPicked] = useState<Mark | null>(null);

  const all = [...liked, ...not].map(({ value }) => value);
  const [least, most] = [Math.min(...all), Math.max(...all)];
  const on = (x: number) => (feature.isTimes ? Math.log2(x) : x);
  const span = on(most) - on(least) || 1;
  /** Room for the names of the rows, and at the right for half a number. */
  const [left, right] = [4.9 * unit, 1.3 * unit];
  const xOf = (x: number) =>
    left + ((on(x) - on(least)) / span) * Math.max(unit, width - left - right);

  const radius = 0.25 * unit;
  const step = 2 * radius + 0.05 * unit;
  let y = 0.2 * unit;
  const rows = ROWS.map(({ side, name }) => {
    const marks = comparison[side];
    const steps = spread(
      marks.map(({ value }) => xOf(value)),
      2 * radius,
    );
    // As high as this side needs, and never less than two marks.
    const half = Math.max(2, 2 * Math.max(...steps.map(Math.abs)) + 1) * 0.5 * step + 0.1 * unit;
    const at = y + half;
    y = at + half + 0.35 * unit;
    const places = marks.map((mark, i): Place => ({
      mark,
      side,
      x: xOf(mark.value),
      y: at + steps[i]! * step,
    }));
    return { side, name, at, half, places };
  });
  const foot = y;
  const places = rows.flatMap((row) => row.places);

  const pick = (event: PointerEvent) => {
    const at = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const far = (p: Place) =>
      Math.hypot(p.x - event.clientX + at.left, p.y - event.clientY + at.top);
    const near = places.filter((p) => far(p) < 1.2 * unit).sort((a, b) => far(a) - far(b))[0];
    setPicked(near?.mark ?? null);
  };

  return (
    <figure class="marks" data-testid={`strip-${feature.id.replace(/\s+/g, '-')}`}>
      <div ref={box}>
        {width > 0 && (
          <svg
            width={width}
            height={foot + 1.2 * unit}
            role="img"
            aria-label={`${feature.name}. The songs you like lie around ${feature.say(middle.liked)}, the others around ${feature.say(middle.not)}.`}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => setPicked(null)}
          >
            {ticks(least * per, most * per, Math.min(6, width / (6 * unit))).map((x) => (
              <>
                <path class="grid" d={`M${n(xOf(x / per))} 0V${n(foot)}`} />
                <text class="scale" x={n(xOf(x / per))} y={n(foot + 0.9 * unit)}>
                  {feature.isYear ? x : x.toLocaleString('en-GB')}
                </text>
              </>
            ))}
            {feature.unit && (
              <text class="row-name" x={n(left - 0.7 * unit)} y={n(foot + 0.9 * unit)}>
                {feature.unit}
              </text>
            )}
            {rows.map(({ name, at }) => (
              <text class="row-name" x={n(left - 0.7 * unit)} y={n(at)} dy="0.35em">
                {name}
              </text>
            ))}
            {places.map(({ mark, side, x, y }) => (
              <g
                class={`song ${side}${picked === mark ? ' picked' : ''}`}
                transform={`translate(${n(x)} ${n(y)}) scale(${n(radius / 4)})`}
              >
                {side === 'liked' ? (
                  <circle r="4" />
                ) : (
                  <path d="M-3.4 -3.4L3.4 3.4M3.4 -3.4L-3.4 3.4" />
                )}
              </g>
            ))}
            {rows.map(({ side, at, half }) =>
              ['rim', 'middle'].map((line) => (
                <path class={line} d={`M${n(xOf(middle[side]))} ${n(at - half)}V${n(at + half)}`} />
              )),
            )}
          </svg>
        )}
      </div>
      <figcaption class="small muted">
        {picked
          ? `${picked.song.title}, ${picked.song.isLiked ? 'liked' : 'not liked'}: ${feature.say(picked.value)}.`
          : `The upright lines are the middles: ${feature.say(middle.liked)} for the songs you like, ${feature.say(middle.not)} for the others.`}
      </figcaption>
    </figure>
  );
}

/** For what a song has or has not: how large a share of each side has it. */
export function Shares({ comparison }: { comparison: Comparison }) {
  const { feature, middle } = comparison;
  return (
    <div class="shares" data-testid={`strip-${feature.id.replace(/\s+/g, '-')}`}>
      {ROWS.map(({ side, name }) => (
        <div class="share">
          <span class="small">{name}</span>
          <span class="bar" aria-hidden="true">
            <i class={side} style={{ width: `${middle[side] * 100}%` }} />
          </span>
          <span class="small">
            {comparison[side].filter(({ value }) => value === 1).length} of{' '}
            {comparison[side].length} {feature.more}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The songs behind a picture, each with its number. Written only once somebody opens it. */
export function EverySong({ comparison }: { comparison: Comparison }) {
  const { feature, liked, not } = comparison;
  const marks = [...liked, ...not].sort((a, b) => a.value - b.value);
  return (
    <Fold name={`every-song/${feature.id}`} class="every-song">
      {(isOpen) => (
        <>
          <summary>Every song</summary>
          {isOpen && (
            <ul>
              {marks.map(({ song, value }) => (
                <li>
                  <Sign isLiked={song.isLiked} />
                  <span>{song.title}</span>
                  <span class="muted">{feature.say(value)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Fold>
  );
}

/** A dot for a liked song, a cross for another. */
export function Sign({ isLiked, title }: { isLiked: boolean; title?: string }) {
  const says = isLiked ? 'liked' : 'not liked';
  return (
    <i
      class={`sign ${isLiked ? 'liked' : 'not'}`}
      role="img"
      aria-label={says}
      title={title ? `${title}, ${says}` : says}
    >
      {isLiked ? '●' : '✕'}
    </i>
  );
}
