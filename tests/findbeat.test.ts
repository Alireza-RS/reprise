// Finding the beat of a recording: how fast, and where a bar begins.
//
// The recordings here are the app's own drum patterns, played on its own drum
// sounds at speeds that are known to the sample, and strokes made up from
// sines and noise. No real instrumental is in the repository: what the finder
// does with the four recorded beats is written down in TESTLOG.md.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  barsIn,
  beginsOf,
  findBeat,
  fromTaps,
  halfAsFast,
  oneAt,
  SURELY,
  twiceAsFast,
} from '../src/engine/flow/findbeat';
import { feelOf, grooveOf, GROOVES, type GrooveId } from '../src/engine/flow/grooves';
import { readKit } from '../src/engine/flow/kit';
import { roundOf } from '../src/engine/flow/round';

const kit = readKit(new Uint8Array(readFileSync('borrowed/drums/sounds.bin')));
const RATE = 24_000;

/** A drum pattern played round and round, after a moment of silence. */
function played(id: GrooveId, bpm: number, seconds: number, lead = 0): Float32Array {
  const groove = grooveOf(id);
  const {
    left,
    right,
    seconds: long,
  } = roundOf(kit, groove, {
    bpm,
    feel: feelOf(groove),
    rate: RATE,
  });
  const out = new Float32Array(Math.round((lead + seconds) * RATE));
  for (let i = Math.round(lead * RATE); i < out.length; i += 1) {
    // Each round begins where it should to the sample, however many came before it.
    const into = (i / RATE - lead) % long;
    const at = Math.floor(into * RATE);
    out[i] = (left[at]! + right[at]!) / 2;
  }
  return out;
}

/** How far a moment lies from the nearest bar line, in seconds. */
function fromBarLine(at: number, one: number, bpm: number): number {
  const bar = 240 / bpm;
  const off = (((at - one) % bar) + bar) % bar;
  return off > bar / 2 ? off - bar : off;
}

describe('the speed of a beat and where its bars begin', () => {
  it.each(GROOVES.flatMap((id) => [[id, grooveOf(id).bpm] as const, [id, 81.37] as const]))(
    'finds them in the pattern %s at %d beats a minute',
    (id, bpm) => {
      const found = findBeat(beginsOf(played(id, bpm, 32, 0.137), RATE))!;
      // Two parts in ten thousand: over these thirty seconds that is six thousandths of a second.
      expect(Math.abs(found.bpm / bpm - 1)).toBeLessThan(0.0002);
      expect(Math.abs(found.first - 0.137)).toBeLessThan(0.012);
      expect(found.sure).toBeGreaterThan(0.8);
    },
  );

  it('says a whole number where the speed is one, and keeps the count over six minutes', () => {
    const found = findBeat(beginsOf(played('boombap', 91, 360, 0.2), RATE))!;
    expect(found.bpm).toBe(91);
    const other = findBeat(beginsOf(played('west', 91.3, 360, 0.2), RATE))!;
    // The last bar line of the six minutes is where it is said to be within a hundredth of a second.
    expect(Math.abs(360 * (other.bpm / 91.3 - 1))).toBeLessThan(0.01);
    expect(Math.abs(fromBarLine(other.first, 0.2, 91.3))).toBeLessThan(0.012);
  });

  it('counts between 58 and 116, and follows a hand that counts otherwise', () => {
    const fast = played('trap', 70, 32);
    expect(findBeat(beginsOf(fast, RATE))!.bpm).toBe(70);
    // Tapped at twice the speed, and not exactly: the recording says exactly.
    expect(findBeat(beginsOf(fast, RATE), 146)!.bpm).toBe(140);
    expect(findBeat(beginsOf(played('old', 124, 32), RATE))!.bpm).toBe(62);
  });

  it('knows a beat that begins in the middle of a bar by its snare and its bass drum', () => {
    for (const id of ['boombap', 'drill', 'old'] as const) {
      const { bpm } = grooveOf(id);
      const cut = Math.round(((1.5 * 60) / bpm) * RATE);
      const found = findBeat(beginsOf(played(id, bpm, 40).subarray(cut), RATE))!;
      expect(Math.abs(fromBarLine(found.first, -cut / RATE, bpm))).toBeLessThan(0.012);
    }
  });

  it('says so where the speed moves, and where there is no beat at all', () => {
    const even = played('boombap', 90, 64);
    const moving = even.map((_, i) => {
      // Two parts in a hundred faster at the end than at the beginning, as a band without a click may be.
      const at = i * 0.99 + (0.01 * i * i) / even.length;
      return even[Math.floor(at)] ?? 0;
    });
    expect(findBeat(beginsOf(even, RATE))!.sure).toBeGreaterThan(0.8);
    expect(findBeat(beginsOf(moving, RATE))!.sure).toBeLessThan(SURELY);

    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const loose = new Float32Array(40 * RATE);
    for (let t = 0.2; t < 39; t += 0.15 + 0.6 * random()) {
      const at = Math.round(t * RATE);
      const isLow = random() < 0.5;
      for (let i = 0; i < 2400; i += 1)
        loose[at + i]! += isLow
          ? 0.8 * Math.exp(-i / 1900) * Math.sin((2 * Math.PI * 60 * i) / RATE)
          : 0.4 * Math.exp(-i / 700) * (2 * random() - 1);
    }
    expect(findBeat(beginsOf(loose, RATE))?.sure ?? 0).toBeLessThan(SURELY);
    expect(findBeat(beginsOf(new Float32Array(10 * RATE), RATE))).toBeNull();
  });
});

describe('putting the count right', () => {
  const sound = played('west', 95, 32, 0.05);
  const begins = beginsOf(sound, RATE);
  const beat = 60 / 95;

  it('takes the speed and the one from taps that are a few hundredths off', () => {
    // Tapped from the third beat of the second bar on, which the hand says is a one.
    const from = 0.05 + 6 * beat;
    const hand = [0.021, -0.018, 0.03, 0.004, -0.026, 0.017, 0.009, -0.012];
    const found = fromTaps(
      begins,
      hand.map((off, k) => from + k * beat + off),
    )!;
    expect(found.bpm).toBe(95);
    expect(Math.abs(fromBarLine(found.first, from, 95))).toBeLessThan(0.012);
    // Tapped on every other beat, it is counted half as fast.
    const slow = fromTaps(
      begins,
      hand.slice(0, 5).map((off, k) => from + 2 * k * beat + off),
    )!;
    expect(slow.bpm).toBeCloseTo(47.5, 2);
    expect(fromTaps(begins, [1, 1.6, 2.2])).toBeNull();
  });

  it('halves, doubles and moves the one without losing the bar line', () => {
    const found = { bpm: 88, first: 0.4, sure: 1 };
    expect(halfAsFast(found)).toEqual({ bpm: 44, first: 0.4, sure: 1 });
    expect(twiceAsFast(found)).toEqual({ bpm: 176, first: 0.4, sure: 1 });
    // Someone pressed "that was the one" a little after the third beat of the fifth bar.
    const third = 0.4 + 18 * (60 / 88);
    const moved = oneAt(found, third + 0.04);
    expect(Math.abs(fromBarLine(moved.first, third, 88))).toBeLessThan(1e-9);
    expect(moved.first).toBeGreaterThanOrEqual(0);
    expect(moved.first).toBeLessThan(240 / 88);
  });

  it('counts the whole bars of a recording, and gives a loop cut to the sample its last one', () => {
    const bar = 240 / 88;
    expect(barsIn({ bpm: 88, first: 0 }, 8 * bar - 0.0005)).toBe(8);
    // The first bar line of a whole song was heard four thousandths late: the last bar is still one.
    expect(barsIn({ bpm: 88, first: 0.704 }, 0.7 + 132 * bar)).toBe(132);
    expect(barsIn({ bpm: 88, first: 0.3 }, 8 * bar)).toBe(7);
    expect(barsIn({ bpm: 88, first: 0 }, 1)).toBe(1);
  });
});
