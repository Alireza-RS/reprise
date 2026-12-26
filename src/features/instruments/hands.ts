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

/** Begins a note, or gives back nothing where it cannot be played. A joined one takes over from the one before it. */
export type Begin = (midi: number, velocity: number, isJoined: boolean) => Held | null;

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

/** Keys that go down within this time are meant as one chord, in ms. */
const TOGETHER = 50;

/**
 * `hasOneBreath` says whether the instrument has one breath for all its notes.
 * Then a key that goes down while another is held takes the note over without a
 * new stroke, and when it comes up again the one that is still held has it back:
 * so a player slurs, and trills. Keys that go down together still sound together.
 */
export function makeHands(
  begin: Begin,
  changed: () => void = () => undefined,
  hasOneBreath: () => boolean = () => false,
): Hands {
  const sounding = new Map<number, Held>();
  /** The keys that are down, in the order in which they went down, and how hard. */
  const down = new Map<number, number>();
  let isPedalDown = false;
  let last = -Infinity;
  const end = (midi: number) => {
    sounding.get(midi)?.letGo();
    sounding.delete(midi);
  };
  const start = (midi: number, velocity: number, isJoined: boolean) => {
    const held = begin(midi, velocity, isJoined);
    if (held) sounding.set(midi, held);
  };
  return {
    press(midi, velocity = 80) {
      end(midi);
      const now = performance.now();
      const takesOver = hasOneBreath() && now - last > TOGETHER;
      const isJoined = takesOver && [...sounding.keys()].some((other) => down.has(other));
      if (takesOver) for (const other of [...sounding.keys()]) end(other);
      last = now;
      down.delete(midi);
      down.set(midi, velocity);
      start(midi, velocity, isJoined);
      changed();
    },
    lift(midi) {
      if (!down.delete(midi)) return;
      const sounded = sounding.has(midi);
      const before =
        hasOneBreath() && sounded && sounding.size === 1 ? [...down].at(-1) : undefined;
      if (before) {
        end(midi);
        start(before[0], before[1], true);
      } else if (!isPedalDown) end(midi);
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

const BREATH = {
  begins: 0.9,
  swell: [
    { at: 0.9, times: 1.3 },
    { at: 2.6, times: 1.15 },
  ],
};

/**
 * How it does that: with how much of its stroke it begins, and where it goes from there. One that
 * grows begins as softly as a page asks for with pp, and ends a little louder than it was struck.
 */
export function growing(
  growth: Growth,
  seconds: number,
  sways = false,
): { begins: number; swell: Swell } {
  // (A breath that sways also gives a little when a note is held.)
  if (growth === 'stays') return sways ? BREATH : { begins: 1, swell: [] };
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
