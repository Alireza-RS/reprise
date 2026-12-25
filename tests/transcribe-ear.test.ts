// The part that listens: from a sound to how sure each key is at each moment.

import { describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { Growing, Live } from '../src/engine/transcribe/live';
import {
  beginOf,
  columnAt,
  columnsOf,
  Gathered,
  KEPT,
  KEYS,
  LOWEST_KEY,
  Net,
  secondsAt,
  stretchAt,
  stretchesOf,
} from '../src/engine/transcribe/net';
import { THERE, type HeardNote } from '../src/engine/transcribe/notes';
import { PER_OCTAVE, PictureMaker, RATE, ROWS, SAMPLES } from '../src/engine/transcribe/picture';
import { Resampler } from '../src/engine/transcribe/rate';
import { AT_ONCE, fastSums, plainSums, type Sums } from '../src/engine/transcribe/sums';
import { looksAt, slowerBy, tuningOf } from '../src/engine/transcribe/tuning';
import { takeDown, type Helpers } from '../src/engine/transcribe/whole';
import { ears, listenTo, numbers, played, strings } from './helpers/recordings';
import { midiHz } from './helpers/synth';

const net = new Net(numbers);
const most = (values: Iterable<number>) => {
  let out = 0;
  for (const value of values) out = Math.max(out, Math.abs(value));
  return out;
};
/** How far two rows of numbers are apart at the most. */
const apart = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  expect(a.length).toBe(b.length);
  return most(Array.from(a, (value, i) => value - b[i]!));
};
const sine = (hz: number, seconds: number, rate = RATE, gain = 0.5) =>
  Float32Array.from(
    { length: Math.round(seconds * rate) },
    (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / rate),
  );
const noise = (seconds: number, gain: number, seed = 5) => {
  const roll = dice(seed);
  return Float32Array.from({ length: Math.round(seconds * RATE) }, () => gain * (2 * roll() - 1));
};

describe('the sums', () => {
  it('come out the same whether the processor does four at a time or one', () => {
    const roll = dice(3);
    const one = (sums: Sums, rows: number, count: number, start: number) => {
      const given = sums.room(600);
      const weights = sums.room(count);
      const places = sums.places(count);
      const out = sums.room(Math.ceil(rows / AT_ONCE) * AT_ONCE);
      const random = dice(rows + count);
      given.forEach((_, i) => (given[i] = random() - 0.5));
      weights.forEach((_, i) => (weights[i] = random() - 0.5));
      places.forEach((_, i) => (places[i] = 4 * Math.floor(random() * 150)));
      sums.add(out, rows, given, 20, places, weights, start);
      return out.slice(0, rows);
    };
    for (const [rows, count] of [
      [AT_ONCE, 1],
      [88, 5],
      [264, 73],
      [100, 200],
    ] as const) {
      const start = roll();
      const fast = fastSums(100_000)!;
      expect(fast).not.toBeNull();
      expect(
        apart(one(fast, rows, count, start), one(plainSums(), rows, count, start)),
      ).toBeLessThan(1e-5);
    }
  });

  it('say so when they have no room left', () => {
    const sums = fastSums(4_000)!;
    sums.room(900);
    expect(() => sums.room(900)).toThrow(RangeError);
  });
});

describe('the picture of a sound', () => {
  const maker = new PictureMaker();
  /** The row of the picture for a key. The lowest row is the lowest key of a piano. */
  const rowOf = (midi: number) => (midi - LOWEST_KEY) * (PER_OCTAVE / 12);

  it('has its brightest row where a pure tone lies, in every octave', () => {
    for (const midi of [33, 45, 57, 69, 81, 93]) {
      const picture = maker.make(sine(midiHz(midi), SAMPLES / RATE));
      const column = picture.slice(86 * ROWS, 87 * ROWS);
      expect(column.indexOf(Math.max(...column)), `${midi}`).toBe(rowOf(midi));
    }
  });

  it('goes from 0 for the faintest to 1 for the strongest, however loud the sound is', () => {
    const quiet = maker.make(sine(440, SAMPLES / RATE, RATE, 0.01));
    const loud = maker.make(sine(440, SAMPLES / RATE, RATE, 0.9));
    for (const picture of [quiet, loud]) {
      expect(Math.max(...picture.subarray(0, 40_000))).toBeLessThanOrEqual(1);
      expect(picture.reduce((a, b) => Math.max(a, b))).toBe(1);
      expect(picture.reduce((a, b) => Math.min(a, b))).toBe(0);
    }
    const nothing = maker.make(new Float32Array(SAMPLES));
    expect(most(nothing)).toBe(0);
  });
});

/** Three strings struck, by a formula that every program can follow. */
function formula(): Float32Array {
  const out = new Float64Array(SAMPLES);
  const strike = (midi: number, from: number, gain: number) => {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    for (let i = 0; i < SAMPLES; i += 1) {
      const t = i / RATE - from;
      if (t < 0) continue;
      for (let h = 1; h <= 6; h += 1)
        out[i]! += (gain / h) * Math.exp(-t * (1.5 + 0.5 * h)) * Math.sin(2 * Math.PI * hz * h * t);
    }
  };
  strike(69, 0.3, 0.3);
  strike(48, 0.62, 0.25);
  strike(76, 1, 0.2);
  strike(69, 1.35, 0.3);
  return Float32Array.from(out);
}

/**
 * What the original network answers for that sound: a column, a key and the number there. Asked with
 * Spotify's own file (basic-pitch 0.4.0, nmp.onnx) and Microsoft's program for such files (onnxruntime).
 */
// prettier-ignore
const ORIGINAL = {
  begins: [
    [116, 69, 0.9754], [117, 69, 0.9182], [55, 48, 0.7812], [54, 60, 0.6644], [85, 100, 0.6022],
    [87, 48, 0.5649], [116, 76, 0.4872], [115, 93, 0.4524], [53, 81, 0.4188], [116, 64, 0.4081],
    [115, 48, 0.3957], [52, 57, 0.3587], [118, 69, 0.3467], [50, 76, 0.3254], [53, 45, 0.3479],
    [47, 47, 0.3153], [87, 60, 0.3007], [48, 50, 0.2868], [49, 47, 0.2661], [84, 95, 0.2563],
    [116, 62, 0.2446], [50, 60, 0.235], [139, 71, 0.0961], [30, 97, 0.0962],
    [40, 85, 0.0918],
  ],
  sounds: [
    [64, 48, 0.877], [98, 48, 0.8739], [100, 48, 0.8714], [102, 48, 0.8684], [90, 48, 0.8608],
    [105, 48, 0.8496], [76, 48, 0.8421], [121, 69, 0.8352], [136, 48, 0.8309], [144, 48, 0.8282],
    [126, 48, 0.8249], [122, 69, 0.8192], [88, 48, 0.8146], [156, 48, 0.806], [68, 81, 0.3479],
    [76, 81, 0.3342], [43, 97, 0.3203], [76, 60, 0.3036], [123, 97, 0.2915], [74, 60, 0.2801],
    [73, 60, 0.2694], [165, 88, 0.2632], [31, 38, 0.1041], [137, 93, 0.1075], [149, 65, 0.093],
    [100, 32, 0.0965],
  ],
} as const;

describe('the network', () => {
  it('answers what the original answers', () => {
    const read = net.read(formula());
    for (const kind of ['begins', 'sounds'] as const)
      for (const [column, midi, value] of ORIGINAL[kind])
        expect(
          Math.abs(read[kind][column * KEYS + midi - LOWEST_KEY]! - value),
          `${kind} ${column} ${midi}`,
        ).toBeLessThan(0.0006);
    // (Where there is no sound yet the original has something to say as well. That is left out.)
    expect(most(read.begins.subarray(0, 14 * KEYS))).toBe(0);
  });

  it('answers the same without the help of the processor', () => {
    const [fast, plain] = [new Net(numbers), new Net(numbers, plainSums())].map((one) =>
      columnsOf(one.read(formula())),
    );
    expect(apart(fast!.sounds, plain!.sounds)).toBeLessThan(1e-5);
    expect(apart(fast!.begins, plain!.begins)).toBeLessThan(1e-5);
  });

  it('hears no notes in silence, in hiss, in a hum, and in crackle', async () => {
    const crackle = new Float32Array(4 * RATE);
    const roll = dice(8);
    for (let i = 0; i < 60; i += 1) crackle[Math.floor(roll() * crackle.length)] = roll() - 0.5;
    for (const [name, sound, allowed] of [
      ['silence', new Float32Array(4 * RATE), 0],
      ['faint hiss', noise(4, 0.002), 0],
      ['loud hiss', noise(4, 0.4), 0],
      ['crackle', crackle, 0],
      // (A hum has a pitch like any other note, and is one.)
      ['hum', sine(50, 4, RATE, 0.02), 1],
    ] as const) {
      const { heard } = await listenTo(sound);
      const there = heard.notes.filter((n) => n.sure > THERE).length;
      expect(there, name).toBeLessThanOrEqual(allowed);
    }
  });

  it('hears nothing in the hiss after the last note', async () => {
    const quiet = strings([{ midi: 55, from: 0.4, to: 3.4 }], 9, { hiss: 0.0003 });
    const { heard } = await listenTo(quiet);
    expect(heard.notes.map((n) => n.midi)).toEqual([55]);
    // A soft note after loud ones is still a note: 34 decibels less.
    const soft = strings(
      [
        { midi: 55, from: 0.4, to: 1.4 },
        { midi: 62, from: 3, to: 4, force: 0.02 },
      ],
      5,
      { hiss: 0.00001 },
    );
    expect((await listenTo(soft)).heard.tune.map((n) => n.midi)).toEqual([55, 62]);
  });

  it('hears a quiet string through hiss', () => {
    const sound = strings([{ midi: 64, from: 0.5, to: 1.6, force: 0.4 }], 2, { hiss: 0.004 });
    const { begins } = net.read(sound);
    const at = begins.indexOf(begins.reduce((a, b) => Math.max(a, b)));
    expect((at % KEYS) + LOWEST_KEY).toBe(64);
    expect(secondsAt(Math.floor(at / KEYS))).toBeCloseTo(0.5, 1);
  });
});

describe('stretches of a long sound', () => {
  it('begin a little before the sound, overlap, and reach its end', () => {
    expect(beginOf(0)).toBeLessThan(0);
    for (const samples of [1, 5_000, SAMPLES, 200_000, 22_050 * 360]) {
      const count = stretchesOf(samples);
      expect(beginOf(count - 1) + SAMPLES, `${samples}`).toBeGreaterThanOrEqual(samples);
      expect(count * KEPT, `${samples}`).toBeGreaterThanOrEqual(new Gathered(samples).columns);
      if (count > 1) expect((count - 1) * KEPT * 256).toBeLessThan(samples);
    }
    expect(beginOf(1) - beginOf(0)).toBe(KEPT * 256);
  });

  it('are cut out of the sound as it is, with silence around it', () => {
    const sound = Float32Array.from({ length: 60_000 }, (_, i) => i + 1);
    const first = stretchAt(sound, 0);
    expect(first[-beginOf(0) - 1]).toBe(0);
    expect(first[-beginOf(0)]).toBe(1);
    const second = stretchAt(sound, 1);
    expect(second[0]).toBe(beginOf(1) + 1);
    expect(second[60_000 - beginOf(1) - 1]).toBe(60_000);
    expect(second[60_000 - beginOf(1)]).toBe(0);
  });

  it('fit together without a seam', () => {
    // A note that begins just where one stretch ends and the next one takes over.
    const seam = secondsAt(KEPT);
    for (const from of [seam - 0.02, seam, seam + 0.02]) {
      const sound = strings([{ midi: 60, from, to: from + 1.2 }], 3.5);
      const activity = new Gathered(sound.length);
      for (let i = 0; i < stretchesOf(sound.length); i += 1)
        activity.put(i, columnsOf(net.read(stretchAt(sound, i))));
      const key = 60 - LOWEST_KEY;
      const strikes: number[] = [];
      for (let column = 1; column < activity.columns - 1; column += 1) {
        const at = (c: number) => activity.begins[c * KEYS + key]!;
        if (at(column) > 0.5 && at(column) >= at(column - 1) && at(column) > at(column + 1))
          strikes.push(secondsAt(column));
      }
      expect(strikes, `${from}`).toHaveLength(1);
      expect(Math.abs(strikes[0]! - from), `${from}`).toBeLessThan(0.04);
      const held = Array.from({ length: 80 }, (_, i) => i / 100 + 0.1);
      expect(
        Math.min(...held.map((t) => activity.sounds[columnAt(from + t) * KEYS + key]!)),
      ).toBeGreaterThan(0.3);
    }
  });
});

describe('the tuning', () => {
  const tune = [60, 64, 67, 72, 65, 69, 62, 67].map((midi, i) => ({
    midi,
    from: 0.4 + 0.5 * i,
    to: 0.85 + 0.5 * i,
  }));

  it('is found, whether everything is too high or too low', () => {
    for (const cents of [-42, -20, 0, 13, 31, 45]) {
      const found = tuningOf(looksAt(strings(tune, 5, { cents })));
      expect(Math.abs(found - cents), `${cents}, found ${found}`).toBeLessThan(4);
    }
  });

  it('is put right before the notes are read', async () => {
    for (const cents of [-42, 45]) {
      const { cents: found, heard } = await listenTo(strings(tune, 5, { cents }));
      expect(Math.abs(found - cents)).toBeLessThan(4);
      expect(heard.tune.map((n) => n.midi)).toEqual(tune.map((n) => n.midi));
      // The times are those of the recording, not of the slower sound that was read.
      heard.tune.forEach((note, i) =>
        expect(Math.abs(note.from - tune[i]!.from)).toBeLessThan(0.04),
      );
    }
  });

  it('is left alone where nobody hears that it is out', () => {
    expect(slowerBy(4)).toBe(1);
    expect(slowerBy(-5)).toBe(1);
    expect(slowerBy(12)).toBeCloseTo(1.00696, 4);
    expect(slowerBy(-12)).toBeLessThan(1);
  });

  it('is not told by hiss or hum before the music begins', () => {
    const music = strings(tune, 5, { cents: 25 });
    const hum = Float32Array.from(
      { length: 8 * RATE },
      (_, i) => 0.012 * Math.sin((2 * Math.PI * 50 * i) / RATE),
    );
    const sound = new Float32Array(hum.length + music.length);
    sound.set(hum);
    sound.set(music, hum.length);
    expect(Math.abs(tuningOf(looksAt(sound)) - 25)).toBeLessThan(4);
  });

  it('has nothing to say about silence', () => {
    expect(tuningOf(looksAt(new Float32Array(3 * RATE)))).toBe(0);
    expect(tuningOf(looksAt(new Float32Array(0)))).toBe(0);
  });
});

describe('the rate of a microphone', () => {
  const steady = (samples: Float32Array) => samples.subarray(400, samples.length - 400);
  const power = (samples: Float32Array) =>
    Math.sqrt(steady(samples).reduce((sum, v) => sum + v * v, 0) / steady(samples).length);

  it('is changed without changing what is heard', () => {
    for (const rate of [44_100, 48_000, 96_000, 16_000]) {
      const out = new Resampler(rate).push(sine(440, 1, rate));
      expect(Math.abs(out.length - RATE)).toBeLessThan(60);
      // The same tone at the new rate, wherever its first wave begins.
      const turns = (part: (angle: number) => number) =>
        steady(out).reduce((sum, v, i) => sum + v * part((2 * Math.PI * 440 * i) / RATE), 0);
      const strength = (2 * Math.hypot(turns(Math.sin), turns(Math.cos))) / steady(out).length;
      expect(strength, `${rate}`).toBeCloseTo(0.5, 2);
      expect(power(out), `${rate}`).toBeCloseTo(0.5 / Math.SQRT2, 2);
    }
  });

  it('leaves no tones behind that were never there', () => {
    // 15,000 vibrations are too many for 22,050 samples a second: they would turn up as 7,050.
    for (const [rate, hz] of [
      [44_100, 15_000],
      [48_000, 13_000],
      [48_000, 20_000],
    ] as const)
      expect(power(new Resampler(rate).push(sine(hz, 1, rate))), `${hz}`).toBeLessThan(0.002);
  });

  it('does not depend on the size of the pieces', () => {
    const sound = noise(1, 0.5).slice(0, 20_000);
    const whole = new Resampler(48_000).push(sound);
    const bits = new Resampler(48_000);
    const out: number[] = [];
    for (let at = 0, size = 1; at < sound.length; at += size, size = ((size * 7) % 900) + 1)
      out.push(...bits.push(sound.slice(at, at + size)));
    expect(apart(out, whole)).toBeLessThan(1e-6);
  });
});

describe('a sound that is still going on', () => {
  const all = played('five-finger-walk', { bpm: 140 });
  const seconds = 6;
  const sound = all.sound.slice(0, seconds * RATE);
  /** (Of the last notes too little is there to be sure of them.) */
  const tune = all.tune.filter((note) => note.from < seconds - 0.7);
  /** Everything that is told on the way, in pieces of so many samples. */
  const follow = (size: number) => {
    const live = new Live(net);
    const activity = new Growing();
    let notes: HeardNote[] = [];
    const told: { now: number; notes: HeardNote[] }[] = [];
    for (let at = 0; at < sound.length; at += size) {
      const news = live.push(sound.slice(at, at + size));
      activity.take(news);
      notes = [...notes.filter((n) => n.from < news.since), ...news.notes];
      told.push({ now: Math.min(sound.length, at + size) / RATE, notes });
    }
    return { activity, notes, told };
  };
  const small = follow(RATE / 7);

  it('ends with the same picture as when it is read as a whole', () => {
    const whole = new Gathered(sound.length);
    for (let i = 0; i < stretchesOf(sound.length); i += 1)
      whole.put(i, columnsOf(net.read(stretchAt(sound, i))));
    // Up to the last stretch that was full of sound.
    const sure = (Math.floor((sound.length - SAMPLES - beginOf(0)) / (KEPT * 256)) + 1) * KEPT;
    expect(sure).toBe(3 * KEPT);
    for (const kind of ['sounds', 'begins'] as const) {
      const [a, b] = [small.activity, whole].map((one) => one[kind].subarray(0, sure * KEYS));
      expect(apart(a!, b!)).toBeLessThan(1e-6);
    }
  });

  it('tells each note about a third of a second after it began', () => {
    const waits = tune.map(({ midi, from }) => {
      const first = small.told.find(({ notes }) =>
        notes.some((n) => n.midi === midi && Math.abs(n.from - from) < 0.08 && n.sure > THERE),
      );
      return first ? first.now - from : Infinity;
    });
    expect(tune.length).toBeGreaterThan(7);
    expect(waits.filter((wait) => wait > 0.6)).toEqual([]);
    expect(waits.sort((a, b) => a - b)[waits.length >> 1]).toBeLessThan(0.42);
  });

  it('ends with the notes that were played, whatever the size of the pieces', () => {
    for (const { notes } of [small, follow(9_999), follow(50_000)]) {
      const there = notes.filter((n) => n.sure > THERE && n.midi >= 60);
      for (const { midi, from } of tune)
        expect(
          there.filter((n) => n.midi === midi && Math.abs(n.from - from) < 0.08),
          `${midi} at ${from}`,
        ).toHaveLength(1);
    }
  });
});

describe('several helpers', () => {
  const { sound } = played('small-waltz', { bpm: 130 });
  /** Helpers that are quick one time and slow another, and write down what they did. */
  const uneven = (count: number, does: string[] = []): Helpers => {
    const inner = ears(count);
    const roll = dice(count);
    return {
      count,
      async do(work, given) {
        does.push(work);
        const made = await inner.do(work, given);
        await new Promise((done) => setTimeout(done, 12 * roll()));
        return made;
      },
    };
  };

  it('hear the same as one', async () => {
    const one = await listenTo(sound);
    for (const count of [2, 5]) {
      const several = await takeDown(sound, uneven(count));
      expect(several.heard).toEqual(one.heard);
      expect(apart(several.activity.sounds, one.activity.sounds)).toBe(0);
    }
  });

  it('do every stretch once, and say how far they are', async () => {
    const does: string[] = [];
    const steps: number[] = [];
    let begun = 0;
    const all = stretchesOf(sound.length);
    await takeDown(sound, uneven(3, does), {
      onBegin: (activity) => (begun = activity.columns),
      onStretch: (done, of) => {
        expect(of).toBe(all);
        steps.push(done);
      },
    });
    expect(begun).toBe(Math.ceil(sound.length / 256));
    expect(does.filter((work) => work === 'stretch')).toHaveLength(all);
    expect(steps).toEqual(Array.from({ length: all }, (_, i) => i + 1));
    expect(does[0]).toBe('tuning');
    expect(does.at(-1)).toBe('notes');
  });

  it('do not read again what was read while the sound was made', async () => {
    const live = new Live(net);
    const known = new Map(live.push(sound).certain.map((one) => [one.index, one]));
    expect(known.size).toBeGreaterThan(5);
    const does: string[] = [];
    const { heard } = await takeDown(sound, uneven(2, does), {}, known);
    expect(does.filter((work) => work === 'stretch')).toHaveLength(
      stretchesOf(sound.length) - known.size,
    );
    expect(heard).toEqual((await listenTo(sound)).heard);
  });

  it('cope with a sound of nothing and of next to nothing', async () => {
    for (const samples of [0, 10, 5_000]) {
      const { heard } = await listenTo(new Float32Array(samples));
      expect(heard).toEqual({ notes: [], tune: [] });
    }
  });
});
