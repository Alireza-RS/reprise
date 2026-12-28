// What is looked at while a song runs: the chord that sounds and the next one
// with their keys, and the bars it goes through. It stays at the bottom of the
// screen, wherever on the page somebody is.

import { useMemo } from 'preact/hooks';
import { beatOf, type Chart } from '../../engine/charts/chart';
import { SignButton } from '../../ui/Sign';
import { ChordKeys } from './ChordKeys';
import { Bar, type Placed } from './Landscape';
import type { Runner } from './running';
import { chordText, crowded, JOBS, wideBeside } from './words';

/** So many bars are taken in at one look, where their chords do not change often. */
const LOOK = 4;

/** Some bars of a line that are shown together. */
export interface Piece {
  from: number;
  to: number;
  /** The first bar of the line that they are a part of. */
  line: number;
  /** How much room each of them needs: 1, or 2 or 4 where the names of the chords stand close. */
  room: number;
}

/** Cuts a chart into pieces of four bars, or fewer where many chords are in them. */
export function piecesOf(chart: Chart, bars: readonly Placed[]): Piece[] {
  const out: Piece[] = [];
  let bar = 0;
  for (const { bars: its } of chart.parts.flatMap((part) => part.lines)) {
    const line = bar;
    const end = bar + its.length;
    const room = 2 ** crowded(bars.slice(bar, end).map(({ stays }) => stays));
    const most = LOOK / room;
    while (bar < end) {
      // One bar that would be left over goes with those before it.
      const long = room === 1 && end - bar === most + 1 ? most + 1 : Math.min(most, end - bar);
      out.push({ from: bar, to: bar + long - 1, line, room });
      bar += long;
    }
  }
  return out;
}

interface Props {
  chart: Chart;
  bars: readonly Placed[];
  runner: Runner;
  onBar: (bar: number) => void;
  sung: (bar: number) => readonly string[];
}

export function Dock(props: Props) {
  const { chart, bars } = props;
  const pieces = useMemo(() => piecesOf(chart, bars), [chart, bars]);
  return props.runner.running.value ? <Running {...props} pieces={pieces} /> : null;
}

function Running({ bars, runner, onBar, sung, pieces }: Props & { pieces: readonly Piece[] }) {
  const place = runner.place.value;
  const { round } = runner;
  /** The bar after this one, as it is played. */
  const after = (bar: number) => (bar === round?.to ? round.from : bar + 1);
  const pieceAt = (bar: number) => pieces.find(({ from, to }) => bar >= from && bar <= to);

  const one = place && bars[place.bar];
  const now = one ? one.stays[place.chord] : undefined;
  let next = one ? one.stays.slice(place.chord + 1) : [];
  // It may be some bars until another chord comes.
  for (let bar = one ? after(place.bar) : runner.ahead.value, i = 0; i < 16; i += 1) {
    next = [...next, ...(bars[bar]?.stays ?? [])];
    bar = after(bar);
  }
  const then = next.find(({ span }) => !now || span.symbol !== now.span.symbol)?.span.symbol;
  const beats = one ? Math.ceil(one.bar.long / beatOf(one.bar.bar.meter)) : 0;

  const piece = pieceAt(runner.ahead.value);
  // A round may end within a piece, and begin in the same one again.
  const following = piece && pieceAt(round && round.to <= piece.to ? round.from : piece.to + 1);
  const isRecord = runner.running.value === 'record';
  return (
    <section
      class="dock chart-dock"
      aria-label="What sounds now"
      data-testid="chart-now"
      data-bar={place?.bar ?? ''}
    >
      <div class="chart-now">
        <div class="now-one">
          <div
            class={`now-chord ${now?.does ? JOBS[now.does.job].look : 'silent'}`}
            style={{
              '--need': wideBeside(now?.span.symbol ?? null, now?.does?.numeral ?? '').toFixed(1),
            }}
          >
            <b>{now ? chordText(now.span.symbol) : (runner.counted.value ?? '…')}</b>
            <span>{now?.does?.numeral}</span>
          </div>
          <div class="now-keys">
            <ChordKeys symbol={now?.span.symbol ?? ''} />
            <div class="now-beats" aria-hidden="true">
              {Array.from({ length: beats }, (_, i) => (
                <span class={i === place!.beat ? 'on' : ''} />
              ))}
            </div>
          </div>
        </div>
        <div class="now-next">
          {then !== undefined && (
            <>
              <div class="now-chord" style={{ '--need': wideBeside(then, 'then').toFixed(1) }}>
                <small class="muted">then</small>
                <b>{chordText(then)}</b>
              </div>
              <ChordKeys symbol={then ?? ''} />
            </>
          )}
        </div>
        <SignButton
          class="primary"
          onClick={() => runner.stop()}
          sign="stop"
          says="Stop"
          data-testid="dock-stop"
        />
      </div>
      <div class="dock-pieces">
        {[piece, following].map((its, i) =>
          its ? (
            <Shown
              key={i}
              piece={its}
              bars={bars}
              runner={runner}
              onBar={onBar}
              // The words of a line stand once: under the first of its pieces that is seen.
              words={i === 1 && its.line === piece?.line ? [] : sung(its.line)}
              isNext={i === 1}
            />
          ) : null,
        )}
      </div>
      {isRecord && <Along runner={runner} />}
    </section>
  );
}

function Shown(props: {
  piece: Piece;
  bars: readonly Placed[];
  runner: Runner;
  onBar: (bar: number) => void;
  words: readonly string[];
  isNext: boolean;
}) {
  const { piece, bars, runner, onBar, words, isNext } = props;
  const its = bars.slice(piece.from, piece.to + 1);
  const longest = Math.max(...its.map(({ bar }) => bar.long));
  return (
    <div
      class={`dock-piece${isNext ? ' its-next' : ''}`}
      style={{ '--bars': `${its.length * piece.room}` }}
    >
      <div class="chart-row">
        {its.map((one, i) => (
          <Bar
            one={one}
            before={its[i - 1]?.stays.at(-1)?.span.symbol}
            runner={runner}
            isFirst={i === 0}
            usual={longest}
            onBar={onBar}
          />
        ))}
      </div>
      {words.length > 0 && <p class="chart-sung">{words.join(' / ')}</p>}
    </div>
  );
}

/** While the record runs: how to put the light right. */
function Along({ runner }: { runner: Runner }) {
  const off = Math.round((runner.rate.value - 1) * 1000) / 10;
  return (
    <div class="dock-along" data-testid="chart-along" data-rate={runner.rate.value.toFixed(3)}>
      <span class="small">
        Not together? Tap a bar the moment it begins.
        {off !== 0 &&
          ` Your record turns ${Math.abs(off)} % ${off > 0 ? 'faster' : 'slower'} than the one that was written down.`}
      </span>
      <button type="button" onClick={() => runner.nudge(-0.1)} data-testid="light-later">
        The light is early
      </button>
      <button type="button" onClick={() => runner.nudge(0.1)} data-testid="light-earlier">
        The light is late
      </button>
    </div>
  );
}
