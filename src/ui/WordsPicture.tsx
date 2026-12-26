// The words of a piece as a picture of time. Each syllable stands where it
// begins in its bar, for as long as it lasts, and higher or lower with its
// tune. It lights up when it is due. The rows move up as the piece goes on, so
// that what is said now is always read at the same place.

import { useComputed, useSignalEffect } from '@preact/signals';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { isOn, jump, lightOf, play, position, silent, syllable, useLights } from '../app/player';
import { reachOfSpots, type Piece, type PiecePart } from '../engine/player/piece';
import { filledBy, laidFor, rowAt, sizesIn, type WordRow } from '../engine/player/words';

/** So many rows are seen: the one before, the one that is said now, and what comes. Rows that a tune goes up and down in are higher. */
const SEEN = { spoken: 4, sung: 3 } as const;
/** By these it is measured how wide the letters of a look are: each as often as a text has it, or nearly. */
const TYPICAL = 'eachsyllablestandswhereitbegins';
/** The strokes that a rap leans on, where the beat has them as parts of their own. */
const LEANS_ON = ['snare', 'clap', 'kick'];

const share = (part: number) => `${(100 * part).toFixed(2)}%`;

/** The strokes of one drum under a row. */
function Strokes({ part, place }: { part: PiecePart; place: (at: number) => number | null }) {
  const lit = useComputed(() => lightOf(part.id).value[0]?.at);
  return (
    <span
      class={`strokes ${part.id === 'kick' ? 'low' : 'high'}${silent.value.has(part.id) ? ' is-off' : ''}`}
    >
      {part.spots.map(({ at }) => {
        const x = place(at);
        return x === null ? null : (
          <i class={lit.value === at ? 'on' : undefined} style={{ left: share(x) }} />
        );
      })}
    </span>
  );
}

function Row(props: {
  row: WordRow;
  /** How many seconds a row stands for, how much of its width they take up, and how many letters it is wide. */
  long: number;
  filled: number;
  letters: number;
  reach: { low: number; high: number };
  drums: readonly PiecePart[];
  /** Whether it is the one that is said now. */
  isNow: boolean;
  /** How far down it stands among those that are seen, from 0 to 1. */
  down: number;
  onHear: () => void;
}) {
  const { row, long, letters, reach, drums, isNow } = props;
  const { from, to, words } = row;
  const wide = Math.max(long, to - from) / props.filled;
  const sizes = useMemo(() => sizesIn(row, long, letters), [row, long, letters]);
  const x = (at: number) => (at - from) / wide;
  const inside = (at: number) => (at >= from - 1e-3 && at < to - 1e-3 ? Math.max(0, x(at)) : null);
  // (What plays may have been made anew out of the same song: so a syllable is known by its moment.)
  const lit = useComputed(() => {
    const now = syllable.value.at(-1);
    return now ? words.findIndex(({ at }) => at === now.at) : -1;
  }).value;
  const line = useRef<HTMLElement>(null);
  useSignalEffect(() => {
    const at = x(position.value);
    if (line.current) line.current.style.left = share(Math.min(1, Math.max(0, at)));
  });
  const range = reach.high - reach.low;
  const under = (high: number) => (range === 0 ? 0.5 : (reach.high - high) / range);
  return (
    <button
      type="button"
      class={`words-row${isNow ? ' is-now' : ''}`}
      style={{ top: share(props.down) }}
      onClick={props.onHear}
      title="Hear it from here"
      data-testid="words-row"
    >
      <span class="words-number">{row.number}</span>
      <span class="words-in">
        {row.beats.map(({ at, count }) => (
          <span
            class={`words-beat${row.bars.includes(at) ? ' first' : ''}`}
            style={{ left: share(x(at)) }}
            aria-hidden="true"
          >
            {count}
          </span>
        ))}
        <span class="words-sung">
          {words.map(({ at, dur, high, word, joined, isStressed, rhyme }, i) => (
            <span
              key={at}
              class={[
                'sung',
                ...(i === lit ? ['on'] : []),
                ...(isStressed ? ['stressed'] : []),
                ...(joined ? ['joined'] : []),
              ].join(' ')}
              style={{
                left: share(x(at)),
                width: share(Math.min(dur / wide, 1 - x(at))),
                // (So much of its room lies above it, and so much of its own height is taken off that.)
                top: share(under(high)),
                // And a last word that is wider than its room moves back by what it lacks.
                translate: `min(0px, ${(100 * (1 - x(at))).toFixed(2)}cqw - 100%) -${share(under(high))}`,
                fontSize: `${sizes[i]!.toFixed(2)}em`,
              }}
              data-testid={i === lit ? 'word-now' : undefined}
            >
              {word}
              {joined && '-'}
              {rhyme && <sup>{rhyme}</sup>}
            </span>
          ))}
        </span>
        {drums.map((part) => (
          <Strokes key={part.id} part={part} place={inside} />
        ))}
        {isNow && <i class="words-now" ref={line} aria-hidden="true" />}
      </span>
    </button>
  );
}

export function WordsPicture({ piece }: { piece: Piece }) {
  const isLive = isOn(piece.name);
  useLights();
  const box = useRef<HTMLDivElement>(null);
  const [letters, setLetters] = useState(0);
  useLayoutEffect(() => {
    const row = box.current!;
    const measure = () => {
      const ruler = document.createElement('span');
      ruler.className = 'sung stressed';
      ruler.textContent = TYPICAL;
      row.append(ruler);
      const letter = ruler.getBoundingClientRect().width / TYPICAL.length;
      ruler.remove();
      // (In steps: a scroll bar that comes and goes is not to lay out everything anew.)
      setLetters(Math.floor(row.getBoundingClientRect().width / letter / 2) * 2);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, []);
  const laid = useMemo(() => laidFor(piece, letters), [piece, letters]);
  const filled = useMemo(() => filledBy(laid, letters), [laid, letters]);
  const { rows, long } = laid;
  const reach = useMemo(() => reachOfSpots(piece.words ?? []), [piece]);
  const seen = reach.high > reach.low ? SEEN.sung : SEEN.spoken;
  const drums = useMemo(() => piece.parts.filter(({ id }) => LEANS_ON.includes(id)), [piece]);
  const row = useComputed(() => rowAt(rows, position.value)).value;
  // Before it plays the picture shows where the words begin.
  const at = isLive
    ? row
    : Math.max(
        0,
        rows.findIndex(({ words }) => words.length > 0),
      );
  const first = Math.max(0, Math.min(isLive ? at - 1 : at, rows.length - seen));
  return (
    <div
      class={`words${seen === SEEN.sung ? ' is-sung' : ''}${drums.length > 0 ? ' has-drums' : ''}`}
      ref={box}
      data-testid="words"
      data-row={at}
      data-live={isLive ? 'yes' : 'no'}
    >
      {rows.slice(first, first + seen).map((one, i) => (
        <Row
          key={first + i}
          row={one}
          long={long}
          filled={filled}
          letters={letters}
          reach={reach}
          drums={drums}
          isNow={isLive && first + i === at}
          down={i / seen}
          onHear={() => (isLive ? jump(one.from) : play(piece, one.from))}
        />
      ))}
    </div>
  );
}
