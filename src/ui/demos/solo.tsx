// Demonstrations about a solo voice: how its notes show themselves, what lies
// between the keys of a piano, and the flips of a tahrir. A plain tone stands
// in for the voice, and what is found in it is found by the app's own ear.

import { useMemo, useState } from 'preact/hooks';
import { listed } from '../../app/format';
import { audio, playSamples } from '../../audio/engine';
import { dice } from '../../engine/random';
import { STEP } from '../../engine/solo/fine';
import { apart } from '../../engine/solo/flips';
import { besidePiano, centsFrom, rungsOf } from '../../engine/solo/heights';
import { heldIn } from '../../engine/solo/notes';
import { toneOf } from '../../engine/solo/tone';
import type { VoicePoint } from '../../engine/voice/line';
import { Ladder } from '../../features/solo/Ladder';
import { nameOf } from '../../features/solo/Picture';
import { BETWEEN } from '../../features/solo/words';
import { Choice, Figure, FIGURE_WIDTH, line, Play, Readout, Slider, useStage } from './kit';

/** The home note of all of them. */
const HOME = 50;
const LEVEL = 0.5;

/** A height for every moment, in cents above the home note, as the line of a voice. */
const lineFrom = (seconds: number, cents: (t: number) => number): VoicePoint[] =>
  Array.from({ length: Math.floor((seconds * 1000) / STEP) }, (_, i) => ({
    ms: i * STEP,
    midi: HOME + cents((i * STEP) / 1000) / 100,
    level: LEVEL,
  }));

// ---- how the notes of a voice show themselves -------------------------------------------------

/** What is sung: heights in cents above the home note, each with the seconds it is held. */
const SUNG = [
  [0, 0.6],
  [210, 0.8],
  [347, 1.2],
  [210, 0.4],
  [347, 1],
  [498, 1],
  [347, 0.7],
  [210, 0.5],
  [0, 1.2],
  [210, 0.4],
  [347, 1.1],
  [498, 0.6],
  [347, 0.8],
  [210, 0.5],
  [0, 1.5],
] as const;
/** The slide from one to the next, in seconds, and how far each of them strays, in cents to either side. */
const SLIDE = 0.14;
const STRAY = 12;
const ALL = SUNG.reduce((sum, [, seconds]) => sum + seconds + SLIDE, -SLIDE);

/** A made-up tune that comes back to the same few heights, and never quite the same. */
export function comingBack(): VoicePoint[] {
  const roll = dice(9);
  const heights = SUNG.map(([cents]) => cents + (roll() + roll() - 1) * STRAY);
  return lineFrom(ALL, (t) => {
    let from = 0;
    for (const [i, [, seconds]] of SUNG.entries()) {
      const to = from + seconds;
      if (t <= to || i === SUNG.length - 1) return heights[i]!;
      if (t < to + SLIDE) {
        const share = (1 - Math.cos((Math.PI * (t - to)) / SLIDE)) / 2;
        return heights[i]! + share * (heights[i + 1]! - heights[i]!);
      }
      from = to + SLIDE;
    }
    return 0;
  });
}

/** The heights it is held at in its first seconds, in cents above the home note. */
export const heldSoFar = (points: readonly VoicePoint[], seconds: number): number[] =>
  rungsOf(heldIn(points.filter(({ ms }) => ms < seconds * 1000))).map(({ midi }) =>
    centsFrom(HOME, midi),
  );

/** The heaps are so many cents wide, and what lies no further from the home note than this is the home note. */
const HEAP = 20;
const NEAR = 5;

export function Heaps() {
  const [seconds, setSeconds] = useState(3);
  const stage = useStage();
  const points = useMemo(comingBack, []);
  const heard = points.filter(({ ms }) => ms < seconds * 1000);
  const found = useMemo(() => heldSoFar(points, seconds), [seconds]);
  const heaps = new Map<number, number>();
  for (const { midi } of heard) {
    const heap = Math.round(((midi - HOME) * 100) / HEAP);
    heaps.set(heap, (heaps.get(heap) ?? 0) + STEP / 1000);
  }
  const y = (cents: number) => 168 - cents * 0.29;
  const x = (ms: number) => 34 + (ms / 1000 / ALL) * 190;
  const all = Math.ceil(ALL);
  const isAll = seconds >= all;
  return (
    <>
      <Slider
        label={
          isAll ? 'All of it' : `The first ${seconds === 1 ? 'second' : `${seconds} seconds`} of it`
        }
        min={1}
        max={all}
        value={seconds}
        onInput={(next) => {
          stage.stop();
          setSeconds(next);
        }}
      />
      <Figure
        height={184}
        label={`On the left the line of a voice, on the right how long it stayed at each height. After ${seconds} seconds there are heaps at ${found.join(', ')} cents above the home note.`}
      >
        {[0, 100, 200, 300, 400, 500].map((key) => (
          <>
            <line class="f-line" x1="34" x2={FIGURE_WIDTH} y1={y(key)} y2={y(key)} />
            <text class="f-text" x="28" y={y(key) + 4} text-anchor="end">
              {key}
            </text>
          </>
        ))}
        <path
          class="f-curve"
          d={line(
            heard
              .filter((_, i) => i % 4 === 0)
              .map(({ ms, midi }): [number, number] => [x(ms), y((midi - HOME) * 100)]),
          )}
        />
        {[...heaps].map(([heap, long]) => (
          <rect class="f-bar" x="236" width={long * 28} y={y((heap + 0.5) * HEAP)} height="5" />
        ))}
      </Figure>
      <Readout>
        The heights it stays at:{' '}
        {listed(found.map((cents) => (Math.abs(cents) <= NEAR ? 'home' : nameOf(0, cents / 100))))}.
      </Readout>
      <Play
        onClick={() => {
          const { sampleRate } = audio();
          const sound = toneOf(heard, Math.min(seconds, ALL), sampleRate);
          playSamples(sound, sampleRate, { target: stage.open(), gain: 0.5 });
        }}
      >
        Hear {isAll ? 'all of it' : seconds === 1 ? 'this second' : `these ${seconds} seconds`}
      </Play>
    </>
  );
}

// ---- beside the keys of a piano ---------------------------------------------------------------

/** One master's heights in the mode called shur, in cents above the home note (Shafiei, 2021). */
export const MASTERS = [0, 210, 347, 498, 696, 836, 985, 1190];
/** Those of them that a piano has no key for. */
export const BETWEEN_KEYS = MASTERS.filter((cents) => Math.abs(besidePiano(cents).off) >= BETWEEN);

export function BesideKeys() {
  const rungs = MASTERS.map((cents) => {
    const midi = HOME + cents / 100;
    return { midi, share: 1, spread: 0, from: midi, to: midi };
  });
  return <Ladder rungs={rungs} home={HOME} moved={0} />;
}

// ---- flips, and a vibrato beside them ---------------------------------------------------------

/** So many flips: the high note of each lasts so long, in ms, lies so far up, in half steps, and the next begins after so many ms. */
export const FLIPS = { count: 8, lengthMs: 40, up: 4, everyMs: 165 };
/** So many times a second a voice sways, and so far to either side, in cents (Prame, 1994 and 1997). */
export const SWAY = { rate: 6, cents: 71 };
type Kind = 'flips' | 'sway';
const LASTS = 1.5;
const FIRST = 140;
/** The voice is up, or down again, within so many ms. */
const AT_ONCE = 6;
const SPEEDS = [
  { value: 1, label: 'As it is sung' },
  { value: 0.5, label: 'Half as fast' },
  { value: 0.25, label: 'A quarter as fast' },
] as const;

/** One held note, with flips or with a vibrato on it, at a speed. */
export function heldWith(kind: Kind, speed = 1): VoicePoint[] {
  return lineFrom(LASTS / speed, (t) => {
    const ms = t * speed * 1000;
    if (kind === 'sway') return SWAY.cents * Math.sin((2 * Math.PI * SWAY.rate * ms) / 1000);
    const flip = Math.min(FLIPS.count - 1, Math.floor((ms - FIRST) / FLIPS.everyMs));
    const since = ms - FIRST - flip * FLIPS.everyMs;
    if (flip < 0 || since > FLIPS.lengthMs + AT_ONCE) return 0;
    return (
      100 * FLIPS.up * Math.min(1, since / AT_ONCE, (FLIPS.lengthMs + AT_ONCE - since) / AT_ONCE)
    );
  });
}

export function FlipsDemo() {
  const [kind, setKind] = useState<Kind>('flips');
  const [speed, setSpeed] = useState<number>(1);
  const stage = useStage();
  const points = useMemo(() => heldWith(kind, speed), [kind, speed]);
  const found = useMemo(() => apart(heldWith(kind)).flips.length, [kind]);
  const change =
    <T,>(set: (next: T) => void) =>
    (next: T) => {
      stage.stop();
      set(next);
    };
  const y = (cents: number) => 84 - cents * 0.15;
  const long = Math.round(FLIPS.lengthMs / speed);
  return (
    <>
      <Choice
        label="On the held note"
        options={[
          { value: 'flips', label: 'Flips' },
          { value: 'sway', label: 'Vibrato' },
        ]}
        value={kind}
        onPick={change(setKind)}
      />
      <Choice label="Speed" options={SPEEDS} value={speed} onPick={change(setSpeed)} />
      <Figure
        height={108}
        label={`A second and a half of a held note ${kind === 'flips' ? 'with flips: it jumps up and falls back at once' : 'with a vibrato: it sways up and down'}.`}
      >
        <line class="f-line" x1="0" x2={FIGURE_WIDTH} y1={y(0)} y2={y(0)} />
        <path
          class="f-curve"
          d={line(
            points
              .filter(({ ms }) => ms <= LASTS * 1000)
              .map(({ ms, midi }): [number, number] => [
                (ms / (LASTS * 1000)) * FIGURE_WIDTH,
                y((midi - HOME) * 100),
              ]),
          )}
        />
      </Figure>
      <Readout>
        {kind === 'flips'
          ? `The app’s ear finds ${found} flips. Each high note lasts ${FLIPS.lengthMs} thousandths of a second${speed < 1 ? `, and ${long} at this speed` : ''}.`
          : `The app’s ear finds no flip: the voice glides here, ${SWAY.rate} times a second, and never jumps.`}
      </Readout>
      <Play
        onClick={() => {
          const { sampleRate } = audio();
          const sound = toneOf(points, LASTS / speed, sampleRate);
          playSamples(sound, sampleRate, { target: stage.open(), gain: 0.5 });
        }}
      >
        Hear it
      </Play>
    </>
  );
}
