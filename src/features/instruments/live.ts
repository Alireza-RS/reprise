// An instrument under somebody's hands: whatever keys go down, at the cable,
// on the screen or on a computer, it sounds, for as long as they are held.

import { signal } from '@preact/signals';
import type { RefObject } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { audio, audioTimeOf, heardAfter, holdHz, playNote } from '../../audio/engine';
import { fetchInstrument, hasInstrument, isHeld, reachOf } from '../../audio/instruments';
import { fetchPiano, hasPiano } from '../../audio/piano';
import type { Manner } from '../../engine/freestyle/takes';
import { midiToHz } from '../../engine/music/pitch';
import { lifts, notes, pedal } from '../../input/hub';
import { FAMILIES, type Playable } from './families';
import { gainOf, growing, makeHands, type Growth, type Hands } from './hands';

/** What a held key does by itself where it can, and within how many seconds. */
export const growth = signal<Growth>('stays');
export const within = signal(8);
/** Whether a held note sways, for each instrument for which somebody has said so. */
const swaying = signal<Partial<Record<Playable, boolean>>>({});
/** Those that were recorded without swaying, and whose players hardly ever hold a note so still. */
const SWAY: ReadonlySet<Playable> = new Set(['saxophone']);
export const isSwaying = (name: Playable): boolean => swaying.value[name] ?? SWAY.has(name);
export const letSway = (name: Playable, isOn: boolean): void =>
  void (swaying.value = { ...swaying.value, [name]: isOn });

const BLOWN: ReadonlySet<Playable> = new Set(
  FAMILIES.flatMap(({ name, of }) => (name.startsWith('Blown') ? of : [])),
);
/** Whether its player has one breath for all notes. */
export const hasOneBreath = (name: Playable): boolean => BLOWN.has(name);

/** Whether a note of it lasts for as long as its key is down, so that it can grow and sway. */
export const canGrow = (name: Playable): boolean => name !== 'piano' && isHeld(name);

/** How a held note goes on by itself, as it is chosen now. */
export const mannerOf = (name: Playable): Manner => ({
  growth: growth.value,
  within: within.value,
  sways: isSwaying(name),
});

/** How a note sounds that is held in such a manner: the same for live keys and for a take of them. */
export function soundOf(name: Playable, velocity: number, { growth, within, sways }: Manner) {
  const gain = gainOf(velocity);
  if (!canGrow(name)) return { gain };
  const { begins, swell } = growing(growth, within, sways);
  return { gain: gain * begins, swell, sways };
}

/** A note as it begins under somebody's hand. */
export interface Begun {
  /** Which key it sounds as. */
  key: number;
  force: number;
  isJoined: boolean;
  /** When it sounds, on the sound card's clock. Where the app is silent and they hear their own keyboard: when the key went down. */
  at: number;
}

/** So many of the last keys say how long it takes from a key to its sound. */
const LAST = 9;

/** Plays an instrument for as long as the page is open that asks for it. */
export function useLive(how: {
  /** Something on that page. */
  box: RefObject<HTMLElement | null>;
  plays: () => Playable;
  /** By how many keys everything is shifted. */
  shift?: () => number;
  /** Nothing is heard of it: somebody hears their own keyboard instead. */
  isMute?: () => boolean;
  /** Is told of every note, and gives back who is told when it ends. */
  onNote?: (note: Begun) => (at: number) => void;
}): {
  /** The keys whose notes sound now, as they lie under the hands. */
  held: readonly number[];
  /** How long it takes from a key to its sound, in seconds, as far as the browser can tell. Nothing before the first one. */
  delay: number;
  hands: Hands;
} {
  const [held, setHeld] = useState<readonly number[]>([]);
  const [delay, setDelay] = useState(0);
  const hands = useMemo(() => {
    /** When the key went down, or came up, that is dealt with just now. */
    let t = 0;
    const took: number[] = [];
    /** Where a note belongs that begins or ends now: where it is heard. Whoever plays along goes by that, and strikes a little earlier if it comes late. */
    const now = () => (how.isMute?.() ? audioTimeOf(t) : audio().currentTime);
    const sounding = (midi: number, velocity: number, isJoined: boolean) => {
      const plays = how.plays();
      const hz = midiToHz(midi);
      if (plays !== 'piano') {
        const [bottom, top] = reachOf(plays);
        // Beyond what it sounds on there is nothing to play.
        if (midi < bottom || midi > top) return undefined;
        const sound = soundOf(plays, velocity, mannerOf(plays));
        const begun = holdHz(hz, plays, { ...sound, isJoined });
        if (begun) return begun;
        // Its recordings are not there yet: the piano plays until they are.
      }
      const gain = gainOf(velocity);
      const struck = holdHz(hz, 'piano', { gain });
      if (!struck) playNote(midi, { dur: 0.5, gain });
      return struck;
    };
    const made = makeHands(
      (midi, velocity, isJoined) => {
        const key = midi + (how.shift?.() ?? 0);
        const sound = how.isMute?.() ? null : sounding(key, velocity, isJoined);
        if (sound === undefined) return null;
        const ended = how.onNote?.({ key, force: velocity, isJoined, at: now() });
        if (!sound && !ended) return null;
        return {
          letGo() {
            sound?.letGo();
            ended?.(now());
          },
          louder: (times) => sound?.louder(times),
        };
      },
      () => setHeld(made.keys()),
      () => hasOneBreath(how.plays()),
    );
    return {
      ...made,
      press(midi: number, velocity = 80, at = performance.now()) {
        t = at;
        made.press(midi, velocity);
        took.push(Math.max(0, performance.now() - at) / 1000 + heardAfter());
        if (took.length > LAST) took.shift();
        setDelay(took.toSorted((a, b) => a - b)[took.length >> 1]!);
      },
      lift(midi: number, at = performance.now()) {
        t = at;
        made.lift(midi);
      },
      pedal(isDown: boolean) {
        t = performance.now();
        made.pedal(isDown);
      },
      letAllGo() {
        t = performance.now();
        made.letAllGo();
      },
    };
  }, []);

  useEffect(() => {
    const stops = [
      notes.subscribe((e) => {
        if (e.source !== 'mic') hands.press(e.midi, e.velocity, e.t);
      }),
      lifts.subscribe((e) => hands.lift(e.midi, e.t)),
      pedal.subscribe((isDown) => hands.pedal(isDown)),
    ];
    // A key that comes up while another window has the keys is never heard of again.
    const view = how.box.current?.ownerDocument.defaultView ?? window;
    const quiet = () => hands.letAllGo();
    view.addEventListener('blur', quiet);
    return () => {
      for (const stop of stops) stop();
      view.removeEventListener('blur', quiet);
      hands.letAllGo();
    };
  }, []);
  return { held, delay, hands };
}

export type Fetched = 'there' | 'coming' | 'missing';

/** What became of fetching the recordings of an instrument, and how to try once more. */
export function useRecordings(name: Playable): { fetched: Fetched; again: () => void } {
  // Known for one instrument and one attempt, and until then by whether they are there.
  const [tries, setTries] = useState(0);
  const [ended, setEnded] = useState<{ of: Playable; tries: number; as: Fetched } | null>(null);
  const isThere = name === 'piano' ? hasPiano() : hasInstrument(name);
  const fetched: Fetched =
    ended?.of === name && ended.tries === tries ? ended.as : isThere ? 'there' : 'coming';
  useEffect(() => {
    let isHere = true;
    const end = (as: Fetched) => () => {
      if (isHere) setEnded({ of: name, tries, as });
    };
    (name === 'piano' ? fetchPiano() : fetchInstrument(name)).then(end('there'), end('missing'));
    return () => {
      isHere = false;
    };
  }, [name, tries]);
  return { fetched, again: () => setTries(tries + 1) };
}
