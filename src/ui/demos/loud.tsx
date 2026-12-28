// Demonstrations about loudness: the ladder of letters, and one single note
// that is asked to grow, on an instrument that can do it and on one that cannot.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, isHeld, playNote } from '../../audio/engine';
import { fetchInstrument } from '../../audio/instruments';
import { fetchPiano } from '../../audio/piano';
import { LETTERS_OF_LOUDNESS, timesOf } from '../../engine/score/loudness';
import { Choice, Figure, FIGURE_WIDTH, line, Play, Readout, useStage } from './kit';

/** An ordinary note of the app, which is what mf stands for. */
const ORDINARY = 0.28;
const LADDER = ['pp', 'p', 'mp', 'mf', 'f', 'ff'] as const;
const APART = 0.75;
const TALL = 110;

export function Ladder() {
  const [chosen, setChosen] = useState<readonly number[]>([3]);
  const stage = useStage();
  const lit = chosen[Math.max(0, stage.at)] ?? chosen.at(-1)!;
  const play = (steps: readonly number[]) => {
    const target = stage.open();
    const start = audio().currentTime + 0.1;
    setChosen(steps);
    steps.forEach((step, i) => {
      const gain = ORDINARY * timesOf(LETTERS_OF_LOUDNESS[LADDER[step]!]);
      playNote(60, { when: start + i * APART, dur: 0.6, gain, target });
    });
    const moments = steps.map((_, i) => i * APART);
    stage.light(start, moments, steps.length * APART);
  };
  const wide = FIGURE_WIDTH / LADDER.length;
  const most = LETTERS_OF_LOUDNESS.ff;
  const swing = 2 ** (lit / 2);
  return (
    <>
      <Figure
        height={TALL + 24}
        label={`How far the air swings at each step, from pp to ff. Now: ${LADDER[lit]}`}
      >
        {LADDER.map((letter, i) => {
          const high = TALL * timesOf(LETTERS_OF_LOUDNESS[letter] - most);
          return (
            <>
              <rect
                class={`f-bar${i === lit ? ' now' : ''}`}
                x={i * wide + 8}
                y={TALL - high}
                width={wide - 16}
                height={high}
              />
              <text class="f-text" x={(i + 0.5) * wide} y={TALL + 18} text-anchor="middle">
                {letter}
              </text>
            </>
          );
        })}
      </Figure>
      <Readout>
        {lit === 0
          ? 'pp, the lowest step.'
          : `${LADDER[lit]}: ${2 ** lit} times the power of pp. The air swings ${swing.toFixed(1)} times as far, which is what the bars show.`}
      </Readout>
      <Choice
        label="One step"
        options={LADDER.map((letter, value) => ({
          value,
          label: <i class="sign-letter">{letter}</i>,
        }))}
        value={lit}
        onPick={(step) => play([step])}
      />
      <div class="row">
        <Play onClick={() => play([0, 1, 2, 3, 4, 5])}>Up the ladder</Play>
        <button type="button" onClick={() => play([0, 5])}>
          Softest, then loudest
        </button>
      </div>
    </>
  );
}

type Player = 'violin' | 'horn' | 'piano';
/** How long the note is held, in seconds, and what the picture shows: decibels below the most a sound card takes. */
const HELD = 5;
const [TOP, BOTTOM] = [-10, -45];

/** Holds one note under a wedge, and draws how loud it really is while it sounds. */
export function OneNote() {
  const [who, setWho] = useState<Player>('violin');
  const [isComing, setIsComing] = useState(false);
  const [heard, setHeard] = useState<readonly (readonly [number, number])[]>([]);
  const stage = useStage();
  const turn = useRef(0);
  useEffect(() => () => void (turn.current += 1), []);

  const play = async () => {
    const mine = (turn.current += 1);
    setIsComing(true);
    // (Without a connection a plain tone stands in, and the picture shows that one.)
    await (who === 'piano' ? fetchPiano() : fetchInstrument(who)).catch(() => undefined);
    if (turn.current !== mine) return;
    setIsComing(false);
    const target = stage.open();
    const ctx = audio();
    const ear = ctx.createAnalyser();
    target.connect(ear);
    const start = ctx.currentTime + 0.1;
    playNote(67, {
      when: start,
      dur: HELD,
      target,
      // One stroke is as loud as it is. What can grow begins at pp, and is at ff in the end.
      ...(who === 'piano'
        ? { voice: 'keys', gain: ORDINARY }
        : {
            as: who,
            gain: ORDINARY * timesOf(LETTERS_OF_LOUDNESS.pp),
            swell: [{ at: HELD, times: timesOf(LETTERS_OF_LOUDNESS.ff - LETTERS_OF_LOUDNESS.pp) }],
          }),
    });
    const samples = new Float32Array(ear.fftSize);
    const points: [number, number][] = [];
    const look = () => {
      const t = ctx.currentTime - start;
      if (turn.current !== mine || t > HELD) return;
      window.requestAnimationFrame(look);
      if (isHeld.peek()) return;
      ear.getFloatTimeDomainData(samples);
      const power = samples.reduce((sum, x) => sum + x * x, 0) / samples.length;
      if (t > 0 && power > 0) {
        const level = Math.min(TOP, Math.max(BOTTOM, 10 * Math.log10(power)));
        points.push([(t / HELD) * FIGURE_WIDTH, 34 + (96 * (TOP - level)) / (TOP - BOTTOM)]);
        setHeard([...points]);
      }
    };
    look();
  };

  const isPiano = who === 'piano';
  return (
    <>
      <Figure
        height={136}
        label={
          heard.length === 0
            ? 'A wedge that opens. Under it the loudness is drawn while the note sounds.'
            : isPiano
              ? 'Under the wedge the note of the piano only gets softer'
              : 'Under the wedge the note gets louder and louder'
        }
      >
        <path class="f-line strong" d={`M${FIGURE_WIDTH - 4} 3L4 13L${FIGURE_WIDTH - 4} 23`} />
        <line class="f-line" x1="0" y1="132" x2={FIGURE_WIDTH} y2="132" />
        <path class="f-curve" d={line(heard)} />
      </Figure>
      <Readout>
        {heard.length === 0
          ? 'The line is measured while the note sounds.'
          : isPiano
            ? 'One stroke, and from then on the string only loses.'
            : 'The bow or the breath gives more and more, and one note grows.'}
      </Readout>
      <Choice<Player>
        label="Who holds the note"
        options={[
          { value: 'violin', label: 'A violin' },
          { value: 'horn', label: 'A horn' },
          { value: 'piano', label: 'A piano' },
        ]}
        value={who}
        onPick={(one) => {
          turn.current += 1;
          stage.stop();
          setIsComing(false);
          setHeard([]);
          setWho(one);
        }}
      />
      <Play onClick={() => void play()}>
        {isComing ? 'Fetching it' : 'Hold one note for five seconds'}
      </Play>
    </>
  );
}
