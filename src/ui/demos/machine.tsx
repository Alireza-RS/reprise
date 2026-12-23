// Demonstrations of how the app itself works things out. They run the app's
// own code on sounds and verdicts made up here, never on anybody's record.

import { useMemo, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { playSamples, playSequence } from '../../audio/engine';
import { BUILT_IN_TUNES } from '../../content/tunes';
import { pickStarts, spectralFlux } from '../../engine/dsp/flux';
import { noteWeights, rankKeys } from '../../engine/listen/keyfind';
import { keyLabel } from '../../engine/listen/tonic';
import { pitchClassName } from '../../engine/music/notes';
import { TICKS_PER_QUARTER, parseScore } from '../../engine/score/score';
import { dice } from '../../engine/random';
import type { Scheduler } from '../../engine/schedule/scheduler';
import { chanceOf, fitTaste, shareRight } from '../../engine/taste/logistic';
import { Choice, FIGURE_WIDTH, Figure, Play, Readout, Slider, line, useStage } from './kit';

const RATE = 16000;
const SECONDS = 1.7;

type Sound = 'drum' | 'second' | 'hum';

/** A plucked note: strong at once, its upper harmonics dying first. */
function pluck(out: Float32Array, at: number, hz: number, strength: number): void {
  for (let i = Math.round(at * RATE); i < out.length; i += 1) {
    const t = i / RATE - at;
    let y = 0;
    for (let n = 1; n <= 8; n += 1)
      y += (Math.sin(2 * Math.PI * hz * n * t) / n) * Math.exp(-t * (0.7 + 0.5 * n));
    out[i]! += strength * y * Math.min(1, t / 0.004);
  }
}

export function makeSound(kind: Sound): Float32Array {
  const out = new Float32Array(Math.round(SECONDS * RATE));
  if (kind === 'drum') {
    const roll = dice(7);
    const at = 0.5;
    for (let i = Math.round(at * RATE); i < out.length; i += 1) {
      const t = i / RATE - at;
      out[i] =
        0.5 * (roll() * 2 - 1) * Math.exp(-t * 28) +
        0.5 * Math.sin(2 * Math.PI * (70 * t + 4 * (1 - Math.exp(-t * 30)))) * Math.exp(-t * 14);
    }
  } else if (kind === 'second') {
    pluck(out, 0.25, 196, 0.32);
    pluck(out, 0.95, 440, 0.07);
  } else {
    for (let i = 0; i < out.length; i += 1) {
      const t = i / RATE;
      const level =
        Math.min(1, Math.max(0, (t - 0.2) / 0.9)) ** 1.5 * Math.min(1, (SECONDS - t) / 0.1);
      out[i] =
        0.3 *
        level *
        (Math.sin(2 * Math.PI * 165 * t) +
          0.5 * Math.sin(2 * Math.PI * 330 * t) +
          0.2 * Math.sin(2 * Math.PI * 495 * t));
    }
  }
  return out;
}

export function Flux() {
  const [kind, setKind] = useState<Sound>('second');
  const stage = useStage();
  const { samples, curve, starts } = useMemo(() => {
    const samples = makeSound(kind);
    const curve = spectralFlux(samples, RATE, { size: 1024, hop: 128 });
    return { samples, curve, starts: pickStarts(curve.growth) };
  }, [kind]);
  const x = (t: number) => (t / SECONDS) * FIGURE_WIDTH;
  // Drawn to a fixed scale at least, so that next to nothing also looks like next to nothing.
  const draw = (values: number[], bottom: number, height: number, least: number) => {
    const top = Math.max(...values, least);
    return line(
      values.map((v, i): [number, number] => [x(curve.times[i]!), bottom - (v / top) * height]),
    );
  };
  return (
    <>
      <Choice
        label="Sound"
        options={[
          { value: 'drum', label: 'A drum' },
          { value: 'second', label: 'A note over another' },
          { value: 'hum', label: 'A swelling hum' },
        ]}
        value={kind}
        onPick={setKind}
      />
      <Figure
        height={134}
        label={`Loudness above, growth below. The app finds ${starts.length} start${starts.length === 1 ? '' : 's'}.`}
      >
        <text class="f-text" x="2" y="10">
          How loud it is
        </text>
        <path class="f-curve second" d={draw(curve.loudness, 58, 42, 0.1)} />
        <line class="f-line" x1="0" y1="58" x2={FIGURE_WIDTH} y2="58" />
        <text class="f-text" x="2" y="76">
          What has grown, all frequencies added up
        </text>
        <path class="f-curve" d={draw(curve.growth, 124, 42, 0.05)} />
        <line class="f-line" x1="0" y1="124" x2={FIGURE_WIDTH} y2="124" />
        {starts.map((i) => (
          <path class="f-mark-fill" d={`M${x(curve.times[i]!)} 125l-5 9h10z`} />
        ))}
      </Figure>
      <Readout>
        {starts.length === 0
          ? 'It grows slowly and evenly, so nothing stands out: no start is found.'
          : `Found: ${starts.length === 1 ? 'one start' : `${starts.length} starts`}, marked below.`}
      </Readout>
      <Play onClick={() => playSamples(samples, RATE, { target: stage.open(), gain: 0.8 })}>
        Hear it
      </Play>
    </>
  );
}

const KEY_TUNES = ['five-finger-walk', 'small-waltz', 'grey-morning', 'morning-round'];

export function KeyBars() {
  const [id, setId] = useState(KEY_TUNES[1]!);
  const [open, setOpen] = useState(false);
  const stage = useStage();
  const { score, weights, guesses } = useMemo(() => {
    const score = parseScore(BUILT_IN_TUNES.find((t) => t.id === id)!.abc);
    const weights = noteWeights(score.notes.map((n) => ({ midi: n.midi, length: n.durTicks })));
    return { score, weights, guesses: rankKeys(weights) };
  }, [id]);
  const top = Math.max(...weights);
  return (
    <>
      <Choice
        label="Tune"
        options={KEY_TUNES.map((t, i) => ({ value: t, label: `Tune ${i + 1}` }))}
        value={id}
        onPick={(next) => {
          setId(next);
          setOpen(false);
        }}
      />
      <Figure
        height={92}
        label={`How much there is of each note: ${weights.map((w, pc) => `${pitchClassName(pc)} ${Math.round((w / top) * 100)}`).join(', ')}`}
      >
        {weights.map((w, pc) => (
          <>
            <rect
              class={`f-bar${open && pc === guesses[0]!.pc ? ' now' : ''}`}
              x={8 + pc * 29}
              y={74 - (w / top) * 68}
              width="20"
              height={(w / top) * 68}
            />
            <text class="f-text" x={18 + pc * 29} y="88" text-anchor="middle">
              {pitchClassName(pc)}
            </text>
          </>
        ))}
        <line class="f-line" x1="4" y1="74" x2="356" y2="74" />
      </Figure>
      <Readout>
        {open
          ? `The closest pattern is ${keyLabel(guesses[0]!.pc, guesses[0]!.mode)}, and then ${keyLabel(guesses[1]!.pc, guesses[1]!.mode)}.`
          : 'Which note is home?'}
      </Readout>
      <div class="row">
        <Play
          onClick={() => {
            const beat = 60 / score.tempoBpm / TICKS_PER_QUARTER;
            playSequence(
              score.melody.map((n) => ({
                at: n.startTick * beat,
                dur: n.durTicks * beat * 0.92,
                midi: n.midi,
              })),
              { target: stage.open() },
            );
          }}
        >
          Play the tune
        </Play>
        <button type="button" onClick={() => setOpen(true)} disabled={open}>
          Show the answer
        </button>
      </div>
    </>
  );
}

export function Squeeze() {
  const [sum, setSum] = useState(0);
  const x = (s: number) => 24 + ((s + 6) / 12) * 326;
  const y = (p: number) => 84 - p * 72;
  const curve = Array.from({ length: 121 }, (_, i): [number, number] => {
    const s = -6 + i / 10;
    return [x(s), y(chanceOf(s))];
  });
  return (
    <>
      <Slider
        label={`The sum is ${sum.toFixed(1)}`}
        min={-6}
        max={6}
        step={0.5}
        value={sum}
        onInput={setSum}
      />
      <Figure
        height={104}
        label={`A sum of ${sum} becomes a chance of ${(chanceOf(sum) * 100).toFixed(1)} percent`}
      >
        {[0, 0.5, 1].map((p) => (
          <>
            <line class="f-line" x1="24" y1={y(p)} x2="350" y2={y(p)} />
            <text class="f-text" x="20" y={y(p) + 4} text-anchor="end">
              {p * 100}
            </text>
          </>
        ))}
        {[-6, -4, -2, 0, 2, 4, 6].map((s) => (
          <text class="f-text" x={x(s)} y="100" text-anchor="middle">
            {s}
          </text>
        ))}
        <path class="f-curve" d={line(curve)} />
        <circle class="f-dot now" cx={x(sum)} cy={y(chanceOf(sum))} r="5" />
      </Figure>
      <Readout>
        A sum of {sum.toFixed(1)} means a chance of {(chanceOf(sum) * 100).toFixed(1)} percent.
      </Readout>
    </>
  );
}

const SEEN = 20;
const HIDDEN = 400;

const MOST_NUMBERS = 19;

/**
 * Verdicts by coin toss, random numbers about each song, and how a model does
 * on the songs it was fitted to and on others. The seed settles the songs and
 * the verdicts; `numbers` only says how much of each song the model is shown.
 */
export function coinTossTrial(numbers: number, seed: number): { seen: number; hidden: number } {
  const roll = dice(seed);
  const song = () => Array.from({ length: MOST_NUMBERS }, () => roll() * 2 - 1).slice(0, numbers);
  const make = (n: number) => ({
    rows: Array.from({ length: n }, song),
    liked: Array.from({ length: n }, () => roll() < 0.5),
  });
  const seen = make(SEEN);
  const hidden = make(HIDDEN);
  const model = fitTaste(seen.rows, seen.liked, { ridge: 0.001 });
  return {
    seen: shareRight(model, seen.rows, seen.liked),
    hidden: shareRight(model, hidden.rows, hidden.liked),
  };
}

export function HiddenTest() {
  const [numbers, setNumbers] = useState(2);
  const [toss, setToss] = useState(1);
  const result = useMemo(() => coinTossTrial(numbers, toss), [numbers, toss]);
  const bar = (label: string, share: number, testid: string) => (
    <div class="bar-row">
      <span>{label}</span>
      <span class="meter" data-testid={testid} data-share={share.toFixed(3)}>
        <span style={{ width: `${share * 100}%` }} />
      </span>
      <b>{Math.round(share * 100)}%</b>
    </div>
  );
  return (
    <>
      <Slider
        label={`${numbers} random number${numbers === 1 ? '' : 's'} about each song`}
        min={1}
        max={MOST_NUMBERS}
        value={numbers}
        onInput={setNumbers}
      />
      <div class="bar-rows">
        {bar(`The ${SEEN} songs it was fitted to`, result.seen, 'share-seen')}
        {bar(`${HIDDEN} songs it has never seen`, result.hidden, 'share-hidden')}
      </div>
      <Readout>
        Right on {Math.round(result.seen * SEEN)} of the {SEEN} it has seen, and on{' '}
        {Math.round(result.hidden * 100)} in 100 of the others.
      </Readout>
      <button type="button" onClick={() => setToss(toss + 1)}>
        Toss the coins again
      </button>
    </>
  );
}

/**
 * What the app's own schedule makes of something that was right at every
 * review so far, for a learner who practises once a day: the chance of recall
 * after any number of days, and how many days the app would wait.
 */
export function forecast(
  scheduler: Scheduler,
  reviews: number,
): { recallAfter: (days: number) => number; nextIn: number } {
  const start = new Date(2026, 0, 1, 10).getTime();
  const at = (day: number) => new Date(start + day * 86_400_000);
  let card = scheduler.newCard(at(0));
  let last = 0;
  let next = 0;
  for (let i = 0; i < reviews; i += 1) {
    last = next;
    card = scheduler.review(card, 3, at(last));
    do next += 1;
    while (!scheduler.isDue(card, at(next)));
  }
  return { recallAfter: (days) => scheduler.recall(card, at(last + days)), nextIn: next - last };
}

export function Forgetting() {
  const [reviews, setReviews] = useState(1);
  const [days, setDays] = useState(1);
  const { recallAfter, nextIn } = forecast(learner().scheduler, reviews);
  const recall = recallAfter(days);
  const x = (d: number) => 26 + (d / 60) * 326;
  const y = (p: number) => 84 - p * 74;
  return (
    <>
      <Slider
        label={`Right at ${reviews} review${reviews === 1 ? '' : 's'} so far`}
        min={1}
        max={6}
        value={reviews}
        onInput={setReviews}
      />
      <Slider
        label={`${days} day${days === 1 ? '' : 's'} since the last one`}
        min={0}
        max={60}
        value={days}
        onInput={setDays}
      />
      <Figure
        height={102}
        label={`The chance of recall over sixty days after ${reviews} reviews. After ${days} days it is ${(recall * 100).toFixed(0)} percent.`}
      >
        {[0, 0.5, 1].map((p) => (
          <>
            <line class="f-line" x1="26" y1={y(p)} x2="352" y2={y(p)} />
            <text class="f-text" x="22" y={y(p) + 4} text-anchor="end">
              {p * 100}
            </text>
          </>
        ))}
        {[0, 20, 40, 60].map((d) => (
          <text class="f-text" x={x(d)} y="99" text-anchor="middle">
            {d === 0 ? 'day 0' : d}
          </text>
        ))}
        <path
          class="f-curve"
          d={line(
            Array.from({ length: 121 }, (_, i): [number, number] => [
              x(i / 2),
              y(recallAfter(i / 2)),
            ]),
          )}
        />
        <line class="f-mark" x1={x(nextIn)} y1={y(0)} x2={x(nextIn)} y2={y(recallAfter(nextIn))} />
        <circle class="f-dot now" cx={x(days)} cy={y(recall)} r="5" />
      </Figure>
      <Readout>
        Predicted chance of recall: {(recall * 100).toFixed(0)} percent. The app would ask again
        after {nextIn} day{nextIn === 1 ? '' : 's'}, at the upright line.
      </Readout>
    </>
  );
}
