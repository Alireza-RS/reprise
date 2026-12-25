// A beat by itself as sound, to be changed while it plays.

import { useEffect, useRef, useState } from 'preact/hooks';
import { viewWindow } from '../../app/host';
import { startBeat, type Beating, type BeatSaid } from '../../audio/beats';
import { audio, audioReady, audioTimeOf } from '../../audio/engine';
import { ROUND, STEPS } from '../../engine/flow/grooves';
import { fetchBeat } from './fetched';

/** So much later than it is asked for something begins, in seconds: the sound card needs a moment. */
const SOON = 0.08;

/** The step of a round that sounds so long after its beginning. */
export const stepAt = (since: number, seconds: number): number =>
  Math.floor(((((since % seconds) + seconds) % seconds) / seconds) * ROUND * STEPS + 1e-6) %
  (ROUND * STEPS);

export interface BeatPlaying {
  /** The step of the round that sounds now, or null when nothing does. */
  at: number | null;
  play: (said: BeatSaid) => Promise<void>;
  /** Plays on from the same place, with what was changed. Does nothing when nothing sounds. */
  change: (said: BeatSaid) => Promise<void>;
  stop: () => void;
}

export function useBeatSound(): BeatPlaying {
  const [at, setAt] = useState<number | null>(null);
  const [player] = useState(() => {
    let sounding: { beating: Beating; since: number; seconds: number } | null = null;
    let frame = 0;
    /** Counts what was asked for, so that something that took longer to make does not come after what was asked for later. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      sounding?.beating.stop();
      sounding = null;
      viewWindow().cancelAnimationFrame(frame);
      setAt(null);
    };
    const step = () => {
      if (!sounding) return;
      const since = audioTimeOf(performance.now()) - sounding.since;
      setAt(stepAt(Math.max(0, since), sounding.seconds));
      frame = viewWindow().requestAnimationFrame(step);
    };
    const begin = async (said: BeatSaid, isMore: boolean) => {
      turn += 1;
      const mine = turn;
      await audioReady();
      const beat = await fetchBeat(said);
      if (!beat || mine !== turn || (isMore && !sounding)) return;
      const start = audio().currentTime + SOON;
      // As far into the new round as it was in the old one, whatever the speed of either.
      const before = isMore ? sounding : null;
      const share = before ? ((start - before.since) / before.seconds) % 1 : 0;
      const from = share * beat.seconds;
      before?.beating.stop();
      viewWindow().cancelAnimationFrame(frame);
      const beating = startBeat(beat, { at: start, from });
      sounding = { beating, since: start - from, seconds: beat.seconds };
      step();
    };
    return {
      stop,
      play: (said: BeatSaid) => (stop(), begin(said, false)),
      change: async (said: BeatSaid) => {
        if (sounding) await begin(said, true);
      },
    };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  return { at, ...player };
}
