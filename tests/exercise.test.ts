// The small singing exercises: which notes they ask for, and how a try is read.

import { describe, expect, it } from 'vitest';
import {
  BREATHS,
  easyNote,
  isGoodJoin,
  isGoodSlide,
  jumpsIn,
  nextBreath,
  readJoined,
  readJump,
  readSlide,
  restingNote,
  startFor,
} from '../src/engine/voice/exercise';
import { inOctaveOf, Octave, octavesTo } from '../src/engine/voice/octave';
import { lineOf, type SungTone } from './helpers/voice';

const line = (...tones: SungTone[]) =>
  lineOf(tones, Math.max(...tones.map((t) => t.at + t.dur)) + 0.4);

describe('notes to sing', () => {
  it('lie well inside the voice, and are not the same twice', () => {
    const range = { low: 45, high: 64 };
    const seen = new Set<number>();
    for (let i = 0; i < 200; i += 1) {
      const note = easyNote(range, i / 200, 52);
      seen.add(note);
      expect(note).toBeGreaterThan(range.low + 1);
      expect(note).toBeLessThan(range.high - 3);
    }
    // Every note in between has its turn, from the lowest to the highest.
    expect([...seen]).toEqual([48, 49, 50, 51, 53, 54, 55, 56, 57, 58, 59]);
    // A voice that has shown hardly any range is asked for what it has.
    expect(easyNote({ low: 50, high: 51 }, 0.99)).toBeGreaterThanOrEqual(50);
    expect(easyNote({ low: 50, high: 51 }, 0.99)).toBeLessThanOrEqual(51);
    expect(easyNote({ low: 50, high: 50 }, 0.5, 50)).toBe(50);
  });

  it('leave room for all of a figure', () => {
    const range = { low: 45, high: 64 };
    expect(restingNote(range)).toBe(53);
    for (const height of [2, 4, 7, 12, 19])
      for (const roll of [0, 0.5, 0.999]) {
        const from = startFor(range, height, roll);
        expect(from).toBeGreaterThanOrEqual(range.low);
        expect(from + height).toBeLessThanOrEqual(range.high);
      }
  });

  it('take the jumps from a tune, the most frequent first', () => {
    expect(jumpsIn([60, 64, 60, 64, 67, 72, 60, 62, 61])).toEqual([4, 3, -4, 5, -12]);
    expect(jumpsIn([60, 61, 62, 80, 60])).toEqual([]);
    expect(jumpsIn([])).toEqual([]);
  });

  it('ask for a breath one step longer than the best, and one step less after two misses', () => {
    expect([0, 4, 5, 6, 11, 18, 40].map((best) => nextBreath(best))).toEqual([
      4, 6, 6, 8, 12, 18, 18,
    ]);
    expect(nextBreath(8, 1)).toBe(10);
    expect(nextBreath(8, 2)).toBe(8);
    expect(nextBreath(0, 5)).toBe(BREATHS[0]);
  });
});

describe('a slide up to a note', () => {
  const slide = (midi: number, from: number, more: Partial<SungTone> = {}) =>
    readSlide(
      line({ at: 0.2, dur: 2.2, midi, from: (from - midi) * 100, slide: 0.9, ...more }),
      48,
      53,
    );

  it('is read from where it began to where it stayed', () => {
    const good = slide(53, 48)!;
    expect(Math.abs(good.start)).toBeLessThan(45);
    expect(Math.abs(good.landed!)).toBeLessThan(15);
    expect(good.beyond).toBeLessThan(25);
    expect(good.ms).toBeGreaterThan(350);
    expect(good.ms).toBeLessThan(900);
    expect(isGoodSlide(good)).toBe(true);
    expect(isGoodSlide(slide(52, 48))).toBe(false);
    expect(slide(52, 48)!.landed).toBeCloseTo(-100, -1);
    expect(isGoodSlide(slide(53, 45.5))).toBe(false);
  });

  it('sees it go beyond the note and come back', () => {
    const over = readSlide(
      line(
        { at: 0.2, dur: 1, midi: 54.6, from: -660, slide: 0.8 },
        { at: 1.2, dur: 1.4, midi: 53, joined: true, slide: 0.25 },
      ),
      48,
      53,
    )!;
    expect(over.beyond).toBeGreaterThan(110);
    expect(Math.abs(over.landed!)).toBeLessThan(15);
    expect(isGoodSlide(over)).toBe(true);
  });

  it('is none when the voice stayed below, broke off, or hardly sounded', () => {
    expect(readSlide(line({ at: 0.2, dur: 2, midi: 48 }), 48, 53)!.landed).toBeNull();
    const broken = readSlide(
      line({ at: 0.2, dur: 1, midi: 48 }, { at: 1.5, dur: 1.4, midi: 53 }),
      48,
      53,
    );
    expect(isGoodSlide(broken)).toBe(false);
    expect(readSlide(line({ at: 0.2, dur: 0.3, midi: 48 }), 48, 53)).toBeNull();
    expect(isGoodSlide(null)).toBe(false);
    expect(readSlide([], 48, 53)).toBeNull();
  });
});

describe('notes joined on one breath', () => {
  const three = (apart: number, off = 0) =>
    readJoined(
      line(
        { at: 0.2, dur: 0.8, midi: 50 },
        { at: 1 + apart, dur: 0.8, midi: 52 + off, joined: apart === 0 },
        { at: 1.8 + 2 * apart, dur: 0.9, midi: 54, joined: apart === 0 },
      ),
      [50, 52, 54],
    );

  it('are one line without a gap', () => {
    const { offs, breaks } = three(0);
    for (const off of offs) expect(Math.abs(off!)).toBeLessThan(20);
    expect(breaks).toEqual([]);
    expect(isGoodJoin(three(0))).toBe(true);
  });

  it('are told from notes sung one by one', () => {
    const { breaks, offs } = three(0.2);
    expect(breaks).toHaveLength(2);
    for (const gap of breaks) {
      expect(gap).toBeGreaterThan(180);
      expect(gap).toBeLessThan(280);
    }
    expect(offs.every((off) => off !== null)).toBe(true);
    expect(isGoodJoin(three(0.2))).toBe(false);
  });

  it('have to be the right ones', () => {
    const wrong = three(0, -0.8);
    expect(wrong.offs[1]).toBeCloseTo(-80, -1);
    expect(isGoodJoin(wrong)).toBe(false);
    // Only two of the three were sung.
    const two = readJoined(
      line({ at: 0.2, dur: 0.8, midi: 50 }, { at: 1, dur: 1, midi: 54, joined: true }),
      [50, 52, 54],
    );
    expect(two.offs.map((off) => off !== null)).toEqual([true, false, true]);
    expect(isGoodJoin(two)).toBe(false);
    expect(readJoined([], [50, 52])).toEqual({ offs: [null, null], breaks: [] });
  });

  it('are found among other sounds before them', () => {
    const { offs } = readJoined(
      line(
        { at: 0.2, dur: 0.6, midi: 47 },
        { at: 1.2, dur: 0.8, midi: 50 },
        { at: 2, dur: 0.8, midi: 52, joined: true },
        { at: 2.8, dur: 0.8, midi: 54, joined: true },
      ),
      [50, 52, 54],
    );
    for (const off of offs) expect(Math.abs(off!)).toBeLessThan(20);
  });
});

describe('a jump', () => {
  const jump = (first: number, second: number) =>
    readJump(line({ at: 0.2, dur: 0.9, midi: first }, { at: 1.3, dur: 1.1, midi: second }), 50, 7);

  it('is measured from the note that was sung, not from the one that was given', () => {
    const fifth = jump(50.4, 57.4)!;
    expect(fifth.width).toBeCloseTo(7, 1);
    expect(fifth.first).toBeCloseTo(40, -1);
    expect(jump(50, 56.2)!.width).toBeCloseTo(6.2, 1);
    expect(jump(50, 45)!.width).toBeCloseTo(-5, 1);
  });

  it('may be sung without the first note', () => {
    const alone = readJump(line({ at: 0.2, dur: 1, midi: 57 }), 50, 7)!;
    expect(alone.first).toBeNull();
    expect(alone.width).toBeCloseTo(7, 1);
    // An octave lower it is still the same note.
    expect(readJump(line({ at: 0.2, dur: 1, midi: 45.2 }), 50, 7)!.width).toBeCloseTo(7.2, 1);
    expect(readJump(line({ at: 0.2, dur: 1, midi: 45 }), 50, -5)!.width).toBeCloseTo(-5, 1);
    expect(readJump([], 50, 7)).toBeNull();
  });
});

describe('the octave a voice is shown in', () => {
  it('is that of the notes, and is kept through a slide', () => {
    const at = (about: number, ...midis: number[]) => {
      const octave = new Octave(about);
      return midis.map((m) => octave.shown(m));
    };
    expect(at(60, 60, 59, 48)).toEqual([60, 59, 60]);
    expect(at(60, 48, 47, 50, 53)).toEqual([60, 59, 62, 65]);
    // A deep voice that slides far down stays in the octave in which it is shown.
    expect(at(60, 48, 44, 40)).toEqual([60, 56, 52]);
    // Seven below the note is shown there, and not five above it: that is where the voice hears itself.
    expect(at(60, 53, 54, 55, 60)).toEqual([53, 54, 55, 60]);
    expect(at(60, 51.9, 53)).toEqual([63.9, 65]);
    expect(at(45, 81)).toEqual([45]);
    const points = [40, 41, 52].map((midi, i) => ({ ms: i, midi, level: 1 }));
    expect(inOctaveOf(52, points).map((p) => p.midi)).toEqual([52, 53, 52]);
    expect(points[0]!.midi).toBe(40);
  });

  it('is a whole number of octaves for a tune', () => {
    const points = [48, 50, 52, 53].map((midi, i) => ({ ms: i * 100, midi, level: 1 }));
    const note = (ms: number) => (ms < 300 ? 60 + ms / 50 : null);
    expect(octavesTo(points, note)).toBe(12);
    expect(octavesTo(points, (ms) => 47.5 + ms / 50)).toBe(0);
    expect(octavesTo(points, () => null)).toBe(0);
    expect(octavesTo([], note)).toBe(0);
  });
});
