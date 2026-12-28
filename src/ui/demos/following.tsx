// Demonstrations about following one line among several: two lines that
// differ in nothing but the side they come from, and a sound in which one
// tone after another grows louder, suddenly or slowly.

import { useState } from 'preact/hooks';
import { audio, playHarmonics, playSamples } from '../../audio/engine';
import { midiToHz } from '../../engine/music/pitch';
import {
  furtherBy,
  GROW,
  growingSamples,
  laterBy,
  type LineNote,
  PARTS,
  sameKeys,
} from '../../engine/works/tones';
import { FIGURE_WIDTH, Figure, Play, Readout, Slider, useStage } from './kit';
import { LINE_COLOUR } from './lines';

/** Two lines that begin in turns on the same keys. */
const SAME = sameKeys();
/** The head in the picture, seen from above: its middle, how wide it is, and how far away the lines are drawn. */
const HEAD = { x: FIGURE_WIDTH / 2, y: 112, half: 22, away: 88 } as const;

/** A way to the speakers that reaches one ear a moment after the other. */
function toEars(target: AudioNode, leftLater: number, rightLater: number): AudioNode {
  const ctx = target.context;
  const into = ctx.createGain();
  const ears = ctx.createChannelMerger(2);
  [leftLater, rightLater].forEach((later, ear) => {
    const wait = ctx.createDelay(0.01);
    wait.delayTime.value = later;
    into.connect(wait);
    wait.connect(ears, 0, ear);
  });
  ears.connect(target);
  return into;
}

export function TwoPlaces() {
  const [degrees, setDegrees] = useState(0);
  const stage = useStage();
  const later = laterBy(degrees);
  const play = (which: 'left' | 'right' | 'both') => {
    const target = stage.open();
    const start = audio().currentTime + 0.1;
    const line = (notes: readonly LineNote[], into: AudioNode) => {
      for (const { at, dur, key } of notes)
        playHarmonics(midiToHz(key), LINE_COLOUR, {
          when: start + at,
          dur: dur * 0.92,
          gain: 0.18,
          target: into,
        });
    };
    if (which !== 'right') line(SAME.one, toEars(target, 0, later));
    if (which !== 'left') line(SAME.other, toEars(target, later, 0));
  };
  const turn = (degrees * Math.PI) / 180;
  const [aside, ahead] = [HEAD.away * Math.sin(turn), HEAD.away * Math.cos(turn)];
  return (
    <>
      <Figure
        height={148}
        label={
          degrees === 0
            ? 'A head seen from above, with both lines straight ahead of it'
            : `A head seen from above, with one line ${degrees} degrees to its left and the other as far to its right. The way from the left line to the right ear is longer than the way to the left ear`
        }
      >
        <line
          class="f-line"
          x1={HEAD.x - aside}
          y1={HEAD.y - ahead}
          x2={HEAD.x - HEAD.half}
          y2={HEAD.y}
        />
        <line
          class="f-line"
          x1={HEAD.x - aside}
          y1={HEAD.y - ahead}
          x2={HEAD.x + HEAD.half}
          y2={HEAD.y}
        />
        <circle class="f-area" cx={HEAD.x} cy={HEAD.y} r={HEAD.half} />
        <path
          class="f-area"
          d={`M${HEAD.x - 5} ${HEAD.y - HEAD.half + 1}L${HEAD.x} ${HEAD.y - HEAD.half - 7}L${HEAD.x + 5} ${HEAD.y - HEAD.half + 1}Z`}
        />
        <circle class="f-dot" cx={HEAD.x - HEAD.half} cy={HEAD.y} r="4" />
        <circle class="f-dot" cx={HEAD.x + HEAD.half} cy={HEAD.y} r="4" />
        <circle class="f-dot now" cx={HEAD.x + aside} cy={HEAD.y - ahead} r="8" />
        <circle class="f-dot now" cx={HEAD.x - aside} cy={HEAD.y - ahead} r="8" />
        <text class="f-text" x="12" y={HEAD.y + 4}>
          Left
        </text>
        <text class="f-text" x={FIGURE_WIDTH - 12} y={HEAD.y + 4} text-anchor="end">
          Right
        </text>
      </Figure>
      <Slider
        label={
          degrees === 0
            ? 'Both lines straight ahead'
            : `One line ${degrees} degrees to the left, the other as far to the right`
        }
        min={0}
        max={90}
        step={10}
        value={degrees}
        onInput={(next) => {
          stage.stop();
          setDegrees(next);
        }}
      />
      <Readout>
        {degrees === 0
          ? 'Both ears get both lines at the same moment.'
          : `The left line has about ${Math.round(furtherBy(degrees) * 100)} centimetres further to go to the right ear, and gets there ${Math.round((later * 1e6) / 10) * 10} millionths of a second later. For the right line it is the other way round.`}
      </Readout>
      <div class="row">
        <button type="button" onClick={() => play('left')} data-testid="demo-left">
          Left line
        </button>
        <button type="button" onClick={() => play('right')} data-testid="demo-right">
          Right line
        </button>
        <Play onClick={() => play('both')}>Both</Play>
      </div>
    </>
  );
}

/** The tone that goes on, the A below middle C, and the two of its parts that grow: which comes first is left to chance. */
const TONE_HZ = 220;
const GROWING: readonly [number, number] = [4, 6];

/** How often somebody was right, at each quickness that was tried. */
type Tally = Readonly<Record<number, readonly [right: number, all: number]>>;

export function SuddenPart() {
  const [slow, setSlow] = useState(0);
  const [isUp, setIsUp] = useState<boolean | null>(null);
  const [said, setSaid] = useState<boolean | null>(null);
  const [tally, setTally] = useState<Tally>({});
  const stage = useStage();
  /** How long a tone takes to grow, in thousandths of a second. At once would click. */
  const ms = Math.max(10, slow);
  const play = () => {
    // The same again until it has been answered, and then another.
    const up = isUp === null || said !== null ? Math.random() < 0.5 : isUp;
    setIsUp(up);
    setSaid(null);
    const { sampleRate } = audio();
    playSamples(
      growingSamples({
        hz: TONE_HZ,
        levels: PARTS,
        parts: up ? [GROWING[0], GROWING[1]] : [GROWING[1], GROWING[0]],
        rise: ms / 1000,
        rate: sampleRate,
      }),
      sampleRate,
      { target: stage.open(), gain: 0.8 },
    );
  };
  const answer = (up: boolean) => {
    if (isUp === null || said !== null) return;
    setSaid(up);
    const [right, all] = tally[ms] ?? [0, 0];
    setTally({ ...tally, [ms]: [right + (up === isUp ? 1 : 0), all + 1] });
  };
  const here = tally[ms];
  // Time from left to right, a bar for each tone. The two that grew are shown once it is answered.
  const [left, right] = [34, FIGURE_WIDTH - 10];
  const x = (t: number) => left + (t / GROW.seconds) * (right - left);
  const order = isUp ? GROWING : [...GROWING].reverse();
  return (
    <>
      <Figure
        height={124}
        label={
          said === null
            ? 'Eight tones as bars, one above the other, that sound all the time'
            : `Eight tones as bars. Tone ${order[0]} grew louder first, and then tone ${order[1]}`
        }
      >
        {PARTS.map((_, k) => {
          const y = 108 - k * 14;
          const from = said === null ? undefined : GROW.moments[order.indexOf(k + 1)];
          return (
            <>
              <text class="f-text" x="10" y={y + 6}>
                {k + 1}
              </text>
              <rect class="f-bar" x={left} y={y} width={right - left} height="4" />
              {from !== undefined && (
                <path
                  class="f-bar now"
                  d={`M${x(from)} ${y + 2}L${x(from + ms / 1000)} ${y - 4}L${x(from + GROW.stays)} ${y - 4}L${x(from + GROW.stays + GROW.back)} ${y + 2}L${x(from + GROW.stays)} ${y + 8}L${x(from + ms / 1000)} ${y + 8}Z`}
                />
              )}
            </>
          );
        })}
      </Figure>
      <Slider
        label={`Each of the two grows within ${ms} thousandths of a second`}
        min={0}
        max={400}
        step={100}
        value={slow}
        onInput={(next) => {
          stage.stop();
          setIsUp(null);
          setSaid(null);
          setSlow(next);
        }}
      />
      <div class="row">
        <Play onClick={play}>{said === null && isUp !== null ? 'Play it again' : 'Play it'}</Play>
        <button
          type="button"
          onClick={() => answer(true)}
          disabled={isUp === null || said !== null}
          data-testid="demo-higher"
        >
          The second was higher
        </button>
        <button
          type="button"
          onClick={() => answer(false)}
          disabled={isUp === null || said !== null}
          data-testid="demo-lower"
        >
          The second was lower
        </button>
      </div>
      <Readout>
        {said === null
          ? 'Which way did it go? You are told once you have said it.'
          : `${said === isUp ? 'Right' : 'Not this time'}: the second was ${isUp ? 'higher' : 'lower'}.`}
        {here ? ` At this setting you were right ${here[0]} of ${here[1]} times.` : ''}
      </Readout>
    </>
  );
}
