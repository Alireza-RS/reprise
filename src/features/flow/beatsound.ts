// A beat by itself as sound, to be changed while it plays.

import { useEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { startBeat, type Beating } from '../../audio/beats';
import { audio, audioReady, audioTimeOf } from '../../audio/engine';
import { BEATS } from '../../engine/flow/flow';
import { ROUND, STEPS } from '../../engine/flow/grooves';
import { fetchBeat, type AskedBeat } from './fetched';

/** So much later than it is asked for something begins, in seconds: the sound card needs a moment. */
const SOON = 0.08;

/** The step of a round that sounds so long after its beginning. */
export const stepAt = (since: number, seconds: number): number =>
  Math.floor(((((since % seconds) + seconds) % seconds) / seconds) * ROUND * STEPS + 1e-6) %
  (ROUND * STEPS);

export interface BeatPlaying {
  /** The step of the round that sounds now, or null when nothing does. Only a drum pattern has steps. */
  at: number | null;
  /** The beat that sounds now, counted from the beginning of the round, or null when nothing does. */
  beat: number | null;
  /** And the sixteenth of a bar, counted from the beginning of the round too. */
  sixteenth: number | null;
  /** From a bar of the round where that is said, counted from 0. */
  play: (said: AskedBeat, fromBar?: number) => Promise<void>;
  /** Plays on from the same place, with what was changed. Does nothing when nothing sounds. */
  change: (said: AskedBeat) => Promise<void>;
  stop: () => void;
  /** How far into its round it was at a moment of the page's clock, in seconds as they are heard. Null when nothing sounds. */
  where: (t: number) => number | null;
}

export function useBeatSound(): BeatPlaying {
  const [at, setAt] = useState<number | null>(null);
  const [counted, setCounted] = useState<number | null>(null);
  const [player] = useState(() => {
    let sounding: { beating: Beating; since: number; seconds: number; bar: number } | null = null;
    let frame = 0;
    /** Counts what was asked for, so that something that took longer to make does not come after what was asked for later. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      sounding?.beating.stop();
      sounding = null;
      viewWindow().cancelAnimationFrame(frame);
      setAt(null);
      setCounted(null);
    };
    const step = () => {
      if (!sounding) return;
      const since = Math.max(0, audioTimeOf(performance.now()) - sounding.since);
      setAt(stepAt(since, sounding.seconds));
      setCounted(Math.floor(((since % sounding.seconds) / sounding.bar) * BEATS * 4 + 1e-6));
      frame = viewWindow().requestAnimationFrame(step);
    };
    const begin = async (said: AskedBeat, isMore: boolean, fromBar = 0) => {
      turn += 1;
      const mine = turn;
      await audioReady();
      const beat = await fetchBeat(said);
      if (!beat || mine !== turn || (isMore && !sounding)) return;
      const start = audio().currentTime + SOON;
      // As far into the new round as it was in the old one, whatever the speed of either.
      const before = isMore ? sounding : null;
      const share = before ? ((start - before.since) / before.seconds) % 1 : 0;
      const from = before ? share * beat.seconds : (fromBar * beat.bar) % beat.seconds;
      before?.beating.stop();
      viewWindow().cancelAnimationFrame(frame);
      const beating = startBeat(beat, { at: start, from });
      sounding = { beating, since: start - from, seconds: beat.seconds, bar: beat.bar };
      step();
    };
    return {
      stop,
      where: (t: number) =>
        sounding &&
        (((audioTimeOf(t) - sounding.since) % sounding.seconds) + sounding.seconds) %
          sounding.seconds,
      play: (said: AskedBeat, fromBar?: number) => (stop(), begin(said, false, fromBar)),
      change: async (said: AskedBeat) => {
        if (sounding) await begin(said, true);
      },
    };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  const beat = counted === null ? null : Math.floor(counted / 4);
  return { at, beat, sixteenth: counted, ...player };
}
