// Which key a tune is sung in, for one voice or another.

import { describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { fitTune, movedBy } from '../src/engine/voice/fit';

describe('a key that fits the voice', () => {
  const tune = (...midis: number[]) => midis.map((midi) => ({ midi, length: 1 }));
  const low = { low: 40, high: 59 };
  const high = { low: 57, high: 76 };

  it('leaves a tune where it is when it lies well there', () => {
    expect(fitTune(tune(60, 62, 64, 67), 0, high)).toMatchObject({ shift: 0, below: 0, above: 0 });
  });

  it('moves by octaves first, for then the notes keep their names', () => {
    expect(fitTune(tune(60, 62, 64, 67), 0, low)).toMatchObject({ shift: -12, low: 48, high: 55 });
    expect(fitTune(tune(72, 76, 79), 0, low).shift).toBe(-24);
    expect(fitTune(tune(40, 43, 47), 0, high).shift).toBe(24);
  });

  it('takes the octave that lies nearest to the middle of a wide voice', () => {
    expect(fitTune(tune(72, 76, 79), 0, { low: 40, high: 84 }).shift).toBe(-12);
    expect(fitTune(tune(48, 52, 55), 0, { low: 40, high: 84 }).shift).toBe(12);
    expect(fitTune(tune(60, 64, 67), 0, { low: 40, high: 84 }).shift).toBe(0);
  });

  it('leaves a tune in its own key when it only just fits', () => {
    // Its top is the top of the voice. Air above it would be good, and is not worth another key.
    expect(fitTune(tune(64, 70), 0, { low: 57, high: 70 }).shift).toBe(0);
    // An octave costs nothing, and there it has the air.
    expect(fitTune(tune(62, 67), 0, { low: 48, high: 67 }).shift).toBe(-12);
  });

  it('takes another key when no octave serves, and one with few signs', () => {
    // From C4 to G5, nineteen semitones: in C it ends at the very top or beyond.
    const wide = tune(60, 64, 67, 72, 76, 79);
    const at = fitTune(wide, 0, { low: 43, high: 64 });
    expect(at).toMatchObject({ below: 0, above: 0 });
    expect(at.shift % 12).not.toBe(0);
    // An octave lower the top note would be out of reach by one: a fourth further down is the plainest way in.
    const near = fitTune(tune(60, 72), 0, { low: 42, high: 58 });
    expect(near).toMatchObject({ below: 0, above: 0 });
    expect([-17, -15, -14, -16]).toContain(near.shift);
  });

  it('keeps what does not fit as small as can be, and says how much it is', () => {
    const wide = tune(48, 60, 72, 74);
    const at = fitTune(wide, 0, { low: 45, high: 62 });
    expect(at.below + at.above).toBe(74 - 48 - 17);
    expect(movedBy(wide, { low: 45, high: 62 }, 0)).toEqual({
      shift: 0,
      low: 48,
      high: 74,
      below: 0,
      above: 12,
    });
    expect(movedBy(wide, null, -3)).toMatchObject({ low: 45, high: 71, below: 0, above: 0 });
  });

  it('lets a long high note count for more than a short one', () => {
    // Out of reach at one end or the other: the short note gives way.
    const range = { low: 48, high: 60 };
    const longTop = [
      { midi: 60, length: 1 },
      { midi: 74, length: 8 },
    ];
    const longLow = [
      { midi: 60, length: 8 },
      { midi: 74, length: 1 },
    ];
    expect(fitTune(longTop, 0, range).above).toBeLessThan(fitTune(longLow, 0, range).above);
  });

  it('finds a place inside every voice wide enough, with air at the top where there is room', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const roll = dice(seed);
      const start = 48 + Math.floor(roll() * 30);
      const span = 3 + Math.floor(roll() * 14);
      const notes = tune(
        start,
        start + span,
        ...Array.from({ length: 5 }, () => start + Math.floor(roll() * (span + 1))),
      );
      const bottom = 38 + Math.floor(roll() * 25);
      const width = 12 + Math.floor(roll() * 16);
      const at = fitTune(notes, Math.floor(roll() * 13) - 6, { low: bottom, high: bottom + width });
      expect(at.high - at.low).toBe(span);
      if (span <= width) expect([at.below, at.above], `${seed}`).toEqual([0, 0]);
      else expect(at.below + at.above, `${seed}`).toBe(span - width);
      if (width >= span + 12) expect(bottom + width - at.high, `${seed}`).toBeGreaterThanOrEqual(2);
    }
  });
});
