// What a record says about itself. The records are made up
// (helpers/records.ts), so that every answer is known beforehand.

import { describe, expect, it } from 'vitest';
import { Declicker } from '../src/engine/dsp/declick';
import { betweenBeats, SLICES, SoundMeter, tempoOf, type Sound } from '../src/engine/listen/sound';
import { dice } from '../src/engine/random';
import { madeUp, record, through } from './helpers/records';

const RATE = 22_050;

/** Gives the app a sound in blocks, the way a microphone does. */
function meterOf(sound: Float32Array, block = 512, rate = RATE): SoundMeter {
  const meter = new SoundMeter(rate);
  for (let i = 0; i < sound.length; i += block) meter.push(sound.subarray(i, i + block));
  return meter;
}
/** How many moments apart from each other something begins at. */
function apart(begun: readonly number[], seconds: number): number {
  let count = 0;
  let last = -1;
  for (const at of [...begun].sort((a, b) => a - b))
    if (at > 0 && at < seconds && at - last > 0.05) [count, last] = [count + 1, at];
  return count;
}

describe('what fifteen seconds of a record say', () => {
  const all = Array.from({ length: 24 }, (_, i) => {
    const made = madeUp(i + 1);
    const begun: number[] = [];
    const sound = meterOf(record(made, 15, RATE, i + 1, begun)).read()!;
    return { made, sound, starts: apart(begun, 15) / 15 };
  });

  it('how fast the beat goes: mostly right, and otherwise counted at half or at double the speed', () => {
    const times = (x: number) =>
      all.filter(({ made, sound }) => Math.abs(sound.tempo!.bpm / made.bpm / x - 1) < 0.03).length;
    expect(times(1)).toBeGreaterThanOrEqual(19);
    expect(times(1) + times(2) + times(0.5)).toBeGreaterThanOrEqual(21);
  });

  it('counts a steady beat to a hair, once it has found it', () => {
    const off = all.flatMap(({ made, sound }) => {
      const times = sound.tempo!.bpm / made.bpm;
      const near = [1, 2, 0.5].find((x) => Math.abs(times / x - 1) < 0.03);
      return near ? [Math.abs(times / near - 1)] : [];
    });
    expect(Math.max(...off)).toBeLessThan(0.0025);
  });

  it('which key it is in: mostly right, and otherwise one that shares all but one of its notes', () => {
    const steps = all.map(({ made, sound }) => {
      const signature = (pc: number, mode: string) => ((mode === 'minor' ? pc + 3 : pc) * 7) % 12;
      const key = sound.key!;
      if (key.pc === made.pc && key.mode === made.mode) return 0;
      const off = Math.abs(signature(key.pc, key.mode) - signature(made.pc, made.mode));
      return Math.min(off, 12 - off) <= 1 ? 1 : 2;
    });
    expect(steps.filter((s) => s === 0).length).toBeGreaterThanOrEqual(18);
    expect(steps.filter((s) => s === 2).length).toBeLessThanOrEqual(1);
    // Where it says that it is sure, it is right.
    const sure = steps.filter((_, i) => all[i]!.sound.key!.ahead > 0.15);
    expect(sure.length).toBeGreaterThanOrEqual(8);
    expect(sure.filter((s) => s === 0).length / sure.length).toBeGreaterThan(0.85);
  });

  it('how many cents it runs sharp or flat', () => {
    const off = all.map(({ made, sound }) => Math.abs(sound.key!.cents - made.sharp));
    expect(off.filter((cents) => cents <= 10).length).toBeGreaterThanOrEqual(22);
  });

  it('how busy it is: near enough to tell a busy record from a sparse one', () => {
    const ratios = all.map(({ sound, starts }) => sound.starts / starts).sort((a, b) => a - b);
    expect(ratios[3]).toBeGreaterThan(0.6);
    expect(ratios[12]).toBeGreaterThan(0.8);
    expect(ratios[12]).toBeLessThan(1.15);
    expect(ratios.at(-2)).toBeLessThan(1.6);
    const byTruth = [...all].sort((a, b) => a.starts - b.starts);
    const mean = (x: typeof all) => x.reduce((sum, { sound }) => sum + sound.starts, 0) / x.length;
    expect(mean(byTruth.slice(-8))).toBeGreaterThan(1.4 * mean(byTruth.slice(0, 8)));
  });

  it('whether the notes between two beats are swung, where it can tell at all', () => {
    let told = 0;
    for (const { made, sound } of all) {
      if (sound.between === null || made.drums === 'none' || made.drums === 'soft') continue;
      told += 1;
      if (made.drums === 'swing') expect(sound.between).toBeGreaterThan(0.6);
      else expect(sound.between).toBeLessThan(0.57);
    }
    expect(told).toBeGreaterThanOrEqual(4);
  });
});

describe('what makes no difference', () => {
  const made = madeUp(7, { through: 'file' });
  const sound = record(made, 15, RATE, 7);
  const plain = meterOf(sound).read()!;

  it('how loud it is played', () => {
    const soft = meterOf(sound.map((x) => x * 0.05)).read()!;
    expect(soft.tempo!.bpm).toBeCloseTo(plain.tempo!.bpm, 1);
    expect([soft.key!.pc, soft.key!.mode]).toEqual([plain.key!.pc, plain.key!.mode]);
    expect(Math.abs(soft.starts - plain.starts)).toBeLessThan(0.3);
    expect(soft.range).toBeCloseTo(plain.range, 0);
    expect(soft.brightness / plain.brightness).toBeCloseTo(1, 1);
  });

  it('how many samples a second the sound comes with: a hundred slices are a second for all of them', () => {
    for (const rate of [16_000, 24_000, 44_100, 48_000]) {
      const told = { bpm: 96, drums: 'beat', meter: 4, through: 'file', sharp: 0 } as const;
      const meter = meterOf(record(madeUp(7, told), 40, rate, 7), 4096, rate);
      // The last slice lies wholly in what was heard, and the crackle is looked for a little ahead, so a tenth of a second is missing at the end.
      expect(40 - meter.seconds, `${rate}`).toBeGreaterThan(0);
      expect(40 - meter.seconds, `${rate}`).toBeLessThan(0.12);
      expect(Math.abs(meter.read()!.tempo!.bpm - 96), `${rate}`).toBeLessThan(0.1);
    }
  });

  it('the rumble of a turntable, which lies below every note', () => {
    let power = 0;
    for (const x of sound) power += x * x;
    const level = Math.sqrt((2 * power) / sound.length);
    // As loud as the music, all the time, and a thump on top of it once in every turn of the record.
    const rumbling = sound.map((x, i) => {
      const turn = ((i / RATE) * (100 / 3)) / 60;
      const swell = 1 + Math.exp(-(turn % 1) / 0.05);
      return x + level * swell * Math.sin((2 * Math.PI * 25 * i) / RATE);
    });
    const heard = meterOf(rumbling).read()!;
    // The same pulse. This song is one of those that can be counted slow or fast.
    const times = heard.tempo!.bpm / plain.tempo!.bpm;
    expect(Math.min(...[0.5, 1, 2].map((x) => Math.abs(times / x - 1)))).toBeLessThan(0.002);
    expect([heard.key!.pc, heard.key!.mode]).toEqual([plain.key!.pc, plain.key!.mode]);
    expect(Math.abs(heard.range - plain.range)).toBeLessThan(0.1);
    expect(heard.brightness / plain.brightness).toBeCloseTo(1, 1);
    expect(Math.abs(heard.starts - plain.starts)).toBeLessThan(0.5);
  });

  it('in what pieces the sound arrives', () => {
    for (const block of [128, 4096, sound.length])
      expect(meterOf(sound, block).read()).toEqual(plain);
  });

  it('crackle, which is no note', () => {
    let [without, withIt] = [0, 0];
    for (let seed = 1; seed <= 3; seed += 1) {
      const song = record(madeUp(seed, { through: 'file' }), 15, RATE, seed);
      const roll = dice(seed);
      const dusty = Float32Array.from(song);
      // Eight specks a second, each a third of a thousandth of a second long.
      for (let i = 0; i < 15 * 8; i += 1) {
        const at = Math.floor(roll() * (dusty.length - 10));
        for (let k = 0; k < 8; k += 1) dusty[at + k]! += 0.15 * (roll() * 2 - 1);
      }
      const [clean, crackling] = [meterOf(song).read()!, meterOf(dusty).read()!];
      without += clean.starts;
      withIt += crackling.starts;
      expect(crackling.tempo!.bpm / clean.tempo!.bpm).toBeCloseTo(1, 1);
      expect(crackling.key!.pc).toBe(clean.key!.pc);
    }
    expect(withIt / without).toBeGreaterThan(0.9);
    expect(withIt / without).toBeLessThan(1.2);
  });
});

describe('a beat and nothing else', () => {
  /** How much begins in each slice, where something begins on every beat, and in some of them once more. */
  const beats = (
    seconds: number,
    bpm: number,
    more: { at: number; every: number; much: number },
  ) => {
    const growth = new Array<number>(Math.round(seconds * SLICES)).fill(0.005);
    const beat = (60 * SLICES) / bpm;
    const put = (at: number, much: number) => {
      if (Math.round(at) < growth.length) growth[Math.round(at)] = much;
    };
    for (let n = 0; n * beat < growth.length; n += 1) {
      put(n * beat, 0.5);
      if (n % more.every === 0) put((n + more.at) * beat, more.much);
    }
    return growth;
  };
  const nothing = { at: 0, every: 1, much: 0.5 };

  it('a metronome is counted as it ticks, slow or fast', () => {
    for (const bpm of [45, 50, 60, 72, 97, 132, 160]) {
      const ticks = new Float32Array(8 * RATE);
      for (let n = 0; n < (8 * bpm) / 60; n += 1)
        for (let i = 0; i < 0.06 * RATE; i += 1) {
          const at = Math.round((n * 60 * RATE) / bpm) + i;
          if (at < ticks.length)
            ticks[at] =
              0.4 * Math.exp(-i / (0.012 * RATE)) * Math.sin((2 * Math.PI * 1000 * i) / RATE);
        }
      const { tempo } = meterOf(ticks).read()!;
      expect(Math.abs(tempo!.bpm - bpm), `${bpm}`).toBeLessThan(0.02);
      expect(tempo!.plain, `${bpm}`).toBeGreaterThan(0.85);
    }
  });

  it('a short stretch is enough, as long as the beat comes round twice', () => {
    for (const bpm of [60, 90, 132])
      expect(Math.abs(tempoOf(beats(6, bpm, nothing))!.bpm - bpm), `${bpm}`).toBeLessThan(0.2);
    expect(tempoOf(beats(6, 60, nothing))!.plain).toBeGreaterThan(0.95);
    // In three seconds a slow beat comes round only once.
    expect(tempoOf(beats(3, 60, nothing))).toBeNull();
    expect(tempoOf(new Array<number>(1000).fill(0))).toBeNull();
  });

  it('what falls between two beats is only told where there is enough of it, in one place', () => {
    const between = (more: { at: number; every: number; much: number }) => {
      const growth = beats(15, 100, more);
      const starts = growth.flatMap((x, i) => (x > 0.02 ? [i] : []));
      return betweenBeats(growth, starts, 100);
    };
    expect(between({ at: 0.5, every: 1, much: 0.3 })).toBeCloseTo(0.5, 1);
    expect(between({ at: 0.667, every: 1, much: 0.3 })).toBeCloseTo(0.667, 1);
    // Twenty-five beats: strong notes after five of them only, or a whisper after each.
    expect(between({ at: 0.667, every: 5, much: 0.5 })).toBeNull();
    expect(between({ at: 0.667, every: 1, much: 0.05 })).toBeNull();
    // Half of them straight and half swung is neither.
    const [straight, swung] = [0.45, 0.7].map((at) => beats(15, 100, { at, every: 2, much: 0.4 }));
    const mixed = straight!.map((x, i) => Math.max(x, i >= 60 ? swung![i - 60]! : 0));
    const starts = mixed.flatMap((x, i) => (x > 0.02 ? [i] : []));
    expect(betweenBeats(mixed, starts, 100)).toBeNull();
  });
});

describe('the other numbers', () => {
  it('two tones, equally strong, balance halfway between them, and a steady sound is steady all the way', () => {
    const tones = Float32Array.from(
      { length: 12 * RATE },
      (_, i) =>
        0.2 * Math.sin((2 * Math.PI * 500 * i) / RATE) +
        0.2 * Math.sin((2 * Math.PI * 1500 * i) / RATE),
    );
    const meter = meterOf(tones);
    expect(Math.abs(meter.read()!.brightness - 1000)).toBeLessThan(10);
    // Each tone alone has a loudness of 0.2 / √2, and two of them together one of 0.2.
    for (const level of meter.loud) expect(Math.abs(level - 0.2)).toBeLessThan(0.004);
  });

  it('of two keys with the same notes, the bass says which one it is', () => {
    const tones = [60, 62, 64, 65, 67, 69, 71];
    const wave = (midi: number, i: number) =>
      Math.sin((2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) * i) / RATE + midi);
    const over = (bass: number) =>
      meterOf(
        Float32Array.from({ length: 6 * RATE }, (_, i) => {
          const all = tones.reduce((sum, midi) => sum + wave(midi, i), 0);
          return 0.05 * all + 0.12 * wave(bass, i);
        }),
      ).read()!.key!;
    expect(over(45)).toMatchObject({ pc: 9, mode: 'minor' });
    expect(over(48)).toMatchObject({ pc: 0, mode: 'major' });
    expect(over(50)).toMatchObject({ pc: 2, mode: 'minor' });
  });

  it('a sound with more in its heights is brighter', () => {
    const base = { drums: 'none', chords: 'pad', voice: false, through: 'file' } as const;
    const dull = record(madeUp(3, base), 8, RATE, 3);
    let low = 0;
    const duller = dull.map((x) => (low = 0.8 * low + 0.2 * x));
    expect(meterOf(dull).read()!.brightness).toBeGreaterThan(
      1.3 * meterOf(duller).read()!.brightness,
    );
  });

  it('the swing of the loudness is counted in decibels, and silence around the music is not part of it', () => {
    const roll = dice(2);
    const noise = (seconds: number, level: (t: number) => number) =>
      Float32Array.from(
        { length: seconds * RATE },
        (_, i) => level(i / RATE) * (roll() * 2 - 1) * 0.3,
      );
    expect(meterOf(noise(10, () => 1)).read()!.range).toBeLessThan(1);
    // Five seconds soft and five loud, ten times apart: twenty decibels.
    expect(meterOf(noise(10, (t) => (t < 5 ? 0.1 : 1))).read()!.range).toBeCloseTo(20, 0);
    expect(meterOf(noise(12, (t) => (t < 4 ? 0 : 1))).read()!.range).toBeLessThan(1);
  });

  it('any stretch of what was heard can be asked for by itself', () => {
    const [first, second] = [
      madeUp(11, {
        pc: 0,
        mode: 'major',
        bpm: 100,
        drums: 'beat',
        meter: 4,
        through: 'file',
        sharp: 0,
      }),
      madeUp(12, {
        pc: 6,
        mode: 'minor',
        bpm: 140,
        drums: 'beat',
        meter: 4,
        through: 'file',
        sharp: 0,
      }),
    ];
    const both = new Float32Array(30 * RATE);
    both.set(record(first, 15, RATE, 11));
    both.set(record(second, 15, RATE, 12), 15 * RATE);
    const meter = meterOf(both);
    const [opening, rest] = [meter.read(0, 15)!, meter.read(15)!];
    expect(opening.seconds).toBeCloseTo(15, 1);
    expect(Math.abs(opening.tempo!.bpm - 100)).toBeLessThan(1.5);
    // What came later has no part in it.
    const alone = meterOf(both.slice(0, 16 * RATE));
    expect(opening).toEqual(alone.read(0, 15));
    expect([140, 70].some((bpm) => Math.abs(rest.tempo!.bpm - bpm) < 2)).toBe(true);
    // And what came before has no part in the rest.
    const second15 = meterOf(both.slice(15 * RATE)).read()!;
    expect([rest.key!.pc, rest.key!.mode]).toEqual([second15.key!.pc, second15.key!.mode]);
    expect(rest.key!.pc).not.toBe(opening.key!.pc);
    expect(rest.seconds).toBeCloseTo(second15.seconds, 0);
    expect(rest.range).toBeCloseTo(second15.range, 0);
    expect(rest.brightness / second15.brightness).toBeCloseTo(1, 1);
    expect(Math.abs(rest.starts - second15.starts)).toBeLessThan(0.3);
  });

  it('says nothing about silence, and nothing about less than three seconds', () => {
    expect(meterOf(new Float32Array(10 * RATE)).read()).toBeNull();
    const roll = dice(1);
    expect(
      meterOf(Float32Array.from({ length: 10 * RATE }, () => (roll() - 0.5) * 0.0005)).read(),
    ).toBeNull();
    const meter = meterOf(record(madeUp(1), 6, RATE, 1));
    expect(meter.read(0, 2)).toBeNull();
    expect(meter.read(0, 4)).not.toBeNull();
  });

  it('claims no beat and no key for noise', () => {
    const roll = dice(4);
    const noise = meterOf(
      Float32Array.from({ length: 15 * RATE }, () => (roll() - 0.5) * 0.3),
    ).read()!;
    expect(noise.tempo?.plain ?? 0).toBeLessThan(0.2);
    expect(noise.between).toBeNull();
    expect(noise.key?.ahead ?? 0).toBeLessThan(0.1);
  });
});

describe('taking the crackle out', () => {
  const clean = (sound: Float32Array, block = 700) => {
    const declicker = new Declicker(RATE);
    const parts: number[] = [];
    for (let i = 0; i < sound.length; i += block)
      parts.push(...declicker.push(sound.subarray(i, i + block)));
    return Float32Array.from(parts);
  };
  const tune = (seconds: number) =>
    Float32Array.from(
      { length: seconds * RATE },
      (_, i) =>
        0.3 * Math.sin((2 * Math.PI * 440 * i) / RATE) +
        0.1 * Math.sin((2 * Math.PI * 1320 * i) / RATE),
    );
  const off = (a: Float32Array, b: Float32Array) =>
    Math.sqrt(a.reduce((sum, x, i) => sum + (x - b[i]!) ** 2, 0) / a.length);

  it('bridges a speck of dust and leaves everything else as it is', () => {
    const sound = tune(2);
    const dusty = Float32Array.from(sound);
    const roll = dice(3);
    for (let n = 0; n < 20; n += 1)
      for (let k = 0; k < 10; k += 1) dusty[1000 + n * 2000 + k]! += 0.4 * (roll() * 2 - 1);
    const cleaned = clean(dusty);
    expect(cleaned.length).toBeGreaterThan(dusty.length - 2200);
    // What was under the dust comes back almost exactly, since tones like these follow a habit.
    expect(off(cleaned, sound)).toBeLessThan(0.01 * off(dusty.slice(0, cleaned.length), sound));
    expect(off(clean(sound), sound)).toBe(0);
  });

  it('leaves drums alone, and noise', () => {
    const roll = dice(6);
    const drum = tune(2);
    for (let i = 0; i < RATE * 0.05; i += 1)
      drum[RATE + i]! += 0.5 * Math.exp(-i / (RATE * 0.02)) * (roll() * 2 - 1);
    const hiss = Float32Array.from({ length: 2 * RATE }, () => (roll() - 0.5) * 0.2);
    for (const sound of [drum, hiss]) expect(off(clean(sound), sound)).toBeLessThan(0.004);
  });

  it('cleans a record that is heard through a room', () => {
    const music = tune(3);
    const dusty = Float32Array.from(music);
    for (let n = 0; n < 12; n += 1) dusty[3000 + n * 5000]! += 0.8;
    const [quiet, room] = [
      through('room', music, RATE, dice(1)),
      through('room', dusty, RATE, dice(1)),
    ];
    expect(off(clean(room), quiet)).toBeLessThan(
      0.8 * off(room.slice(0, clean(room).length), quiet),
    );
  });
});
