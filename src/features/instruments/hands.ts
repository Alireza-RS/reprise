// The notes that sound under somebody's hands: one for each key that is
// down, and those the pedal still holds after their keys have come up.

/** Begins a note and gives back the way to let it go, or nothing where it cannot be played. */
export type Begin = (midi: number, velocity: number) => (() => void) | null;

export interface Hands {
  /** A key goes down. Struck again while it still sounds, the old note ends first. */
  press(midi: number, velocity?: number): void;
  /** A key comes up. Its note ends, unless the pedal holds it. */
  lift(midi: number): void;
  /** The pedal goes down or comes up. Coming up, it lets go of every note whose key is up. */
  pedal(isDown: boolean): void;
  /** Lets every note go and forgets every key: when the page is left, or a key got lost on its way. */
  letAllGo(): void;
  /** The keys whose notes are held now, from low to high. */
  keys(): number[];
}

export function makeHands(begin: Begin, changed: () => void = () => undefined): Hands {
  const sounding = new Map<number, () => void>();
  const down = new Set<number>();
  let isPedalDown = false;
  const end = (midi: number) => {
    sounding.get(midi)?.();
    sounding.delete(midi);
  };
  return {
    press(midi, velocity = 80) {
      end(midi);
      down.add(midi);
      const letGo = begin(midi, velocity);
      if (letGo) sounding.set(midi, letGo);
      changed();
    },
    lift(midi) {
      if (!down.delete(midi)) return;
      if (!isPedalDown) end(midi);
      changed();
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
