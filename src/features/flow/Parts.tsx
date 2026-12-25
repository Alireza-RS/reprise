// A flow is heard and learned a few bars at a time, and a long one is also looked
// at like that. Which bars is chosen from a picture of all of them.

import { useMemo } from 'preact/hooks';
import { plural } from '../../app/format';
import { slotsIn, type Bars } from '../../engine/flow/flow';
import type { Cut } from '../../engine/flow/snap';

export interface Part {
  /** The first bar, from 0, and how many there are. */
  from: number;
  count: number;
}

/** Up to so many bars a flow is shown all at once. */
export const AT_ONCE = 32;

/** The bars of one part: two, or four where there would be too many parts. */
const sizeFor = (bars: number) => (bars > 8 ? 4 : 2);

/** The part of so many bars that one of them belongs to. */
export function partAt(bars: number, bar: number, size = sizeFor(bars)): Part {
  const from = Math.floor(Math.min(Math.max(bar, 0), bars - 1) / size) * size;
  return { from, count: Math.min(size, bars - from) };
}

/** The parts of so many bars. */
export const partsOf = (bars: number, size = sizeFor(bars)): Part[] =>
  Array.from({ length: Math.ceil(bars / size) }, (_, i) => partAt(bars, i * size, size));

export const partName = ({ from, count }: Part) =>
  count === 1 ? `Bar ${from + 1}` : `Bars ${from + 1} to ${from + count}`;

/** Something to be seen in the picture of a flow: how many slots after its beginning, and whether it stands out. */
export interface Mark {
  at: number;
  isTall?: boolean;
}

/** Where the syllables of a flow are, for its picture. */
export const marksOf = ({ syllables }: Pick<Bars, 'syllables'>): Mark[] =>
  syllables.map(({ slot, stress }) => ({ at: slot, ...(stress ? { isTall: true } : {}) }));

/** The measures of the picture. A slot is one wide, and under the syllables there is room for the beats. */
const TALL = 10;
const LOW = 6;
const WIDE = 0.68;
const FOOT = TALL + 2;

/** Some bars as a picture: a line where each syllable falls, taller where it is stressed. */
function BarsPicture(props: {
  marks: readonly Mark[];
  part: Part;
  cut: Cut;
  /** For how many bars there is room in it. */
  room: number;
  /** What sounds now, in slots from the beginning of the flow. */
  at: number | null;
}) {
  const { marks, part, cut, room, at } = props;
  const wide = slotsIn(cut);
  const from = part.from * wide;
  const [beats, bars, lines] = useMemo(() => {
    const every = (count: number, apart: number, line: string) =>
      Array.from({ length: count }, (_, k) => `M${k * apart} ${line}`).join('');
    return [
      every(part.count * 4, cut, `${TALL}V${FOOT}`),
      every(part.count, wide, `0V${FOOT}`),
      marks
        .map(({ at, isTall }) => {
          const x = Math.max(0, at - from + (1 - WIDE) / 2);
          return `M${x.toFixed(2)} ${TALL}V${isTall ? 0 : TALL - LOW}h${WIDE}V${TALL}z`;
        })
        .join(''),
    ];
  }, [marks, from, part.count, cut]);
  return (
    <svg
      class="flow-picture"
      viewBox={`-0.2 0 ${room * wide + 0.4} ${FOOT}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path class="its-beats" d={beats} />
      <path class="its-bars" d={bars} />
      <path class="its-syllables" d={lines} />
      {at !== null && at >= from && at < from + part.count * wide && (
        <path class="its-now" d={`M${(at - from + 0.5).toFixed(2)} 0V${FOOT}`} />
      )}
    </svg>
  );
}

/** So many bars as pictures, one for each part. What each of them is wrapped in is for the caller to say. */
export function useTiles(
  marks: readonly Mark[],
  { bars, cut }: Pick<Bars, 'bars' | 'cut'>,
  size = sizeFor(bars),
) {
  const wide = slotsIn(cut);
  const parts = useMemo(
    () =>
      partsOf(bars, size).map((part) => {
        const [from, to] = [part.from * wide, (part.from + part.count) * wide];
        // What was tapped a little before a bar line belongs to the bar behind it.
        const its = marks.filter(({ at }) => at >= from - 0.5 && at < to - 0.5);
        return { part, its };
      }),
    [marks, bars, size, wide],
  );
  return parts.map(({ part, its }) => ({
    part,
    count: its.length,
    picture: (at: number | null) => (
      <>
        <b aria-hidden="true">{part.from + 1}</b>
        <BarsPicture marks={its} part={part} cut={cut} room={size} at={at} />
      </>
    ),
  }));
}

/** A flow as a picture, cut into its parts. Each of them is a button. */
export function Parts(props: {
  flow: Bars;
  part: Part | null;
  /** The slot that sounds now. */
  at?: number | null;
  disabled?: boolean;
  /** Whether all of it can be chosen as well: then nothing is what is picked. */
  hasAll?: boolean;
  onPick: (part: Part | null) => void;
}) {
  const { flow, part, at = null, disabled = false, hasAll = false, onPick } = props;
  const marks = useMemo(() => marksOf(flow), [flow.syllables]);
  const tiles = useTiles(marks, flow);
  return (
    <div class="flow-pick" role="group" aria-label="Which bars" data-testid="flow-pick">
      {hasAll && (
        <button
          type="button"
          class={`chip${part ? '' : ' on'}`}
          aria-pressed={!part}
          disabled={disabled}
          onClick={() => onPick(null)}
          data-testid="part-all"
        >
          All of it
        </button>
      )}
      <div class="flow-tiles">
        {tiles.map(({ part: one, count, picture }) => (
          <button
            type="button"
            key={one.from}
            class={`flow-tile${one.from === part?.from ? ' on' : ''}`}
            aria-pressed={one.from === part?.from}
            aria-label={`${partName(one)}: ${count === 0 ? 'empty' : plural(count, 'syllable')}`}
            disabled={disabled}
            onClick={() => onPick(one)}
            data-testid={`part-${one.from}`}
          >
            {picture(at)}
          </button>
        ))}
      </div>
    </div>
  );
}
