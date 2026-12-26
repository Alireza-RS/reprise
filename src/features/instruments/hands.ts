// The notes that sound under somebody's hands: one for each key that is
// down, and those the pedal still holds after their keys have come up.

import { timesOf } from '../../engine/score/loudness';
import type { Swell } from '../../engine/score/playing';

/** A note that sounds under a key. */
export interface Held {
  letGo(): void;
  /** Makes it so many times as loud as it began. */
  louder(times: number): void;
}

/** Begins a note, or gives back nothing where it cannot be played. */
export type Begin = (midi: number, velocity: number) => Held | null;

export interface Hands {
  /** A key goes down. Struck again while it still sounds, the old note ends first. */
  press(midi: number, velocity?: number): void;
  /** A key comes up. Its note ends, unless the pedal holds it. */
  lift(midi: number): void;
  /** A finger slides on a key that it holds: by how much of the key's length, upwards. */
  slide(midi: number, up: number): void;
  /** The pedal goes down or comes up. Coming up, it lets go of every note whose key is up. */
  pedal(isDown: boolean): void;
  /** Lets every note go and forgets every key: when the page is left, or a key got lost on its way. */
  letAllGo(): void;
  /** The keys whose notes are held now, from low to high. */
  keys(): number[];
}

export function makeHands(begin: Begin, changed: () => void = () => undefined): Hands {
  const sounding = new Map<number, Held>();
  const down = new Set<number>();
  let isPedalDown = false;
  const end = (midi: number) => {
    sounding.get(midi)?.letGo();
    sounding.delete(midi);
  };
  return {
    press(midi, velocity = 80) {
      end(midi);
      down.add(midi);
      const held = begin(midi, velocity);
      if (held) sounding.set(midi, held);
      changed();
    },
    lift(midi) {
      if (!down.delete(midi)) return;
      if (!isPedalDown) end(midi);
      changed();
    },
    slide(midi, up) {
      if (down.has(midi)) sounding.get(midi)?.louder(timesOf(Math.max(-18, Math.min(6, 18 * up))));
    },
    pedal(isDown) {
      isPedalDown = isDown;
      if (isDown) return;
      for (const midi of [...sounding.keys()]) if (!down.has(midi)) end(midi);
      changed();
    },
    letAllGo() {
      for (const midi of [...sounding.keys()]) end(midi);
      down.clear();
      changed();
    },
    keys: () => [...sounding.keys()].sort((a, b) => a - b),
  };
}

/** What the note of a key does by itself for as long as the key is down, where it is bowed or blown. */
export type Growth = 'stays' | 'grows' | 'swells';

/**
 * How it does that: with how much of its stroke it begins, and where it goes from there. One that
 * grows begins as softly as a page asks for with pp, and ends a little louder than it was struck.
 */
export function growing(growth: Growth, seconds: number): { begins: number; swell: Swell } {
  if (growth === 'stays') return { begins: 1, swell: [] };
  const [soft, loud] = [timesOf(-13), timesOf(3)];
  const times = loud / soft;
  return {
    begins: soft,
    swell:
      growth === 'grows'
        ? [{ at: seconds, times }]
        : [
            { at: seconds / 2, times },
            { at: seconds, times: 1 },
          ],
  };
}

/**
 * How loud a key is that was struck with a given force, which a keyboard
 * sends as a number up to 127. An ordinary stroke (80, and what keys without
 * a sense of touch send) is as loud as the notes of a piece; the hardest is
 * not quite twice that, the softest a fifth of it.
 */
export function gainOf(velocity: number): number {
  const force = Math.min(127, Math.max(1, velocity)) / 80;
  return Math.min(0.5, Math.max(0.055, 0.28 * force ** 1.4));
}
