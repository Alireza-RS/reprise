// A flow as sound: a beat, and a tap for every syllable.

import { useEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { startBeat, type Beating } from '../../audio/beats';
import {
  audio,
  audioReady,
  audioTimeOf,
  playSequence,
  type Sequence,
  type SequenceEvent,
} from '../../audio/engine';
import { tap, TAP_SECONDS } from '../../audio/tap';
import { slotsIn, type Bars, type Syllable } from '../../engine/flow/flow';
import type { GrooveId } from '../../engine/flow/grooves';
import { chosenBeat } from './Beat';
import { stepAt } from './beatsound';
import { fetchBeat } from './fetched';

/** How a syllable is tapped: with the flat hand where it is stressed or rhymes, else with the tip of a finger. No tones: a flow is a rhythm, and a tune over the beat would be one that nobody wrote. */
export const touchOf = ({ stress, rhyme }: Syllable): { gain: number; isHand: boolean } =>
  stress || rhyme ? { gain: 0.34, isHand: true } : { gain: 0.2, isHand: false };

/** The taps of a flow, to be played in a row. */
export const tapped = (syllables: ReturnType<typeof layOut>['syllables']): SequenceEvent[] =>
  syllables.map(({ at, gain, isHand }) => ({
    at,
    dur: TAP_SECONDS,
    midi: [],
    play: (when, into) => tap(when, gain, isHand, into),
  }));

export interface Playing {
  /** The slot that sounds now, or null when nothing plays. Before the flow comes in it is less than 0. */
  at: number | null;
  /** The step of the beat that sounds now, or null where there is none. */
  step: number | null;
  play: (flow: Bars, how: PlayHow) => Promise<void>;
  stop: () => void;
}

export interface PlayHow {
  /** Its speed, in per cent. */
  percent: number;
  /** The beat under it, or none. */
  beat: GrooveId | null;
  /** The bar of the whole flow it begins with: the beat has got that far in its own round by then. */
  first: number;
  syllables: boolean;
  /** Each syllable where the hand put it, and not on its slot. */
  asTapped: boolean;
  /** So many bars of the beat before it. */
  countIn: number;
  /** How often it is played. */
  times: number;
}

/** When everything sounds, in seconds from the first stroke. */
export function layOut(
  flow: Bars,
  how: Pick<PlayHow, 'percent' | 'countIn' | 'times' | 'syllables' | 'asTapped'>,
) {
  const bpm = (flow.bpm * how.percent) / 100;
  const slot = 60 / bpm / flow.cut;
  const wide = slotsIn(flow.cut);
  const before = how.countIn * wide * slot;
  const round = flow.bars * wide * slot;
  const syllables = how.syllables
    ? Array.from({ length: how.times }, (_, time) =>
        flow.syllables.map((one) => {
          // Played slower, a hand is as much later as everything else is.
          const off = how.asTapped ? ((one.off ?? 0) / 1000) * (100 / how.percent) : 0;
          const at = Math.max(0, before + time * round + one.slot * slot + off);
          return { at, ...touchOf(one) };
        }),
      ).flat()
    : [];
  return { bpm, slot, before, end: before + how.times * round, syllables };
}

export function useFlowSound(): Playing {
  const [at, setAt] = useState<number | null>(null);
  const [beatStep, setBeatStep] = useState<number | null>(null);
  const [player] = useState(() => {
    let beating: Beating | null = null;
    let taps: Sequence | null = null;
    let frame = 0;
    /** Counts the times it was started, so that one which was still waking the sound card does not start after a later one. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      beating?.stop();
      taps?.stop();
      beating = null;
      taps = null;
      viewWindow().cancelAnimationFrame(frame);
      setAt(null);
      setBeatStep(null);
    };
    const play = async (flow: Bars, how: PlayHow) => {
      stop();
      const mine = turn;
      await audioReady();
      const plan = layOut(flow, how);
      const { without } = chosenBeat();
      const beat = how.beat
        ? await fetchBeat({ id: how.beat, bpm: plan.bpm, cut: flow.cut, without })
        : null;
      // Without its beat a flow can still be heard. Only the beat without the beat cannot.
      if (mine !== turn || (!beat && !how.syllables)) return;
      const start = audio().currentTime + 0.12;
      const before = how.countIn - how.first;
      if (beat) beating = startBeat(beat, { at: start, until: start + plan.end, before });
      taps = playSequence(tapped(plan.syllables), { startAt: start });
      const wide = slotsIn(flow.cut);
      const step = () => {
        const now = audioTimeOf(performance.now()) - start;
        if (now >= plan.end) return stop();
        const slot = Math.floor((now - plan.before) / plan.slot + 1e-6);
        setAt(slot < 0 ? -1 : slot % (flow.bars * wide));
        if (beat) setBeatStep(stepAt(now - before * beat.bar, beat.seconds));
        frame = viewWindow().requestAnimationFrame(step);
      };
      step();
    };
    return { play, stop };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  return { at, step: beatStep, ...player };
}
