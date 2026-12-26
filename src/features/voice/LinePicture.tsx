// A line of a song as a picture: its words on the beat, and under them the
// voice that sang them. While somebody sings it grows there as a hill, the
// higher the louder. Afterwards a thread leads from where each syllable is
// written to where it was heard: straight down for one that came on time, to
// the right for one that came late.

import { computed, useComputed, useSignalEffect, type ReadonlySignal } from '@preact/signals';
import { useMemo, useRef } from 'preact/hooks';
import { reachOfSpots } from '../../engine/player/piece';
import { filledBy, laidFor, rowAt, type WordRow } from '../../engine/player/words';
import type { TimedLine } from '../../engine/voice/lines';
import { Row, share, useLetters } from '../../ui/WordsPicture';

/** How loud the voice was at a moment: from 0 to 1. */
export interface Loud {
  at: number;
  loud: number;
}

/** What became of a syllable. All moments are in seconds of the picture. */
export interface Thread {
  /** Where it is written, and where it was heard. Null where it was not. */
  from: number;
  to: number | null;
  /** How late that was, in ms, where it is worth a number. */
  off?: number;
  /** What it says when it is pointed at. */
  title: string;
}

/** So many rows are seen while it is sung: a line is to be read ahead, and still to fit on a phone. */
const SEEN = 4;
/** A number needs as much room as so many letters of the text. */
const NUMBER = 4.5;
/** A word is due a little before its moment, as an eye reads ahead, in seconds. */
const AHEAD = 0.03;

const signed = (ms: number) => `${ms > 0 ? '+' : '−'}${10 * Math.round(Math.abs(ms) / 10)}`;

/** The hill of the voice as far as it lies in a row. */
function hillIn(all: readonly Loud[], { from, to }: WordRow, x: (at: number) => number): string {
  const its = all.filter(({ at }) => at >= from - 0.05 && at <= to + 0.05);
  if (its.length < 2) return '';
  const place = (at: number, loud: number) =>
    `${(1000 * x(at)).toFixed(1)} ${(100 * (1 - loud)).toFixed(1)}`;
  const middle = its.map(({ at, loud }) => place(at, loud)).join('L');
  return `M${place(its[0]!.at, 0)}L${middle}L${place(its.at(-1)!.at, 0)}Z`;
}

function Voice(props: {
  row: WordRow;
  x: (at: number) => number;
  letters: number;
  hill: () => readonly Loud[];
  grown: ReadonlySignal<unknown>;
  threads: readonly Thread[];
  breaths: readonly number[];
}) {
  const { row, x, letters, hill, grown, threads, breaths } = props;
  const path = useRef<SVGPathElement>(null);
  useSignalEffect(() => {
    void grown.value;
    path.current?.setAttribute('d', hillIn(hill(), row, x));
  });
  const isIn = (at: number) => at >= row.from - 1e-6 && at < row.to - 1e-6;
  const its = threads.filter(({ from }) => isIn(from));
  const edge = (at: number) => Math.min(1, Math.max(0, x(at)));
  /** A number stands under its place, and wholly within the row. */
  const half = Math.min(0.5, NUMBER / 2 / letters);
  const under = (at: number) => Math.min(1 - half, Math.max(half, x(at)));
  // Of two numbers that would stand on each other, the one stays that says more.
  const numbers: Thread[] = [];
  for (const one of its
    .filter(({ off }) => off !== undefined)
    .sort((a, b) => Math.abs(b.off!) - Math.abs(a.off!)))
    if (numbers.every((other) => Math.abs(under(other.to!) - under(one.to!)) * letters > NUMBER))
      numbers.push(one);
  return (
    <span class="line-voice">
      {threads.length > 0 && (
        <svg class="line-threads" viewBox="0 0 1000 100" preserveAspectRatio="none">
          {its.map(({ from, to, off, title }) =>
            to === null ? null : (
              <path
                key={from}
                class={off === undefined ? undefined : 'off'}
                d={`M${1000 * edge(from)} 0L${1000 * edge(to)} 100`}
              >
                <title>{title}</title>
              </path>
            ),
          )}
        </svg>
      )}
      <svg class="line-hill" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <path ref={path} />
      </svg>
      {threads.length > 0 && (
        <span class="line-numbers">
          {its.map(({ from, to, title }) =>
            to === null ? (
              <i key={from} style={{ left: share(edge(from)) }} title={title}>
                ○
              </i>
            ) : null,
          )}
          {numbers.map(({ from, to, off, title }) => (
            <i key={from} class="off" style={{ left: share(under(to!)) }} title={title}>
              {signed(off!)}
            </i>
          ))}
        </span>
      )}
      {breaths.filter(isIn).map((at) => (
        <i key={at} class="line-breath" style={{ left: share(edge(at)) }} title="Here you breathed">
          ’
        </i>
      ))}
    </span>
  );
}

export function LinePicture(props: {
  picture: TimedLine['picture'];
  /** The moment now, or null where nothing runs that is to be followed. */
  at: ReadonlySignal<number | null>;
  /** How loud the voice has been so far. It is asked again whenever `grown` changes. */
  hill: () => readonly Loud[];
  grown: ReadonlySignal<unknown>;
  /** What became of each syllable, where that is known. */
  threads?: readonly Thread[];
  breaths?: readonly number[];
  /** It is only said: then no word stands higher than another. */
  isSaid: boolean;
}) {
  const { at, hill, grown, threads = [], breaths = [], isSaid } = props;
  const box = useRef<HTMLDivElement>(null);
  const letters = useLetters(box);
  const picture = useMemo(
    () =>
      isSaid
        ? { ...props.picture, words: props.picture.words.map((word) => ({ ...word, high: 0 })) }
        : props.picture,
    [props.picture, isSaid],
  );
  const laid = useMemo(() => laidFor(picture, letters, true), [picture, letters]);
  const filled = useMemo(() => filledBy(laid, letters), [laid, letters]);
  const reach = useMemo(() => reachOfSpots(picture.words), [picture]);
  const { rows, long } = laid;
  const now = useComputed(() => (at.value === null ? -1 : rowAt(rows, at.value))).value;
  const place = useComputed(() => at.value ?? 0);
  const due = useMemo(
    () =>
      computed(() => {
        const moment = at.value;
        if (moment === null) return null;
        const last = picture.words.findLast((word) => word.at <= moment + AHEAD);
        return last && moment < last.at + last.dur ? last.at : null;
      }),
    [picture, at],
  );
  // While it runs the rows move up under the eye. Before and after, all of them are there.
  const seen = now < 0 ? rows.length : Math.min(rows.length, SEEN);
  const first = Math.max(0, Math.min(now - 1, rows.length - seen));
  return (
    <div
      class={[
        'words is-line',
        ...(reach.high > reach.low ? ['is-sung'] : []),
        ...(threads.length > 0 ? ['is-judged'] : []),
      ].join(' ')}
      style={{ height: `calc(${seen} * var(--row))` }}
      ref={box}
      data-testid="line-picture"
      data-rows={rows.length}
      data-row={now}
    >
      {(letters > 0 ? rows : []).slice(first, first + seen).map((row, i) => (
        <Row
          key={first + i}
          row={row}
          long={long}
          filled={filled}
          letters={letters}
          reach={reach}
          at={place}
          due={due}
          isNow={first + i === now}
          down={i / seen}
          below={(x) => (
            <Voice
              row={row}
              x={x}
              letters={letters}
              hill={hill}
              grown={grown}
              threads={threads}
              breaths={breaths}
            />
          )}
        />
      ))}
    </div>
  );
}
