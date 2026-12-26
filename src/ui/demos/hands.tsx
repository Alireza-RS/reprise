// Demonstrations about playing with two hands: two rhythms as one row, and how
// close together two notes have to be to be one.

import { useMemo, useState } from 'preact/hooks';
import { audio, playNote } from '../../audio/engine';
import { handsAbc } from '../../content/hands';
import { handsPassage, SIDES, type Side } from '../../engine/hands/meet';
import { parseScore } from '../../engine/score/score';
import { Braid } from '../Braid';
import { Choice, Figure, Play, Readout, Slider, useStage } from './kit';

const PATTERNS = [
  { value: 'hold', label: 'One hand holds', meter: '4/4', hands: ['B B B B |', 'B2 B2 |'] },
  { value: 'turns', label: 'In turns', meter: '4/4', hands: ['z B z B |', 'B z B z |'] },
  { value: 'three', label: 'Three against two', meter: '3/4', hands: ['B B B |', 'B3/2 B3/2 |'] },
] as const;

const BPM = 80;
const TIMES = 4;
const NOTE: Record<Side, number> = { right: 76, left: 52 };
const SAYS = { both: 'both', right: 'right', left: 'left' } as const;

export function TwoHands() {
  const [name, setName] = useState<(typeof PATTERNS)[number]['value']>('hold');
  const stage = useStage();
  const { meter, hands } = PATTERNS.find(({ value }) => value === name)!;
  const { moments, timeline } = useMemo(
    () => handsPassage(parseScore(handsAbc(meter, hands)), 1, 1, BPM),
    [meter, hands],
  );
  const play = (sides: readonly Side[]) => {
    const target = stage.open();
    const start = audio().currentTime + 0.1;
    const lit: number[] = [];
    for (let time = 0; time < TIMES; time += 1)
      for (const { ms, notes } of moments) {
        const at = (time * timeline.lengthMs + ms) / 1000;
        lit.push(at);
        for (const { side, beats } of notes)
          if (sides.includes(side))
            playNote(NOTE[side], {
              when: start + at,
              dur: (beats * timeline.beatMs * 0.85) / 1000,
              gain: 0.22,
              target,
            });
      }
    if (sides.length === 2) stage.light(start, lit, (TIMES * timeline.lengthMs) / 1000);
  };
  return (
    <>
      <Choice
        label="Which two rhythms"
        options={PATTERNS}
        value={name}
        onPick={(next) => {
          stage.stop();
          setName(next);
        }}
      />
      <Braid
        moments={moments}
        beats={timeline.beats}
        beatsPerBar={timeline.beatsPerBar}
        {...(stage.at >= 0 ? { current: stage.at % moments.length } : {})}
        label="The two hands as one row"
        isRhythm
      />
      <Readout>{moments.map(({ turn }) => SAYS[turn]).join(', ')}</Readout>
      <div class="row">
        <button type="button" onClick={() => play(['right'])} data-testid="demo-right">
          Right hand
        </button>
        <button type="button" onClick={() => play(['left'])} data-testid="demo-left">
          Left hand
        </button>
        <Play onClick={() => play(SIDES)}>Both</Play>
      </div>
    </>
  );
}

/** How far apart the two notes can be pushed, in milliseconds. */
const FARTHEST = 150;

export function Together() {
  const [apart, setApart] = useState(0);
  const stage = useStage();
  const across = (ms: number) => 40 + (280 * ms) / FARTHEST;
  return (
    <>
      <Slider
        label={`${apart} thousandths of a second apart`}
        min={0}
        max={FARTHEST}
        step={5}
        value={apart}
        onInput={setApart}
      />
      <Figure height={74} label={`Two notes, ${apart} thousandths of a second apart`}>
        <rect
          class="f-area"
          x={across(0)}
          y={6}
          width={across(30) - across(0)}
          height={48}
          rx={3}
        />
        <rect class="f-bar now" x={across(apart)} y={10} width={26} height={18} rx={3} />
        <rect class="f-bar" x={across(0)} y={32} width={26} height={18} rx={3} />
        <text class="f-text" x={across(0)} y={70} text-anchor="middle">
          0
        </text>
        <text class="f-text" x={across(30)} y={70} text-anchor="middle">
          30
        </text>
        <text class="f-text" x={across(FARTHEST)} y={70} text-anchor="middle">
          {FARTHEST}
        </text>
      </Figure>
      <Play
        onClick={() => {
          const target = stage.open();
          const start = audio().currentTime + 0.1;
          for (let i = 0; i < 4; i += 1) {
            const when = start + i * 0.9;
            playNote(NOTE.left, { when, dur: 0.5, gain: 0.22, target });
            playNote(NOTE.right, { when: when + apart / 1000, dur: 0.5, gain: 0.22, target });
          }
        }}
      >
        Play it four times
      </Play>
    </>
  );
}
