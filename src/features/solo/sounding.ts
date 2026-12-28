// Passages of a recording as something to be heard: one at a time, as slow as
// one likes, and whatever else the page was playing makes way. What is drawn
// beside them asks here how far the voice has come.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, audioReady, playRecorded, type Playing } from '../../audio/engine';
import { within, type Span } from '../../engine/solo/phrases';
import type { Known } from '../../engine/solo/solo';
import type { VoicePoint } from '../../engine/voice/line';
import { takeOver } from '../../ui/demos/kit';
import { heardAt } from './keep';
import { withEveryBeat } from './Picture';
import { broughtFrom, type Source, type Take } from './takes';

export interface Sounding {
  /** The name of what sounds, or is about to. Null while all is quiet. */
  on: string | null;
  /** It sounds, and is not only on its way. */
  isRunning: boolean;
  /** Its recording is not on this device. */
  isMissing: boolean;
  /** Sounds a passage, and goes on with something once it has come to its end. Nobody has to wait for it to be fetched: that is done on the way. */
  play: (
    name: string,
    from: Source,
    span: Span | ((take: Take) => Span),
    how?: { speed?: number; then?: () => void },
  ) => void;
  stop: () => void;
  /** Where the voice will be at a moment of the page's clock, in seconds of the recording. Null while it is quiet. */
  at: (when: number) => number | null;
}

const loudest = (line: readonly VoicePoint[]): number =>
  line.reduce((most, { level }) => Math.max(most, level), 1e-6);
const known = new WeakMap<Known, number>();

/** How loud a passage is beside the loudest of its recording, 0 to 1. Half of the difference is left out: a soft one is still to be heard on a phone. */
function shareOf({ known: all }: Take, span: Span): number {
  let most = known.get(all);
  if (most === undefined) known.set(all, (most = loudest(all.line)));
  return Math.sqrt(loudest(within(all.line, span)) / most);
}

const QUIET = { on: null, isRunning: false, isMissing: false } as const;

export function useSounding(): Sounding {
  const [now, setNow] = useState<Pick<Sounding, 'on' | 'isRunning' | 'isMissing'>>(QUIET);
  const live = useRef({
    /** Counts what was asked for, so that nothing sounds that is not wanted any more. */
    turn: 0,
    playing: null as (Playing & { speed: number; from: number }) | null,
  });
  const [stop] = useState(() => () => {
    live.current.turn += 1;
    live.current.playing?.stop();
    live.current.playing = null;
    setNow(QUIET);
  });
  useEffect(() => stop, []);
  const play: Sounding['play'] = async (name, from, span, { speed = 1, then } = {}) => {
    stop();
    takeOver(stop);
    const { turn } = live.current;
    const isWanted = () => live.current.turn === turn;
    setNow({ on: name, isRunning: false, isMissing: false });
    // (A browser lets a page sound only while it is being pressed: so this comes before all that takes time.)
    const ready = audioReady();
    const take = await broughtFrom(from).catch(() => null);
    if (!isWanted()) return;
    // (Why it could not be fetched is said where it stands.)
    if (!take) return setNow(QUIET);
    await ready;
    const own = typeof span === 'function' ? span(take) : span;
    const { id, solo, known: all } = take;
    const buffer = await heardAt(id, solo, all.line, own, { speed, cents: 0 }).catch(() => null);
    if (!isWanted()) return;
    if (!buffer) return setNow({ ...QUIET, isMissing: true });
    const ended = () => {
      if (!isWanted()) return;
      live.current.playing = null;
      setNow(QUIET);
      then?.();
    };
    const playing = playRecorded(
      buffer,
      audio().currentTime + 0.06,
      ended,
      buffer.duration,
      shareOf(take, own),
    );
    live.current.playing = { ...playing, speed, from: own[0] };
    setNow({ on: name, isRunning: true, isMissing: false });
  };
  return {
    ...now,
    play: (...what) => void play(...what),
    stop,
    at(when) {
      const { playing } = live.current;
      return playing && playing.from + (Math.max(0, playing.position(when)) / 1000) * playing.speed;
    },
  };
}

/** Which of some moments of the recording has come last, counted from 0: -1 before the first of them, and while all is quiet. */
export function useLatest({ at, isRunning }: Sounding, moments: readonly number[]): number {
  const [latest, setLatest] = useState(-1);
  useEffect(() => {
    if (!isRunning) return setLatest(-1);
    return withEveryBeat((seen) => {
      const now = at(seen) ?? -1;
      setLatest(moments.findLastIndex((moment) => moment <= now));
    });
  }, [isRunning, moments]);
  return latest;
}
