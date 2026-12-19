import { describe, expect, it } from 'vitest';
import {
  centsBetween,
  centsFromMidi,
  foldCents,
  hzToMidi,
  midiToHz,
  nearestNote,
  pitchClass,
} from '../src/engine/music/pitch';

describe('pitch arithmetic', () => {
  it('maps MIDI numbers to hertz', () => {
    expect(midiToHz(69)).toBeCloseTo(440, 10);
    expect(midiToHz(60)).toBeCloseTo(261.6256, 3);
    expect(midiToHz(81)).toBeCloseTo(880, 10);
    expect(midiToHz(57)).toBeCloseTo(220, 10);
  });

  it('inverts exactly', () => {
    for (let m = 21; m <= 108; m++) expect(hzToMidi(midiToHz(m))).toBeCloseTo(m, 9);
  });

  it('measures cents as the plan explains it: 430 Hz against 440 Hz is about 40 cents flat', () => {
    expect(centsBetween(430, 440)).toBeCloseTo(-39.8, 1);
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 9);
    expect(centsBetween(440 * 2 ** (1 / 12), 440)).toBeCloseTo(100, 9);
  });

  it('finds the nearest key and the distance from it', () => {
    const c = nearestNote(261.63);
    expect(c.midi).toBe(60);
    expect(Math.abs(c.cents)).toBeLessThan(0.1);
    const sharp = nearestNote(midiToHz(64.3));
    expect(sharp.midi).toBe(64);
    expect(sharp.cents).toBeCloseTo(30, 6);
    const flat = nearestNote(midiToHz(63.6));
    expect(flat.midi).toBe(64);
    expect(flat.cents).toBeCloseTo(-40, 6);
  });

  it('keeps quarter tones measurable', () => {
    expect(centsFromMidi(midiToHz(62.5), 62)).toBeCloseTo(50, 6);
    expect(centsFromMidi(midiToHz(62.5), 62.5)).toBeCloseTo(0, 6);
  });

  it('folds cents to the nearest octave copy and names pitch classes', () => {
    expect(foldCents(1250)).toBeCloseTo(50);
    expect(foldCents(-1150)).toBeCloseTo(50);
    expect(foldCents(600)).toBeCloseTo(600);
    expect(foldCents(-600)).toBeCloseTo(600);
    expect(pitchClass(60)).toBe(0);
    expect(pitchClass(59)).toBe(11);
    expect(pitchClass(-1)).toBe(11);
  });
});
