import { describe, expect, it } from 'vitest';
import { drumBar, stroke, STRUCK } from '../src/engine/flow/drums';

const RATE = 48_000;
const energy = (samples: Float32Array, from: number, to: number) => {
  let sum = 0;
  for (let i = Math.max(0, Math.round(from)); i < Math.min(samples.length, to); i += 1)
    sum += samples[i]! ** 2;
  return sum;
};
/** How many times a sound crosses nothing, a second: a rough measure of how high it is. */
const crossings = (samples: Float32Array, from: number, to: number) => {
  let n = 0;
  for (let i = Math.round(from * RATE) + 1; i < to * RATE; i += 1)
    if (samples[i]! >= 0 !== samples[i - 1]! >= 0) n += 1;
  return n / (to - from) / 2;
};

const loudest = (samples: Float32Array) =>
  samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

describe('the drums', () => {
  it('play the plainest beat there is: the snare on two and four, and a hi-hat to count by', () => {
    for (const cut of [4, 3] as const) {
      const { kick, snare, hat } = STRUCK[cut];
      expect(snare).toEqual([cut, 3 * cut]);
      // On every beat and halfway to the next, or in a shuffle on the last third.
      expect(hat).toEqual([0, 1, 2, 3].flatMap((beat) => [beat * cut, beat * cut + 2]));
      expect(kick[0]).toBe(0);
      expect(kick.some((slot) => snare.includes(slot))).toBe(false);
    }
  });
  it('are one low, one in the middle and one sharp, and die away', () => {
    const [kick, snare, hat] = (['kick', 'snare', 'hat'] as const).map((drum) =>
      stroke(drum, RATE),
    ) as [Float32Array, Float32Array, Float32Array];
    expect(crossings(kick, 0.1, 0.3)).toBeGreaterThan(45);
    expect(crossings(kick, 0.1, 0.3)).toBeLessThan(65);
    // It falls: at first it is higher.
    expect(crossings(kick, 0, 0.02)).toBeGreaterThan(75);
    expect(crossings(snare, 0, 0.05)).toBeGreaterThan(1000);
    expect(crossings(hat, 0, 0.03)).toBeGreaterThan(crossings(snare, 0, 0.05));
    for (const sound of [kick, snare, hat]) {
      expect(Math.abs(sound[0]!)).toBe(0);
      expect(Math.abs(sound.at(-1)!)).toBeLessThan(0.002);
      expect(loudest(sound)).toBeLessThan(1);
      const half = sound.length / 2;
      expect(energy(sound, 0, half)).toBeGreaterThan(10 * energy(sound, half, sound.length));
    }
    expect(stroke('snare', RATE)).toEqual(snare);
  });

  it('a bar is as long as four beats, strikes where it says, and never too loud', () => {
    for (const cut of [4, 3] as const)
      for (const bpm of [60, 93, 140]) {
        const bar = drumBar(bpm, cut, RATE);
        const seconds = 240 / bpm;
        expect(Math.abs(bar.length - seconds * RATE)).toBeLessThanOrEqual(0.5);
        const wide = 4 * cut;
        const slot = bar.length / wide;
        const struck = new Set(Object.values(STRUCK[cut]).flat());
        for (let s = 0; s < wide; s += 1) {
          const before =
            s === 0
              ? energy(bar, bar.length - 96, bar.length)
              : energy(bar, s * slot - 96, s * slot);
          const behind = energy(bar, s * slot, s * slot + 240);
          if (struck.has(s)) expect(behind, `${cut}, ${bpm}, slot ${s}`).toBeGreaterThan(before);
        }
        expect(loudest(bar)).toBeLessThan(1.6);
      }
    // The snare on two and four, whichever way the beat is cut.
    expect(STRUCK[4].snare).toEqual([4, 12]);
    expect(STRUCK[3].snare).toEqual([3, 9]);
  });

  it('what is still sounding at the end of a bar goes on at its beginning', () => {
    // So quick that the last stroke of the bass drum, on slot 10 of 16, is still heard when the bar is over.
    const bar = drumBar(300, 4, RATE);
    const alone = stroke('kick', RATE);
    expect(bar.length).toBe(0.8 * RATE);
    const from = Math.round((10 / 16) * bar.length);
    const left = alone.length - (bar.length - from);
    expect(left).toBeGreaterThan(500);
    const first = stroke('kick', RATE)[400]! + stroke('hat', RATE)[400]!;
    expect(bar[400]! - first).toBeCloseTo(alone[bar.length - from + 400]!, 5);
  });
});
