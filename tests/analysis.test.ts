// The small instruments behind the demonstrations and, later, behind what the
// app says about recordings: repeatable chance, splitting sound by frequency,
// finding where notes begin, guessing a key, fitting a verdict, and comparing
// families of harmonics. Each is checked against something worked out another
// way, or against a sound whose contents are known because it was made here.

import { describe, expect, it } from 'vitest';
import { BUILT_IN_TUNES } from '../src/content/tunes';
import { pickStarts, spectralFlux } from '../src/engine/dsp/flux';
import { SpectrumReader, balancePoint } from '../src/engine/dsp/spectrum';
import { KEY_SKYLINES, noteWeights, rankKeys } from '../src/engine/listen/keyfind';
import { families, meetings, rubs } from '../src/engine/music/harmonics';
import { dice, seedFrom, shuffled } from '../src/engine/random';
import { parseScore } from '../src/engine/score/score';
import { chanceOf, fitTaste, predict, shareRight } from '../src/engine/taste/logistic';
import { coinTossTrial, makeSound } from '../src/ui/demos/machine';

describe('chance that can be repeated', () => {
  it('gives the same numbers for the same seed, spread evenly from 0 up to 1', () => {
    const a = dice(42);
    const b = dice(42);
    const rolls = Array.from({ length: 5000 }, () => a());
    expect(rolls.slice(0, 50)).toEqual(Array.from({ length: 50 }, () => b()));
    expect(Math.min(...rolls)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...rolls)).toBeLessThan(1);
    const tenths = new Array<number>(10).fill(0);
    for (const r of rolls) tenths[Math.floor(r * 10)]! += 1;
    for (const n of tenths) expect(Math.abs(n - 500)).toBeLessThan(90); // four standard deviations
    expect(dice(43)()).not.toBe(dice(42)());
  });

  it('makes seeds from names by the published recipe', () => {
    // Test values published with FNV-1a.
    expect(seedFrom('')).toBe(0x811c9dc5);
    expect(seedFrom('a')).toBe(0xe40c292c);
    expect(seedFrom('foobar')).toBe(0xbf9cf968);
  });

  it('shuffles without losing or doubling anything', () => {
    expect(shuffled(0, 1)).toEqual([]);
    expect(shuffled(1, 1)).toEqual([0]);
    expect([...shuffled(30, 5)].sort((x, y) => x - y)).toEqual(
      Array.from({ length: 30 }, (_, i) => i),
    );
  });
});

describe('splitting a sound by frequency', () => {
  it('agrees with the slow way of doing it, on noise', () => {
    const size = 64;
    const roll = dice(3);
    const noise = Float32Array.from({ length: size + 10 }, () => roll() * 2 - 1);
    const fast = new SpectrumReader(size).read(noise, 7);
    for (let k = 0; k < size / 2; k += 1) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < size; i += 1) {
        const faded = noise[7 + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
        re += faded * Math.cos((2 * Math.PI * k * i) / size);
        im -= faded * Math.sin((2 * Math.PI * k * i) / size);
      }
      expect(fast[k]).toBeCloseTo((Math.hypot(re, im) * 4) / size, 5);
    }
  });

  it('reads a steady tone at its own frequency and strength', () => {
    const rate = 16000;
    const size = 1024;
    const hz = (40 * rate) / size;
    const tone = Float32Array.from(
      { length: size },
      (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / rate),
    );
    const levels = new SpectrumReader(size).read(tone);
    expect(levels[40]).toBeCloseTo(0.3, 4);
    expect(levels[39]).toBeCloseTo(0.15, 4); // the fading spreads it to its neighbours, by half
    expect(levels[45]).toBeLessThan(1e-4);
    expect(balancePoint(levels, (k) => (k * rate) / size)).toBeCloseTo(hz, 0);
  });

  it('counts what lies past the end as silence, and refuses a length it cannot halve', () => {
    const reader = new SpectrumReader(16);
    expect([...reader.read(new Float32Array(4), 100)]).toEqual(new Array(8).fill(0));
    for (const size of [0, 3, 1000]) expect(() => new SpectrumReader(size)).toThrow('power of two');
  });

  it('finds the balance point of a mixture, and none in silence', () => {
    const at = (levels: number[]) => balancePoint(levels, (i) => 200 * (i + 1));
    expect(at([3, 2, 1])).toBeCloseTo(333.33, 2);
    expect(at([3, 2, 3])).toBe(400);
    expect(at([0, 5, 0])).toBe(400);
    expect(at([0, 0, 0])).toBeNull();
    expect(at([])).toBeNull();
  });
});

describe('finding where notes begin', () => {
  const rate = 16000;
  const startsIn = (samples: Float32Array) => {
    const curve = spectralFlux(samples, rate, { size: 1024, hop: 128 });
    return pickStarts(curve.growth).map((i) => curve.times[i]!);
  };

  it('finds a soft note over a ringing one, where loudness hardly moves', () => {
    const samples = makeSound('second');
    const curve = spectralFlux(samples, rate, { size: 1024, hop: 128 });
    const found = startsIn(samples);
    expect(found).toHaveLength(2);
    expect(Math.abs(found[0]! - 0.25)).toBeLessThan(0.04);
    expect(Math.abs(found[1]! - 0.95)).toBeLessThan(0.04);
    const loudAt = (t: number) => curve.loudness[curve.times.findIndex((x) => x >= t)]!;
    expect(loudAt(1.05) / loudAt(0.35)).toBeLessThan(0.6); // quieter after the second start, not louder
  });

  it('is not fooled by a sound that only swells, or by silence', () => {
    expect(startsIn(makeSound('hum'))).toEqual([]);
    expect(startsIn(new Float32Array(rate))).toEqual([]);
    expect(startsIn(new Float32Array(10))).toEqual([]); // shorter than one slice
  });

  it('counts what begins and not what ends', () => {
    // A held note of ten harmonics from 0.3 to 0.85 seconds, let go within a twentieth of a second.
    const held = (harmonics: number, rise: number) =>
      Float32Array.from({ length: rate * 1.2 }, (_, i) => {
        const t = i / rate;
        const level = Math.max(0, Math.min(1, (t - 0.3) / rise, (0.85 - t) / 0.05));
        let y = 0;
        for (let n = 1; n <= harmonics; n += 1) y += Math.sin(2 * Math.PI * 300 * n * t) / n;
        return 0.2 * level * y;
      });
    const found = startsIn(held(10, 0.02));
    expect(found).toHaveLength(1);
    expect(Math.abs(found[0]! - 0.3)).toBeLessThan(0.02);
    // The known limit, written down where it can be seen to change: a pure tone that swells in.
    expect(startsIn(held(1, 0.05))).toEqual([]);
  });

  it('finds the same starts in a quieter copy', () => {
    for (const kind of ['drum', 'second', 'hum'] as const) {
      const loud = startsIn(makeSound(kind));
      const soft = startsIn(makeSound(kind).map((x) => x * 0.25));
      expect(soft.length, kind).toBe(loud.length);
      soft.forEach((t, i) => expect(Math.abs(t - loud[i]!), kind).toBeLessThan(0.03));
    }
  });

  it('counts a peak once, however flat its top', () => {
    const flat = new Array<number>(40).fill(0);
    flat[20] = flat[21] = flat[22] = 0.5;
    expect(pickStarts(flat)).toEqual([20]);
    // Two peaks further apart than the reach are two; nearer, the higher one stands.
    const two = new Array<number>(60).fill(0);
    two[20] = 0.4;
    two[30] = 0.5;
    expect(pickStarts(two)).toEqual([20, 30]);
    two[30] = 0;
    two[23] = 0.5;
    expect(pickStarts(two)).toEqual([23]);
  });
});

describe('guessing a key', () => {
  const keyOf = (id: string, move = 0) => {
    const score = parseScore(BUILT_IN_TUNES.find((t) => t.id === id)!.abc);
    const notes = score.notes.map((n) => ({ midi: n.midi + move, length: n.durTicks }));
    return rankKeys(noteWeights(notes))[0]!;
  };

  it('gets the four tunes of the demonstration right', () => {
    expect(keyOf('five-finger-walk')).toMatchObject({ pc: 0, mode: 'major' });
    expect(keyOf('small-waltz')).toMatchObject({ pc: 7, mode: 'major' });
    expect(keyOf('grey-morning')).toMatchObject({ pc: 9, mode: 'minor' });
    expect(keyOf('morning-round')).toMatchObject({ pc: 0, mode: 'major' });
  });

  it('moves with the tune', () => {
    for (let move = -13; move <= 13; move += 1) {
      const there = keyOf('grey-morning', move);
      expect(there.pc, `moved by ${move}`).toBe((9 + move + 24) % 12);
      expect(there.mode).toBe('minor');
      expect(there.fit).toBeCloseTo(keyOf('grey-morning').fit, 9);
    }
  });

  it('ranks all 24 keys, a perfect match at 1', () => {
    const ranked = rankKeys(KEY_SKYLINES.minor.map((_, i, all) => all[(i - 4 + 12) % 12]!));
    expect(ranked).toHaveLength(24);
    expect(ranked[0]).toMatchObject({ pc: 4, mode: 'minor' });
    expect(ranked[0]!.fit).toBeCloseTo(1, 9);
    for (let i = 1; i < 24; i += 1) expect(ranked[i]!.fit).toBeLessThanOrEqual(ranked[i - 1]!.fit);
    // Nothing heard: no key fits better than another.
    expect(rankKeys(noteWeights([])).every((k) => k.fit === 0)).toBe(true);
  });

  it('adds up the lengths of each note name over all octaves', () => {
    const weights = noteWeights([
      { midi: 60, length: 2 },
      { midi: 72, length: 1 },
      { midi: -1, length: 4 },
    ]);
    expect(weights[0]).toBe(3);
    expect(weights[11]).toBe(4);
    expect(weights.reduce((a, b) => a + b, 0)).toBe(7);
  });
});

describe('fitting a verdict', () => {
  it('finds the answer that can be worked out by hand', () => {
    // One in four liked without the feature, three in four with it. Without any pull towards zero
    // the fitted chances must be exactly those shares: bias ln(1/3), weight ln 3 - ln(1/3).
    const rows = [[0], [0], [0], [0], [1], [1], [1], [1]];
    const liked = [true, false, false, false, true, true, true, false];
    const model = fitTaste(rows, liked, { ridge: 0 });
    expect(model.bias).toBeCloseTo(Math.log(1 / 3), 5);
    expect(model.weights[0]).toBeCloseTo(2 * Math.log(3), 5);
    expect(predict(model, [0])).toBeCloseTo(0.25, 5);
    expect(predict(model, [1])).toBeCloseTo(0.75, 5);
    expect(shareRight(model, rows, liked)).toBe(0.75);
    // Pulled hard, the weight goes to nothing and the share of the whole pile is left.
    const pulled = fitTaste(rows, liked, { ridge: 1e6 });
    expect(Math.abs(pulled.weights[0]!)).toBeLessThan(1e-4);
    expect(predict(pulled, [1])).toBeCloseTo(0.5, 4);
  });

  it('settles where the pull of the verdicts and the pull towards zero are in balance', () => {
    const roll = dice(11);
    const rows = Array.from({ length: 40 }, () => [roll() * 2 - 1, roll() * 2 - 1, roll() * 2 - 1]);
    const liked = rows.map(([a, b]) => a! - 0.5 * b! + roll() - 0.5 > 0);
    for (const ridge of [0.1, 1, 5]) {
      const model = fitTaste(rows, liked, { ridge });
      const misses = rows.map((row, i) => (liked[i] ? 1 : 0) - predict(model, row));
      expect(misses.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 4);
      model.weights.forEach((w, j) => {
        const pull = rows.reduce((sum, row, i) => sum + misses[i]! * row[j]!, 0);
        expect(pull, `ridge ${ridge}, weight ${j}`).toBeCloseTo(ridge * w, 4);
      });
    }
  });

  it('stays finite when the verdicts can be matched perfectly', () => {
    const rows = [[-2], [-1], [1], [2]];
    const model = fitTaste(rows, [false, false, true, true]);
    expect(Number.isFinite(model.weights[0]!)).toBe(true);
    expect(model.weights[0]!).toBeGreaterThan(0.5);
    expect(shareRight(model, rows, [false, false, true, true])).toBe(1);
  });

  it('has no opinion about nothing', () => {
    expect(chanceOf(0)).toBe(0.5);
    expect(fitTaste([], [])).toEqual({ bias: 0, weights: [] });
    expect(shareRight({ bias: 0, weights: [] }, [], [])).toBe(0);
  });

  it('matches coin tosses it has seen and not the ones it has not', () => {
    const mean = (numbers: number, of: 'seen' | 'hidden') => {
      const trials = Array.from({ length: 40 }, (_, i) => coinTossTrial(numbers, i + 1));
      return trials.reduce((sum, t) => sum + t[of], 0) / trials.length;
    };
    expect(mean(15, 'seen')).toBeGreaterThan(mean(1, 'seen') + 0.25);
    for (const numbers of [1, 8, 15])
      expect(Math.abs(mean(numbers, 'hidden') - 0.5)).toBeLessThan(0.03);
    expect(coinTossTrial(8, 5)).toEqual(coinTossTrial(8, 5));
  });
});

describe('families of harmonics', () => {
  it('lists the members of a note up to a limit', () => {
    expect(families([220], 1100)).toEqual([[220, 440, 660, 880, 1100]]);
    expect(families([3, 2], 6)).toEqual([
      [3, 6],
      [2, 4, 6],
    ]);
  });

  it('finds where they meet: every second one for a fifth, every one of the upper note for an octave', () => {
    const at = (notes: number[]) => meetings(families(notes, 12)).map((m) => m.at);
    expect(at([2, 3])).toEqual([6, 12]);
    expect(at([1, 2])).toEqual([2, 4, 6, 8, 10, 12]);
    expect(at([2, 2.1])).toEqual([]);
    expect(meetings(families([4, 5, 6], 60)).find((m) => m.at === 60)!.notes).toEqual([0, 1, 2]);
  });

  it('forgives the few hundredths of a semitone by which an equal step is off, and no more', () => {
    const fifth = 2 ** (7 / 12);
    expect(meetings(families([2, 2 * fifth], 6.01)).length).toBe(1);
    const third = 2 ** (4 / 12);
    expect(meetings(families([4, 4 * third], 20.5)).length).toBe(0); // 14 hundredths out
  });

  it('finds the pairs that nearly meet and so rub', () => {
    expect(rubs([440], [445])).toEqual([[440, 445]]);
    expect(rubs([440], [440])).toEqual([]);
    expect(rubs([440], [440 * 2 ** (1 / 12)])).toHaveLength(1); // a semitone rubs
    expect(rubs([440], [440 * 2 ** (2 / 12)])).toHaveLength(0); // a tone is counted as apart
  });
});
