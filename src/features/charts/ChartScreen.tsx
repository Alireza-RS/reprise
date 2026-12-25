// One hit with its chords: its picture, the band that plays it, the record it
// runs along with, and what can be learned from it.

import { useComputed } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { clockText, listed, plural } from '../../app/format';
import { href } from '../../app/router';
import { playChord } from '../../audio/engine';
import { PLAYERS, type Player } from '../../engine/charts/band';
import { barsOf, beatOf, spansOf, tempoOf, type Chart } from '../../engine/charts/chart';
import { chordsUsed, goings, staysOf, walksOf } from '../../engine/charts/journey';
import { capoFor, chartMoved, easiestOnKeys, keyMoved, plainChart } from '../../engine/charts/keys';
import { numeral } from '../../engine/music/degrees';
import { degreeAt, mostRepeated } from '../../engine/songs/walks';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';
import { addressOf } from '../chords/address';
import { nameOfKey, patternName } from '../chords/words';
import { chartNamed } from './book';
import { ChordKeys, keysOf } from './ChordKeys';
import { Dock } from './Dock';
import { hillsOf, SKY } from './hills';
import { Landscape, placed, toneOf, type Placed } from './Landscape';
import { useRunner, type Round, type Runner } from './running';
import { SongMap } from './SongMap';
import { useWords, WordsPart } from './Words';
import { chordText, JOBS, meterWords, partName } from './words';

/** Its address: which song, so many half steps from the record, and "plain" for plain chords. */
export function ChartScreen({ args: [id = '', by = '0', plain] }: { args: string[] }) {
  const [chart, setChart] = useState<Chart | null | 'failed' | undefined>(undefined);
  useEffect(() => {
    let isWanted = true;
    setChart(undefined);
    chartNamed(id).then(
      (found) => isWanted && setChart(found),
      () => isWanted && setChart('failed'),
    );
    return () => {
      isWanted = false;
    };
  }, [id]);
  if (chart && chart !== 'failed') {
    const moved = Number(by);
    return (
      <Opened
        chart={chart}
        begins={{ by: ALL.includes(moved) ? moved : 0, isPlain: plain === 'plain' }}
        key={id}
      />
    );
  }
  return (
    <main class="page" data-testid={chart === undefined ? 'loading' : 'chart'}>
      <PageTop
        title={chart === undefined ? '…' : 'Not here'}
        label="Chords"
        tone="slate"
        above="hits"
      />
      {chart === null && <p>There is no such song in the book of hits.</p>}
      {chart === 'failed' && (
        <p class="note-box warn">
          The book of hits could not be opened. If you are offline, it comes when you are back.
        </p>
      )}
    </main>
  );
}

const CALLED: Readonly<Record<Player, string>> = {
  drums: 'Drums',
  bass: 'Bass',
  piano: 'Piano',
};
/** The band can go at half the speed of the record, or a quarter faster. */
const [SLOWEST, FASTEST] = [50, 125];

function Opened({ chart, begins }: { chart: Chart; begins: { by: number; isPlain: boolean } }) {
  const [by, setBy] = useState(begins.by);
  const [isPlain, setPlain] = useState(begins.isPlain);
  const [pace, setPace] = useState(100);
  const [resting, setResting] = useState<ReadonlySet<Player>>(new Set());
  const [round, setRound] = useState<Round | null>(null);
  const [from, setFrom] = useState(0);

  const shown = useMemo(() => {
    const moved = chartMoved(chart, by);
    return isPlain ? plainChart(moved) : moved;
  }, [chart, by, isPlain]);
  const plain = useMemo(() => barsOf(shown), [shown]);
  const bars = useMemo(() => placed(plain), [plain]);
  const stays = useMemo(() => staysOf(spansOf(plain)), [plain]);
  const used = useMemo(() => chordsUsed(stays), [stays]);
  const ways = useMemo(() => goings(stays), [stays]);
  const tempo = useMemo(() => tempoOf(chart) ?? 100, [chart]);
  const runner = useRunner(plain);
  const words = useWords(shown, bars);

  const eighth = 60 / (((tempo * pace) / 100) * beatOf(chart.meter));
  const play = (bar: number, its = round, how = { eighth, isCounted: true }) =>
    void runner.play({ from: bar, round: its, ...how });
  // What is changed while the band plays is heard at once, from the bar it has come to.
  const changed = JSON.stringify([by, isPlain, pace, round]);
  useEffect(() => {
    if (runner.running.value !== 'band') return;
    const bar = runner.place.value?.bar ?? from;
    const isOutside = round && (bar < round.from || bar > round.to);
    play(isOutside ? round.from : bar, round, { eighth, isCounted: false });
  }, [changed]);

  const onBar = (bar: number) => {
    if (runner.running.value === 'record') return runner.tap(bar);
    setFrom(bar);
    const isOutside = round && (bar < round.from || bar > round.to);
    if (isOutside) setRound(null);
    play(bar, isOutside ? null : round);
  };
  const onRound = (next: Round | null) => {
    setRound(next);
    if (next) setFrom(next.from);
  };

  return (
    <main class="page chart-page" data-testid="chart" data-id={chart.id} data-by={by}>
      <PageTop title={chart.title} label={`${chart.by}, ${chart.year}`} tone="slate" above="hits" />
      <Facts chart={shown} tempo={tempo} chords={used.length} />
      <Overview chart={shown} bars={bars} runner={runner} onBar={onBar} />
      <section class="card" data-testid="chart-controls">
        <div class="row">
          <PlayButtons
            runner={runner}
            onPlay={() => play(round ? round.from : from)}
            onRecord={() => runner.tap(0)}
          />
        </div>
        <KeyRow chart={chart} by={by} onBy={setBy} />
        <div class="chart-settings">
          <label>
            <span>
              Speed: <strong>{Math.round((tempo * pace) / 100)}</strong> beats a minute
              {pace === 100 ? ', as on the record' : ''}
            </span>
            <RangeInput
              min={SLOWEST}
              max={FASTEST}
              step={5}
              value={pace}
              aria-label="Speed of the band"
              aria-valuetext={`${pace} percent of the record's speed`}
              data-testid="chart-pace"
              onInput={(event) => setPace(Number((event.target as HTMLInputElement).value))}
            />
          </label>
          <fieldset>
            <legend>Who plays. Take a part yourself, and let its player rest.</legend>
            {PLAYERS.map((player) => (
              <label class="check">
                <input
                  type="checkbox"
                  checked={!resting.has(player)}
                  onChange={() => {
                    const next = new Set(resting);
                    if (!next.delete(player)) next.add(player);
                    setResting(next);
                    runner.rest(player, next.has(player));
                  }}
                  data-testid={`plays-${player}`}
                />
                {CALLED[player]}
              </label>
            ))}
          </fieldset>
          <label class="check">
            <input
              type="checkbox"
              checked={isPlain}
              onChange={() => setPlain(!isPlain)}
              data-testid="chart-plain"
            />
            Only plain chords: G for G7, A minor for Am7
          </label>
        </div>
      </section>
      <Chords
        chart={shown}
        used={used}
        ways={ways}
        bars={bars}
        runner={runner}
        often={walksOf(stays)}
      />
      <section class="card">
        <h2>Bar by bar</h2>
        <Legend />
        <WordsPart chart={chart} words={words} />
        <Landscape
          chart={shown}
          bars={bars}
          runner={runner}
          round={round}
          onRound={onRound}
          onBar={onBar}
          sung={words.sung}
        />
      </section>
      <Source chart={chart} />
      <Dock chart={shown} bars={bars} runner={runner} onBar={onBar} sung={words.sung} />
    </main>
  );
}

// ---- what there is to know ------------------------------------------------------------

function Facts({ chart, tempo, chords }: { chart: Chart; tempo: number; chords: number }) {
  return (
    <dl class="chart-facts" data-testid="chart-facts">
      <div>
        <dt>Key</dt>
        <dd>{nameOfKey(chart.key)}</dd>
      </div>
      <div>
        <dt>Beat</dt>
        <dd>
          {chart.meter.num}/{chart.meter.den}
          <small>{meterWords(chart.meter)}</small>
        </dd>
      </div>
      <div>
        <dt>Speed</dt>
        <dd>
          {Math.round(tempo)}
          <small>beats a minute</small>
        </dd>
      </div>
      <div>
        <dt>Length</dt>
        <dd>{clockText(chart.seconds ?? 0)}</dd>
      </div>
      <div>
        <dt>Chords</dt>
        <dd>
          {chords}
          <small>different ones</small>
        </dd>
      </div>
    </dl>
  );
}

/** The parts of the song in one row, each as long as it lasts, with its hills very small. */
function Overview(props: {
  chart: Chart;
  bars: readonly Placed[];
  runner: Runner;
  onBar: (bar: number) => void;
}) {
  const { chart, bars, runner, onBar } = props;
  const parts = useMemo(
    () =>
      chart.parts.map((part, p) => {
        const its = bars.filter(({ bar }) => bar.part === p);
        const from = its[0]!.bar.from;
        const long = its.reduce((sum, { bar }) => sum + bar.long, 0);
        return { part, first: its[0]!.index, from, long, hills: hillsOf(its) };
      }),
    [chart, bars],
  );
  const now = useComputed(() => {
    const place = runner.place.value;
    return place ? bars[place.bar]!.bar : null;
  });
  return (
    <div
      class="chart-overview"
      role="group"
      aria-label="The parts of the song"
      data-testid="chart-parts"
    >
      {parts.map(({ part, first, from, long, hills }, p) => (
        <button
          type="button"
          class={`${toneOf(part.letter)}${now.value?.part === p ? ' now' : ''}`}
          style={{ '--long': `${long}` }}
          onClick={() => onBar(first)}
          aria-label={`${partName(part)}, from bar ${first + 1}`}
          title={partName(part)}
          data-testid={`go-part-${p}`}
        >
          <span class="chart-overview-name">
            {part.letter && <b>{part.letter}</b>}
            <span>{partName(part)}</span>
          </span>
          <svg viewBox={`0 0 ${long} ${SKY}`} preserveAspectRatio="none" aria-hidden="true">
            <path d={hills} />
            {now.value?.part === p && (
              <path class="its-now" d={`M${now.value.from - from} 0V${SKY}`} />
            )}
          </svg>
        </button>
      ))}
      <span class="its-rest" />
    </div>
  );
}

/** What the heights and the colours mean. */
function Legend() {
  return (
    <div class="chart-legend">
      <p>
        The home chord lies on the ground. Each other chord stands as high as its three notes have
        to go, in half steps, to become the home chord. Tap a bar to hear the song from there.
      </p>
      <ul>
        {Object.values(JOBS).map(({ called, look }) => (
          <li>
            <span class={`swatch ${look}`} />
            {called}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- hearing it -------------------------------------------------------------------------

function PlayButtons(props: { runner: Runner; onPlay: () => void; onRecord: () => void }) {
  const running = props.runner.running.value;
  if (running)
    return (
      <button
        type="button"
        class="primary"
        onClick={() => props.runner.stop()}
        data-testid="chart-stop"
      >
        Stop
      </button>
    );
  return (
    <>
      {props.runner.isWithoutBand.value && (
        <p class="note-box warn" role="alert" data-testid="no-band">
          The sounds of the band could not be fetched. If you are offline, it plays when you are
          back.
        </p>
      )}
      <button type="button" class="primary" onClick={props.onPlay} data-testid="chart-play">
        Let the band play it
      </button>
      <button type="button" onClick={props.onRecord} data-testid="chart-record">
        The record begins now
      </button>
      <p class="small muted chart-how">
        You have the record? Start it, and press this the moment the first chord comes. Then the
        light runs along with it.
      </p>
    </>
  );
}

// ---- another key ------------------------------------------------------------------------

const ALL = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];

function KeyRow({ chart, by, onBy }: { chart: Chart; by: number; onBy: (by: number) => void }) {
  const easy = useMemo(() => easiestOnKeys(chart), [chart]);
  const capo = useMemo(() => capoFor(chart), [chart]);
  const name = (shift: number) => nameOfKey(keyMoved(chart.key, shift));
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  return (
    <div class="chart-key">
      <label>
        Key{' '}
        <select
          value={by}
          onChange={(event) => onBy(Number((event.target as HTMLSelectElement).value))}
          data-testid="chart-key"
        >
          {ALL.map((shift) => (
            <option value={shift}>
              {name(shift)}
              {shift === 0 ? ', as on the record' : ''}
            </option>
          ))}
        </select>
      </label>
      {easy !== 0 && by !== easy && (
        <button type="button" onClick={() => onBy(easy)} data-testid="easy-keys">
          Easiest on the keys: {name(easy)}
        </button>
      )}
      {capo !== 0 && by !== -capo && (
        <button type="button" onClick={() => onBy(-capo)} data-testid="easy-guitar">
          Easiest on a guitar: capo at {capo}, play in {name(-capo)}
        </button>
      )}
      {by !== 0 && (
        <button type="button" class="quiet" onClick={() => onBy(0)} data-testid="record-key">
          Back to {name(0)}
        </button>
      )}
      {by !== 0 && (
        <p class="small muted" data-testid="key-says">
          You read and play {name(by)}. To sound like the record, set the transpose of your keyboard
          to {signed(-by)}
          {by < 0 && by >= -7 ? `, or put a capo on the ${ORDINALS[-by - 1]} fret of a guitar` : ''}
          .
        </p>
      )}
    </div>
  );
}
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];

// ---- its chords ---------------------------------------------------------------------------

function Chords(props: {
  chart: Chart;
  used: ReturnType<typeof chordsUsed>;
  ways: ReturnType<typeof goings>;
  bars: readonly Placed[];
  runner: Runner;
  often: ReturnType<typeof walksOf>;
}) {
  const { chart, used, ways, bars, runner, often } = props;
  const { mode } = chart.key;
  const longest = often.reduce<(typeof often)[number] | null>(
    (best, one) => (best && best.walk.letters.length >= one.walk.letters.length ? best : one),
    null,
  );
  const most = longest && mostRepeated(longest.walk.letters);
  const pattern = most ? [...most.pattern].map(degreeAt) : [];
  const spoken = `The chords of the song on the circle of fifths. ${ways
    .slice(0, 5)
    .map(({ from, to, times }) => `${numeral(from, mode)} to ${numeral(to, mode)} ${times} times`)
    .join(', ')}.`;
  return (
    <section class="card" data-testid="chart-chords">
      <h2>Its chords, and where they go</h2>
      <div class="chart-two">
        <div>
          <SongMap
            used={used}
            goings={ways}
            mode={mode}
            bars={bars}
            runner={runner}
            label={spoken}
          />
          <p class="small muted">
            Every chord stands on a circle, major outside and minor inside, with home at the top.
            Neighbours have the most notes in common. A thick line is a way the song goes often.
          </p>
        </div>
        <div>
          <ul class="chart-chords">
            {used.map(({ symbol, numeral: name, job, share }) => (
              <li>
                <button
                  type="button"
                  class="chord"
                  onClick={() => playChord(keysOf(symbol), { dur: 1.4 })}
                  aria-label={`Hear ${chordText(symbol)}`}
                  data-chord={symbol}
                >
                  <b>{chordText(symbol)}</b>
                  <span class="chord-letters">{name}</span>
                </button>
                <ChordKeys symbol={symbol} />
                <span class="small">
                  {share >= 0.01 ? `${Math.round(100 * share)} %` : 'a moment'}, {JOBS[job].called}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {most && longest && (
        <p>
          What it does most is{' '}
          <a href={href(addressOf({ key: longest.key, pattern }))} data-testid="chart-most">
            {patternName(pattern, longest.key.mode)}
          </a>
          , {plural(most.times, 'time')}. Tap it to see which other songs do the same.
        </p>
      )}
    </section>
  );
}

function Source({ chart }: { chart: Chart }) {
  const leads = [
    ...new Set(chart.parts.flatMap(({ lines }) => lines.flatMap((line) => line.leads))),
  ].filter((one) => one !== 'voice');
  return (
    <section class="card" data-testid="chart-source">
      <h2>Where this comes from</h2>
      <p>
        Musicians at McGill University wrote these chords down by ear, from the record. They are
        free for any use (CC0). There is no tune in them and there are no words.
        {leads.length > 0 && ` In front, besides the voice: ${listed(leads)}.`}
      </p>
      <p class="small muted">
        J. A. Burgoyne, J. Wild and I. Fujinaga, “An Expert Ground Truth Set for Audio Chord
        Recognition and Music Analysis”, 2011. <a href={href('about')}>All sources</a>
      </p>
    </section>
  );
}
