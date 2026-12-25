import { describe, expect, it } from 'vitest';
import { bentAt, UNBENT } from '../src/audio/engine';
import { madeUp } from '../src/audio/stage';

// The two things that stand between the notes and the loudspeaker. Neither may
// touch a sound that is not too loud: whatever they did to a quiet one would
// be heard as something that is not in the music.

describe('the bend before the loudspeaker', () => {
  it('leaves alone whatever is not too loud', () => {
    for (const x of [0, 1e-6, 0.001, 0.1, 0.5, -0.5, UNBENT, -UNBENT]) expect(bentAt(x)).toBe(x);
    // Nowhere below it, not only at a few places: a bend that began earlier would colour every loud chord.
    for (let i = 0; i <= 800; i += 1) {
      const x = (i / 800) * UNBENT;
      expect(bentAt(x)).toBe(x);
      expect(bentAt(-x)).toBe(-x);
    }
  });

  it('rounds off what is louder, and never gives more than a sound card takes', () => {
    for (const x of [0.81, 0.9, 1, 1.3, 2, 10, 1000]) {
      expect(bentAt(x)).toBeGreaterThan(UNBENT);
      expect(bentAt(x)).toBeLessThanOrEqual(1);
      expect(bentAt(x)).toBeLessThan(x);
    }
    // What a chord of four ordinary notes can come to is rounded off, not cut off.
    expect(bentAt(1.3)).toBeCloseTo(0.8 + 0.2 * Math.tanh(2.5), 12);
    expect(bentAt(1.3)).toBeLessThan(0.998);
  });

  it('never turns a louder sound into a quieter one, and has no corner where it begins', () => {
    let last = 0;
    for (let x = 0; x <= 3; x += 0.001) {
      const now = bentAt(x);
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    // Just above the place where it begins it still rises as steeply as below.
    const step = 1e-4;
    expect((bentAt(UNBENT + step) - bentAt(UNBENT)) / step).toBeCloseTo(1, 3);
  });

  it('does the same to both sides of a wave', () => {
    for (const x of [0.3, 0.85, 1.2, 4]) expect(bentAt(-x)).toBe(-bentAt(x));
  });
});

describe('the hand on the desk', () => {
  it('takes off again exactly what the browser adds to make up for it', () => {
    // A browser turns everything up by 0.6 of what a full sound loses to the hand, in decibels.
    const lost = 2 * (1 - 1 / 20);
    expect(20 * Math.log10(madeUp())).toBeCloseTo(0.6 * lost, 9);
    expect(madeUp()).toBeGreaterThan(1);
    expect(madeUp()).toBeLessThan(1.2);
  });

  it('adds nothing where the hand never comes down', () => {
    expect(madeUp(0, 20)).toBe(1);
    expect(madeUp(-2, 1)).toBe(1);
  });
});
