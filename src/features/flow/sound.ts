// A flow as sound: the app's drums, and a short tone for every syllable.

import { useEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { startDrums, type Drums } from '../../audio/drums';
import { audio, audioReady, audioTimeOf, playSequence, type Sequence } from '../../audio/engine';
import { slotsIn, type Bars, type Syllable } from '../../engine/flow/flow';

/** What a syllable sounds like. A stressed one is higher and louder, and rhymes can be told by their height: the same one, the same tone. */
export function toneOf({ stress, rhyme }: Syllable): { midi: number; gain: number } {
  if (rhyme) return { midi: { A: 72, B: 76, C: 79, D: 69 }[rhyme], gain: 0.3 };
  return stress ? { midi: 67, gain: 0.28 } : { midi: 60, gain: 0.2 };
}

/** How long a syllable sounds, in seconds, and never longer than most of a slot. */
const LONG = 0.09;

export interface Playing {
  /** The slot that sounds now, or null when nothing plays. Before the flow comes in it is less than 0. */
  at: number | null;
  play: (flow: Bars, how: PlayHow) => Promise<void>;
  stop: () => void;
}

export interface PlayHow {
  /** Its speed, in per cent. */
  percent: number;
  drums: boolean;
  syllables: boolean;
  /** Each syllable where the hand put it, and not on its slot. */
  asTapped: boolean;
  /** So many bars of drums before it. */
  countIn: number;
  /** How often it is played. */
  times: number;
}

/** When everything sounds, in seconds from the first drum. */
export function layOut(flow: Bars, how: PlayHow) {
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
          return { at, dur: Math.min(LONG, 0.8 * slot), ...toneOf(one) };
        }),
      ).flat()
    : [];
  return { bpm, slot, before, end: before + how.times * round, syllables };
}

export function useFlowSound(): Playing {
  const [at, setAt] = useState<number | null>(null);
  const [player] = useState(() => {
    let drums: Drums | null = null;
    let tones: Sequence | null = null;
    let frame = 0;
    /** Counts the times it was started, so that one which was still waking the sound card does not start after a later one. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      drums?.stop();
      tones?.stop();
      drums = null;
      tones = null;
      viewWindow().cancelAnimationFrame(frame);
      setAt(null);
    };
    const play = async (flow: Bars, how: PlayHow) => {
      stop();
      const mine = turn;
      await audioReady();
      if (mine !== turn) return;
      const plan = layOut(flow, how);
      const start = audio().currentTime + 0.12;
      if (how.drums)
        drums = startDrums({ bpm: plan.bpm, cut: flow.cut, at: start, until: start + plan.end });
      tones = playSequence(
        plan.syllables.map(({ at: when, dur, midi, gain }) => ({
          at: when,
          dur,
          midi,
          how: { gain },
        })),
        { startAt: start, voice: 'hum' },
      );
      const wide = slotsIn(flow.cut);
      const step = () => {
        const now = audioTimeOf(performance.now()) - start;
        if (now >= plan.end) return stop();
        const slot = Math.floor((now - plan.before) / plan.slot + 1e-6);
        setAt(slot < 0 ? -1 : slot % (flow.bars * wide));
        frame = viewWindow().requestAnimationFrame(step);
      };
      step();
    };
    return { play, stop };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  return { at, ...player };
}
