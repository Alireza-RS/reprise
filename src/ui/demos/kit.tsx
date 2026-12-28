// What the demonstrations are made of: sliders, choices, figures, and ways to
// make a sound that can be stopped again.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, click, output } from '../../audio/engine';
import { RangeInput } from '../RangeInput';
import { PlayButton } from '../Sign';

export function Slider(props: {
  label: ComponentChildren;
  min: number;
  max: number;
  step?: number;
  value: number;
  onInput: (value: number) => void;
}) {
  return (
    <label class="demo-slider">
      <span>{props.label}</span>
      <RangeInput
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        data-testid="demo-slider"
        onInput={(e) => props.onInput(Number((e.target as HTMLInputElement).value))}
      />
    </label>
  );
}

/** A row of choices, one of them on. */
export function Choice<T extends string | number>(props: {
  label: string;
  options: readonly { value: T; label: ComponentChildren }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div class="row demo-choice" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button
          type="button"
          class={`chip${o.value === props.value ? ' on' : ''}`}
          aria-pressed={o.value === props.value}
          onClick={() => props.onPick(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** The one button that makes the sound. */
export function Play(props: {
  onClick: () => void;
  disabled?: boolean;
  /** Whether it plays, where it can be ended with the same button. */
  isOn?: boolean;
  /** What is heard, where that has to be said. */
  children?: ComponentChildren;
}) {
  return (
    <PlayButton
      isOn={!!props.isOn}
      disabled={!!props.disabled}
      onClick={props.onClick}
      words={props.children}
      data-testid="demo-play"
    />
  );
}

/** What the demonstration shows right now, in words. */
export function Readout(props: { children: ComponentChildren }) {
  return (
    <p class="demo-readout" data-testid="demo-readout" aria-live="polite">
      {props.children}
    </p>
  );
}

/** Drawn figures are 360 units wide, about the width of a phone, so their lettering stays readable there. */
export const FIGURE_WIDTH = 360;

export function Figure(props: { height: number; label: string; children: ComponentChildren }) {
  return (
    <svg
      class="figure"
      viewBox={`0 0 ${FIGURE_WIDTH} ${props.height}`}
      role="img"
      aria-label={props.label}
    >
      {props.children}
    </svg>
  );
}

/** Points joined into the "d" of an SVG path. */
export function line(points: Iterable<readonly [number, number]>): string {
  let d = '';
  for (const [x, y] of points) d += `${d ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  return d;
}

/** Only one demonstration sounds at a time: what starts one stops the one before it. */
let stopLast: (() => void) | null = null;
export function takeOver(stop: () => void): void {
  if (stopLast !== stop) stopLast?.();
  stopLast = stop;
}

export interface Stage {
  /** A way to the speakers for one piece of sound. Opening it ends what any demonstration was playing. */
  open: () => GainNode;
  /**
   * Lights up the parts of a figure in time with that sound. Takes the
   * moments, in seconds from a start on the audio clock.
   */
  light: (start: number, moments: readonly number[], end: number) => void;
  /** The number of the moment that has come last, or -1. */
  at: number;
  /** Ends the sound and the lights. */
  stop: () => void;
}

/** What a demonstration plays through. It falls silent when the demonstration is closed. */
export function useStage(): Stage {
  const [at, setAt] = useState(-1);
  const [stage] = useState(() => {
    let node: GainNode | null = null;
    let timers: number[] = [];
    const stop = () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      setAt(-1);
      const old = node;
      if (!old) return;
      node = null;
      old.gain.setTargetAtTime(0, old.context.currentTime, 0.01);
      window.setTimeout(() => old.disconnect(), 120);
    };
    const open = () => {
      stop();
      takeOver(stop);
      node = audio().createGain();
      node.connect(output());
      return node;
    };
    const light = (start: number, moments: readonly number[], end: number) => {
      const wait = (moment: number) =>
        Math.max(0, (start + moment - audio().currentTime + audio().baseLatency) * 1000);
      timers = [
        ...moments.map((moment, i) => window.setTimeout(() => setAt(i), wait(moment))),
        window.setTimeout(() => setAt(-1), wait(end)),
      ];
    };
    return { open, light, stop };
  });
  useEffect(() => stage.stop, []);
  return { ...stage, at };
}

/** For a sound that is held: on until it is switched off, or until another demonstration sounds. */
export function useSwitch(): [on: boolean, turn: () => void, off: () => void] {
  const [on, setOn] = useState(false);
  const [off] = useState(() => () => setOn(false));
  const turn = () => {
    if (!on) takeOver(off);
    setOn(!on);
  };
  return [on, turn, off];
}

/** Schedules metronome clicks and returns the audio time of the first one. */
export function clicksAt(
  bpm: number,
  beats: number,
  accentEvery = 0,
  options: { startIn?: number; gain?: number; target?: AudioNode } = {},
): number {
  const start = audio().currentTime + (options.startIn ?? 0.1);
  for (let i = 0; i < beats; i += 1)
    click(
      start + (i * 60) / bpm,
      accentEvery > 0 && i % accentEvery === 0,
      options.gain ?? 0.35,
      options.target ?? output(),
    );
  return start;
}

/** A tone that sounds while switched on and follows a frequency and a loudness. `harmonics` give it a colour of its own. */
export function useHeldTone(
  hz: number,
  on: boolean,
  level = 1,
  harmonics?: readonly number[],
): void {
  const parts = useRef<{ osc: OscillatorNode; gain: GainNode } | null>(null);
  useEffect(() => {
    if (!on) return;
    const ctx = audio();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (harmonics)
      osc.setPeriodicWave(
        ctx.createPeriodicWave(new Float32Array(harmonics.length + 1), [0, ...harmonics]),
      );
    else osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.2 * level, ctx.currentTime, 0.02);
    osc.connect(gain).connect(output());
    osc.start();
    parts.current = { osc, gain };
    return () => {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      osc.stop(ctx.currentTime + 0.15);
      parts.current = null;
    };
  }, [on]);
  useEffect(() => {
    const now = parts.current;
    if (!now) return;
    const t = audio().currentTime;
    now.osc.frequency.setTargetAtTime(hz, t, 0.01);
    now.gain.gain.setTargetAtTime(0.2 * level, t, 0.02);
  }, [hz, level]);
}
