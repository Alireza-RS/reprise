// Demonstrations about two or more notes: what they share, how the octave is
// divided, and how strings are cut and tuned.

import { useEffect, useRef, useState } from 'preact/hooks';
import {
  audio,
  goesOn,
  output,
  playChord,
  playHarmonics,
  playHz,
  playNote,
  playSequence,
  soundTime,
} from '../../audio/engine';
import { families, meetings, rubs } from '../../engine/music/harmonics';
import { intervalFor } from '../../engine/music/intervals';
import { noteName } from '../../engine/music/notes';
import { Keyboard } from '../Keyboard';
import { Choice, Figure, Play, Readout, Slider, line, useStage, useSwitch } from './kit';

const BASE = 220;
/** A string-like tone: eight harmonics, each weaker than the one before. */
const PLAIN = Array.from({ length: 8 }, (_, i) => 1 / (i + 1));
const FIFTH_CENTS = 1200 * Math.log2(3 / 2);

const count = (n: number, one: string, many = `${one}s`) =>
  `${n === 0 ? 'no' : n} ${n === 1 ? one : many}`;

type Pair = 'octave' | 'fifth' | 'fourth' | 'third' | 'uneven' | 'semitone';
const PAIRS: { value: Pair; label: string; ratio: number; as: string }[] = [
  { value: 'octave', label: 'Octave', ratio: 2, as: '2 to 1' },
  { value: 'fifth', label: 'Fifth', ratio: 3 / 2, as: '3 to 2' },
  { value: 'fourth', label: 'Fourth', ratio: 4 / 3, as: '4 to 3' },
  { value: 'third', label: 'Major third', ratio: 5 / 4, as: '5 to 4' },
  { value: 'uneven', label: 'Uneven', ratio: Math.SQRT2, as: 'no simple ratio' },
  { value: 'semitone', label: 'Semitone', ratio: 2 ** (1 / 12), as: '1.06 to 1' },
];

/** Two rows of harmonics, with the places where they meet and where they nearly meet. */
export function Overlap(props: { start?: Pair }) {
  const [id, setId] = useState<Pair>(props.start ?? 'octave');
  const stage = useStage();
  const pair = PAIRS.find((p) => p.value === id)!;
  const [low, high] = families([1, pair.ratio], 8.02) as [number[], number[]];
  const met = meetings([low, high]);
  const near = rubs(low, high);
  const x = (f: number) => 4 + (f / 8.25) * 350;
  const play = (which: 'low' | 'high' | 'both') => {
    const how = {
      when: audio().currentTime + 0.05,
      dur: 1.6,
      gain: which === 'both' ? 0.14 : 0.18,
      target: stage.open(),
    };
    if (which !== 'high') playHarmonics(BASE, PLAIN, how);
    if (which !== 'low') playHarmonics(BASE * pair.ratio, PLAIN, how);
  };
  return (
    <>
      <Choice label="Pair of notes" options={PAIRS} value={id} onPick={setId} />
      <Figure
        height={128}
        label={`Harmonics of two notes in the ratio ${pair.as}: ${met.length} of the upper note's ${high.length} fall on one of the lower note's, ${near.length} nearly do`}
      >
        <text class="f-text" x="4" y="10">
          Upper note
        </text>
        <text class="f-text" x="4" y="125">
          Lower note
        </text>
        {high.map((f) => (
          <line class="f-mark" x1={x(f)} y1="16" x2={x(f)} y2="50" />
        ))}
        {low.map((f) => (
          <line class="f-mark second" x1={x(f)} y1="78" x2={x(f)} y2="112" />
        ))}
        {near.map(([a, b]) => (
          <path class="f-rub" d={`M${x(b)} 50l-3 5l6 5l-6 5l6 5L${x(a)} 78`} />
        ))}
        {met.map((m) => (
          <>
            <line class="f-join" x1={x(m.at)} y1="50" x2={x(m.at)} y2="78" />
            <circle class="f-ring" cx={x(m.at)} cy="64" r="6" />
          </>
        ))}
      </Figure>
      <Readout>
        {pair.label}, {pair.as}: of the upper note’s {high.length} lines,{' '}
        {met.length === high.length ? 'every one stands' : `${met.length} stand`} on a line of the
        lower note.
        {near.length > 0 && ` ${count(near.length, 'pair')} nearly meet, and those rub.`}
      </Readout>
      <div class="row">
        <button type="button" onClick={() => play('low')}>
          Lower
        </button>
        <button type="button" onClick={() => play('high')}>
          Upper
        </button>
        <Play onClick={() => play('both')}>Together</Play>
      </div>
    </>
  );
}

export function OverlapChords() {
  const [mode, setMode] = useState<'major' | 'minor'>('major');
  const stage = useStage();
  const parts = mode === 'major' ? [4, 5, 6] : [10, 12, 15];
  const names = mode === 'major' ? ['C', 'E', 'G'] : ['C', 'E♭', 'G'];
  const notes = parts.map((p) => p / parts[0]!);
  const limit = 8.02;
  const rows = families(notes, limit);
  const met = meetings(rows);
  const root = families([1 / parts[0]!], limit)[0]!;
  const x = (f: number) => 26 + (f / 8.2) * 328;
  const rowY = [84, 52, 20];
  const play = (together: boolean) => {
    const target = stage.open();
    const when = audio().currentTime + 0.05;
    notes.forEach((r, i) =>
      playHarmonics(261.63 * r, PLAIN, {
        when: together ? when : when + i * 0.5,
        dur: together ? 1.8 : 0.45,
        gain: together ? 0.12 : 0.18,
        target,
      }),
    );
  };
  return (
    <>
      <Choice
        label="Chord"
        options={[
          { value: 'major', label: 'Major, 4 : 5 : 6' },
          { value: 'minor', label: 'Minor, 10 : 12 : 15' },
        ]}
        value={mode}
        onPick={setMode}
      />
      <Figure
        height={138}
        label={`Harmonics of the notes ${names.join(', ')}. ${met.length} places where two or three of them fall together.`}
      >
        {met.map((m) => (
          <line
            class="f-join"
            x1={x(m.at)}
            y1={rowY[Math.max(...m.notes)]! - 2}
            x2={x(m.at)}
            y2={rowY[Math.min(...m.notes)]! + 22}
          />
        ))}
        {rows.map((row, i) => (
          <>
            <text class="f-text" x="2" y={rowY[i]! + 15}>
              {names[i]}
            </text>
            {row.map((f) => (
              <line
                class={`f-mark${i === 1 ? ' second' : ''}`}
                x1={x(f)}
                y1={rowY[i]}
                x2={x(f)}
                y2={rowY[i]! + 20}
              />
            ))}
          </>
        ))}
        {met.map((m) => (
          <circle class="f-ring" cx={x(m.at)} cy="10" r={m.notes.length === 3 ? 7 : 5} />
        ))}
        {root.map((f) => (
          <line class="f-line" x1={x(f)} y1="114" x2={x(f)} y2="121" />
        ))}
        <text class="f-text" x="26" y="135">
          {mode === 'major'
            ? 'One family holds them all: C, two octaves down'
            : 'The family all of these belong to: A♭, far below'}
        </text>
      </Figure>
      <Readout>
        Rings mark where two of the notes share a line, and the large ones where all three do:{' '}
        {met.length} places here.
      </Readout>
      <div class="row">
        <button type="button" onClick={() => play(false)}>
          One by one
        </button>
        <Play onClick={() => play(true)}>Together</Play>
      </div>
    </>
  );
}

/** Two ways to climb from 220 to 440 in twelve steps. */
export function AddOrMultiply() {
  const adding = Array.from({ length: 13 }, (_, i) => 220 + (220 / 12) * i);
  const times = Array.from({ length: 13 }, (_, i) => 220 * 2 ** (i / 12));
  const [which, setWhich] = useState<'add' | 'times' | null>(null);
  const stage = useStage();
  const play = (kind: 'add' | 'times') => {
    const target = stage.open();
    const start = audio().currentTime + 0.08;
    const steps = kind === 'add' ? adding : times;
    steps.forEach((hz, i) => playHz(hz, { when: start + i * 0.32, dur: 0.3, target }));
    setWhich(kind);
    stage.light(
      start,
      steps.map((_, i) => i * 0.32),
      steps.length * 0.32,
    );
  };
  const x = (hz: number) => 14 + ((hz - 220) / 220) * 332;
  const ladder = (steps: number[], y: number, kind: 'add' | 'times') => (
    <>
      <line class="f-line" x1="14" y1={y + 12} x2="346" y2={y + 12} />
      {steps.map((hz, i) => (
        <line
          class={`f-mark${which === kind && stage.at === i ? ' now' : ''}`}
          x1={x(hz)}
          y1={y}
          x2={x(hz)}
          y2={y + 24}
        />
      ))}
    </>
  );
  return (
    <>
      <Figure
        height={112}
        label="Two ladders from 220 to 440 hertz, drawn by their hertz. The one that adds has even gaps, the one that multiplies has gaps that grow."
      >
        <text class="f-text" x="14" y="11">
          Adding 18.3 Hz each time
        </text>
        {ladder(adding, 16, 'add')}
        <text class="f-text" x="14" y="67">
          Multiplying by 1.0595 each time
        </text>
        {ladder(times, 72, 'times')}
        <text class="f-text" x="14" y="109">
          220 Hz
        </text>
        <text class="f-text" x="346" y="109" text-anchor="end">
          440 Hz
        </text>
      </Figure>
      <Readout>To the eye the upper ladder is the even one. Ask your ear.</Readout>
      <div class="row">
        <Play onClick={() => play('add')}>Play the adding one</Play>
        <button type="button" onClick={() => play('times')}>
          Play the multiplying one
        </button>
      </div>
    </>
  );
}

/** The notes reached by stacking fifths, all brought into one octave. */
export function Fifths() {
  const [marks, setMarks] = useState(1);
  const stage = useStage();
  const start = 261.63;
  const place = (n: number) => (n * FIFTH_CENTS) % 1200;
  const hz = (n: number) => start * 2 ** (place(n) / 1200);
  const all = Array.from({ length: marks }, (_, n) => place(n));
  const sorted = [...all].sort((a, b) => a - b);
  const gaps = sorted.map((c, i) => (sorted[i + 1] ?? 1200 + sorted[0]!) - c);
  const sizes = [...new Set(gaps.map((g) => (g / 100).toFixed(1)))].sort(
    (a, b) => Number(a) - Number(b),
  );
  const x = (cents: number) => 14 + (cents / 1200) * 332;
  const add = () => {
    if (marks > 12) return;
    const target = stage.open();
    const when = audio().currentTime + 0.05;
    playHz(hz(marks - 1), { when, dur: 0.45, target });
    playHz(hz(marks), { when: when + 0.5, dur: 0.6, target });
    setMarks(marks + 1);
  };
  return (
    <>
      <Figure
        height={74}
        label={`One octave with ${marks} notes in it, reached by ${marks - 1} fifths`}
      >
        <line class="f-line" x1="14" y1="52" x2="346" y2="52" />
        <line class="f-line" x1="14" y1="44" x2="14" y2="60" />
        <line class="f-line" x1="346" y1="44" x2="346" y2="60" />
        {all.map((cents, n) => (
          <>
            <line
              class={`f-mark${n === marks - 1 ? ' now' : ''}`}
              x1={x(cents)}
              y1="28"
              x2={x(cents)}
              y2="52"
            />
            <text class="f-text" x={x(cents)} y={n === 12 ? 12 : 23} text-anchor="middle">
              {n}
            </text>
          </>
        ))}
        <text class="f-text" x="14" y="72">
          one octave
        </text>
      </Figure>
      <Readout>
        {marks === 1
          ? 'One note. Everything else is stacked on it.'
          : marks === 13
            ? `The twelfth fifth lands ${place(12).toFixed(0)} hundredths of a semitone from where you began.`
            : `${marks} notes. The gaps between neighbours, in semitones: ${sizes.join(' and ').replace(/ and (?=.* and )/g, ', ')}.`}
      </Readout>
      <div class="row">
        <button type="button" data-testid="demo-play" disabled={marks > 12} onClick={add}>
          Add a fifth
        </button>
        <button type="button" onClick={() => setMarks(1)}>
          Start again
        </button>
      </div>
    </>
  );
}

/** An octave cut into any number of equal steps, and how near one of them comes to a true fifth. */
export function Divide() {
  const [steps, setSteps] = useState(12);
  const stage = useStage();
  const size = 1200 / steps;
  const best = Math.round(FIFTH_CENTS / size);
  const off = best * size - FIFTH_CENTS;
  const play = (ratio: number) => {
    const how = {
      when: audio().currentTime + 0.05,
      dur: 1.6,
      gain: 0.14,
      target: stage.open(),
    };
    playHarmonics(BASE, PLAIN, how);
    playHarmonics(BASE * ratio, PLAIN, how);
  };
  const x = (cents: number) => 14 + (cents / 1200) * 332;
  return (
    <>
      <Slider label={`${steps} equal steps`} min={5} max={31} value={steps} onInput={setSteps} />
      <Figure
        height={78}
        label={`An octave in ${steps} equal steps. The nearest to a true fifth is ${Math.abs(off).toFixed(0)} cents off.`}
      >
        <line class="f-line" x1="14" y1="44" x2="346" y2="44" />
        {Array.from({ length: steps + 1 }, (_, i) => (
          <line
            class={`f-mark${i === best ? ' now' : ''}`}
            x1={x(i * size)}
            y1="26"
            x2={x(i * size)}
            y2="44"
          />
        ))}
        <path class="f-mark-fill" d={`M${x(FIFTH_CENTS)} 46l-6 11h12z`} />
        <text class="f-text" x={x(FIFTH_CENTS)} y="71" text-anchor="middle">
          a true fifth, 3 to 2
        </text>
      </Figure>
      <Readout>
        Step {best} comes closest:{' '}
        {Math.abs(off) < 0.5
          ? 'right on it'
          : `${Math.abs(off).toFixed(0)} hundredths of a semitone ${off > 0 ? 'too wide' : 'too narrow'}`}
        .
      </Readout>
      <div class="row">
        <button type="button" onClick={() => play(3 / 2)}>
          A true fifth
        </button>
        <Play onClick={() => play(2 ** ((best * size) / 1200))}>The one from {steps} steps</Play>
      </div>
    </>
  );
}

const CHAIN_NAMES = ['F', 'C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯', 'A♯'];

/** The same stack of fifths, starting from F, lighting up piano keys. */
export function Chain() {
  const [on, setOn] = useState(1);
  const stage = useStage();
  const key = (n: number) => 60 + ((5 + 7 * n) % 12);
  return (
    <>
      <p class="chain-names" aria-label="The fifths so far">
        {CHAIN_NAMES.map((name, i) => (
          <span class={i < on ? (i === on - 1 ? 'on now' : 'on') : ''}>{name}</span>
        ))}
      </p>
      <Keyboard
        low={60}
        high={71}
        marked={Array.from({ length: on }, (_, n) => key(n))}
        computerKeys={false}
      />
      <Readout>
        {on === 1
          ? 'It starts on F.'
          : on <= 7
            ? `${on} notes, all of them white keys.`
            : `${on} notes. The last ${on - 7 === 1 ? 'one is a black key' : `${on - 7} are black keys`}.`}
      </Readout>
      <div class="row">
        <button
          type="button"
          data-testid="demo-play"
          disabled={on >= 12}
          onClick={() => {
            const target = stage.open();
            const when = audio().currentTime + 0.05;
            playNote(key(on - 1), { when, dur: 0.4, target });
            playNote(key(on), { when: when + 0.45, dur: 0.6, target });
            setOn(on + 1);
          }}
        >
          Add a fifth
        </button>
        <button type="button" onClick={() => setOn(1)}>
          Back to F
        </button>
      </div>
    </>
  );
}

export function IntervalDemo() {
  const [semitones, setSemitones] = useState(7);
  const stage = useStage();
  const info = intervalFor(semitones);
  return (
    <>
      <Slider
        label={`${semitones} semitone${semitones === 1 ? '' : 's'}`}
        min={0}
        max={12}
        value={semitones}
        onInput={setSemitones}
      />
      <Keyboard low={60} high={72} marked={[60, 60 + semitones]} computerKeys={false} />
      <Readout>
        C up to {noteName(60 + semitones, { octave: false })}: a {info.name}. The upper note
        vibrates {(2 ** (semitones / 12)).toFixed(2)} times as fast.
      </Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          const t = audio().currentTime + 0.05;
          playNote(60, { when: t, dur: 0.5, target });
          playNote(60 + semitones, { when: t + 0.55, dur: 0.5, target });
          playChord([60, 60 + semitones], { when: t + 1.2, dur: 1.2, target });
        }}
      >
        One after the other, then together
      </Play>
    </>
  );
}

export function Cents() {
  const [cents, setCents] = useState(20);
  const stage = useStage();
  const upper = 440 * 2 ** (cents / 1200);
  return (
    <>
      <Slider
        label={`The second tone is ${cents} cents higher`}
        min={0}
        max={100}
        value={cents}
        onInput={setCents}
      />
      <Readout>
        440 Hz and {upper.toFixed(1)} Hz.{' '}
        {cents === 0
          ? 'Together they sound like one.'
          : `Together they beat ${(upper - 440).toFixed(1)} times a second.`}
      </Readout>
      <div class="row">
        <Play
          onClick={() => {
            const target = stage.open();
            const t = audio().currentTime + 0.05;
            playHz(440, { when: t, dur: 0.8, voice: 'hum', target });
            playHz(upper, { when: t + 0.95, dur: 0.8, voice: 'hum', target });
          }}
        >
          One after the other
        </Play>
        <button
          type="button"
          onClick={() => {
            const target = stage.open();
            const t = audio().currentTime + 0.05;
            playHz(440, { when: t, dur: 2.2, voice: 'hum', gain: 0.18, target });
            playHz(upper, { when: t, dur: 2.2, voice: 'hum', gain: 0.18, target });
          }}
        >
          Both together
        </button>
      </div>
    </>
  );
}

/** Two strings held together while one of them is tuned. */
export function Beating() {
  const [apart, setApart] = useState(4);
  const [on, turn] = useSwitch();
  const base = 330;
  const parts = useRef<OscillatorNode | null>(null);
  useEffect(() => {
    if (!on) return;
    const ctx = audio();
    const env = ctx.createGain();
    env.gain.value = 0;
    env.gain.setTargetAtTime(0.13, ctx.currentTime, 0.03);
    env.connect(output());
    const tones = [base, base + apart].map((hz) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      osc.connect(env);
      osc.start();
      return osc;
    });
    parts.current = tones[1]!;
    const isOver = goesOn(env);
    return () => {
      isOver();
      env.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      tones.forEach((osc) => osc.stop(ctx.currentTime + 0.2));
      parts.current = null;
    };
  }, [on]);
  useEffect(() => {
    parts.current?.frequency.setTargetAtTime(base + apart, soundTime(), 0.02);
  }, [apart]);
  const swell = (i: number) => 34 * Math.abs(Math.cos(Math.PI * apart * (i / 360) * 2));
  const top = Array.from({ length: 361 }, (_, i): [number, number] => [i, 40 - swell(i)]);
  const bottom = Array.from({ length: 361 }, (_, i): [number, number] => [
    360 - i,
    40 + swell(360 - i),
  ]);
  return (
    <>
      <Slider
        label={`${base} Hz and ${(base + apart).toFixed(1)} Hz: ${apart.toFixed(1)} Hz apart`}
        min={0}
        max={12}
        step={0.5}
        value={apart}
        onInput={setApart}
      />
      <Figure
        height={80}
        label={`The loudness of the two together over two seconds: ${apart} swells a second`}
      >
        <path class="f-area" d={`${line([...top, ...bottom])}Z`} />
      </Figure>
      <Readout>
        {apart === 0
          ? 'No difference, no beating: the strings agree.'
          : `Two seconds of the two together: ${apart} swell${apart === 1 ? '' : 's'} in each second.`}
      </Readout>
      <Play isOn={on} onClick={turn}>
        Sound both and keep them ringing
      </Play>
    </>
  );
}

export function StringDemo() {
  const [fret, setFret] = useState(0);
  const stage = useStage();
  const left = (n: number) => 2 ** (-n / 12);
  // The nut at the left, the bridge at the right, frets where they really are.
  const x = (n: number) => 12 + (1 - left(n)) * 336;
  const taken = (left(Math.max(0, fret - 1)) - left(fret)) * 100;
  return (
    <>
      <Slider
        label={fret === 0 ? 'Open string' : `Fret ${fret}`}
        min={0}
        max={12}
        value={fret}
        onInput={setFret}
      />
      <Figure
        height={62}
        label={`A string pressed at fret ${fret}: ${(left(fret) * 100).toFixed(1)} percent of it can swing`}
      >
        {Array.from({ length: 13 }, (_, n) => (
          <line
            class={`f-line${n === 0 || n === 12 ? ' strong' : ''}`}
            x1={x(n)}
            y1="14"
            x2={x(n)}
            y2="48"
          />
        ))}
        <line class="f-line strong" x1="348" y1="8" x2="348" y2="54" />
        <line class="f-line" x1="12" y1="31" x2={x(fret)} y2="31" />
        <line class="f-string" x1={x(fret)} y1="31" x2="348" y2="31" />
        {fret > 0 && <circle class="f-dot" cx={x(fret) - 5} cy="31" r="6" />}
        {[0, 5, 7, 12].map((n) => (
          <text class="f-text" x={x(n)} y="61" text-anchor="middle">
            {n}
          </text>
        ))}
      </Figure>
      <Readout>
        {noteName(45 + fret)}, {(110 * 2 ** (fret / 12)).toFixed(1)} Hz, on{' '}
        {(left(fret) * 100).toFixed(1)} percent of the string.
        {fret > 0 && ` This fret took ${taken.toFixed(1)} percent of the whole.`}
      </Readout>
      <Play
        onClick={() =>
          playHz(110 * 2 ** (fret / 12), { dur: 1.2, voice: 'pluck', target: stage.open() })
        }
      >
        Pluck it
      </Play>
    </>
  );
}

const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];

export function OpenStrings() {
  const stage = useStage();
  return (
    <>
      <div class="strings" role="group" aria-label="Open strings, low to high">
        {OPEN_STRINGS.map((midi, i) => (
          <>
            {i > 0 && (
              <span class={`gap${midi - OPEN_STRINGS[i - 1]! === 4 ? ' odd' : ''}`}>
                +{midi - OPEN_STRINGS[i - 1]!}
              </span>
            )}
            <button
              type="button"
              class={`chip${stage.at === i ? ' on' : ''}`}
              aria-label={`String ${6 - i}, ${noteName(midi)}`}
              onClick={() => playNote(midi, { dur: 1.2, voice: 'pluck', target: stage.open() })}
            >
              {noteName(midi, { octave: false })}
            </button>
          </>
        ))}
      </div>
      <Readout>
        Semitones from each string to the next. From the lowest E to the highest it is 24, two
        octaves.
      </Readout>
      <Play
        onClick={() => {
          const start = audio().currentTime + 0.08;
          playSequence(
            OPEN_STRINGS.map((midi, i) => ({ at: i * 0.55, dur: 0.7, midi })),
            { voice: 'pluck', startAt: start, target: stage.open() },
          );
          stage.light(
            start,
            OPEN_STRINGS.map((_, i) => i * 0.55),
            OPEN_STRINGS.length * 0.55 + 0.3,
          );
        }}
      >
        Low to high
      </Play>
    </>
  );
}
