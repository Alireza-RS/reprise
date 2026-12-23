// Demonstrations about time: the beat, how it is grouped, how it is cut up,
// and what late sound does to it.

import { useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { audio, click, playHz, playNote } from '../../audio/engine';
import { rem } from '../rem';
import { Choice, Play, Readout, Slider, clicksAt, useStage } from './kit';

export function Metronome() {
  const [bpm, setBpm] = useState(60);
  const stage = useStage();
  return (
    <>
      <Slider label={`${bpm} beats a minute`} min={40} max={200} value={bpm} onInput={setBpm} />
      <Readout>One beat lasts {(60 / bpm).toFixed(2)} seconds.</Readout>
      <div class="row">
        <Play onClick={() => clicksAt(bpm, 8, 0, { target: stage.open() })}>Eight beats</Play>
        <button type="button" onClick={stage.stop}>
          Stop
        </button>
      </div>
    </>
  );
}

export function Meter() {
  const [perBar, setPerBar] = useState(3);
  const stage = useStage();
  const beat = 60 / 108;
  const beats = perBar * 4;
  return (
    <>
      <Choice
        label="Beats in a bar"
        options={[
          { value: 3, label: 'Three in a bar' },
          { value: 4, label: 'Four in a bar' },
        ]}
        value={perBar}
        onPick={(n) => {
          stage.stop();
          setPerBar(n);
        }}
      />
      <div class="counts" aria-hidden="true">
        {Array.from({ length: perBar }, (_, i) => (
          <span class={stage.at >= 0 && stage.at % perBar === i ? 'on' : ''}>
            {i === 0 ? 'ONE' : ['two', 'three', 'four'][i - 1]}
          </span>
        ))}
      </div>
      <Play
        onClick={() => {
          const start = clicksAt(108, beats, perBar, { target: stage.open() });
          stage.light(
            start,
            Array.from({ length: beats }, (_, i) => i * beat),
            beats * beat,
          );
        }}
      >
        Play four bars
      </Play>
    </>
  );
}

export function BeatGap() {
  const [silent, setSilent] = useState(4);
  const stage = useStage();
  const bpm = 100;
  return (
    <>
      <Choice
        label="Length of the gap"
        options={[
          { value: 4, label: '4 beats of silence' },
          { value: 8, label: '8 beats of silence' },
        ]}
        value={silent}
        onPick={setSilent}
      />
      <Readout>Eight clicks, then {silent} beats of nothing, then eight more.</Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          const start = clicksAt(bpm, 8, 0, { target });
          for (let i = 0; i < 8; i += 1)
            click(start + ((8 + silent + i) * 60) / bpm, false, 0.35, target);
        }}
      >
        Play it and nod
      </Play>
    </>
  );
}

/** Two bars written for this demonstration: note and length in beats. */
const FIT_TUNE: [number, number][] = [
  [67, 1],
  [64, 1],
  [67, 1],
  [72, 1],
  [71, 0.5],
  [69, 0.5],
  [67, 1],
  [64, 2],
];

export function PulseFit() {
  const [every, setEvery] = useState(1);
  const stage = useStage();
  const bpm = 104;
  const beat = 60 / bpm;
  return (
    <>
      <Choice
        label="How often it clicks"
        options={[
          { value: 2, label: 'Half as often' },
          { value: 1, label: 'Once a beat' },
          { value: 0.5, label: 'Twice as often' },
        ]}
        value={every}
        onPick={setEvery}
      />
      <Readout>{bpm / every} clicks a minute under a tune that stays the same.</Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          const start = clicksAt(bpm / every, 16 / every, 0, { target });
          let at = 0;
          for (const [midi, beats] of [...FIT_TUNE, ...FIT_TUNE]) {
            playNote(midi, { when: start + at * beat, dur: beats * beat * 0.9, gain: 0.2, target });
            at += beats;
          }
        }}
      >
        Play the tune
      </Play>
    </>
  );
}

export function Groups() {
  const [every, setEvery] = useState(0);
  const stage = useStage();
  const bpm = 150;
  const clicks = 24;
  return (
    <>
      <Choice
        label="Which clicks are stressed"
        options={[
          { value: 0, label: 'All the same' },
          { value: 2, label: 'Every 2nd' },
          { value: 3, label: 'Every 3rd' },
          { value: 4, label: 'Every 4th' },
        ]}
        value={every}
        onPick={setEvery}
      />
      <div class="ticks" aria-hidden="true">
        {Array.from({ length: clicks }, (_, i) => (
          <span
            class={`${every > 0 && i % every === 0 ? 'strong' : ''}${stage.at === i ? ' on' : ''}`}
          />
        ))}
      </div>
      <div class="row">
        <Play
          onClick={() => {
            const start = clicksAt(bpm, clicks, every, { target: stage.open() });
            stage.light(
              start,
              Array.from({ length: clicks }, (_, i) => (i * 60) / bpm),
              (clicks * 60) / bpm,
            );
          }}
        >
          Play twenty-four clicks
        </Play>
        <button
          type="button"
          onClick={() => {
            stage.stop();
          }}
        >
          Stop
        </button>
      </div>
    </>
  );
}

/** Rows that fill the same four beats. */
const VALUE_ROWS: { name: string; lengths: number[] }[] = [
  { name: 'Whole', lengths: [4] },
  { name: 'Half', lengths: [2, 2] },
  { name: 'Quarter', lengths: [1, 1, 1, 1] },
  { name: 'Eighth', lengths: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5] },
  { name: 'Dotted half and quarter', lengths: [3, 1] },
];

/** Notes of given lengths, each drawn as wide as it is long, over four clicks. */
function LengthRow(props: { name: string; lengths: number[]; testid?: string; midi?: number }) {
  const stage = useStage();
  const beat = 60 / 90;
  const total = props.lengths.reduce((a, b) => a + b, 0);
  const starts = props.lengths.map((_, i) => props.lengths.slice(0, i).reduce((a, b) => a + b, 0));
  return (
    <button
      type="button"
      class="length-row"
      data-testid={props.testid}
      onClick={() => {
        const target = stage.open();
        const start = clicksAt(90, 4, 0, { target });
        props.lengths.forEach((beats, i) =>
          playNote(props.midi ?? 67, {
            when: start + starts[i]! * beat,
            dur: beats * beat * 0.92,
            voice: 'hum',
            gain: 0.2,
            target,
          }),
        );
        stage.light(
          start,
          starts.map((s) => s * beat),
          total * beat,
        );
      }}
    >
      <span class="length-name">{props.name}</span>
      <span class="length-bars" style={{ width: `${(total / 4) * 100}%` }} aria-hidden="true">
        {props.lengths.map((beats, i) => (
          <span class={stage.at === i ? 'on' : ''} style={{ flexGrow: beats }} />
        ))}
      </span>
    </button>
  );
}

export function Values() {
  return (
    <div class="length-rows">
      {VALUE_ROWS.map((row, i) => (
        <LengthRow
          name={row.name}
          lengths={row.lengths}
          {...(i === 0 ? { testid: 'demo-play' } : {})}
        />
      ))}
    </div>
  );
}

export function Tie() {
  return (
    <div class="length-rows">
      <LengthRow name="Half note, then a quarter: two starts" lengths={[2, 1]} midi={64} />
      <LengthRow
        name="Half note tied to a quarter: one start"
        lengths={[3]}
        midi={64}
        testid="demo-play"
      />
    </div>
  );
}

export function Swing() {
  const [percent, setPercent] = useState(50);
  const stage = useStage();
  const bpm = 100;
  const beat = 60 / bpm;
  return (
    <>
      <Slider
        label={`The first note takes ${percent} percent of the beat`}
        min={50}
        max={75}
        value={percent}
        onInput={setPercent}
      />
      <div class="swing-picture" aria-hidden="true">
        {Array.from({ length: 4 }, () => (
          <span>
            <i style={{ width: `${percent}%` }} />
            <i style={{ width: `${100 - percent}%` }} />
          </span>
        ))}
      </div>
      <Readout>
        Long to short: {(percent / (100 - percent)).toFixed(2)} to 1
        {percent === 50 ? ' (straight)' : percent === 67 ? ' (two to one)' : ''}
      </Readout>
      <Play
        onClick={() => {
          const target = stage.open();
          const start = clicksAt(bpm, 8, 4, { target });
          for (let i = 0; i < 8; i += 1) {
            playNote(72, { when: start + i * beat, dur: 0.1, gain: 0.18, target });
            playNote(72, {
              when: start + (i + percent / 100) * beat,
              dur: 0.1,
              gain: 0.12,
              target,
            });
          }
        }}
      >
        Play two bars
      </Play>
    </>
  );
}

export function Grid16() {
  const [slots, setSlots] = useState<boolean[]>(() =>
    Array.from({ length: 16 }, (_, i) => [0, 3, 6, 8, 10, 11, 14].includes(i)),
  );
  const stage = useStage();
  const bpm = 90;
  const sixteenth = 60 / bpm / 4;
  const onBeat = Array.from({ length: 16 }, (_, i) => i % 4 === 0);
  return (
    <>
      <div class="slots" role="group" aria-label="The sixteen places of a bar">
        {slots.map((on, i) => (
          <button
            type="button"
            class={`${on ? 'on' : ''}${stage.at >= 0 && stage.at % 16 === i ? ' now' : ''}`}
            aria-pressed={on}
            aria-label={`Place ${i + 1}`}
            onClick={() => setSlots(slots.map((v, j) => (j === i ? !v : v)))}
          >
            {i % 4 === 0 ? i / 4 + 1 : '·'}
          </button>
        ))}
      </div>
      <div class="row">
        <Play
          onClick={() => {
            const target = stage.open();
            const start = clicksAt(bpm, 8, 4, { target });
            for (let i = 0; i < 32; i += 1) {
              if (slots[i % 16])
                playHz(330, {
                  when: start + i * sixteenth,
                  dur: 0.06,
                  voice: 'sine',
                  gain: 0.25,
                  target,
                });
            }
            stage.light(
              start,
              Array.from({ length: 32 }, (_, i) => i * sixteenth),
              32 * sixteenth,
            );
          }}
        >
          Play the bar twice
        </Play>
        <button type="button" onClick={() => setSlots(onBeat)}>
          Only the beats
        </button>
      </div>
    </>
  );
}

export function Strum() {
  const pattern = [...'D-DU-UDU'];
  const [bpm, setBpm] = useState(72);
  const stage = useStage();
  const eighth = 60 / bpm / 2;
  const chord = [40, 47, 52, 55, 59, 64]; // E minor on all six strings
  return (
    <>
      <div class="strum" aria-label="Down, miss, down, up, miss, up, down, up">
        {pattern.map((stroke, i) => (
          <span
            class={`${stroke === '-' ? 'miss' : ''}${stage.at >= 0 && stage.at % 8 === i ? ' on' : ''}`}
          >
            <b aria-hidden="true">{i % 2 === 0 ? '↓' : '↑'}</b>
            <small aria-hidden="true">{i % 2 === 0 ? i / 2 + 1 : 'and'}</small>
          </span>
        ))}
      </div>
      <Slider label={`${bpm} beats a minute`} min={50} max={120} value={bpm} onInput={setBpm} />
      <Play
        onClick={() => {
          const target = stage.open();
          const start = clicksAt(bpm, 8, 4, { target });
          for (let i = 0; i < 16; i += 1) {
            const stroke = pattern[i % 8]!;
            if (stroke === '-') continue;
            const order = stroke === 'D' ? chord : [...chord].reverse().slice(0, 4);
            order.forEach((midi, k) =>
              playNote(midi, {
                when: start + i * eighth + k * 0.008,
                dur: 0.25,
                voice: 'pluck',
                gain: 0.08,
                target,
              }),
            );
          }
          stage.light(
            start,
            Array.from({ length: 16 }, (_, i) => i * eighth),
            16 * eighth,
          );
        }}
      >
        Play two bars
      </Play>
    </>
  );
}

export function Delay() {
  const [ms, setMs] = useState(0);
  const [flash, setFlash] = useState(false);
  const stage = useStage();
  return (
    <>
      <Slider
        label={`The click comes ${ms} thousandths of a second after the flash`}
        min={0}
        max={250}
        step={10}
        value={ms}
        onInput={setMs}
      />
      <div class={`beat${flash ? ' flash' : ''}`} style={{ marginBlock: rem(0.2) }} />
      <Play
        onClick={() => {
          // The sound needs a moment to get through the sound card, so the flash waits as long.
          const ctx = audio();
          const wait = (ctx.outputLatency || ctx.baseLatency || 0) * 1000;
          click(ctx.currentTime + ms / 1000, false, 0.5, stage.open());
          window.setTimeout(() => {
            viewWindow().requestAnimationFrame(() => setFlash(true));
            window.setTimeout(() => setFlash(false), 90);
          }, wait);
        }}
      >
        Flash and click
      </Play>
    </>
  );
}
