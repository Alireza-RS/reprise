// A voice in a room that rings on: the room is taken out of the sound, and the
// line of the voice is found although the last note still sounds.

import { describe, expect, it } from 'vitest';
import { fineLine } from '../src/engine/solo/fine';
import { apart } from '../src/engine/solo/flips';
import { Unringing } from '../src/engine/solo/unring';
import { midiToHz } from '../src/engine/music/pitch';
import { dice } from '../src/engine/random';
import { DARAMAD, solo } from './helpers/avaz';
import { inRoom } from './helpers/room';
import { RATE } from './helpers/voice';

const energyIn = (sound: Float32Array, rate: number, from: number, to: number) =>
  sound.subarray(from * rate, to * rate).reduce((sum, x) => sum + x * x, 0);

describe('a sound in a room', () => {
  const rate = 12_000;
  /** A tone that begins at 0.5 seconds and is over at 1.5. */
  const tone = new Float32Array(3 * rate).map((_, i) =>
    i >= 0.5 * rate && i < 1.5 * rate ? Math.sin((2 * Math.PI * 330 * i) / rate) : 0,
  );
  const rung = inRoom(tone, rate, { fades: 2, loud: 0.7 });
  const without = (sound: Float32Array, piece: number): Float32Array => {
    const it = new Unringing(rate);
    const parts: Float32Array[] = [];
    for (let at = 0; at < sound.length; at += piece)
      parts.push(it.push(sound.subarray(at, at + piece)));
    parts.push(it.push(new Float32Array(0), true));
    const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  };

  it('loses its ringing, and is still where it was', () => {
    const bare = without(rung, 5000);
    expect(bare.length).toBeGreaterThanOrEqual(tone.length);
    // After the end of the tone a good part of its sound is still in the room, and next to nothing in what is left.
    const share = (sound: Float32Array) =>
      energyIn(sound, rate, 1.55, 2) / energyIn(sound, rate, 1, 1.45);
    expect(share(rung)).toBeGreaterThan(0.05);
    expect(share(bare)).toBeLessThan(0.05 * share(rung));
    // While it sounds it is the same tone, in step with the one that went in.
    const its = without(tone, 5000);
    const [from, to] = [rate, 1.4 * rate];
    let [both, a, b] = [0, 0, 0];
    for (let i = from; i < to; i += 1) {
      both += tone[i]! * its[i]!;
      a += tone[i]! ** 2;
      b += its[i]! ** 2;
    }
    expect(both / Math.sqrt(a * b)).toBeGreaterThan(0.999);
  });

  it('comes out the same in whatever pieces it is given', () => {
    const [whole, pieces] = [without(rung, rung.length), without(rung, 777)];
    const count = Math.min(whole.length, pieces.length);
    for (let i = 0; i < count; i += 7) expect(pieces[i]).toBeCloseTo(whole[i]!, 5);
  });
});

describe('the line of a voice in a room', () => {
  const made = solo(DARAMAD, { home: 57.2, singer: { breath: 0.2 } });
  const plain = fineLine(made.sound, RATE);
  const line = fineLine(inRoom(made.sound, RATE, { fades: 2, loud: 0.7 }), RATE);
  const at = new Map(line.map(({ ms, midi }) => [ms, midi]));

  it('lies where it lies without the room, and never far below it', () => {
    const off = plain.map(({ ms, midi }) => (at.has(ms) ? at.get(ms)! - midi : NaN));
    const share = (is: (by: number) => boolean) => off.filter(is).length / off.length;
    expect(share((by) => Math.abs(by) < 0.5)).toBeGreaterThan(0.97);
    expect(share((by) => by < -6)).toBeLessThan(0.01);
  });

  it('has the leaps of tahrir in it', () => {
    const found = made.flips.filter(({ at: from, dur }) =>
      apart(line).flips.some(({ ms }) => Math.abs(ms / 1000 - from - dur / 2) < 0.04),
    );
    expect(found.length).toBeGreaterThan(0.65 * made.flips.length);
  });

  it('ends where the voice ends, and not where the room falls silent', () => {
    expect(line.at(-1)!.ms - plain.at(-1)!.ms).toBeLessThan(120);
    // Between two breaths there is a silence again.
    const gaps = (points: typeof line) =>
      points.filter(({ ms }, i) => i > 0 && ms - points[i - 1]!.ms > 400).length;
    expect(gaps(plain)).toBe(4);
    expect(gaps(line)).toBe(4);
  });
});

/** The key of the note that is held. */
const HELD = 59;
/**
 * One note held for two seconds, vibration by vibration: how loud each of them is, and how much
 * higher than the note it lies, in semitones, is told by the second in which it begins.
 */
function held(
  loud: (second: number, vibration: number) => number,
  higher: (second: number) => number = () => 0,
): Float32Array {
  const out = new Float32Array(2.2 * RATE);
  let phase = 0;
  for (let i = 0; i < 2 * RATE; i += 1) {
    phase += midiToHz(HELD + higher(i / RATE)) / RATE;
    const tones = [1, 0.8, 0.5, 0.3, 0.15].reduce(
      (sum, one, k) => sum + one * Math.sin(2 * Math.PI * (k + 1) * phase),
      0,
    );
    out[i] = 0.1 * loud(i / RATE, Math.floor(phase)) * tones;
  }
  return out;
}

describe('the line of a held note', () => {
  const off = (line: ReturnType<typeof fineLine>) =>
    line.filter(({ midi }) => Math.abs(midi - HELD) > 1);
  const gaps = (line: ReturnType<typeof fineLine>) =>
    line.filter(({ ms }, i) => i > 0 && ms - line[i - 1]!.ms > 40);

  it('goes through an instant in which every second vibration is the stronger one', () => {
    const line = fineLine(
      held((s, vibration) => (s > 1 && s < 1.08 && vibration % 2 ? 0.5 : 1)),
      RATE,
    );
    expect(off(line)).toEqual([]);
    expect(gaps(line)).toEqual([]);
  });

  it('goes on where the voice fades as a room does, and is there again on the same note', () => {
    const line = fineLine(
      held((s) => (s > 1 && s < 1.14 ? 10 ** (-3 * (s - 1)) : 1)),
      RATE,
    );
    expect(off(line)).toEqual([]);
    expect(gaps(line)).toEqual([]);
  });

  it('goes on through a leap whose peak is too rough to be read, if the voice is as loud there', () => {
    const leap = (rough: number) => {
      const roll = dice(3);
      const sound = held(
        () => 1,
        (s) => Math.max(0, 6 - 120 * Math.abs(s - 1)),
      );
      const [from, to] = [0.98, 1.02].map((s) => Math.round(s * RATE));
      return sound.map((x, i) => (i < from! || i >= to! ? x : rough * (roll() - 0.5)));
    };
    const longest = (rough: number) => {
      const line = fineLine(leap(rough), RATE);
      return Math.max(...line.map(({ ms }, i) => ms - (line[i - 1]?.ms ?? ms)));
    };
    expect(longest(1.2)).toBeLessThan(60);
    // Where it is softer it has ended, and then neither end of it is taken for a note.
    expect(longest(0.5)).toBeGreaterThan(80);
  });

  it('does not shoot away where the voice lets go of it', () => {
    const lets = (s: number) => Math.max(0, (s - 1.96) / 0.04);
    const line = fineLine(
      held(
        (s) => 1 - lets(s),
        (s) => 4 * lets(s),
      ),
      RATE,
    );
    expect(off(line)).toEqual([]);
    expect(line.at(-1)!.ms).toBeGreaterThan(1950);
  });
});
