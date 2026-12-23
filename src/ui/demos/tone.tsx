// Demonstrations about a single tone: what it is, how high it is, and what
// gives it its colour.

import { useMemo, useState } from 'preact/hooks';
import { audio, playHarmonics, playSamples } from '../../audio/engine';
import { balancePoint } from '../../engine/dsp/spectrum';
import { noteName } from '../../engine/music/notes';
import { hzToMidi, nearestNote } from '../../engine/music/pitch';
import {
  Choice,
  FIGURE_WIDTH,
  Figure,
  Play,
  Readout,
  Slider,
  line,
  useHeldTone,
  useStage,
  useSwitch,
} from './kit';

/** Short clicks at a rate that may change while they run. */
function clickTrain(seconds: number, sampleRate: number, rateAt: (t: number) => number) {
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const width = Math.round(0.0009 * sampleRate);
  let phase = 1;
  for (let i = 0; i < out.length; i += 1) {
    phase += rateAt(i / sampleRate) / sampleRate;
    if (phase < 1) continue;
    phase -= 1;
    for (let j = 0; j < width && i + j < out.length; j += 1)
      out[i + j]! += 0.8 * Math.sin((Math.PI * j) / width);
  }
  return out;
}

export function ClickTrain() {
  const [position, setPosition] = useState(8);
  const stage = useStage();
  // An even slider for the ear: equal movements multiply by equal amounts.
  const rate = 2 * 200 ** (position / 100);
  const shown = 0.25;
  const count = Math.max(1, Math.ceil(rate * shown));
  const play = (seconds: number, rateAt: (t: number) => number) =>
    playSamples(clickTrain(seconds, audio().sampleRate, rateAt), audio().sampleRate, {
      target: stage.open(),
      gain: 0.5,
    });
  return (
    <>
      <Slider
        label={`${rate < 10 ? rate.toFixed(1) : rate.toFixed(0)} clicks a second`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
      />
      <Figure height={52} label={`The clicks in a quarter of a second: ${count} of them`}>
        <line class="f-line" x1="10" y1="40" x2="350" y2="40" />
        {Array.from({ length: count }, (_, i) => (
          <line
            class="f-mark"
            x1={12 + (i / rate / shown) * 336}
            y1="12"
            x2={12 + (i / rate / shown) * 336}
            y2="40"
          />
        ))}
      </Figure>
      <Readout>
        The clicks in a quarter of a second.
        {rate >= 30 &&
          ` At this rate they repeat as fast as the note ${noteName(Math.round(hzToMidi(rate)))}.`}
      </Readout>
      <div class="row">
        <Play onClick={() => play(2.5, () => rate)}>Play them</Play>
        <button type="button" onClick={() => play(7, (t) => 2 * 150 ** (t / 7))}>
          From slow to fast
        </button>
      </div>
    </>
  );
}

export function Wave() {
  const [position, setPosition] = useState(33);
  const [size, setSize] = useState(60);
  const [on, turn] = useSwitch();
  const hz = 110 * 8 ** (position / 100);
  useHeldTone(hz, on, (size / 100) ** 2);
  const window = 0.02;
  const points = Array.from({ length: 361 }, (_, i): [number, number] => [
    i,
    50 - 42 * (size / 100) * Math.sin(2 * Math.PI * hz * window * (i / 360)),
  ]);
  return (
    <>
      <Figure
        height={100}
        label={`A wave with ${(hz * window).toFixed(1)} humps, ${size} percent of full height`}
      >
        <line class="f-line" x1="0" y1="50" x2={FIGURE_WIDTH} y2="50" />
        <path class="f-curve" d={line(points)} />
      </Figure>
      <Readout>
        The same 20 thousandths of a second. At {hz.toFixed(0)} Hz it holds{' '}
        {(hz * window).toFixed(1)} repeats.
      </Readout>
      <Slider
        label={`How often: ${hz.toFixed(0)} times a second`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
      />
      <Slider label={`How far: ${size} percent`} min={5} max={100} value={size} onInput={setSize} />
      <Play onClick={turn}>{on ? 'Stop the tone' : 'Sound the tone'}</Play>
    </>
  );
}

export function PitchSlider() {
  const [position, setPosition] = useState(50);
  const [on, turn] = useSwitch();
  const hz = 80 * (1000 / 80) ** (position / 100);
  useHeldTone(hz, on);
  const near = nearestNote(hz);
  return (
    <>
      <Slider
        label={`${hz.toFixed(0)} vibrations a second (Hz)`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
      />
      <Readout>
        Nearest note: {noteName(near.midi)} ({near.cents >= 0 ? '+' : ''}
        {near.cents.toFixed(0)} cents)
      </Readout>
      <Play onClick={turn}>{on ? 'Stop the tone' : 'Sound the tone'}</Play>
    </>
  );
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function Partials() {
  const [on, setOn] = useState<boolean[]>([true, false, false, false, false, false, false, false]);
  const stage = useStage();
  const base = 220;
  const levels = on.map((yes, i) => (yes ? 1 / (i + 1) : 0));
  const chosen = on.flatMap((yes, i) => (yes ? [i + 1] : []));
  const repeats = chosen.reduce(gcd, 0) * base;
  const power = Math.sqrt(levels.reduce((s, a) => s + a * a, 0)) || 1;
  const points = Array.from({ length: 361 }, (_, i): [number, number] => {
    const t = (i / 360) * 3; // three repeats of the lowest
    const y = levels.reduce((s, a, k) => s + a * Math.sin(2 * Math.PI * (k + 1) * t), 0) / power;
    return [i, 45 - 24 * y];
  });
  return (
    <>
      <div class="row demo-choice" role="group" aria-label="Harmonics">
        {on.map((yes, i) => (
          <button
            type="button"
            class={`chip${yes ? ' on' : ''}`}
            aria-pressed={yes}
            onClick={() => setOn(on.map((v, j) => (j === i ? !v : v)))}
          >
            {base * (i + 1)}
          </button>
        ))}
      </div>
      <Figure height={90} label="The movement of the air with these harmonics together">
        <line class="f-line" x1="0" y1="45" x2={FIGURE_WIDTH} y2="45" />
        <path class="f-curve" d={line(points)} />
      </Figure>
      <Readout>
        {chosen.length === 0
          ? 'Nothing is switched on.'
          : `Together the pattern repeats ${repeats} times a second.`}
      </Readout>
      <div class="row">
        <Play onClick={() => playHarmonics(base, levels, { dur: 1.4, target: stage.open() })}>
          Play this mixture
        </Play>
        <button type="button" onClick={() => setOn(on.map(() => true))}>
          All on
        </button>
      </div>
    </>
  );
}

/** Mixtures of the same family, strongest member 1. */
const RECIPES: { name: string; levels: number[] }[] = [
  { name: 'Strong at the bottom', levels: [1, 0.22, 0.07, 0.03] },
  {
    name: 'Only every other one',
    levels: Array.from({ length: 15 }, (_, i) => (i % 2 === 0 ? 1 / (i + 1) : 0)),
  },
  { name: 'Each weaker than the last', levels: Array.from({ length: 16 }, (_, i) => 1 / (i + 1)) },
  {
    name: 'Strong far up',
    levels: [0.35, 0.5, 0.7, 0.9, 1, 0.92, 0.78, 0.62, 0.5, 0.4, 0.32, 0.25, 0.2, 0.15, 0.1, 0.08],
  },
];

export function Recipes() {
  const stage = useStage();
  return (
    <div class="recipes">
      {RECIPES.map((recipe, i) => (
        <button
          type="button"
          class="recipe"
          data-testid={i === 0 ? 'demo-play' : undefined}
          onClick={() => playHarmonics(220, recipe.levels, { dur: 1.3, target: stage.open() })}
        >
          <svg class="figure" viewBox="0 0 170 60" aria-hidden="true">
            {Array.from({ length: 16 }, (_, k) => {
              const height = 54 * (recipe.levels[k] ?? 0);
              return (
                <rect class="f-bar" x={4 + k * 10.3} y={58 - height} width="6" height={height} />
              );
            })}
            <line class="f-line" x1="0" y1="58" x2="170" y2="58" />
          </svg>
          <span>{recipe.name}</span>
        </button>
      ))}
    </div>
  );
}

export function Brightness() {
  const [position, setPosition] = useState(45);
  const stage = useStage();
  const base = 220;
  const cutoff = 250 * (8000 / 250) ** (position / 100);
  // A string-like family, and a filter that lets through less and less above its limit.
  const levels = Array.from({ length: 24 }, (_, i) => {
    const hz = base * (i + 1);
    return 1 / (i + 1) / Math.sqrt(1 + (hz / cutoff) ** 4);
  });
  const balance = balancePoint(levels, (i) => base * (i + 1))!;
  const top = Math.max(...levels);
  const x = (hz: number) => 6 + (hz / (base * 24.5)) * 348;
  return (
    <>
      <Slider
        label={`The filter lets through up to about ${cutoff.toFixed(0)} Hz`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
      />
      <Figure
        height={92}
        label={`The harmonics of a 220 Hz note through the filter. They balance at ${balance.toFixed(0)} Hz.`}
      >
        {levels.map((level, i) => (
          <rect
            class="f-bar"
            x={x(base * (i + 1)) - 3}
            y={70 - (level / top) * 62}
            width="6"
            height={(level / top) * 62}
          />
        ))}
        <line class="f-line" x1="0" y1="70" x2={FIGURE_WIDTH} y2="70" />
        <path class="f-mark-fill" d={`M${x(balance)} 72l-7 12h14z`} />
      </Figure>
      <Readout>
        The mixture balances at {balance.toFixed(0)} Hz. The note is 220 Hz all the time.
      </Readout>
      <Play onClick={() => playHarmonics(base, levels, { dur: 1.3, target: stage.open() })}>
        Play the note
      </Play>
    </>
  );
}

/**
 * Where the throat and mouth ring for four vowels: averages for men from
 * Peterson and Barney (1952).
 */
const VOWELS: { id: string; label: string; rings: [number, number, number] }[] = [
  { id: 'ee', label: 'ee', rings: [270, 2290, 3010] },
  { id: 'eh', label: 'eh', rings: [530, 1840, 2480] },
  { id: 'ah', label: 'ah', rings: [730, 1090, 2440] },
  { id: 'oo', label: 'oo', rings: [300, 870, 2240] },
];
const RING_WIDTHS = [70, 100, 140];

/** How much of each frequency a throat and mouth with these ringing places let through. */
export function vowelGain(rings: readonly number[], hz: number): number {
  return rings.reduce((gain, f, i) => {
    const width = RING_WIDTHS[i]!;
    return (gain * f * f) / Math.hypot(f * f - hz * hz, hz * width);
  }, 1);
}

export function Formants() {
  const [vowel, setVowel] = useState('ah');
  const stage = useStage();
  const [position, setPosition] = useState(4);
  const midi = 45 + position;
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const rings = VOWELS.find((v) => v.id === vowel)!.rings;
  const count = Math.floor(3600 / hz);
  const levels = useMemo(
    () => Array.from({ length: count }, (_, i) => vowelGain(rings, hz * (i + 1)) / (i + 1)),
    [vowel, midi],
  );
  const x = (f: number) => 6 + (f / 3700) * 348;
  const height = (gain: number) => Math.max(0, Math.min(78, 34 + 20 * Math.log10(gain) * 1.35));
  const mouth = Array.from({ length: 120 }, (_, i): [number, number] => {
    const f = 60 + i * 30;
    return [x(f), 86 - height(vowelGain(rings, f))];
  });
  return (
    <>
      <Choice
        label="Vowel"
        options={VOWELS.map((v) => ({ value: v.id, label: v.label }))}
        value={vowel}
        onPick={setVowel}
      />
      <Slider
        label={`The note: ${noteName(midi)}, ${hz.toFixed(0)} Hz`}
        min={0}
        max={19}
        value={position}
        onInput={setPosition}
      />
      <Figure
        height={96}
        label={`The harmonics of ${noteName(midi)} under the shape that makes the vowel ${vowel}. It rings at ${rings.join(', ')} Hz.`}
      >
        {levels.map((_, i) => {
          const h = height(vowelGain(rings, hz * (i + 1)));
          return <rect class="f-bar" x={x(hz * (i + 1)) - 1.5} y={86 - h} width="3" height={h} />;
        })}
        <path class="f-curve second" d={line(mouth)} />
        <line class="f-line" x1="0" y1="86" x2={FIGURE_WIDTH} y2="86" />
      </Figure>
      <Readout>
        The bars belong to the note, the curve to the mouth. For “{vowel}” it rings near {rings[0]},{' '}
        {rings[1]} and {rings[2]} Hz.
      </Readout>
      <Play
        onClick={() => playHarmonics(hz, levels, { dur: 1.4, vibrato: true, target: stage.open() })}
      >
        Sing it
      </Play>
    </>
  );
}
