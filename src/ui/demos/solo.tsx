// Demonstrations about a solo voice: how its notes show themselves, what lies
// between the keys of a piano, and tahrir beside vibrato. A plain tone stands in
// for the voice, and what is found in it is found by the app's own ear. They
// belong to lessons that are read in Farsi, and speak both languages.

import { useMemo, useState } from 'preact/hooks';
import { digits, inWords, named, signed, type Both } from '../../app/farsi';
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
import { BETWEEN } from '../../features/solo/words';
import { Named, spoken } from '../farsi';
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

/** What is sung, a little of shur: heights in cents above the home note, each with the seconds it is held. */
const SUNG = [
  [-210, 0.6],
  [0, 1.2],
  [137, 1.2],
  [0, 0.4],
  [137, 1],
  [288, 1],
  [137, 0.7],
  [0, 1.1],
  [-210, 0.7],
  [0, 0.4],
  [137, 1.1],
  [288, 0.6],
  [137, 0.8],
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

const placeOf = (cents: number): Both =>
  Math.abs(cents) <= NEAR
    ? ['خانه', 'home']
    : [signed(cents), `${cents > 0 ? '+' : '−'}${Math.abs(cents)}`];
const placesOf = (all: readonly number[]): Both => [
  named(all.map((cents) => placeOf(cents)[0])),
  listed(all.map((cents) => placeOf(cents)[1])),
];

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
  const y = (cents: number) => 107 - cents * 0.29;
  const x = (ms: number) => 38 + (ms / 1000 / ALL) * 190;
  const all = Math.ceil(ALL);
  const isAll = seconds >= all;
  const inFarsi = inWords(seconds);
  const places = placesOf(found);
  return (
    <>
      <Slider
        label={
          <Named
            of={
              isAll
                ? ['همه‌اش', 'All of it']
                : seconds === 1
                  ? ['ثانیهٔ اول', 'The first second of it']
                  : [`${inFarsi} ثانیهٔ اول`, `The first ${seconds} seconds of it`]
            }
          />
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
        label={spoken([
          `سمت چپ خط صداست، و سمت راست این‌که روی هر نت چقدر مانده است. بعد از ${inFarsi} ثانیه تپه‌ها اینجا هستند: ${places[0]}.`,
          `On the left the line of a voice, on the right how long it stayed at each height. After ${seconds} seconds there are heaps at: ${places[1]}.`,
        ])}
      >
        {[-200, -100, 0, 100, 200, 300].map((key) => (
          <>
            <line class="f-line" x1="38" x2={FIGURE_WIDTH} y1={y(key)} y2={y(key)} />
            <text class="f-text" x="32" y={y(key) + 4} text-anchor="end">
              {placeOf(key)[0]}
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
          <rect class="f-bar" x="238" width={long * 28} y={y((heap + 0.5) * HEAP)} height="5" />
        ))}
      </Figure>
      <Readout>
        <Named
          of={[`جاهایی که صدا می‌ماند: ${places[0]}.`, `Where the voice stays: ${places[1]}.`]}
          isSentence
        />
      </Readout>
      <Play
        onClick={() => {
          const { sampleRate } = audio();
          const sound = toneOf(heard, Math.min(seconds, ALL), sampleRate);
          playSamples(sound, sampleRate, { target: stage.open(), gain: 0.5 });
        }}
      >
        <Named
          of={
            isAll
              ? ['همه‌اش را بشنو', 'Hear all of it']
              : seconds === 1
                ? ['این یک ثانیه را بشنو', 'Hear this second']
                : [`این ${inFarsi} ثانیه را بشنو`, `Hear these ${seconds} seconds`]
          }
        />
      </Play>
    </>
  );
}

// ---- beside the keys of a piano ---------------------------------------------------------------

/**
 * Mahmud Karimi's heights around home in shur, in cents above it (Shafiei, 2021). His table counts
 * them from C, the note under home. Home is D, 210 cents above it.
 */
export const MASTERS = [-210, 0, 137, 288, 486];
/** Those of them that a piano has no key for. */
export const BETWEEN_KEYS = MASTERS.filter((cents) => Math.abs(besidePiano(cents).off) >= BETWEEN);

export function BesideKeys() {
  const rungs = MASTERS.map((cents) => {
    const midi = HOME + cents / 100;
    return { midi, share: 1, spread: 0, from: midi, to: midi };
  });
  return <Ladder rungs={rungs} home={HOME} moved={0} />;
}

// ---- tahrir, and vibrato beside it ------------------------------------------------------------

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
  { value: 1, label: <Named of={['همان‌طور که می‌خوانند', 'As it is sung']} /> },
  { value: 0.5, label: <Named of={['نصف', 'Half']} /> },
  { value: 0.25, label: <Named of={['یک‌چهارم', 'A quarter']} /> },
];

/** One held note, with flips or with vibrato on it, at a speed. */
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
        label={spoken(['روی نتِ کشیده', 'On the held note'])}
        options={[
          { value: 'flips', label: <Named of={['تحریر', 'Tahrir']} /> },
          { value: 'sway', label: <Named of={['ویبراتو', 'Vibrato']} /> },
        ]}
        value={kind}
        onPick={change(setKind)}
      />
      <Choice
        label={spoken(['با چه سرعتی', 'How fast'])}
        options={SPEEDS}
        value={speed}
        onPick={change(setSpeed)}
      />
      <Figure
        height={108}
        label={spoken(
          kind === 'flips'
            ? [
                'یک ثانیه و نیم از یک نتِ کشیده با تحریر: صدا بالا می‌پرد و درجا برمی‌گردد.',
                'A second and a half of a held note with tahrir: the voice jumps up and is back at once.',
              ]
            : [
                'یک ثانیه و نیم از یک نتِ کشیده با ویبراتو: صدا آرام بالا و پایین می‌رود.',
                'A second and a half of a held note with vibrato: the voice sways up and down.',
              ],
        )}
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
        <Named
          of={
            kind === 'flips'
              ? [
                  `${inWords(found)} تکیه پیدا شد. هر نتِ بالا ${digits(FLIPS.lengthMs)} هزارم ثانیه می‌ماند${speed < 1 ? `، و با این سرعت ${digits(long)} هزارم` : ''}.`,
                  `${found} leaps were found. Each high note lasts ${FLIPS.lengthMs} thousandths of a second${speed < 1 ? `, and ${long} at this speed` : ''}.`,
                ]
              : [
                  `هیچ تکیه‌ای پیدا نشد: اینجا صدا ثانیه‌ای ${inWords(SWAY.rate)} بار می‌لغزد و هیچ‌وقت نمی‌پرد.`,
                  `No leap was found: here the voice glides, ${SWAY.rate} times a second, and never jumps.`,
                ]
          }
          isSentence
        />
      </Readout>
      <Play
        onClick={() => {
          const { sampleRate } = audio();
          const sound = toneOf(points, LASTS / speed, sampleRate);
          playSamples(sound, sampleRate, { target: stage.open(), gain: 0.5 });
        }}
      >
        <Named of={['بشنو', 'Hear it']} />
      </Play>
    </>
  );
}
