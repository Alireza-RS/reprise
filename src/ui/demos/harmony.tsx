// Demonstrations about where notes are and which of them belong together.

import { useEffect, useState } from 'preact/hooks';
import { audio, playChord, playHz, playNote, playSequence } from '../../audio/engine';
import {
  noteAtStaffStep,
  noteName,
  spelledToMidi,
  type Clef,
  type Letter,
} from '../../engine/music/notes';
import { chordIn, numeral, type Degree } from '../../engine/music/degrees';
import { midiToHz } from '../../engine/music/pitch';
import { SCALE_STEPS, scaleOffsets, spellScale, type Key } from '../../engine/music/scales';
import { voiced } from '../../engine/music/voices';
import { pitchToAbc } from '../../engine/score/abc';
import { notes } from '../../input/hub';
import { Keyboard } from '../Keyboard';
import { Notation } from '../Notation';
import { Choice, FIGURE_WIDTH, Figure, Play, Readout, Slider, line, useStage } from './kit';

export function Keys() {
  const [last, setLast] = useState('');
  useEffect(() => notes.subscribe((e) => !e.confirm && setLast(noteName(e.midi))), []);
  return (
    <>
      <Keyboard low={48} high={72} />
      <Readout>{last ? `That was ${last}.` : 'Press any key.'}</Readout>
    </>
  );
}

export function Staff() {
  const [clef, setClef] = useState<Clef>('treble');
  // The line the clef points at: G on the second line of the treble, F on the fourth of the bass.
  const home = (c: Clef) => (c === 'treble' ? 2 : 6);
  const [step, setStep] = useState(home('treble'));
  const stage = useStage();
  const note = noteAtStaffStep(step, clef);
  const move = (by: number) => {
    const next = Math.max(-4, Math.min(12, step + by));
    setStep(next);
    playNote(spelledToMidi(noteAtStaffStep(next, clef)), { dur: 0.5, target: stage.open() });
  };
  return (
    <>
      <Notation
        single
        abc={`X:1\nL:1/4\nM:none\nK:C clef=${clef}\n${pitchToAbc(note)}4\n`}
        label={`${noteName(note)} on the ${clef} staff`}
      />
      <Readout>
        This is {noteName(note)}
        {step === home(clef) ? ', on the line the clef points at' : ''}.
      </Readout>
      <div class="row">
        <button type="button" onClick={() => move(-1)}>
          Down a step
        </button>
        <button type="button" onClick={() => move(1)} data-testid="demo-play">
          Up a step
        </button>
        <button
          type="button"
          onClick={() => {
            const other = clef === 'treble' ? 'bass' : 'treble';
            setClef(other);
            setStep(home(other));
          }}
        >
          Switch to the {clef === 'treble' ? 'bass' : 'treble'} clef
        </button>
      </div>
    </>
  );
}

const SCALE_STARTS: { label: string; letter: Letter; alter: number; midi: number }[] = [
  { label: 'C', letter: 'C', alter: 0, midi: 60 },
  { label: 'G', letter: 'G', alter: 0, midi: 55 },
  { label: 'D', letter: 'D', alter: 0, midi: 62 },
  { label: 'A', letter: 'A', alter: 0, midi: 57 },
  { label: 'F', letter: 'F', alter: 0, midi: 65 },
  { label: 'B♭', letter: 'B', alter: -1, midi: 58 },
];

export function Scale() {
  const [index, setIndex] = useState(0);
  const stage = useStage();
  const start = SCALE_STARTS[index]!;
  const names = spellScale({
    tonic: { letter: start.letter, alter: start.alter },
    mode: 'major',
  }).map((n) => `${n.letter}${n.alter === 1 ? '♯' : n.alter === -1 ? '♭' : ''}`);
  const offsets = [...scaleOffsets('major'), 12];
  return (
    <>
      <Choice
        label="Starting note"
        options={SCALE_STARTS.map((s, i) => ({ value: i, label: s.label }))}
        value={index}
        onPick={setIndex}
      />
      <div class="scale-row" aria-label={`${names.join(' ')} ${names[0]}`}>
        {[...names, names[0]!].map((name, i) => (
          <>
            {i > 0 && (
              <span class={`gap${SCALE_STEPS.major[i - 1] === 1 ? ' odd' : ''}`}>
                +{SCALE_STEPS.major[i - 1]}
              </span>
            )}
            <b class={stage.at === i ? 'on' : ''}>{name}</b>
          </>
        ))}
      </div>
      <Keyboard
        low={start.midi}
        high={start.midi + 12}
        marked={offsets.map((o) => start.midi + o)}
        computerKeys={false}
      />
      <Readout>+2 is a whole step, two semitones. +1 is a half step.</Readout>
      <Play
        onClick={() => {
          const at = audio().currentTime + 0.08;
          playSequence(
            offsets.map((o, i) => ({ at: i * 0.36, dur: 0.34, midi: start.midi + o })),
            { startAt: at, target: stage.open() },
          );
          stage.light(
            at,
            offsets.map((_, i) => i * 0.36),
            offsets.length * 0.36,
          );
        }}
      >
        Play this scale
      </Play>
    </>
  );
}

export function Resolve() {
  const stage = useStage();
  const degrees = [0, 2, 4, 5, 7, 5, 4, 2];
  const play = (home: boolean) =>
    playSequence(
      [...degrees, ...(home ? [0] : [])].map((s, i, all) => ({
        at: i * 0.32,
        dur: i === all.length - 1 ? 0.9 : 0.3,
        midi: 60 + s,
      })),
      { target: stage.open() },
    );
  return (
    <div class="row">
      <Play onClick={() => play(false)}>Stops early</Play>
      <button type="button" onClick={() => play(true)}>
        Comes home
      </button>
    </div>
  );
}

export function Triads() {
  const [mode, setMode] = useState<'major' | 'minor'>('major');
  const stage = useStage();
  const chord = [60, mode === 'major' ? 64 : 63, 67];
  return (
    <>
      <Choice
        label="The middle note"
        options={[
          { value: 'major', label: 'E: major' },
          { value: 'minor', label: 'E flat: minor' },
        ]}
        value={mode}
        onPick={(next) => {
          setMode(next);
          playChord([60, next === 'major' ? 64 : 63, 67], { dur: 1.1, target: stage.open() });
        }}
      />
      <Keyboard low={60} high={71} marked={chord} computerKeys={false} />
      <Readout>
        From C to the middle note: {mode === 'major' ? 'four' : 'three'} semitones. From C to G:
        seven, both times.
      </Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          playSequence(
            chord.map((m, i) => ({ at: i * 0.3, dur: 0.28, midi: m })),
            { target },
          );
          playChord(chord, { when: audio().currentTime + 1, dur: 1.2, target });
        }}
      >
        Play it
      </Play>
    </>
  );
}

/** Two phrases written for this demonstration, both on white keys only. */
const HOMES = {
  C: [64, 67, 65, 62, 64, 62, 59, 60],
  A: [60, 64, 62, 59, 60, 59, 55, 57],
} as const;

export function TwoHomes() {
  const stage = useStage();
  const play = (which: keyof typeof HOMES) =>
    playSequence(
      HOMES[which].map((midi, i, all) => ({
        at: i * 0.38,
        dur: i === all.length - 1 ? 1.3 : 0.36,
        midi,
      })),
      { target: stage.open() },
    );
  const names = (which: keyof typeof HOMES) =>
    HOMES[which].map((m) => noteName(m, { octave: false })).join(' ');
  return (
    <>
      <p class="phrases">
        <span>{names('C')}</span>
        <span>{names('A')}</span>
      </p>
      <div class="row">
        <Play onClick={() => play('C')}>Settles on C</Play>
        <button type="button" onClick={() => play('A')}>
          Settles on A
        </button>
      </div>
    </>
  );
}

const CHORDS = {
  C: { notes: [48, 52, 55], names: 'C E G' },
  G: { notes: [47, 50, 55], names: 'B D G' },
  G7: { notes: [47, 50, 53, 55], names: 'B D F G' },
} as const;

export function Chords() {
  const [last, setLast] = useState<keyof typeof CHORDS | null>(null);
  const stage = useStage();
  const sound = (name: keyof typeof CHORDS) => {
    playChord(CHORDS[name].notes, { dur: 1.3, target: stage.open() });
    setLast(name);
  };
  return (
    <>
      <div class="row">
        {(Object.keys(CHORDS) as (keyof typeof CHORDS)[]).map((name) => (
          <button
            type="button"
            class={`chip${last === name ? ' on' : ''}`}
            {...(name === 'C' ? { 'data-testid': 'demo-play' } : {})}
            onClick={() => sound(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <Keyboard low={47} high={59} marked={last ? CHORDS[last].notes : []} computerKeys={false} />
      <Readout>
        {last === null
          ? 'Pick a chord.'
          : last === 'C'
            ? 'C E G: at rest.'
            : last === 'G'
              ? 'B D G: the B wants to go up to C.'
              : 'B D F G: the B wants to go up to C, and the F down to E.'}
      </Readout>
      <div class="row">
        {(['G', 'G7'] as const).map((away) => (
          <button
            type="button"
            onClick={() => {
              playSequence(
                (['C', away, 'C'] as const).map((name, i) => ({
                  at: i * 1.1,
                  dur: 1,
                  midi: CHORDS[name].notes,
                })),
                { target: stage.open() },
              );
              setLast('C');
            }}
          >
            C, {away}, C
          </button>
        ))}
      </div>
    </>
  );
}

/** The walk that is played in every key: the first chord, the fourth, the fifth and the first. */
const WALK: readonly Degree[] = [
  { at: 0, kind: 'major' },
  { at: 5, kind: 'major' },
  { at: 7, kind: 'major' },
  { at: 0, kind: 'major' },
];
const KEYS_OF_WALK = ['C', 'G', 'F', 'D'] as const;

/** The same chords in one key after another: the letters change, and the numbers do not. */
export function Numbers() {
  const [home, setHome] = useState<(typeof KEYS_OF_WALK)[number]>('C');
  const stage = useStage();
  const key: Key = { tonic: { letter: home, alter: 0 }, mode: 'major' };
  const letters = WALK.map((degree) => chordIn(degree, key).symbol);
  const play = () => {
    const start = audio().currentTime + 0.08;
    const moments = WALK.map((_, i) => i * 0.9);
    playSequence(
      voiced(WALK, key).map(({ bass, hand }, i) => ({
        at: moments[i]!,
        dur: 0.85,
        midi: [bass, ...hand],
      })),
      { startAt: start, target: stage.open() },
    );
    stage.light(start, moments, moments.length * 0.9);
  };
  return (
    <>
      <Choice
        label="The key"
        options={KEYS_OF_WALK.map((value) => ({ value, label: `in ${value}` }))}
        value={home}
        onPick={(next) => {
          stage.stop();
          setHome(next);
        }}
      />
      <div class="scale-row" data-testid="demo-numbers">
        {WALK.map((degree, i) => (
          <b class={stage.at === i ? 'on' : ''}>{numeral(degree, 'major')}</b>
        ))}
      </div>
      <div class="scale-row" data-testid="demo-letters">
        {letters.map((letter, i) => (
          <b class={stage.at === i ? 'on' : ''}>{letter}</b>
        ))}
      </div>
      <Play onClick={play}>Play it</Play>
      <Readout>
        In {home} it goes {letters.join(', ')}. Counted from {home}: first, fourth, fifth, first.
      </Readout>
    </>
  );
}

/** Five notes written for this demonstration, in semitones from the first. */
const PHRASE = [0, 2, 4, 0, 7];

/** The phrase as a line of steps on a ladder of semitones. `heights` are MIDI numbers, whole or not. */
function PhraseShape(props: { heights: number[]; ghost?: number[]; now: number; label: string }) {
  const low = 53;
  const high = 79;
  const y = (midi: number) => 118 - ((midi - low) / (high - low)) * 112;
  const x = (i: number) => 52 + i * 62;
  const path = (heights: number[]) =>
    line(
      heights.flatMap((h, i): [number, number][] => [
        [x(i) - 20, y(h)],
        [x(i) + 20, y(h)],
      ]),
    );
  return (
    <Figure height={124} label={props.label}>
      {Array.from({ length: high - low + 1 }, (_, i) => low + i).map((midi) =>
        midi % 12 === 0 || midi % 12 === 7 ? (
          <>
            <line class="f-line" x1="26" y1={y(midi)} x2={FIGURE_WIDTH} y2={y(midi)} />
            <text class="f-text" x="2" y={y(midi) + 4}>
              {noteName(midi)}
            </text>
          </>
        ) : null,
      )}
      {props.ghost && <path class="f-curve ghost" d={path(props.ghost)} />}
      <path class="f-curve" d={path(props.heights)} />
      {props.heights.map((h, i) => (
        <circle class={`f-dot${props.now === i ? ' now' : ''}`} cx={x(i)} cy={y(h)} r="5" />
      ))}
    </Figure>
  );
}

export function Transpose() {
  const [shift, setShift] = useState(0);
  const stage = useStage();
  const heights = PHRASE.map((s) => 60 + shift + s);
  return (
    <>
      <Slider
        label={
          shift === 0
            ? 'Not moved'
            : `Moved ${shift > 0 ? 'up' : 'down'} ${Math.abs(shift)} semitone${Math.abs(shift) === 1 ? '' : 's'}`
        }
        min={-6}
        max={12}
        value={shift}
        onInput={setShift}
      />
      <PhraseShape
        heights={heights}
        {...(shift === 0 ? {} : { ghost: PHRASE.map((s) => 60 + s) })}
        now={stage.at}
        label={`The phrase, starting on ${noteName(60 + shift)}. Its shape is the same wherever it starts.`}
      />
      <Readout>
        {heights.map((m) => noteName(m, { octave: false })).join(' ')}: up 2, up 2, down 4, up 7.
      </Readout>
      <Play
        onClick={() => {
          const start = audio().currentTime + 0.08;
          playSequence(
            heights.map((midi, i) => ({ at: i * 0.38, dur: 0.34, midi })),
            { startAt: start, target: stage.open() },
          );
          stage.light(
            start,
            heights.map((_, i) => i * 0.38),
            heights.length * 0.38,
          );
        }}
      >
        Play the phrase
      </Play>
    </>
  );
}

export function AddHertz() {
  const [add, setAdd] = useState(0);
  const stage = useStage();
  const hz = PHRASE.map((s) => midiToHz(60 + s) + add);
  const heights = hz.map((f) => 69 + 12 * Math.log2(f / 440));
  return (
    <>
      <Slider
        label={add === 0 ? 'Nothing added' : `${add} Hz added to every note`}
        min={0}
        max={250}
        step={10}
        value={add}
        onInput={setAdd}
      />
      <PhraseShape
        heights={heights}
        {...(add === 0 ? {} : { ghost: PHRASE.map((s) => 60 + s) })}
        now={stage.at}
        label={`The phrase with ${add} hertz added to every note. The more is added, the flatter its shape becomes.`}
      />
      <Readout>
        The last jump was a fifth, 1.5 to 1. Now it is {(hz[4]! / hz[3]!).toFixed(2)} to 1.
      </Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          const start = audio().currentTime + 0.08;
          hz.forEach((f, i) => playHz(f, { when: start + i * 0.38, dur: 0.34, target }));
          stage.light(
            start,
            hz.map((_, i) => i * 0.38),
            hz.length * 0.38,
          );
        }}
      >
        Play the phrase
      </Play>
    </>
  );
}
