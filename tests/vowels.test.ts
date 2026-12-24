// The sound of a sung vowel that the lessons play: as high and as long as was
// asked for, clean, and with the harmonics that make it that vowel.

import { describe, expect, it } from 'vitest';
import { hzToMidi } from '../src/engine/music/pitch';
import { VoiceEar } from '../src/engine/voice/ear';
import { VOWELS, vowelGain, vowelLevels, vowelSound } from '../src/engine/voice/vowels';

const RATE = 48_000;

/** The height the ear for voices gives to a sound at some moments, in piano keys. Where it swells and dies away nothing is asked. */
function heights(sound: Float32Array): { s: number; midi: number }[] {
  const ear = new VoiceEar(RATE);
  const out: { s: number; midi: number }[] = [];
  for (let at = 0; at + 512 <= sound.length; at += 512) {
    const moment = ear.hear(sound.subarray(at, at + 512), ((at + 512) / RATE) * 1000);
    if (moment.fits[0]) out.push({ s: moment.ms / 1000, midi: moment.fits[0].midi });
  }
  return out.filter(({ s }) => s > 0.06 && s < sound.length / RATE - 0.06);
}

describe('a vowel made by the app', () => {
  it('lasts as long as asked, begins and ends in silence, and is never too loud', () => {
    const sound = vowelSound(() => 147, 0.8, RATE);
    expect(sound).toHaveLength(0.8 * RATE);
    const loudest = (from: number, to: number) =>
      sound.slice(from * RATE, to * RATE).reduce((most, x) => Math.max(most, Math.abs(x)), 0);
    expect(sound.every(Number.isFinite)).toBe(true);
    expect(loudest(0, 0.8)).toBeLessThanOrEqual(1);
    expect(loudest(0.3, 0.5)).toBeGreaterThan(0.98);
    // It swells and dies away within three hundredths of a second, so that nothing clicks.
    expect(loudest(0, 0.001)).toBeLessThan(0.05);
    expect(loudest(0.799, 0.8)).toBeLessThan(0.05);
    expect(loudest(0.03, 0.04)).toBeGreaterThan(0.9);
    expect(loudest(0.76, 0.77)).toBeGreaterThan(0.9);
  });

  it('is as high as asked at every moment, also while it moves', () => {
    for (const vowel of ['ee', 'eh', 'ah', 'oo'] as const)
      for (const { midi } of heights(vowelSound(() => 196, 0.6, RATE, vowel)))
        expect(midi, vowel).toBeCloseTo(hzToMidi(196), 1);
    const slide = heights(vowelSound((s) => 131 * 2 ** (s / 2), 2, RATE));
    expect(slide.length).toBeGreaterThan(150);
    // An octave in two seconds: six semitones in each.
    for (const { s, midi } of slide)
      expect(Math.abs(midi - hzToMidi(131) - 6 * s)).toBeLessThan(0.3);
  });

  it('is made of its harmonics and of nothing else', () => {
    const hz = 125;
    const levels = vowelLevels(hz);
    const sound = vowelSound(() => hz, 0.4, RATE);
    const exact = Array.from({ length: 0.1 * RATE }, (_, i) => {
      // The first sample is one step into the wave.
      const t = (0.2 * RATE + i + 1) / RATE;
      return levels.reduce((sum, x, k) => sum + x * Math.sin(2 * Math.PI * (k + 1) * hz * t), 0);
    });
    const most = exact.reduce((top, x) => Math.max(top, Math.abs(x)), 0);
    const off = exact.map((x, i) => Math.abs(x / most - sound[0.2 * RATE + i]!));
    expect(Math.max(...off)).toBeLessThan(0.004);
  });

  it('is told from the others by which harmonics the mouth lets through', () => {
    // A single hollow lets through its own height best, and leaves what is far below as it is.
    expect(vowelGain([500], 500)).toBeCloseTo(500 / 70);
    expect(vowelGain([500], 5)).toBeCloseTo(1, 3);
    expect(vowelGain([500], 1000)).toBeCloseTo(1 / 3, 1);
    for (const vowel of ['ee', 'eh', 'ah', 'oo'] as const)
      for (const ring of VOWELS[vowel]) {
        const here = vowelGain(VOWELS[vowel], ring);
        expect(here).toBeGreaterThan(vowelGain(VOWELS[vowel], ring - 150));
        expect(here).toBeGreaterThan(vowelGain(VOWELS[vowel], ring + 150));
      }
    // The folds give the second harmonic half the strength of the first, the third a third.
    const levels = vowelLevels(200, 'oo');
    expect(levels).toHaveLength(18);
    levels.forEach((level, i) =>
      expect(level * (i + 1)).toBeCloseTo(vowelGain(VOWELS.oo, 200 * (i + 1)), 6),
    );
    expect(vowelLevels(5000)).toHaveLength(1);
  });
});
