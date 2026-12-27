// The home note, held under everything: what a second player does with one long
// note while the singer sings. A bowed cello was recorded for it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { audioReady, holdHz } from '../../audio/engine';
import { fetchInstrument } from '../../audio/instruments';
import { midiToHz } from '../../engine/music/pitch';

const PLAYER = 'cello';
/** It lies in the octave that begins here, low enough to be under every voice. */
const LOWEST = 38;
/** How loud it is beside a phrase. */
const SOFT = 0.13;

/** Whether it is wanted: chosen for one phrase, it stays for the next. */
const wanted = signal(false);

export interface Drone {
  isOn: boolean;
  isFetching: boolean;
  turn: () => void;
  /** Lets it be silent for a while, or go on. */
  rest: (isSilent: boolean) => void;
}

export function useDrone(home: number): Drone {
  const [isFetching, setFetching] = useState(false);
  const held = useRef<ReturnType<typeof holdHz>>(null);
  const now = useRef({ isHere: true, isResting: false, home });
  now.current.home = home;
  const end = () => {
    held.current?.letGo();
    held.current = null;
  };
  const begin = async () => {
    setFetching(true);
    await Promise.all([audioReady(), fetchInstrument(PLAYER).catch(() => undefined)]);
    const { isHere, isResting } = now.current;
    if (isHere) setFetching(false);
    if (!isHere || isResting || !wanted.value || held.current) return;
    const low = LOWEST + ((((now.current.home - LOWEST) % 12) + 12) % 12);
    held.current = holdHz(midiToHz(low), PLAYER, { gain: SOFT });
  };
  useEffect(() => () => void (now.current.isHere = false), []);
  useEffect(() => {
    if (wanted.value) void begin();
    return end;
  }, [home]);
  return {
    isOn: wanted.value,
    isFetching,
    turn() {
      wanted.value = !wanted.value;
      if (wanted.value) void begin();
      else end();
    },
    rest(isSilent) {
      now.current.isResting = isSilent;
      if (isSilent) end();
      else if (wanted.value) void begin();
    },
  };
}
