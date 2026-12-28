// Demonstrations about singing: what the breath does to a note, how the ear
// fetches it back, and which part of a syllable falls on the beat.

import { useMemo, useState } from 'preact/hooks';
import { audio, playSamples } from '../../audio/engine';
import { dice } from '../../engine/random';
import { vowelLevels, vowelSound } from '../../engine/voice/vowels';
import {
  Choice,
  clicksAt,
  FIGURE_WIDTH,
  Figure,
  line,
  Play,
  Readout,
  Slider,
  useHeldTone,
  useStage,
  useSwitch,
} from './kit';

// ---- breath and pitch -------------------------------------------------------------------------

/** The note at the push it is meant for, and what one more centimetre of water does to it, in hertz. */
const REST = { cm: 8, hz: 130.8 };
export const HZ_PER_CM = 4;
/** Twice the push makes a voice about ten decibels louder. */
const DB_PER_DOUBLING = 10;

/** What a push of the breath makes of a note while the folds are left as they are. */
export function underPush(cm: number): { hz: number; cents: number; loudness: number } {
  const hz = REST.hz + HZ_PER_CM * (cm - REST.cm);
  return {
    hz,
    cents: 1200 * Math.log2(hz / REST.hz),
    loudness: 10 ** ((DB_PER_DOUBLING * Math.log2(cm / REST.cm)) / 20),
  };
}

const VOWEL = vowelLevels(REST.hz);

export function BreathPush() {
  const [cm, setCm] = useState(REST.cm);
  const [on, turn] = useSwitch();
  const { hz, cents, loudness } = underPush(cm);
  useHeldTone(hz, on, 0.9 * loudness, VOWEL);
  const surface = 24;
  const depth = surface + cm * 7;
  const y = (c: number) => 76 - (c / 250) * 62;
  const off = Math.round(cents);
  return (
    <>
      <Slider
        label={`The end of the straw is ${cm} cm under water`}
        min={4}
        max={12}
        step={0.5}
        value={cm}
        onInput={setCm}
      />
      <Figure
        height={150}
        label={`A straw ${cm} centimetres under water, and beside it the note: ${hz.toFixed(0)} hertz.`}
      >
        {/* The glass, the water, and the straw with its bubbles. */}
        <path class="f-mark" d="M22 8V142H118V8" />
        <path class="f-area" d={`M23 ${surface}H117V141H23Z`} />
        <path class="f-string" d={`M70 0V${depth}`} />
        {[0, 1, 2].map((n) => (
          <circle class="f-ring" cx={79 + (n % 2) * 9} cy={depth - 6 - n * 13} r={3 + n * 0.7} />
        ))}
        {[-200, -100, 0, 100, 200].map((c) => (
          <>
            <line
              class={`f-line${c === 0 ? ' strong' : ''}`}
              x1={170}
              x2={292}
              y1={y(c)}
              y2={y(c)}
            />
            <text class="f-text" x={298} y={y(c) + 4}>
              {c === 0 ? 'the note' : `${c > 0 ? '+' : '−'}${Math.abs(c)} cents`}
            </text>
          </>
        ))}
        <circle class="f-dot now" cx={231} cy={y(cents)} r={7} />
      </Figure>
      <Readout>
        {hz.toFixed(0)} vibrations a second:{' '}
        {off === 0
          ? 'the note it is meant to be.'
          : `${Math.abs(off)} cents ${off > 0 ? 'higher, and louder.' : 'lower, and softer.'}`}
      </Readout>
      <Play isOn={on} onClick={turn}>
        Sound the note
      </Play>
    </>
  );
}

// ---- the ear in the loop ----------------------------------------------------------------------

/** How strongly the voice goes back for what the ear hears, as a share of the miss a second. */
const PULL = { none: 0, gentle: 1.7, hard: 8.4 } as const;
type Pull = keyof typeof PULL;
/** How long it takes from hearing to moving, in seconds. */
export const EAR_DELAY = 0.2;
const HOLD = 6;
const STEP = 0.01;

/**
 * A held note, in cents from where it should be, every hundredth of a second.
 * Small pushes move it about by chance; the ear hears where it was a fifth of
 * a second ago and moves it against that.
 */
export function heldByEar(pull: Pull, seed = 247): number[] {
  const roll = dice(seed);
  const late = Math.round(EAR_DELAY / STEP);
  const out: number[] = [];
  let at = 0;
  let push = 0;
  for (let i = 0; i < HOLD / STEP; i += 1) {
    // The pushes come and go over some tenths of a second, as breath does.
    push += (roll() - 0.5) * 120 - push * 0.06;
    at += (push - PULL[pull] * (out[i - late] ?? 0)) * STEP;
    out.push(at);
  }
  return out;
}

export function EarLoop() {
  const [pull, setPull] = useState<Pull>('gentle');
  const stage = useStage();
  const held = useMemo(() => heldByEar(pull), [pull]);
  const y = (c: number) => 60 - Math.max(-1.12, Math.min(1.12, c / 200)) * 50;
  const x = (i: number) => (i / held.length) * FIGURE_WIDTH;
  const mean = held.reduce((sum, c) => sum + Math.abs(c), 0) / held.length;
  const most = Math.max(...held.map(Math.abs));
  const sound = () => {
    const rate = audio().sampleRate;
    const samples = vowelSound(
      (t) => 174.6 * 2 ** (held[Math.min(held.length - 1, Math.floor(t / STEP))]! / 1200),
      HOLD,
      rate,
    );
    playSamples(samples, rate, { target: stage.open(), gain: 0.5 });
  };
  return (
    <>
      <Choice
        label="The ear"
        options={[
          { value: 'none', label: 'No ear' },
          { value: 'gentle', label: 'Corrects gently' },
          { value: 'hard', label: 'Corrects too hard' },
        ]}
        value={pull}
        onPick={(next) => {
          stage.stop();
          setPull(next);
        }}
      />
      <Figure
        height={120}
        label={`A held note over ${HOLD} seconds. On average it is ${mean.toFixed(0)} cents from where it should be, at most ${most.toFixed(0)}.`}
      >
        <rect class="f-area" x="0" width={FIGURE_WIDTH} y={y(50)} height={y(-50) - y(50)} />
        <path class="f-curve" d={line(held.map((c, i): [number, number] => [x(i), y(c)]))} />
        <text class="f-text" x="4" y={y(50) - 4}>
          nearer to this key than to any other
        </text>
      </Figure>
      <Readout>
        {mean.toFixed(0)} cents away on average, {most.toFixed(0)} at the most.
      </Readout>
      <Play onClick={sound}>Hear {HOLD} seconds of it</Play>
    </>
  );
}

// ---- a syllable and the beat ------------------------------------------------------------------

type Syllable = 'key' | 'ah' | 'star';
/** What comes before the vowel of "star", in seconds: the hiss, the closed mouth, the puff. */
const STAR = { s: 0.12, closed: 0.05, puff: 0.03 };
/** From the first sound to the beginning of the pitch, in seconds. */
export const BEFORE_VOWEL: Record<Syllable, number> = {
  key: 0,
  ah: 0,
  star: STAR.s + STAR.closed + STAR.puff,
};
const VOWEL_SECONDS = 0.26;

/** One syllable, or the note of a key, as samples. */
export function syllable(kind: Syllable, sampleRate: number): Float32Array {
  const hz = 164.8;
  const sung = vowelSound(() => hz, VOWEL_SECONDS, sampleRate);
  if (kind === 'ah') return sung;
  if (kind === 'key') {
    // Struck: at its loudest within a few thousandths of a second, and dying away from there.
    return sung.map((_, n) => {
      const t = n / sampleRate;
      const wave =
        Math.sin(2 * Math.PI * hz * 2 * t) +
        0.4 * Math.sin(2 * Math.PI * hz * 4 * t) +
        0.15 * Math.sin(2 * Math.PI * hz * 6 * t);
      return 0.65 * wave * Math.min(1, t / 0.004) * Math.exp(-t / 0.09);
    });
  }
  const before = Math.round(BEFORE_VOWEL.star * sampleRate);
  const out = new Float32Array(before + sung.length);
  const roll = dice(5);
  const [hiss, closed] = [STAR.s * sampleRate, STAR.closed * sampleRate];
  let [a, b] = [0, 0];
  for (let n = 0; n < before; n += 1) {
    const noise = roll() - 0.5;
    // Only the quick changes of the noise are kept: that is what makes it hiss.
    const high = noise - 2 * a + b;
    [a, b] = [noise, a];
    const isPuff = n >= hiss + closed;
    const rise = isPuff
      ? Math.exp(-(n - hiss - closed) / (0.012 * sampleRate)) * 0.35
      : n < hiss
        ? 0.16 * Math.min(1, n / (0.03 * sampleRate), (hiss - n) / (0.015 * sampleRate))
        : 0;
    out[n] = high * rise;
  }
  out.set(sung, before);
  return out;
}

const SYLLABLES: { value: Syllable; label: string }[] = [
  { value: 'key', label: 'A key' },
  { value: 'ah', label: '“ah”' },
  { value: 'star', label: '“star”' },
];
type Placed = 'first' | 'vowel';
const CLICKS = 8;
const BPM = 92;

export function VowelBeat() {
  const [kind, setKind] = useState<Syllable>('star');
  const [placed, setPlaced] = useState<Placed>('first');
  const stage = useStage();
  const RATE = 16_000;
  const loudness = useMemo(() => {
    const samples = syllable(kind, RATE);
    const hop = RATE / 200;
    return Array.from({ length: Math.floor(samples.length / hop) }, (_, i) => {
      const slice = samples.subarray(i * hop, (i + 1) * hop);
      return Math.sqrt(slice.reduce((sum, x) => sum + x * x, 0) / slice.length);
    });
  }, [kind]);
  const before = BEFORE_VOWEL[kind];
  const starts = placed === 'first' ? 0 : -before;
  const pitchAt = Math.round((starts + before) * 1000);
  const x = (seconds: number) => 130 + seconds * 420;
  const top = Math.max(...loudness);
  const shape = loudness.map((v, i): [number, number] => [
    x(starts + i / 200),
    86 - Math.sqrt(v / top) * 60,
  ]);
  const play = () => {
    const target = stage.open();
    const { sampleRate } = audio();
    const start = clicksAt(BPM, CLICKS, 4, { startIn: 0.4, target });
    const samples = syllable(kind, sampleRate);
    // Two clicks alone, to have the beat before anything is sung on it.
    for (let i = 2; i < CLICKS; i += 1)
      playSamples(samples, sampleRate, {
        when: start + (i * 60) / BPM + starts,
        target,
        gain: 0.55,
      });
  };
  const change =
    <T,>(set: (next: T) => void) =>
    (next: T) => {
      stage.stop();
      set(next);
    };
  return (
    <>
      <Choice label="Sound" options={SYLLABLES} value={kind} onPick={change(setKind)} />
      <Choice
        label="What falls on the click"
        options={[
          { value: 'first', label: 'Its beginning on the click' },
          { value: 'vowel', label: 'Its pitch on the click' },
        ]}
        value={placed}
        onPick={change(setPlaced)}
      />
      <Figure
        height={112}
        label={`How loud the sound is around one click. Its pitch begins ${pitchAt === 0 ? 'on the click' : `${pitchAt} thousandths of a second after the click`}.`}
      >
        <path
          class="f-area"
          d={`${line([[shape[0]![0], 86], ...shape, [shape.at(-1)![0], 86]])}Z`}
        />
        <line class="f-line" x1="0" x2={FIGURE_WIDTH} y1="86" y2="86" />
        <line class="f-mark" x1={x(0)} x2={x(0)} y1="8" y2="94" />
        <text class="f-text" x={x(0) + 4} y="16">
          the click
        </text>
        <path class="f-mark-fill" d={`M${x(starts + before)} 88l-6 11h12z`} />
        <text class="f-text" x={x(starts + before) + 9} y="104">
          the pitch begins
        </text>
      </Figure>
      <Readout>
        {pitchAt === 0
          ? `The pitch begins on the click${starts < 0 ? `, and the sound ${Math.round(before * 1000)} thousandths of a second before it` : ''}.`
          : `The sound begins on the click, and its pitch ${pitchAt} thousandths of a second later.`}
      </Readout>
      <Play onClick={play}>Hear it with the clicks</Play>
    </>
  );
}
