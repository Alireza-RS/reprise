// Demonstrations about hearing several things at once: what reaches an ear
// when three tones sound together, a tone that falls apart when one of its
// parts begins early, two tones in turn that are one line or two, and two
// lines that a composer lets melt or keeps apart.

import { useMemo, useState } from 'preact/hooks';
import { audio, playHarmonics, playSamples } from '../../audio/engine';
import { noteName } from '../../engine/music/notes';
import { midiToHz } from '../../engine/music/pitch';
import {
  bundleSamples,
  gallopMoments,
  gallopSamples,
  gallopTone,
  PARTS,
  twoLines,
} from '../../engine/works/tones';
import { Choice, FIGURE_WIDTH, Figure, Play, Readout, Slider, line, useStage } from './kit';

/** Three tones that have nothing to do with each other, by their piano keys: the A below middle C, and two more above it. */
const THREE = [57, 61, 64] as const;
/** The stretch of time that the picture shows, in seconds. */
const SHOWN = 0.03;

export function OneWave() {
  const [on, setOn] = useState<readonly boolean[]>([true, true, true]);
  const stage = useStage();
  const sounding = THREE.filter((_, i) => on[i]);
  const curve = (keys: readonly number[], middle: number, tall: number) =>
    line(
      Array.from({ length: 181 }, (_, i): [number, number] => {
        const t = (i / 180) * SHOWN;
        const sum = keys.reduce((all, key) => all + Math.sin(2 * Math.PI * midiToHz(key) * t), 0);
        return [10 + (i / 180) * (FIGURE_WIDTH - 20), middle - tall * sum];
      }),
    );
  const play = () => {
    const target = stage.open();
    for (const key of sounding)
      playHarmonics(midiToHz(key), [1], { dur: 1.6, gain: 0.3 / THREE.length, target });
  };
  return (
    <>
      <div class="row demo-choice" role="group" aria-label="Which tones sound">
        {THREE.map((key, i) => (
          <button
            type="button"
            class={`chip${on[i] ? ' on' : ''}`}
            aria-pressed={!!on[i]}
            onClick={() => setOn(on.map((is, k) => (k === i ? !is : is)))}
            data-testid={`demo-tone-${i + 1}`}
          >
            {noteName(key)}
          </button>
        ))}
      </div>
      <Figure
        height={176}
        label={`${sounding.length} tones drawn one under the other, and under them the one curve they add up to`}
      >
        {THREE.map((key, i) => (
          <g class={on[i] ? '' : 'f-gone'}>
            <text class="f-text" x="10" y={12 + i * 30}>
              {noteName(key)}
            </text>
            <path class="f-curve ghost" d={curve([key], 24 + i * 30, 9)} />
          </g>
        ))}
        <line class="f-line" x1="10" y1="104" x2={FIGURE_WIDTH - 10} y2="104" />
        <text class="f-text" x="10" y="118">
          What reaches the ear
        </text>
        <path class="f-curve second" d={curve(sounding, 146, 9)} />
      </Figure>
      <Readout>
        {sounding.length === 0
          ? 'Nothing sounds.'
          : sounding.length === 1
            ? 'One tone, and the curve at the bottom is that tone.'
            : `${sounding.length === 2 ? 'Two' : 'Three'} tones, and one curve at the bottom. Nothing in it says how many there were.`}
      </Readout>
      <Play onClick={play} disabled={sounding.length === 0}>
        Play what reaches the ear
      </Play>
    </>
  );
}

/** The tone whose parts are played with: the A below middle C. */
const BUNDLE_HZ = 220;
/** The part that can begin early: the third from below. */
const EARLY_PART = 3;

export function EarlyPart() {
  const [ms, setMs] = useState(0);
  const stage = useStage();
  const seconds = 1.1;
  const play = (only?: number) => {
    const { sampleRate } = audio();
    const levels = only ? PARTS.map((level, k) => (k + 1 === only ? level : 0)) : PARTS;
    const early = PARTS.map((_, k) => (k + 1 === EARLY_PART ? ms / 1000 : 0));
    playSamples(
      bundleSamples({ hz: BUNDLE_HZ, levels, early: only ? [] : early, seconds, rate: sampleRate }),
      sampleRate,
      { target: stage.open(), gain: 0.8 },
    );
  };
  // The picture: time from left to right, a bar for each part, the lowest at the bottom.
  const [left, right] = [34, FIGURE_WIDTH - 10];
  const whole = 0.4 + seconds;
  const x = (t: number) => left + (t / whole) * (right - left);
  return (
    <>
      <Figure
        height={132}
        label={
          ms === 0
            ? 'Eight parts of one tone as bars, all beginning at the same moment'
            : `Eight parts of one tone as bars. The third from below begins ${ms} thousandths of a second before the others`
        }
      >
        {PARTS.map((level, k) => {
          const begins = 0.4 - (k + 1 === EARLY_PART ? ms / 1000 : 0);
          const y = 112 - k * 14;
          return (
            <>
              <text class="f-text" x="10" y={y + 8}>
                {k + 1}
              </text>
              <rect
                class={k + 1 === EARLY_PART ? 'f-bar now' : 'f-bar'}
                x={x(begins)}
                y={y + 4 - 4 * Math.sqrt(level)}
                width={x(whole) - x(begins)}
                height={2 + 8 * Math.sqrt(level)}
              />
            </>
          );
        })}
        <line class="f-line" x1={x(0.4)} y1="4" x2={x(0.4)} y2="126" />
      </Figure>
      <Slider
        label={
          ms === 0
            ? 'All eight parts begin together'
            : `Part ${EARLY_PART} begins ${ms} thousandths of a second early`
        }
        min={0}
        max={400}
        step={20}
        value={ms}
        onInput={setMs}
      />
      <Readout>
        {BUNDLE_HZ} Hz and its multiples up to {BUNDLE_HZ * PARTS.length} Hz. Part {EARLY_PART} is
        at {BUNDLE_HZ * EARLY_PART} Hz.
      </Readout>
      <div class="row">
        <Play onClick={() => play()}>Play the tone</Play>
        <button type="button" onClick={() => play(EARLY_PART)} data-testid="demo-part">
          Part {EARLY_PART} by itself
        </button>
      </div>
    </>
  );
}

/** The lower tone of the two that take turns, and how often the group of three comes when it is played. */
const GALLOP_LOW = 69;
const ROUNDS = 10;

export function Gallop() {
  const [keys, setKeys] = useState(2);
  const [ms, setMs] = useState(120);
  const stage = useStage();
  const every = ms / 1000;
  const moments = useMemo(() => gallopMoments({ every, rounds: 3 }), [every]);
  const play = () => {
    const { sampleRate } = audio();
    playSamples(
      gallopSamples({
        low: midiToHz(GALLOP_LOW),
        keys,
        every,
        rounds: Math.max(ROUNDS, Math.round(5 / (4 * every))),
        rate: sampleRate,
      }),
      sampleRate,
      { target: stage.open(), gain: 0.5 },
    );
  };
  // Three rounds, time from left to right, the higher tone higher up by its distance.
  const [left, right] = [14, FIGURE_WIDTH - 14];
  const whole = 3 * 4 * every;
  const x = (t: number) => left + (t / whole) * (right - left);
  const wide = Math.max(4, x(gallopTone(every)) - left);
  return (
    <>
      <Figure
        height={96}
        label={`Low, high, low and a rest, three times over. The high tone is ${keys} piano keys above the low one`}
      >
        <line class="f-line" x1={left} y1="84" x2={right} y2="84" />
        {moments.map(({ at, isHigh }) => (
          <rect
            class={isHigh ? 'f-bar now' : 'f-bar'}
            x={x(at)}
            y={isHigh ? 70 - keys * 5 : 70}
            width={wide}
            height="8"
            rx="2"
          />
        ))}
      </Figure>
      <Slider
        label={
          keys === 0
            ? 'Both tones on the same key'
            : `The high tone is ${keys} key${keys === 1 ? '' : 's'} above the low one`
        }
        min={0}
        max={12}
        value={keys}
        onInput={setKeys}
      />
      <Slider
        label={`A tone every ${ms} thousandths of a second`}
        min={60}
        max={300}
        step={10}
        value={ms}
        onInput={setMs}
      />
      <Readout>
        {noteName(GALLOP_LOW)}, {noteName(GALLOP_LOW + keys)}, {noteName(GALLOP_LOW)}, rest.{' '}
        {(1 / every).toFixed(1)} tones a second.
      </Readout>
      <Play onClick={play}>Play it</Play>
    </>
  );
}

/** Both lines have the same colour of sound: a few parts, each weaker than the one below. */
export const LINE_COLOUR = [1, 0.5, 0.33, 0.25, 0.2, 0.16];

export function TwoLines() {
  const [begin, setBegin] = useState<'together' | 'turns'>('together');
  const [move, setMove] = useState<'alongside' | 'own'>('alongside');
  const stage = useStage();
  const { upper, lower, seconds } = useMemo(
    () => twoLines({ isTogether: begin === 'together', isAlongside: move === 'alongside' }),
    [begin, move],
  );
  const play = (which: 'upper' | 'lower' | 'both') => {
    const target = stage.open();
    const start = audio().currentTime + 0.1;
    const notes = [...(which === 'lower' ? [] : upper), ...(which === 'upper' ? [] : lower)];
    for (const { at, dur, key } of notes)
      playHarmonics(midiToHz(key), LINE_COLOUR, {
        when: start + at,
        dur: dur * 0.92,
        gain: 0.16,
        target,
      });
    if (which === 'both')
      stage.light(
        start,
        upper.map(({ at }) => at),
        seconds,
      );
  };
  // Time from left to right, a block for each note, the higher the higher up.
  const [left, right] = [12, FIGURE_WIDTH - 12];
  const all = [...upper, ...lower];
  const [low, high] = [Math.min(...all.map((n) => n.key)), Math.max(...all.map((n) => n.key))];
  const x = (t: number) => left + (t / (seconds + 0.01)) * (right - left);
  const y = (key: number) => 14 + ((high - key) / Math.max(1, high - low)) * 92;
  const together = lower.filter((mine) => upper.some((its) => Math.abs(its.at - mine.at) < 0.001));
  return (
    <>
      <Choice
        label="When the lower line begins its notes"
        options={[
          { value: 'together', label: 'Begin together' },
          { value: 'turns', label: 'Begin in turns' },
        ]}
        value={begin}
        onPick={(next) => {
          stage.stop();
          setBegin(next);
        }}
      />
      <Choice
        label="How the lower line moves"
        options={[
          { value: 'alongside', label: 'Move side by side' },
          { value: 'own', label: 'Move the other way' },
        ]}
        value={move}
        onPick={(next) => {
          stage.stop();
          setMove(next);
        }}
      />
      <Figure
        height={122}
        label={`Two lines of ${upper.length} notes each. ${together.length} of the lower line’s notes begin together with a note of the upper one`}
      >
        {upper.map(({ at, dur, key }, i) => (
          <rect
            class={stage.at === i ? 'f-bar now' : 'f-bar'}
            x={x(at)}
            y={y(key)}
            width={x(at + dur) - x(at) - 2}
            height="7"
            rx="2"
          />
        ))}
        {lower.map(({ at, dur, key }) => (
          <rect
            class="f-area"
            x={x(at)}
            y={y(key)}
            width={x(at + dur) - x(at) - 2}
            height="7"
            rx="2"
          />
        ))}
      </Figure>
      <Readout>
        {together.length} of the {lower.length} notes of the lower line begin together with a note
        of the upper one.{' '}
        {move === 'alongside'
          ? 'It is always 12 keys below: an octave.'
          : 'Where the upper one goes up, it goes down.'}
      </Readout>
      <div class="row">
        <button type="button" onClick={() => play('upper')} data-testid="demo-upper">
          Upper line
        </button>
        <button type="button" onClick={() => play('lower')} data-testid="demo-lower">
          Lower line
        </button>
        <Play onClick={() => play('both')}>Both</Play>
      </div>
    </>
  );
}
