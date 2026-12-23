// The small demonstrations inside the lessons. Each one makes its idea
// audible: move a control, hear what changes.

import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, click, output, playChord, playHz, playNote, playSequence } from '../audio/engine';
import { learner } from '../app/state';
import { intervalFor } from '../engine/music/intervals';
import {
  noteAtStaffStep,
  noteName,
  spelledToMidi,
  type Clef,
  type Letter,
} from '../engine/music/notes';
import { nearestNote } from '../engine/music/pitch';
import { spellScale } from '../engine/music/scales';
import { pitchToAbc } from '../engine/score/abcwrite';
import { notes } from '../input/hub';
import { Keyboard } from './Keyboard';
import { Notation } from './Notation';
import { rem } from './rem';

function Slider(props: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onInput: (value: number) => void;
  testid?: string;
}) {
  return (
    <label class="stack" style={{ justifyItems: 'center' }}>
      <span>{props.label}</span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        data-testid={props.testid}
        onInput={(e) => props.onInput(Number((e.target as HTMLInputElement).value))}
      />
    </label>
  );
}

function Box(props: { children: ComponentChildren; hint?: string }) {
  return (
    <div class="demo" data-testid="demo">
      {props.hint && <p class="small muted">{props.hint}</p>}
      {props.children}
    </div>
  );
}

/** Schedules metronome clicks and returns the audio time of the first one. */
function clicksAt(bpm: number, beats: number, accentEvery = 0, startIn = 0.1): number {
  const start = audio().currentTime + startIn;
  for (let i = 0; i < beats; i += 1)
    click(start + (i * 60) / bpm, accentEvery > 0 && i % accentEvery === 0, 0.35);
  return start;
}

/** A tone that sounds while switched on and follows a frequency. */
function useHeldTone(hz: number, on: boolean) {
  const osc = useRef<OscillatorNode | null>(null);
  useEffect(() => {
    if (!on) return;
    const ctx = audio();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.03);
    o.connect(g).connect(output());
    o.start();
    osc.current = o;
    return () => {
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      o.stop(ctx.currentTime + 0.15);
      osc.current = null;
    };
  }, [on]);
  useEffect(() => {
    osc.current?.frequency.setTargetAtTime(hz, audio().currentTime, 0.01);
  }, [hz]);
}

function PitchSlider() {
  const [position, setPosition] = useState(50);
  const [on, setOn] = useState(false);
  // An even slider for the ear: equal movements are equal ratios.
  const hz = 80 * (1000 / 80) ** (position / 100);
  useHeldTone(hz, on);
  const near = nearestNote(hz);
  return (
    <Box>
      <Slider
        label={`${hz.toFixed(0)} vibrations a second (Hz)`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">
        Nearest note: {noteName(near.midi)} ({near.cents >= 0 ? '+' : ''}
        {near.cents.toFixed(0)} cents)
      </p>
      <button type="button" onClick={() => setOn(!on)} data-testid="demo-play">
        {on ? 'Stop the tone' : 'Sound the tone'}
      </button>
    </Box>
  );
}

function TwoTones() {
  const pair = (a: number, b: number) => {
    const t = audio().currentTime + 0.05;
    playHz(a, { when: t, dur: 1.4, voice: 'keys', gain: 0.2 });
    playHz(b, { when: t, dur: 1.4, voice: 'keys', gain: 0.2 });
  };
  return (
    <Box>
      <div class="row">
        <button type="button" onClick={() => playHz(220, { dur: 1, voice: 'keys' })}>
          220 Hz
        </button>
        <button type="button" onClick={() => playHz(440, { dur: 1, voice: 'keys' })}>
          440 Hz
        </button>
      </div>
      <div class="row">
        <button type="button" onClick={() => pair(220, 440)} data-testid="demo-play">
          220 and 440 together (an octave)
        </button>
        <button type="button" onClick={() => pair(220, 311.13)}>
          220 and 311 together (not an octave)
        </button>
      </div>
    </Box>
  );
}

function SemitoneSteps() {
  const [n, setN] = useState(0);
  const hz = 220 * 2 ** (n / 12);
  return (
    <Box>
      <p data-testid="demo-readout">
        {n} semitone{n === 1 ? '' : 's'} up: {hz.toFixed(1)} Hz ({noteName(57 + n)})
      </p>
      <div class="row">
        <button
          type="button"
          data-testid="demo-play"
          onClick={() => {
            const next = Math.min(12, n + 1);
            setN(next);
            playHz(220 * 2 ** (next / 12), { dur: 0.5 });
          }}
          disabled={n >= 12}
        >
          Up one semitone (times 1.0595)
        </button>
        <button type="button" onClick={() => setN(0)}>
          Back to 220
        </button>
      </div>
    </Box>
  );
}

function KeysDemo() {
  const [last, setLast] = useState('');
  useEffect(() => notes.subscribe((e) => !e.confirm && setLast(noteName(e.midi))), []);
  return (
    <Box>
      <Keyboard low={48} high={72} labels hints />
      <p data-testid="demo-readout">{last ? `You played ${last}.` : 'Press any key.'}</p>
    </Box>
  );
}

function StaffDemo() {
  const [clef, setClef] = useState<Clef>('treble');
  const [step, setStep] = useState(0);
  const note = noteAtStaffStep(step, clef);
  const move = (by: number) => {
    const next = Math.max(-4, Math.min(12, step + by));
    setStep(next);
    playNote(spelledToMidi(noteAtStaffStep(next, clef)), { dur: 0.5 });
  };
  return (
    <Box>
      <Notation
        single
        abc={`X:1\nL:1/4\nM:none\nK:C clef=${clef}\n${pitchToAbc(note)}4\n`}
        label={`${noteName(note)} on the ${clef} staff`}
      />
      <p data-testid="demo-readout">This is {noteName(note)}.</p>
      <div class="row">
        <button type="button" onClick={() => move(-1)}>
          Down a step
        </button>
        <button type="button" onClick={() => move(1)} data-testid="demo-play">
          Up a step
        </button>
        <button type="button" onClick={() => setClef(clef === 'treble' ? 'bass' : 'treble')}>
          Switch to the {clef === 'treble' ? 'bass' : 'treble'} clef
        </button>
      </div>
    </Box>
  );
}

function MetronomeDemo(props: { meter?: boolean }) {
  const [bpm, setBpm] = useState(props.meter ? 108 : 60);
  const [perBar, setPerBar] = useState(props.meter ? 3 : 0);
  return (
    <Box>
      <Slider
        label={`${bpm} beats a minute`}
        min={40}
        max={200}
        value={bpm}
        onInput={setBpm}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">One beat lasts {(60 / bpm).toFixed(2)} seconds.</p>
      {props.meter && (
        <div class="row">
          <button type="button" class={perBar === 3 ? 'primary' : ''} onClick={() => setPerBar(3)}>
            Three in a bar
          </button>
          <button type="button" class={perBar === 4 ? 'primary' : ''} onClick={() => setPerBar(4)}>
            Four in a bar
          </button>
        </div>
      )}
      <button
        type="button"
        onClick={() => clicksAt(bpm, props.meter ? perBar * 4 : 8, perBar)}
        data-testid="demo-play"
      >
        Play {props.meter ? 'four bars' : 'eight beats'}
      </button>
    </Box>
  );
}

function ValuesDemo() {
  const bpm = 90;
  const beat = 60 / bpm;
  const play = (lengths: number[]) => {
    const start = clicksAt(bpm, 4);
    let at = 0;
    for (const beats of lengths) {
      playNote(67, { when: start + at * beat, dur: beats * beat * 0.95, voice: 'hum', gain: 0.2 });
      at += beats;
    }
  };
  return (
    <Box hint="Four clicks each time. Count how many the note covers.">
      <div class="row">
        <button type="button" onClick={() => play([4])} data-testid="demo-play">
          Whole note (4 beats)
        </button>
        <button type="button" onClick={() => play([2, 2])}>
          Two half notes
        </button>
        <button type="button" onClick={() => play([1, 1, 1, 1])}>
          Four quarter notes
        </button>
        <button type="button" onClick={() => play([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])}>
          Eight eighth notes
        </button>
        <button type="button" onClick={() => play([3, 1])}>
          Dotted half, then a quarter
        </button>
      </div>
    </Box>
  );
}

function TieDemo() {
  const bpm = 90;
  const beat = 60 / bpm;
  const play = (lengths: number[]) => {
    const start = clicksAt(bpm, 4);
    let at = 0;
    for (const beats of lengths) {
      playNote(64, { when: start + at * beat, dur: beats * beat * 0.95, voice: 'hum', gain: 0.2 });
      at += beats;
    }
  };
  return (
    <Box>
      <div class="row">
        <button type="button" onClick={() => play([2, 1])}>
          Half note, then a quarter (two sounds)
        </button>
        <button type="button" onClick={() => play([3])} data-testid="demo-play">
          Half note tied to a quarter (one sound of 3 beats)
        </button>
      </div>
    </Box>
  );
}

const SCALE_STARTS: { label: string; letter: Letter; alter: number; midi: number }[] = [
  { label: 'C', letter: 'C', alter: 0, midi: 60 },
  { label: 'D', letter: 'D', alter: 0, midi: 62 },
  { label: 'F', letter: 'F', alter: 0, midi: 65 },
  { label: 'G', letter: 'G', alter: 0, midi: 55 },
  { label: 'A', letter: 'A', alter: 0, midi: 57 },
  { label: 'B flat', letter: 'B', alter: -1, midi: 58 },
];

function ScaleDemo() {
  const [index, setIndex] = useState(0);
  const start = SCALE_STARTS[index]!;
  const spelled = spellScale({
    tonic: { letter: start.letter, alter: start.alter },
    mode: 'major',
  });
  const names = spelled.map((n) => `${n.letter}${n.alter === 1 ? '♯' : n.alter === -1 ? '♭' : ''}`);
  const play = () => {
    const steps = [0, 2, 4, 5, 7, 9, 11, 12];
    playSequence(steps.map((s, i) => ({ at: i * 0.35, dur: 0.33, midi: start.midi + s })));
  };
  return (
    <Box>
      <div class="row">
        {SCALE_STARTS.map((s, i) => (
          <button type="button" class={i === index ? 'primary' : ''} onClick={() => setIndex(i)}>
            {s.label}
          </button>
        ))}
      </div>
      <p data-testid="demo-readout">
        {names.join(' ')} {names[0]}
      </p>
      <button type="button" onClick={play} data-testid="demo-play">
        Play this scale
      </button>
    </Box>
  );
}

function ResolveDemo() {
  const degrees = [0, 2, 4, 5, 7, 5, 4, 2];
  const play = (home: boolean) =>
    playSequence(
      [...degrees, ...(home ? [0] : [])].map((s, i, all) => ({
        at: i * 0.32,
        dur: i === all.length - 1 ? 0.9 : 0.3,
        midi: 60 + s,
      })),
    );
  return (
    <Box>
      <div class="row">
        <button type="button" onClick={() => play(false)} data-testid="demo-play">
          Stops early
        </button>
        <button type="button" onClick={() => play(true)}>
          Comes home
        </button>
      </div>
    </Box>
  );
}

function TriadsDemo() {
  const [minor, setMinor] = useState(false);
  const chord = [60, minor ? 63 : 64, 67];
  return (
    <Box>
      <p data-testid="demo-readout">
        C, {minor ? 'E flat' : 'E'}, G: {minor ? 'three' : 'four'} semitones from C to the middle
        note ({minor ? 'minor' : 'major'}).
      </p>
      <div class="row">
        <button type="button" onClick={() => setMinor(!minor)}>
          Switch to {minor ? 'major' : 'minor'}
        </button>
        <button
          type="button"
          data-testid="demo-play"
          onClick={() => {
            playSequence(chord.map((m, i) => ({ at: i * 0.3, dur: 0.28, midi: m })));
            playChord(chord, { when: audio().currentTime + 1, dur: 1.2 });
          }}
        >
          Play
        </button>
      </div>
    </Box>
  );
}

function IntervalDemo() {
  const [semitones, setSemitones] = useState(7);
  const info = intervalFor(semitones);
  return (
    <Box>
      <Slider
        label={`${semitones} semitone${semitones === 1 ? '' : 's'}`}
        min={0}
        max={12}
        value={semitones}
        onInput={setSemitones}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">
        C up to {noteName(60 + semitones, { octave: false })}: a {info.name}. The upper note
        vibrates {(2 ** (semitones / 12)).toFixed(3)} times as fast.
      </p>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          const t = audio().currentTime + 0.05;
          playNote(60, { when: t, dur: 0.5 });
          playNote(60 + semitones, { when: t + 0.55, dur: 0.5 });
          playChord([60, 60 + semitones], { when: t + 1.2, dur: 1 });
        }}
      >
        Play one after the other, then together
      </button>
    </Box>
  );
}

function ChordsDemo() {
  const C = [48, 52, 55];
  const G = [47, 50, 55];
  return (
    <Box>
      <div class="row">
        <button type="button" onClick={() => playChord(C, { dur: 1 })}>
          C chord (C E G)
        </button>
        <button type="button" onClick={() => playChord(G, { dur: 1 })}>
          G chord (G B D)
        </button>
        <button
          type="button"
          data-testid="demo-play"
          onClick={() =>
            playSequence([C, G, C].map((midi, i) => ({ at: i * 1.0, dur: 0.9, midi })))
          }
        >
          C, G, C
        </button>
      </div>
    </Box>
  );
}

function DelayDemo() {
  const [ms, setMs] = useState(0);
  const [flash, setFlash] = useState(false);
  return (
    <Box>
      <Slider
        label={`Click arrives ${ms} thousandths of a second after the flash`}
        min={0}
        max={250}
        step={10}
        value={ms}
        onInput={setMs}
        testid="demo-slider"
      />
      <div class={`beat${flash ? ' flash' : ''}`} />
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          setFlash(true);
          window.setTimeout(() => setFlash(false), 90);
          click(audio().currentTime + ms / 1000);
        }}
      >
        Flash and click
      </button>
    </Box>
  );
}

function TransposeDemo() {
  const [shift, setShift] = useState(0);
  const phrase = [0, 2, 4, 0, 7];
  return (
    <Box>
      <Slider
        label={`Moved ${shift >= 0 ? 'up' : 'down'} ${Math.abs(shift)} semitone${Math.abs(shift) === 1 ? '' : 's'}`}
        min={-5}
        max={5}
        value={shift}
        onInput={setShift}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">
        The phrase now starts on {noteName(60 + shift, { octave: false })}.
      </p>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() =>
          playSequence(phrase.map((s, i) => ({ at: i * 0.35, dur: 0.32, midi: 60 + shift + s })))
        }
      >
        Play the phrase
      </button>
    </Box>
  );
}

function BrightnessDemo() {
  const [position, setPosition] = useState(40);
  const cutoff = 200 * (8000 / 200) ** (position / 100);
  return (
    <Box>
      <Slider
        label={`Harmonics above ${cutoff.toFixed(0)} Hz are removed`}
        min={0}
        max={100}
        value={position}
        onInput={setPosition}
        testid="demo-slider"
      />
      <button
        type="button"
        onClick={() => playHz(220, { dur: 1.2, voice: 'bright', cutoff, gain: 0.25 })}
        data-testid="demo-play"
      >
        Play the same note
      </button>
    </Box>
  );
}

function SwingDemo() {
  const [percent, setPercent] = useState(50);
  const bpm = 100;
  const beat = 60 / bpm;
  return (
    <Box>
      <Slider
        label={`First note takes ${percent} percent of the beat`}
        min={50}
        max={75}
        value={percent}
        onInput={setPercent}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">
        Long to short: {(percent / (100 - percent)).toFixed(2)} to 1
        {percent === 50 ? ' (straight)' : ''}
      </p>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          const start = clicksAt(bpm, 8, 4);
          for (let i = 0; i < 8; i += 1) {
            playNote(72, { when: start + i * beat, dur: 0.1, gain: 0.18 });
            playNote(72, { when: start + (i + percent / 100) * beat, dur: 0.1, gain: 0.12 });
          }
        }}
      >
        Play two bars
      </button>
    </Box>
  );
}

function GridDemo() {
  const [slots, setSlots] = useState<boolean[]>(() =>
    Array.from({ length: 16 }, (_, i) => [0, 3, 6, 8, 10, 11, 14].includes(i)),
  );
  const bpm = 90;
  const sixteenth = 60 / bpm / 4;
  return (
    <Box>
      <div class="row" style={{ gap: '3px', justifyContent: 'center' }}>
        {slots.map((on, i) => (
          <button
            type="button"
            class={on ? 'primary' : ''}
            style={{
              minWidth: rem(2),
              padding: rem(0.2),
              marginLeft: i % 4 === 0 && i > 0 ? rem(0.5) : '0',
            }}
            aria-label={`Slot ${i + 1} ${on ? 'on' : 'off'}`}
            onClick={() => setSlots(slots.map((v, j) => (j === i ? !v : v)))}
          >
            {i % 4 === 0 ? i / 4 + 1 : '·'}
          </button>
        ))}
      </div>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          const start = clicksAt(bpm, 8, 4);
          for (let bar = 0; bar < 2; bar += 1) {
            slots.forEach(
              (on, i) =>
                on &&
                playHz(330, {
                  when: start + (bar * 16 + i) * sixteenth,
                  dur: 0.06,
                  voice: 'sine',
                  gain: 0.25,
                }),
            );
          }
        }}
      >
        Play the bar twice
      </button>
    </Box>
  );
}

function StringDemo() {
  const [fret, setFret] = useState(0);
  const length = 100 / 2 ** (fret / 12);
  return (
    <Box>
      <Slider
        label={`Fret ${fret}`}
        min={0}
        max={12}
        value={fret}
        onInput={setFret}
        testid="demo-slider"
      />
      <div class="meter" style={{ width: `min(100%, ${rem(22)})` }}>
        <span style={{ width: `${length}%`, background: 'var(--accent)' }} />
      </div>
      <p data-testid="demo-readout">
        Sounding length {length.toFixed(0)} percent of the open string: {noteName(45 + fret)},{' '}
        {(110 * 2 ** (fret / 12)).toFixed(1)} Hz
      </p>
      <button
        type="button"
        onClick={() => playHz(110 * 2 ** (fret / 12), { dur: 1, voice: 'pluck' })}
        data-testid="demo-play"
      >
        Pluck
      </button>
    </Box>
  );
}

const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];

function OpenStringsDemo() {
  return (
    <Box>
      <div class="row">
        {OPEN_STRINGS.map((midi, i) => (
          <button type="button" onClick={() => playNote(midi, { dur: 1.2, voice: 'pluck' })}>
            String {6 - i}: {noteName(midi)}
          </button>
        ))}
      </div>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() =>
          playSequence(
            OPEN_STRINGS.map((midi, i) => ({ at: i * 0.5, dur: 0.6, midi })),
            { voice: 'pluck' },
          )
        }
      >
        Low to high
      </button>
    </Box>
  );
}

function StrumDemo() {
  const pattern = 'D-DU-UDU';
  const bpm = 84;
  const eighth = 60 / bpm / 2;
  const chord = [40, 47, 52, 55, 59, 64]; // E minor, all six strings
  return (
    <Box hint={`Pattern over one bar of eighth notes: ${pattern.split('').join(' ')}`}>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          const start = clicksAt(bpm, 8, 4);
          for (let bar = 0; bar < 2; bar += 1) {
            pattern.split('').forEach((stroke, i) => {
              if (stroke === '-') return;
              const order = stroke === 'D' ? chord : [...chord].reverse().slice(0, 4);
              order.forEach((midi, k) =>
                playNote(midi, {
                  when: start + (bar * 8 + i) * eighth + k * 0.008,
                  dur: 0.25,
                  voice: 'pluck',
                  gain: 0.08,
                }),
              );
            });
          }
        }}
      >
        Play two bars
      </button>
    </Box>
  );
}

function CentsDemo() {
  const [cents, setCents] = useState(20);
  return (
    <Box>
      <Slider
        label={`Second tone is ${cents} cents higher`}
        min={0}
        max={100}
        value={cents}
        onInput={setCents}
        testid="demo-slider"
      />
      <p data-testid="demo-readout">440 Hz and {(440 * 2 ** (cents / 1200)).toFixed(1)} Hz</p>
      <button
        type="button"
        data-testid="demo-play"
        onClick={() => {
          const t = audio().currentTime + 0.05;
          playHz(440, { when: t, dur: 0.7, voice: 'hum' });
          playHz(440 * 2 ** (cents / 1200), { when: t + 0.8, dur: 0.7, voice: 'hum' });
        }}
      >
        Play one after the other
      </button>
    </Box>
  );
}

function ForgettingDemo() {
  const [reviews, setReviews] = useState(1);
  const [days, setDays] = useState(1);
  const scheduler = learner().scheduler;
  // A card that was right at every review so far, using the app's own schedule.
  const start = new Date(2026, 0, 1, 10);
  let card = scheduler.review(scheduler.newCard(start), 3, start);
  let last = start;
  for (let i = 1; i < reviews; i += 1) {
    const due = new Date(Math.max(new Date(card.dueAt).getTime(), last.getTime() + 86_400_000));
    card = scheduler.review(card, 3, due);
    last = due;
  }
  const recall = scheduler.recall(card, new Date(last.getTime() + days * 86_400_000));
  const nextIn = Math.max(
    1,
    Math.round((new Date(card.dueAt).getTime() - last.getTime()) / 86_400_000),
  );
  return (
    <Box>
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
        testid="demo-slider"
      />
      <div class="meter" style={{ width: `min(100%, ${rem(22)})` }}>
        <span style={{ width: `${recall * 100}%` }} />
      </div>
      <p data-testid="demo-readout">
        Predicted chance of recall: {(recall * 100).toFixed(0)} percent. The app would ask again
        after about {nextIn} day{nextIn === 1 ? '' : 's'}.
      </p>
    </Box>
  );
}

const DEMOS: Record<string, () => JSX.Element> = {
  'pitch-slider': PitchSlider,
  'two-tones': TwoTones,
  'semitone-steps': SemitoneSteps,
  keys: KeysDemo,
  staff: StaffDemo,
  metronome: () => <MetronomeDemo />,
  meter: () => <MetronomeDemo meter />,
  values: ValuesDemo,
  tie: TieDemo,
  scale: ScaleDemo,
  resolve: ResolveDemo,
  triads: TriadsDemo,
  interval: IntervalDemo,
  chords: ChordsDemo,
  delay: DelayDemo,
  transpose: TransposeDemo,
  brightness: BrightnessDemo,
  swing: SwingDemo,
  grid16: GridDemo,
  string: StringDemo,
  'open-strings': OpenStringsDemo,
  strum: StrumDemo,
  cents: CentsDemo,
  forgetting: ForgettingDemo,
};

export const DEMO_NAMES = Object.keys(DEMOS);

export function Demo(props: { name: string; hint?: string }) {
  const Component = DEMOS[props.name];
  if (!Component) return null;
  return (
    <div>
      {props.hint && <p class="small muted">{props.hint}</p>}
      <Component />
    </div>
  );
}
