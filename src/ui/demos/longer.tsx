// A demonstration about what cuts a row of notes into groups: twelve notes
// of one height, all alike, and then every third or fourth of them held
// longer, a little at a time. Whether the row falls into groups, and from
// which length on, is left to the ears.

import { useState } from 'preact/hooks';
import { audio, playSequence } from '../../audio/engine';
import { Choice, FIGURE_WIDTH, Figure, Play, Readout, Slider, useStage } from './kit';

/** How many notes the row has, the piano key of all of them, and how many seconds an ordinary one lasts. */
const NOTES = 12;
const KEY = 67;
const SHORT = 0.28;

/** When each note of the row begins and how long it lasts, in seconds, with every `every`-th one `times` as long. */
export function rowOf(every: number, times: number): { at: number; dur: number }[] {
  const out: { at: number; dur: number }[] = [];
  let at = 0;
  for (let i = 0; i < NOTES; i += 1) {
    const dur = (i + 1) % every === 0 ? SHORT * times : SHORT;
    out.push({ at, dur });
    at += dur;
  }
  return out;
}

export function LongNotes() {
  const [every, setEvery] = useState(4);
  const [percent, setPercent] = useState(100);
  const stage = useStage();
  const times = percent / 100;
  const row = rowOf(every, times);
  const whole = row.at(-1)!.at + row.at(-1)!.dur;
  /** The widest the row gets, so that the picture keeps its scale while the slider moves. */
  const widest = rowOf(3, 3).reduce((sum, { dur }) => sum + dur, 0);
  const x = (seconds: number) => 8 + (seconds / widest) * (FIGURE_WIDTH - 16);
  return (
    <>
      <Choice
        label="Which notes are held longer"
        options={[
          { value: 3, label: 'Every third' },
          { value: 4, label: 'Every fourth' },
        ]}
        value={every}
        onPick={(next) => {
          stage.stop();
          setEvery(next);
        }}
      />
      <Slider
        label={
          percent === 100
            ? 'All twelve notes alike'
            : `Every ${every === 3 ? 'third' : 'fourth'} note ${times} times as long`
        }
        min={100}
        max={300}
        step={25}
        value={percent}
        onInput={(next) => {
          stage.stop();
          setPercent(next);
        }}
      />
      <Figure
        height={44}
        label={`Twelve notes in a row from left to right, each as wide as it is long${percent === 100 ? '' : `, every ${every === 3 ? 'third' : 'fourth'} one wider`}.`}
      >
        {row.map(({ at, dur }, i) => (
          <rect
            class={`f-bar${stage.at === i ? ' now' : ''}`}
            x={x(at)}
            y="10"
            width={Math.max(2, x(at + dur) - x(at) - 3)}
            height="22"
            rx="3"
          />
        ))}
      </Figure>
      <Readout>
        An ordinary note lasts {SHORT} seconds
        {percent === 100
          ? ', and so do all twelve.'
          : `, and every ${every === 3 ? 'third' : 'fourth'} one ${Math.round(SHORT * times * 100) / 100}: the next note comes that much later.`}
      </Readout>
      <Play
        onClick={() => {
          const start = audio().currentTime + 0.08;
          playSequence(
            row.map(({ at, dur }) => ({ at, dur: dur * 0.92, midi: KEY })),
            { startAt: start, target: stage.open() },
          );
          stage.light(
            start,
            row.map(({ at }) => at),
            whole,
          );
        }}
      >
        Play the row
      </Play>
    </>
  );
}
