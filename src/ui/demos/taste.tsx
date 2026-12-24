// Demonstrations for the taste lab: what the app knows of a piece after each
// second of it, how far two heaps of songs come apart by luck, and how often
// luck turns something up when one looks at many things at once. All songs in
// here are made up.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { playSamples } from '../../audio/engine';
import { SoundMeter, SURELY_KEY, type Sound } from '../../engine/listen/sound';
import { keyLabel } from '../../engine/listen/tonic';
import { dice, shuffled } from '../../engine/random';
import { Choice, FIGURE_WIDTH, Figure, line, Play, Readout, Slider, useStage } from './kit';
import { makePiece, PIECE } from './piece';

// What is known after so many seconds

/** With less than this the app says nothing at all. */
const FIRST = 4;
/** So long the app listens to a song for a first verdict. */
const OPENING = 15;

const keyWords = ({ key }: Sound) =>
  key ? `${key.ahead >= SURELY_KEY ? '' : 'perhaps '}${keyLabel(key.pc, key.mode)}` : 'none';

const TRACKS: readonly {
  name: string;
  of: (sound: Sound) => number;
  say: (x: number) => string;
}[] = [
  { name: 'Tempo', of: (s) => s.tempo?.bpm ?? 0, say: (x) => `${Math.round(x)} beats a minute` },
  { name: 'Notes that begin', of: (s) => s.starts, say: (x) => `${x.toFixed(1)} a second` },
  {
    name: 'Balance point',
    of: (s) => s.brightness,
    say: (x) => `${Math.round(x / 10) * 10} Hz`,
  },
];

export function SoFar() {
  /** What the app said after each second, from the fourth on. */
  const [said, setSaid] = useState<Sound[] | null>(null);
  const [until, setUntil] = useState(OPENING);
  const samples = useRef<Float32Array | null>(null);
  const stage = useStage();
  const piece = () => (samples.current ??= makePiece());
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** The app hears one second after the other, and the page is drawn in between. */
  const listen = () => {
    const { rate, seconds } = PIECE;
    const meter = new SoundMeter(rate);
    const next = (second: number, before: readonly Sound[]) => {
      meter.push(piece().subarray(second * rate, (second + 1) * rate));
      const now = meter.read();
      const all = now ? [...before, now] : before;
      setSaid([...all]);
      if (second + 1 < seconds) timer.current = window.setTimeout(() => next(second + 1, all));
    };
    next(0, []);
  };

  const isDone = said !== null && said.length === PIECE.seconds - FIRST + 1;
  const x = (t: number) => 6 + (t / PIECE.seconds) * (FIGURE_WIDTH - 12);
  const at = said?.[Math.min(until - FIRST, said.length - 1)] ?? null;
  return (
    <>
      <div class="row">
        <button
          type="button"
          onClick={listen}
          disabled={said !== null}
          data-testid="listen-to-piece"
        >
          Let the app listen
        </button>
        <Play
          onClick={() =>
            playSamples(piece().subarray(0, until * PIECE.rate), PIECE.rate, {
              target: stage.open(),
              gain: 0.7,
            })
          }
        >
          Hear the first {until} seconds
        </Play>
      </div>
      <Slider
        label={`What is known after ${until} seconds`}
        min={FIRST}
        max={PIECE.seconds}
        value={until}
        onInput={setUntil}
      />
      <Figure
        height={196}
        label={
          at
            ? `After ${until} seconds: ${TRACKS.map(({ name, of, say }) => `${name.toLowerCase()} ${say(of(at))}`).join(', ')}, key ${keyWords(at)}`
            : 'Nothing heard yet'
        }
      >
        {TRACKS.map(({ name, of, say }, i) => {
          const values = (said ?? []).map(of);
          const [low, high] = [Math.min(...values), Math.max(...values)];
          // A number that hardly moves is drawn as one that hardly moves.
          const span = Math.max(high - low, 0.2 * high) || 1;
          const foot = 40 + i * 46;
          const y = (v: number) => foot - ((v - low) / span) * 18;
          return (
            <>
              <text class="f-text" x="6" y={foot - 28}>
                {name}
              </text>
              <line class="f-line" x1={x(until)} y1={foot - 22} x2={x(until)} y2={foot + 4} />
              {values.length > 1 && (
                <path
                  class="f-curve"
                  d={line(values.map((v, s): [number, number] => [x(s + FIRST), y(v)]))}
                />
              )}
              {at && (
                <>
                  <circle class="f-dot now" cx={x(until)} cy={y(of(at))} r="4.5" />
                  <text class="f-text" x={FIGURE_WIDTH - 6} y={foot - 28} text-anchor="end">
                    {say(of(at))}
                  </text>
                </>
              )}
            </>
          );
        })}
        <text class="f-text" x="6" y="150">
          Key
        </text>
        <line class="f-line" x1={x(until)} y1="155" x2={x(until)} y2="178" />
        {at && (
          <>
            <text class="f-text" x={FIGURE_WIDTH - 6} y="150" text-anchor="end">
              {keyWords(at)}
            </text>
            {/* Home on the upper row, and what was taken for it on the lower one. */}
            <text class="f-text" x="8" y="165">
              G
            </text>
            <text class="f-text" x="8" y="177">
              C
            </text>
          </>
        )}
        {(said ?? []).map(({ key }, s) => (
          // Filled where the app is sure of the key, and only an edge where it says "perhaps".
          <rect
            class={key && key.ahead >= SURELY_KEY ? 'f-bar' : 'f-line'}
            x={x(s + FIRST) - 3.2}
            y={key?.pc === PIECE.pc ? 157 : 169}
            width="6.4"
            height="7"
          />
        ))}
        {[0, 10, 20, 30, 40].map((t) => (
          <text
            class="f-text"
            x={x(t)}
            y="194"
            text-anchor={t === 0 ? 'start' : t === 40 ? 'end' : 'middle'}
          >
            {t}
          </text>
        ))}
      </Figure>
      <Readout>
        {!said
          ? 'The app has not heard it yet.'
          : !isDone
            ? `The app is listening: ${said.length + FIRST - 1} of ${PIECE.seconds} seconds.`
            : until < 7
              ? 'The tempo is there already. The key is not: so far there has been little but the first chord.'
              : until <= PIECE.trumpets
                ? `All four stand. In truth it is ${PIECE.bpm} beats a minute, in ${keyLabel(PIECE.pc, PIECE.mode)}.`
                : 'The trumpets have come in. Tempo and key stand. The other two do not.'}
      </Readout>
    </>
  );
}

// Dealing the verdicts out again

/** Two made-up lists: the tempo of eight liked songs and of eight others. */
export const LISTS = {
  wide: [
    [66, 72, 78, 84, 88, 96, 104, 116],
    [90, 100, 110, 118, 124, 130, 138, 142],
  ],
  small: [
    [70, 82, 88, 96, 104, 114, 126, 136],
    [78, 86, 98, 106, 112, 122, 130, 140],
  ],
} as const;
type List = keyof typeof LISTS;
const HALF = 8;

const meanOf = (x: readonly number[]) => x.reduce((a, b) => a + b, 0) / x.length;

/** The songs of a list with the verdicts as they were, or dealt out again for the n-th time. */
export function dealt(list: List, n: number): { liked: number[]; not: number[]; gap: number } {
  const all = LISTS[list].flat();
  const order = n === 0 ? all.map((_, i) => i) : shuffled(all.length, 1000 + n);
  const songs = order.map((i) => all[i]!);
  const [liked, not] = [songs.slice(0, HALF), songs.slice(HALF)];
  return { liked, not, gap: meanOf(liked) - meanOf(not) };
}

/** The app itself deals this often. */
const MOST_DEALS = 2000;
const BIN = 5;

export function DealAgain() {
  const [list, setList] = useState<List>('wide');
  const [deals, setDeals] = useState(0);
  const real = Math.abs(dealt(list, 0).gap);
  const now = dealt(list, deals);
  const gaps = useMemo(
    () => Array.from({ length: deals }, (_, i) => dealt(list, i + 1).gap),
    [list, deals],
  );
  const isFar = (gap: number) => Math.abs(gap) >= real - 1e-9;
  const asFar = gaps.filter(isFar).length;

  const x = (bpm: number) => 62 + ((bpm - 60) / 100) * 290;
  const middle = 180;
  const across = (gap: number) => middle + gap * 3.6;
  /** How many deals fell between two marks of the scale: those nearer together than the real heaps, and the others. */
  const bins = new Map<number, { near: number; far: number }>();
  for (const gap of gaps) {
    const at = Math.floor(gap / BIN);
    const bin = bins.get(at) ?? { near: 0, far: 0 };
    bin[isFar(gap) ? 'far' : 'near'] += 1;
    bins.set(at, bin);
  }
  const tallest = Math.max(12, ...[...bins.values()].map(({ near, far }) => near + far));
  /** Even a single deal can be seen. */
  const high = (count: number) => (count > 0 ? Math.max(2, (count / tallest) * 78) : 0);
  const foot = 166;
  const said = (gap: number) =>
    `${Math.abs(gap).toFixed(0)} beats a minute ${gap < 0 ? 'slower' : 'faster'}`;
  return (
    <>
      <Choice
        label="List of songs"
        options={[
          { value: 'wide', label: 'A list with a wide gap' },
          { value: 'small', label: 'One with a small gap' },
        ]}
        value={list}
        onPick={(value) => {
          setList(value);
          setDeals(0);
        }}
      />
      <Figure
        height={200}
        label={`Sixteen songs by tempo, eight liked and eight not. The liked ones are ${said(now.gap)}. In ${asFar} of ${deals} deals the gap was at least as wide as the real one.`}
      >
        {(['liked', 'not'] as const).map((side, row) => {
          const y = 14 + row * 24;
          return (
            <>
              <text class="f-text" x="2" y={y + 4}>
                {side === 'liked' ? 'liked' : 'not liked'}
              </text>
              {now[side].map((bpm) =>
                side === 'liked' ? (
                  <circle class="f-dot" cx={x(bpm)} cy={y} r="4.6" />
                ) : (
                  <path class="f-cross" d={`M${x(bpm) - 3.8} ${y - 3.8}l7.6 7.6m0 -7.6l-7.6 7.6`} />
                ),
              )}
              <line
                class="f-line strong"
                x1={x(meanOf(now[side]))}
                y1={y - 10}
                x2={x(meanOf(now[side]))}
                y2={y + 10}
              />
            </>
          );
        })}
        {[60, 80, 100, 120, 140, 160].map((bpm) => (
          <text class="f-text" x={x(bpm)} y="64" text-anchor="middle">
            {bpm}
          </text>
        ))}
        {[...bins].map(([at, { near, far }]) => (
          <>
            <rect
              class="f-bar"
              x={across(at * BIN) + 0.6}
              y={foot - high(near)}
              width={BIN * 3.6 - 1.2}
              height={high(near)}
            />
            <rect
              class="f-bar now"
              x={across(at * BIN) + 0.6}
              y={foot - high(near) - high(far)}
              width={BIN * 3.6 - 1.2}
              height={high(far)}
            />
          </>
        ))}
        <line class="f-line" x1="4" y1={foot} x2="356" y2={foot} />
        {/* Where the real gap lies, and as far out on the other side. */}
        {[-real, real].map((gap) => (
          <path class="f-mark second" d={`M${across(gap)} 78V${foot}`} />
        ))}
        {[-40, -20, 0, 20, 40].map((gap) => (
          <text class="f-text" x={across(gap)} y="180" text-anchor="middle">
            {gap > 0 ? `+${gap}` : gap}
          </text>
        ))}
        <text class="f-text" x="180" y="196" text-anchor="middle">
          how much faster the liked ones are
        </text>
      </Figure>
      <Readout>
        {deals === 0
          ? `As it really is: the liked songs are ${said(now.gap)}.`
          : `Dealt ${deals === 1 ? 'once' : `${deals.toLocaleString('en-GB')} times`}. At least as wide as the real gap: ${asFar === 0 ? 'not once' : asFar === 1 ? 'once' : `${asFar.toLocaleString('en-GB')} times`}.`}
      </Readout>
      <div class="row">
        <button
          type="button"
          onClick={() => setDeals(deals + 1)}
          disabled={deals >= MOST_DEALS}
          data-testid="deal-once"
        >
          Deal the verdicts again
        </button>
        <button
          type="button"
          onClick={() => setDeals(Math.min(MOST_DEALS, deals + 100))}
          disabled={deals >= MOST_DEALS}
          data-testid="deal-hundred"
        >
          A hundred times
        </button>
      </div>
    </>
  );
}

// Looking at twenty things

export const THINGS = 20;
/** Fourteen likes and fourteen dislikes, dealt out blindly over twenty-eight songs. */
const EACH = 14;

/**
 * The narrowest band round one half in which the share "the liked one has
 * more of it" falls at least 19 times in 20 by luck alone, worked out from all
 * ways there are to deal. `outside` is how often it falls outside.
 */
export function bandOf(each: number): { reach: number; outside: number } {
  // ways[k][u]: in how many ways k likes can be placed among the songs so far, with u pairs won.
  const pairs = each * each;
  let ways = Array.from({ length: each + 1 }, (_, k) =>
    Float64Array.from({ length: pairs + 1 }, (_, u) => (k === 0 && u === 0 ? 1 : 0)),
  );
  for (let song = 0; song < 2 * each; song += 1)
    ways = ways.map((row, k) =>
      // This song is not liked, or it is and wins against every other one so far.
      row.map((count, u) => {
        const others = song - (k - 1);
        const before = k > 0 && others >= 0 ? (ways[k - 1]![u - others] ?? 0) : 0;
        return (song - k < each ? count : 0) + before;
      }),
    );
  const all = ways[each]!;
  const total = all.reduce((a, b) => a + b, 0);
  let outside = 0;
  let u = 0;
  while ((2 * (outside * total + all[u]!)) / total <= 0.05) {
    outside += all[u]! / total;
    u += 1;
  }
  return { reach: 0.5 - u / pairs, outside: 2 * outside };
}

/** One round: for each thing, how often a liked song has more of it than another. Everything is thrown with dice. */
export function lookAtAll(round: number): number[] {
  const roll = dice(round);
  return Array.from({ length: THINGS }, () => {
    const songs = Array.from({ length: 2 * EACH }, roll);
    let won = 0;
    for (const liked of songs.slice(0, EACH))
      for (const other of songs.slice(EACH)) if (liked > other) won += 1;
    return won / EACH ** 2;
  });
}

export function TwentyLooks() {
  const [rounds, setRounds] = useState(1);
  const { reach } = useMemo(() => bandOf(EACH), []);
  const isOut = (share: number) => Math.abs(share - 0.5) > reach + 1e-9;
  const shares = useMemo(() => lookAtAll(rounds), [rounds]);
  const withFind = useMemo(
    () => Array.from({ length: rounds }, (_, i) => lookAtAll(i + 1).some(isOut)).filter(Boolean),
    [rounds],
  ).length;
  const x = (i: number) => 38 + i * 16.6;
  const y = (share: number) => 118 - share * 104;
  const out = shares.flatMap((share, i) => (isOut(share) ? [i + 1] : []));
  return (
    <>
      <Figure
        height={138}
        label={`Twenty things, all of them random. ${out.length} of them lie outside the band in which luck lands 19 times in 20.`}
      >
        <rect
          class="f-area"
          x="28"
          y={y(0.5 + reach)}
          width="332"
          height={y(0.5 - reach) - y(0.5 + reach)}
        />
        <line class="f-line" x1="28" y1={y(0.5)} x2="360" y2={y(0.5)} />
        {[0, 50, 100].map((p) => (
          <text class="f-text" x="22" y={y(p / 100) + 4} text-anchor="end">
            {p}
          </text>
        ))}
        {shares.map((share, i) =>
          isOut(share) ? (
            <path
              class="f-mark-fill"
              d={`M${x(i)} ${y(share) - 7}l7 7l-7 7l-7 -7z`}
              data-thing={i + 1}
            />
          ) : (
            <circle class="f-dot" cx={x(i)} cy={y(share)} r="3.6" />
          ),
        )}
        {[1, 5, 10, 15, 20].map((n) => (
          <text class="f-text" x={x(n - 1)} y="136" text-anchor="middle">
            {n}
          </text>
        ))}
      </Figure>
      <Readout>
        {out.length === 0
          ? 'This time nothing stands out.'
          : `${out.length === 1 ? `Thing ${out[0]} stands out` : `Things ${out.slice(0, -1).join(', ')} and ${out.at(-1)} stand out`}, and it is luck.`}{' '}
        {rounds > 1 && `So far something stood out in ${withFind} of ${rounds} rounds.`}
      </Readout>
      <div class="row">
        <button type="button" onClick={() => setRounds(rounds + 1)} data-testid="one-round">
          Deal again
        </button>
        <button
          type="button"
          onClick={() => setRounds(rounds + 100)}
          disabled={rounds > 400}
          data-testid="hundred-rounds"
        >
          A hundred rounds
        </button>
      </div>
    </>
  );
}
