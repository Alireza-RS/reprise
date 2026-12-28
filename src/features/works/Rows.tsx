// The lines of a stretch as rows of blocks, one under the other: what was
// asked about, shown once it has been answered. The notes of the line that
// was switched are hollow where they were not heard, and a mark runs along
// while something plays.

import { useEffect, useMemo, useRef } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import {
  blocksOf,
  HIGH,
  reachOfSpots,
  WIDE,
  type PieceBar,
  type PiecePart,
} from '../../engine/player/piece';
import type { Span } from '../../engine/works/excerpt';

const BOX = `0 0 ${WIDE} ${HIGH}`;

/** A hair of time: what begins this close to an edge begins on it. */
const HAIR = 1e-4;

function Row(props: {
  part: PiecePart;
  span: Span;
  bars: readonly PieceBar[];
  /** Where it was not heard, in seconds of the stretch. */
  unheard: Span | null;
}) {
  const { part, span, bars, unheard } = props;
  const { from, to } = span;
  const [heard, gone, lines] = useMemo(() => {
    const each = WIDE / (to - from);
    const reach = reachOfSpots(part.spots);
    const isGone = ({ at }: { at: number }) =>
      unheard !== null && at >= unheard.from - HAIR && at < unheard.to - HAIR;
    return [
      blocksOf(
        part.spots.filter((spot) => !isGone(spot)),
        span,
        reach,
      ),
      blocksOf(part.spots.filter(isGone), span, reach),
      bars
        .filter(({ at }) => at > from + 0.01 && at < to - 0.01)
        .map(({ at }) => `M${((at - from) * each).toFixed(1)} 0V${HIGH}`)
        .join(''),
    ];
  }, [part, from, to, bars, unheard?.from, unheard?.to]);
  return (
    <div class="part-row">
      <span class="part-called">{part.name}</span>
      <svg class="part-strip" viewBox={BOX} preserveAspectRatio="none" aria-hidden="true">
        <path class="part-bars" d={lines} />
        <path class="part-notes" d={heard} />
        {gone && <path class="part-notes rows-gone" d={gone} />}
      </svg>
    </div>
  );
}

export function Rows(props: {
  parts: readonly PiecePart[];
  bars: readonly PieceBar[];
  span: Span;
  /** The line that was switched, and where it was not heard. */
  unheard?: { line: string; span: Span } | null;
  /** How far what plays has come, in seconds of the stretch, or null. It is asked with every picture the screen draws. */
  at?: () => number | null;
  label: string;
}) {
  const { parts, bars, span, unheard, at, label } = props;
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!at) return;
    const view = viewWindow();
    let frame = 0;
    const step = () => {
      const now = at();
      const line = mark.current;
      if (line) {
        const share = now === null ? -1 : (now - span.from) / (span.to - span.from);
        line.style.visibility = share >= 0 && share <= 1 ? 'visible' : 'hidden';
        line.style.transform = `translateX(${(share * 100).toFixed(2)}%)`;
      }
      frame = view.requestAnimationFrame(step);
    };
    frame = view.requestAnimationFrame(step);
    return () => view.cancelAnimationFrame(frame);
  }, [at, span.from, span.to]);
  return (
    <div class="part-rows lines-rows" role="img" aria-label={label} data-testid="lines-rows">
      <div class="rows-in">
        {parts.map((part) => (
          <Row
            key={part.id}
            part={part}
            span={span}
            bars={bars}
            unheard={unheard && unheard.line === part.id ? unheard.span : null}
          />
        ))}
        <div class="rows-now" aria-hidden="true">
          <i ref={mark} style={{ visibility: 'hidden' }} />
        </div>
      </div>
    </div>
  );
}
