// The chords of a song as a line of hills, very small: how a part or a whole
// song looks from far away.

import { barsOf, type Chart } from '../../engine/charts/chart';
import { placed, type Placed } from './Landscape';

/** The highest hills reach up to here. The ground lies at the bottom, one and a bit high. */
export const SKY = 8;
const GROUND = 1.2;

/** The hills of some bars as one path, from the first of them on, an eighth note to a unit. */
export function hillsOf(bars: readonly Placed[]): string {
  const from = bars[0]?.bar.from ?? 0;
  let path = '';
  for (const { stays } of bars)
    for (const { span, does } of stays)
      if (does) {
        const high = GROUND + Math.min(6, does.far);
        path += `M${span.from - from} ${SKY}v${-high}h${span.long}v${high}z`;
      }
  return path;
}

export interface PartHills {
  letter: string;
  from: number;
  long: number;
  hills: string;
}

/** A whole song, part by part. */
export function songHills(chart: Chart): PartHills[] {
  const bars = placed(barsOf(chart));
  return chart.parts.map(({ letter }, p) => {
    const its = bars.filter(({ bar }) => bar.part === p);
    return {
      letter,
      from: its[0]!.bar.from,
      long: its.reduce((sum, { bar }) => sum + bar.long, 0),
      hills: hillsOf(its),
    };
  });
}
