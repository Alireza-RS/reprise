// How sure the app has been of one skill, try by try. A right answer lifts the
// line and a wrong one lowers it, and that is all there is to it.

import { useState } from 'preact/hooks';
import { dayPhrase } from '../../app/format';
import { BKT_PRIOR, KNOWN_THRESHOLD } from '../../engine/skills/bkt';
import type { SkillState } from '../../engine/skills/learner';
import { percent } from './words';

const WIDTH = 340;
const HEIGHT = 118;
/** Room at the left for the numbers, at the right for the last mark, above and below. */
const [LEFT, RIGHT, TOP, FOOT] = [34, 12, 10, 10];

const n = (v: number) => v.toFixed(1);
const yOf = (belief: number) => TOP + (1 - belief) * (HEIGHT - TOP - FOOT);

export function BeliefChart(props: { state: SkillState }) {
  const { trail, attempts } = props.state;
  const [picked, setPicked] = useState<number | null>(null);
  // Before the first try there was a belief as well. It is drawn as long as that try is still remembered.
  const isWhole = attempts === trail.length;
  const beliefs = [...(isWhole ? [BKT_PRIOR] : []), ...trail.map((try_) => try_.belief)];
  const step = (WIDTH - LEFT - RIGHT) / Math.max(1, beliefs.length - 1);
  const xOf = (i: number) => LEFT + i * step;
  const first = isWhole ? 1 : 0;
  const shown = picked ?? trail.length - 1;
  const { right, belief, t } = trail[shown]!;
  const number = attempts - trail.length + shown + 1;

  const pick = (event: PointerEvent) => {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * WIDTH;
    const at = Math.round((x - LEFT) / step) - first;
    setPicked(Math.min(trail.length - 1, Math.max(0, at)));
  };

  return (
    <figure class="belief" data-testid="belief-chart" data-tries={attempts}>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`How sure the app was after each try. Now: ${percent(trail.at(-1)!.belief)}.`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setPicked(null)}
      >
        {[0, 1].map((share) => (
          <>
            <path class="grid" d={`M${LEFT} ${n(yOf(share))}H${WIDTH - RIGHT}`} />
            <text class="scale" x={LEFT - 6} y={n(yOf(share))} dy="0.35em">
              {percent(share)}
            </text>
          </>
        ))}
        <path class="known-line" d={`M${LEFT} ${n(yOf(KNOWN_THRESHOLD))}H${WIDTH - RIGHT}`} />
        <text class="scale" x={LEFT - 6} y={n(yOf(KNOWN_THRESHOLD))} dy="0.35em">
          {percent(KNOWN_THRESHOLD)}
        </text>
        <path class="line" d={`M${beliefs.map((b, i) => `${n(xOf(i))} ${n(yOf(b))}`).join('L')}`} />
        {trail.map((try_, i) => {
          const at = `translate(${n(xOf(i + first))} ${n(yOf(try_.belief))})`;
          return (
            <g
              class={`try${try_.right ? ' right' : ' wrong'}${i === shown ? ' shown' : ''}`}
              transform={at}
            >
              <circle class="ring" r="6" />
              {try_.right ? <circle r="4" /> : <path d="M-3.6 -3.6L3.6 3.6M3.6 -3.6L-3.6 3.6" />}
            </g>
          );
        })}
      </svg>
      <figcaption class="small" data-testid="belief-says">
        Try {number} of {attempts}, on {dayPhrase(t)}: {right ? '✓ right' : '✗ wrong'}, and after it
        the app was {percent(belief)} sure. From {percent(KNOWN_THRESHOLD)} on it counts as known.
      </figcaption>
    </figure>
  );
}
