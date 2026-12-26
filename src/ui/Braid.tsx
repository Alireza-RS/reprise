// Two hands as one rhythm. Above lies what the right hand has, below it what
// the left one has, and at the bottom the one rhythm that comes of it: a small
// tile for each moment at which something begins, like a domino, with a dot
// above for the right hand and a dot below for the left. That row is what
// somebody plays who plays with both.

import type { Mark } from '../engine/hands/judge';
import type { HandNote, Moment, Side } from '../engine/hands/meet';
import { rem } from './rem';

/** Room for one beat, in the units of the drawing, and for the shortest step in it. */
const BEAT = { many: 40, few: 60 };
const STEP = 24;
/** Units to one rem of the page. */
const PER_REM = 16;
const LANE = 20;
const TOP: Record<Side, number> = { right: 3, left: 27 };
const TILES = 55;
const TILE = { width: 15, height: 25 };
const HEIGHT = TILES + TILE.height + 4;

const TURN = { both: 'both', right: 'right', left: 'left' } as const;

/** What a hand has at a moment, as short as it has to be to fit. */
function called(notes: readonly HandNote[], room: number): string {
  const names = notes.map(({ name }) => name ?? '').filter(Boolean);
  const [first] = names;
  return (
    [names.join(' '), first ?? ''].find((text) => text !== '' && text.length * 6.4 + 7 <= room) ??
    ''
  );
}

interface Block {
  key: string;
  side: Side;
  x: number;
  width: number;
  text: string;
  outcome: Mark['outcome'] | 'open';
  isNow: boolean;
}

export function Braid(props: {
  moments: readonly Moment[];
  beatsPerBar: number;
  /** How long all of it is, in beats. */
  beats: number;
  /** The moment that is due, by its number. */
  current?: number;
  /** What came of each written note, once it has been played. */
  marks?: readonly Mark[];
  /** Without names it is a rhythm for two fingers, and it is drawn larger. */
  isRhythm?: boolean;
  label: string;
}) {
  const { moments, beatsPerBar, current, marks } = props;
  const steps = moments.slice(1).map(({ beat }, i) => beat - moments[i]!.beat);
  const usual = props.isRhythm ? BEAT.few : BEAT.many;
  const beat = Math.min(4 * usual, Math.max(usual, STEP / Math.min(1, ...steps)));
  const outcomeOf = (moment: number, side: Side): Block['outcome'] => {
    const mine = marks?.filter((mark) => mark.moment === moment && mark.note.side === side);
    if (!mine?.length) return 'open';
    return (
      (['wrong', 'missed'] as const).find((bad) => mine.some((m) => m.outcome === bad)) ?? 'right'
    );
  };
  const bars = Array.from({ length: Math.max(1, Math.ceil(props.beats / beatsPerBar - 1e-6)) });
  return (
    <div
      class="braid"
      role="img"
      aria-label={`${props.label}: ${moments.map(({ turn }) => TURN[turn]).join(', ')}`}
      data-testid="braid"
      data-turns={moments.map(({ turn }) => turn[0]).join('')}
      data-now={current ?? ''}
    >
      {bars.map((_, bar) => {
        const [from, to] = [bar * beatsPerBar, (bar + 1) * beatsPerBar];
        const blocks = moments.flatMap((moment, i) =>
          (['right', 'left'] as const).flatMap((side): Block[] => {
            const notes = moment.notes.filter((note) => note.side === side);
            const long = Math.max(0, ...notes.map(({ beats }) => beats));
            const [start, end] = [Math.max(from, moment.beat), Math.min(to, moment.beat + long)];
            if (end - start < 1e-6) return [];
            const width = (end - start) * beat - 2;
            return [
              {
                key: `${i}${side}`,
                side,
                x: (start - from) * beat + 1,
                width,
                text: moment.beat >= from && !props.isRhythm ? called(notes, width) : '',
                outcome: outcomeOf(i, side),
                isNow: i === current,
              },
            ];
          }),
        );
        return (
          <svg
            viewBox={`0 0 ${beatsPerBar * beat} ${HEIGHT}`}
            style={{ width: rem((beatsPerBar * beat) / PER_REM) }}
            aria-hidden="true"
          >
            <path class="braid-bar" d={`M0.5 0V${HEIGHT}`} />
            {Array.from({ length: beatsPerBar - 1 }, (_beat, i) => (
              <path class="braid-beat" d={`M${(i + 1) * beat} 0V${TILES - 5}`} />
            ))}
            {blocks.map(({ key, side, x, width, text, outcome, isNow }) => (
              <g
                class={`braid-block is-${side}${isNow ? ' is-now' : ''}`}
                data-side={side}
                data-outcome={outcome}
                key={key}
              >
                <rect x={x} y={TOP[side]} width={width} height={LANE} rx={3} />
                {outcome === 'wrong' ? (
                  <path class="braid-cross" d={`M${x + 4} ${TOP[side] + 5}l10 10m0 -10l-10 10`} />
                ) : (
                  outcome !== 'missed' &&
                  text && (
                    <text x={x + 5} y={TOP[side] + LANE / 2 + 0.5}>
                      {text}
                    </text>
                  )
                )}
              </g>
            ))}
            {moments.map(
              (moment, i) =>
                moment.beat >= from - 1e-6 &&
                moment.beat < to - 1e-6 && (
                  <g
                    class={`braid-tile is-${moment.turn}${i === current ? ' is-now' : ''}`}
                    transform={`translate(${(moment.beat - from) * beat + 1} ${TILES})`}
                    data-tile={i}
                  >
                    <rect width={TILE.width} height={TILE.height} rx={3.5} />
                    {(['right', 'left'] as const).map((side) => (
                      <circle
                        class={moment.turn === side || moment.turn === 'both' ? 'is-on' : ''}
                        cx={TILE.width / 2}
                        cy={side === 'right' ? 7 : TILE.height - 7}
                        r={moment.turn === side || moment.turn === 'both' ? 4 : 1.4}
                      />
                    ))}
                  </g>
                ),
            )}
          </svg>
        );
      })}
    </div>
  );
}

/** What the picture means, for whoever sees it for the first time. */
export function BraidKey() {
  return (
    <p class="small muted" data-testid="braid-key">
      Above is the right hand, below it the left. The tiles at the bottom are the one rhythm of both
      together: a dot above means right, a dot below left, two dots both at once.
    </p>
  );
}
