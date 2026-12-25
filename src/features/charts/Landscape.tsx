// The chords of a song as a landscape that is read like a page: line by line,
// from left to right. The home chord lies on the ground. Every other chord
// stands as high as its notes have to go to get there.

import { useComputed } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { plural } from '../../app/format';
import type { BarSpan, Chart, ChartLine, ChartPart } from '../../engine/charts/chart';
import { staysOf, type Stay } from '../../engine/charts/journey';
import { barLong } from '../../engine/charts/chart';
import type { Round, Runner } from './running';
import { barSpoken, chordText, crowded, JOBS, partName, roomFor } from './words';

/** A bar with what its chords do. */
export interface Placed {
  bar: BarSpan;
  index: number;
  stays: Stay[];
}

export function placed(bars: readonly BarSpan[]): Placed[] {
  const all = staysOf(bars.flatMap(({ spans }) => spans));
  let from = 0;
  return bars.map((bar, index) => {
    const stays = all.slice(from, from + bar.spans.length);
    from += bar.spans.length;
    return { bar, index, stays };
  });
}

/** How high a chord stands. The highest hills are six half steps from home. */
const height = ({ does }: Stay) => ({ '--far': `${does ? Math.min(6, does.far) : 0}` });

export function Bar(props: {
  one: Placed;
  /** The chord that sounded last before it, in the same line. */
  before: string | null | undefined;
  runner: Runner;
  isFirst: boolean;
  usual: number;
  onBar: (bar: number) => void;
}) {
  const { one, before, runner, isFirst, usual, onBar } = props;
  const { bar, index, stays } = one;
  const now = useComputed(() => {
    const place = runner.place.value;
    return place?.bar === index ? place.chord : -1;
  });
  return (
    <button
      type="button"
      class={`chart-bar${now.value >= 0 ? ' now' : ''}`}
      // (Its letters get smaller where even so its names would lie on each other.)
      style={{ '--wide': `${bar.long / usual}`, '--need': roomFor(stays).toFixed(1) }}
      tabIndex={isFirst ? 0 : -1}
      aria-label={barSpoken(index, stays)}
      onClick={() => onBar(index)}
      data-bar={index}
    >
      {stays.map((stay, i) => {
        const { span, does } = stay;
        const last = i > 0 ? stays[i - 1]!.span.symbol : before;
        const goesOn = last === span.symbol;

        const look = does ? JOBS[does.job].look : 'silent';
        return (
          <span
            class={`hill ${look}${now.value === i ? ' sounds' : ''}`}
            style={{ flex: `${span.long} 1 0`, ...height(stay) }}
          >
            {!goesOn && (
              <span class="hill-name">
                <b>{bar.bar.waits ? '𝄐' : chordText(span.symbol)}</b>
                {does && <i>{does.numeral}</i>}
              </span>
            )}
          </span>
        );
      })}
    </button>
  );
}

/** Whoever comes to the front, where that is not the voice alone. */
const leading = ({ leads }: ChartLine) => leads.filter((one) => one !== 'voice').join(', ');

export function Landscape(props: {
  chart: Chart;
  bars: readonly Placed[];
  runner: Runner;
  round: Round | null;
  onRound: (round: Round | null) => void;
  onBar: (bar: number) => void;
  /** The words that are sung in the line that begins with this bar. */
  sung: (bar: number) => readonly string[];
  /** What else stands under a line, by its number in the song. Another function only when that is something else. */
  under?: ((line: number) => ComponentChildren) | undefined;
}) {
  const { chart, bars, runner, round, sung, under } = props;
  const usual = barLong(chart.meter);
  const latest = useRef(props);
  latest.current = props;
  /** Each line with its bars, and how many of them fit into a row. */
  const parts = useMemo(() => {
    let [from, count] = [0, 0];
    return chart.parts.map((part) => {
      const lines = part.lines.map((line) => {
        const its = bars.slice(from, from + line.bars.length);
        from += line.bars.length;
        return { line, number: count++, its, level: crowded(its.map(({ stays }) => stays)) };
      });
      // Its bars are all equally wide, as most of them need it. Only a line with still more chords gets more.
      const levels = lines.flatMap(({ its, level }) => its.map(() => level)).sort();
      const usually = levels[levels.length >> 1]!;
      return {
        part,
        lines: lines.map((one) => ({ ...one, rows: 2 ** Math.max(usually, one.level) })),
      };
    });
  }, [chart, bars]);
  const onBar = (bar: number) => latest.current.onBar(bar);
  const onRound = (next: Round | null) => latest.current.onRound(next);
  // It is drawn again only when something in it is another. A long song has hundreds of bars, and the page
  // around it changes with every move of a slider.
  const drawn = () => (
    <div class="landscape" data-testid="landscape">
      {parts.map(({ part, lines }, p) => {
        const from = lines[0]!.its[0]!.index;
        const to = lines.at(-1)!.its.at(-1)!.index;
        const isRound = round?.from === from && round.to === to;
        let front = '';
        return (
          <section class="chart-part" data-testid={`part-${p}`} aria-label={partName(part)}>
            <header>
              <PartMark part={part} />
              <h3>{partName(part)}</h3>
              <span class="small muted">{plural(to - from + 1, 'bar')}</span>
              <button
                type="button"
                class="quiet"
                aria-pressed={isRound}
                onClick={() => onRound(isRound ? null : { from, to })}
                data-testid={`round-${p}`}
              >
                {isRound ? 'Going round. Let it go on' : 'Round and round'}
              </button>
            </header>
            <div class="chart-lines">
              {lines.map(({ line, number, its, rows }) => {
                const wide = its.reduce((sum, { bar }) => sum + bar.long / usual, 0);
                const who = leading(line);
                const isNew = who !== front;
                front = who;
                return (
                  <div class="chart-line" style={{ '--bars': `${wide}`, '--rows': `${rows}` }}>
                    <span class="chart-front">{isNew ? who || 'voice' : ''}</span>
                    <div class="chart-row">
                      {its.map((one, i) => (
                        <Bar
                          one={one}
                          before={its[i - 1]?.stays.at(-1)?.span.symbol}
                          runner={runner}
                          isFirst={i === 0}
                          usual={usual}
                          onBar={onBar}
                        />
                      ))}
                    </div>
                    <Sung lines={sung(its[0]!.index)} />
                    {under?.(number)}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
  return useMemo(drawn, [parts, runner, round, sung, under]);
}

const Sung = ({ lines }: { lines: readonly string[] }) =>
  lines.length > 0 ? <p class="chart-sung">{lines.join(' / ')}</p> : null;

/** The colours of the letters, in their order. Those after them have none: the letter says it. */
const TONES = ['rust', 'sage', 'slate', 'gilt'];
export const toneOf = (letter: string): string => {
  const tone = TONES[letter.charCodeAt(0) - 65];
  return tone ? `tone-${tone}` : '';
};

/** The letter of a part: the same letter is the same music. */
export function PartMark({ part }: { part: Pick<ChartPart, 'letter'> }) {
  return part.letter ? <b class={`part-mark ${toneOf(part.letter)}`}>{part.letter}</b> : null;
}
