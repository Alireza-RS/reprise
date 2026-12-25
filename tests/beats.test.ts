// The beats of the rap flow lab: what is written down about them, what comes
// out as sound, and what they look like.

import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  changed,
  countedAt,
  feelOf,
  fitting,
  grooveOf,
  GROOVES,
  isGroove,
  lanesOf,
  ROUND,
  STEPS,
  strokesOf,
  swung,
  type Changes,
  type GrooveId,
  type Lane,
} from '../src/engine/flow/grooves';
import { played, readKit, SOUNDS, speedFor, type SoundName } from '../src/engine/flow/kit';
import { roundOf } from '../src/engine/flow/round';
import { SoundMeter } from '../src/engine/listen/sound';
import { isLit, pictureOf } from '../src/features/flow/picture';

const FILE = 'borrowed/drums/sounds.bin';
const kit = readKit(new Uint8Array(readFileSync(FILE)));
const RATE = 24_000;
const all = GROOVES.map(grooveOf);
const row = (id: GrooveId, called: Lane) => grooveOf(id).rows.find((one) => one.called === called)!;
const LANES = [...new Set(all.flatMap(lanesOf))];
/** One round with only some of its lines. */
const only = (id: GrooveId, lanes: readonly Lane[], more: Partial<Changes> = {}, rate = RATE) => {
  const groove = grooveOf(id);
  const without = LANES.filter((lane) => !lanes.includes(lane));
  const feel = feelOf(more.straight ? { ...groove, swing: 0.5 } : groove);
  return roundOf(kit, changed(groove, { without, ...more }), { bpm: groove.bpm, feel, rate });
};
const middle = ({ left, right }: { left: Float32Array; right: Float32Array }) =>
  left.map((x, i) => (x + right[i]!) / 2);
const power = (x: Float32Array, from = 0, to = x.length) => {
  let sum = 0;
  for (let i = Math.max(0, from); i < Math.min(x.length, to); i += 1) sum += x[i]! ** 2;
  return sum / (to - from);
};
const peak = (x: Float32Array) => x.reduce((most, v) => Math.max(most, Math.abs(v)), 0);

describe('the recordings the beats are played with', () => {
  it('are all there, as loud as they can be, begin at once and end in nothing', () => {
    expect(Object.keys(kit).sort()).toEqual([...SOUNDS].sort());
    for (const [name, { rate, samples }] of Object.entries(kit)) {
      const top = peak(samples);
      expect(top, name).toBeGreaterThan(0.9);
      expect(top, name).toBeLessThanOrEqual(1);
      const begins = samples.findIndex((v) => Math.abs(v) > 0.02) / rate;
      expect(begins, name).toBeLessThan(name === 'tambourine' ? 0.03 : 0.012);
      expect(Math.abs(samples.at(-1)!), name).toBeLessThan(0.02);
    }
  });

  it('are small enough to travel with the app, and it is said where they come from', () => {
    expect(statSync(FILE).size).toBeLessThan(220_000);
    const about = readFileSync('borrowed/drums/README.md', 'utf8');
    for (const from of ['sounds-tr808-fischer', 'virtuosity_drums', 'double-bass', 'jRhodes3d'])
      expect(about, from).toContain(from);
    // The one that asks to be named is named in the words it asks for.
    expect(readFileSync('borrowed/drums/LICENSE', 'utf8')).toContain(
      'jRhodes3d - https://github.com/sfzinstruments/jlearman.jRhodes3d',
    );
  });

  /** A tone of so many hertz, stored at 8,000 values a second. */
  const tone = (hz: number, seconds = 1) => ({
    rate: 8000,
    samples: Float32Array.from({ length: 8000 * seconds }, (_, i) =>
      Math.sin((2 * Math.PI * hz * i) / 8000),
    ),
  });
  const hzOf = (x: Float32Array, rate: number) => {
    let [n, first, last] = [0, 0, 0];
    for (let i = 1; i < x.length; i += 1)
      if (x[i - 1]! < 0 && x[i]! >= 0) {
        const at = i - x[i]! / (x[i]! - x[i - 1]!);
        if (n === 0) first = at;
        [n, last] = [n + 1, at];
      }
    return ((n - 1) * rate) / (last - first);
  };

  it('sound the same at another number of samples a second, and a run faster is higher', () => {
    for (const hz of [60, 700, 2500]) {
      const same = played(tone(hz), 48_000);
      expect(same.length / 48_000).toBeCloseTo(1, 3);
      // The curve between the values that were stored is the one that was there.
      let off = 0;
      for (let i = 2400; i < 45_600; i += 1)
        off = Math.max(off, Math.abs(same[i]! - Math.sin((2 * Math.PI * hz * i) / 48_000)));
      expect(off, `${hz} Hz`).toBeLessThan(0.02);
    }
    const fifth = played(tone(200), 48_000, speedFor(7));
    expect(hzOf(fifth, 48_000)).toBeCloseTo(200 * 2 ** (7 / 12), 1);
    expect(fifth.length / 48_000).toBeCloseTo(2 ** (-7 / 12), 3);
    expect(played(tone(200), 48_000, 1, 0.25)).toHaveLength(12_000);
  });

  it('can slide from one note to the next', () => {
    const slide = played(tone(200, 2), 48_000, (t) =>
      t < 0.5 ? 1 : t > 0.7 ? 1.5 : 1 + 2.5 * (t - 0.5),
    );
    expect(hzOf(slide.subarray(0, 22_000), 48_000)).toBeCloseTo(200, 0);
    expect(hzOf(slide.subarray(36_000, 50_000), 48_000)).toBeCloseTo(300, 0);
    // Two seconds of sound: half a second of it as it is, the rest at half the speed.
    const down = played(tone(200, 2), 48_000, (t) => (t < 0.5 ? 1 : 0.5));
    expect(down.length / 48_000).toBeCloseTo(3.5, 2);
  });
});

describe('what is written down about each beat', () => {
  it('is sixteen steps a bar, in letters that mean something, and says where it comes from', () => {
    expect(new Set(all.map(({ called }) => called)).size).toBe(GROOVES.length);
    for (const { id, rows, from, told, bpm, fastest, swing } of all) {
      for (const { bars, called, sounds } of rows) {
        expect(ROUND % bars.length, `${id} ${called}`).toBe(0);
        for (const bar of bars) expect(bar, `${id} ${called}`).toMatch(/^[Xxo.,;234]{16}$/);
        for (const [name, loud] of sounds) {
          expect(SOUNDS).toContain(name satisfies SoundName);
          expect(loud).toBeGreaterThan(0);
        }
      }
      expect(new Set(rows.map((one) => one.called)).size).toBe(rows.length);
      expect(from.length, id).toBeGreaterThan(0);
      for (const { url } of from) expect(url).toMatch(/^https:\/\//);
      expect(told.length).toBeGreaterThan(120);
      expect(bpm).toBeLessThan(fastest);
      expect(bpm).toBeGreaterThan(fastest / 2);
      expect(swing).toBeGreaterThanOrEqual(0.5);
      expect(swing).toBeLessThan(0.67);
    }
  });

  it('has a bass that plays one note at a time, and keys that stay inside the round', () => {
    for (const { id, bass, keys } of all) {
      const end = ROUND * STEPS;
      bass.tones.forEach(({ at, long, midi }, i) => {
        expect(at + long, id).toBeLessThanOrEqual(bass.tones[i + 1]?.at ?? end);
        expect(midi).toBeGreaterThanOrEqual(24);
        expect(midi).toBeLessThanOrEqual(45);
      });
      for (const { tones } of keys)
        for (const { at, long } of tones) expect(at + long, id).toBeLessThanOrEqual(end);
    }
  });

  it('has only notes of one key: D minor, with its seventh raised where a chord leads home', () => {
    const scale = [2, 4, 5, 7, 9, 10, 0, 1];
    for (const { id, bass, keys } of all)
      for (const { at, midi, to = midi } of [...bass.tones, ...keys.flatMap(({ tones }) => tones)])
        for (const note of [midi, to]) expect(scale, `${id}, step ${at}`).toContain(note % 12);
  });

  /** The steps of a bar on which a line is struck loud. */
  const loud = (id: GrooveId, called: Lane, bar = 0) => {
    const { bars } = row(id, called);
    return [...bars[bar % bars.length]!].flatMap((letter, i) => (letter === 'X' ? [i] : []));
  };

  it('puts the snare or the clap on two and four, but in drill the second one comes later', () => {
    for (const bar of [0, 1, 2, 3]) {
      expect(loud('boombap', 'Snare', bar)).toEqual([4, 12]);
      for (const id of ['west', 'trap', 'old'] as const)
        expect(loud(id, 'Clap', bar)).toEqual([4, 12]);
      expect(loud('drill', 'Snare', bar)).toEqual([4, 14]);
    }
    for (const id of GROOVES)
      for (const bar of row(id, 'Kick').bars) expect(bar[0], `${id}: on the one`).toBe('X');
  });

  it('has what the sources name: swing in boom bap, rolls in trap, threes in drill', () => {
    expect(grooveOf('boombap').swing).toBeGreaterThanOrEqual(0.54);
    expect(grooveOf('boombap').swing).toBeLessThanOrEqual(0.62);
    expect(row('boombap', 'Snare').late).toBeGreaterThan(5);
    for (const id of ['west', 'trap', 'drill'] as const) expect(grooveOf(id).swing).toBe(0.5);
    expect(row('trap', 'Hi-hat').bars.join('')).toMatch(/3/);
    // Counted in half steps: three, three and two, twice over.
    const hats = strokesOf(row('drill', 'Hi-hat'), feelOf(grooveOf('drill')))
      .filter(({ step }) => step < 8 && step !== 7.5)
      .map(({ step }) => 2 * step);
    expect(hats).toEqual([0, 3, 6, 8, 11, 14]);
    // The 808 is the bass, and in drill it slides.
    expect([grooveOf('trap'), grooveOf('drill')].map(({ bass }) => bass.voice)).toEqual([
      '808',
      '808',
    ]);
    expect(grooveOf('drill').bass.tones.some(({ to }) => to !== undefined)).toBe(true);
  });
});

describe('when a stroke comes', () => {
  it('every second sixteenth is late by the swing, and straight ones are not', () => {
    const feel = { steps: 2, share: 0.6 } as const;
    expect([0, 1, 2, 3, 4, 17].map((step) => swung(step, feel))).toEqual([0, 1.2, 2, 3.2, 4, 17.2]);
    expect(swung(0.5, feel)).toBeCloseTo(0.6);
    expect(swung(1.5, feel)).toBeCloseTo(1.6);
    for (const step of [0, 0.5, 1, 3.75, 9])
      expect(swung(step, { steps: 2, share: 0.5 })).toBeCloseTo(step);
  });

  it('under a flow with three slots to a beat the beat falls on them', () => {
    const feel = feelOf(grooveOf('boombap'), 3);
    // The first, the second and the third slot of a beat, and the next beat.
    expect([0, 1, 2, 4].map((step) => (swung(step, feel) / 4) * 3)).toEqual([
      0,
      expect.closeTo(1),
      expect.closeTo(2),
      3,
    ]);
    const hats = strokesOf(row('old', 'Hi-hat'), feelOf(grooveOf('old'), 3)).filter(
      ({ step }) => step < 4,
    );
    expect(hats.map(({ at }) => (at / 4) * 3)).toEqual([0, expect.closeTo(1), expect.closeTo(2)]);
    // Counted twice as fast, one beat of the count is half of one of its own.
    const twice = feelOf(grooveOf('trap'), 3, 2);
    expect((swung(1, twice) / 2) * 3).toBeCloseTo(2);
    expect(swung(2, twice)).toBe(2);
  });

  it('a roll shares its step out, and swells', () => {
    const strokes = strokesOf(
      { called: 'Hi-hat', sounds: [], bars: ['3...............'] },
      { steps: 2, share: 0.5 },
    );
    expect(strokes.slice(0, 3).map(({ step }) => step)).toEqual([0, 1 / 3, 2 / 3]);
    expect(strokes[0]!.loud).toBeLessThan(strokes[1]!.loud);
    expect(strokes[1]!.loud).toBeLessThan(strokes[2]!.loud);
    // One bar that is written is played four times.
    expect(strokes).toHaveLength(12);
  });

  it('is counted so that it is never too fast and never too slow', () => {
    for (const groove of all)
      for (let bpm = 30; bpm <= 260; bpm += 1) {
        const { bpm: at, of, bars } = countedAt(groove, bpm);
        expect(at * of).toBeCloseTo(bpm);
        expect(bars).toBe(ROUND * of);
        expect(at).toBeLessThanOrEqual(groove.fastest);
        expect(at).toBeGreaterThanOrEqual(groove.fastest / 2.4);
      }
    expect(countedAt(grooveOf('trap'), 140)).toEqual({ bpm: 70, of: 2, bars: 8 });
    expect(countedAt(grooveOf('boombap'), 90)).toEqual({ bpm: 90, of: 1, bars: 4 });
  });

  it('the style that a tempo suits is offered where none was chosen', () => {
    expect(all.map(({ bpm }) => fitting(bpm))).toEqual([...GROOVES]);
    expect(fitting(140)).toBe('trap');
    expect(fitting(88)).toBe('boombap');
    expect(isGroove('trap')).toBe(true);
    for (const no of ['Trap', '', null, undefined, 3]) expect(isGroove(no)).toBe(false);
  });
});

describe('a round as sound', () => {
  it('is as long as four of its bars, and goes round without a crack', () => {
    for (const groove of all) {
      const { left, right, seconds } = only(groove.id, lanesOf(groove));
      expect(seconds).toBeCloseTo((4 * 240) / groove.bpm, 9);
      expect(left.length).toBe(Math.ceil(seconds * RATE));
      expect(right.length).toBe(left.length);
      // Just before the first stroke it is quiet enough that nothing jumps from the end to the beginning.
      for (const side of [left, right]) {
        const step = Math.abs(side[0]! - side.at(-1)!);
        expect(step, groove.id).toBeLessThan(0.08);
        expect(peak(side), groove.id).toBeLessThan(0.9);
      }
    }
  });

  it('strikes every line when it is written to, and at no other time', () => {
    for (const groove of all) {
      const step = 60 / groove.bpm / 4;
      const feel = feelOf(groove);
      for (const one of groove.rows) {
        const sound = middle(only(groove.id, [one.called]));
        const loudest = peak(sound);
        const strokes = strokesOf(one, feel).map(({ at }) => at * step + (one.late ?? 0) / 1000);
        for (const at of strokes) {
          const from = Math.round(at * RATE);
          const ms = RATE / 1000;
          // In the 25 thousandths after it there is a new burst, and right before it there was less.
          const after = power(sound, from, from + 25 * ms);
          expect(after, `${groove.id} ${one.called} at ${at}`).toBeGreaterThan(
            (0.012 * loudest) ** 2,
          );
          if (one.called !== 'Hi-hat' && from > 12 * ms)
            expect(after, `${groove.id} ${one.called} at ${at}`).toBeGreaterThan(
              1.2 * power(sound, from - 6 * ms, from - ms),
            );
        }
        // Long after a stroke, and before the next, there is hardly anything.
        const firsts = strokes.filter((at, i) => i === 0 || at - strokes[i - 1]! > 0.75);
        for (const at of firsts.filter((time) => time > 0.75))
          expect(
            power(sound, Math.round((at - 0.1) * RATE), Math.round((at - 0.01) * RATE)),
            `before ${groove.id} ${one.called} at ${at}`,
          ).toBeLessThan((0.03 * loudest) ** 2);
      }
    }
  });

  it('plays the bass on the notes that are written', () => {
    const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
    /** How strong one frequency is in a stretch of sound. */
    const strength = (x: Float32Array, from: number, to: number, at: number) => {
      let [re, im] = [0, 0];
      for (let i = from; i < to; i += 1) {
        const turn = (2 * Math.PI * at * i) / RATE;
        const bell = Math.sin((Math.PI * (i - from)) / (to - from)) ** 2;
        re += x[i]! * bell * Math.cos(turn);
        im += x[i]! * bell * Math.sin(turn);
      }
      return Math.hypot(re, im);
    };
    for (const groove of all) {
      // So slowly that every note lasts long enough to be told from its neighbours.
      const slow = 30;
      const feel = feelOf(groove);
      const alone = changed(groove, { without: LANES.filter((lane) => lane !== 'Bass') });
      const sound = middle(roundOf(kit, alone, { bpm: slow, feel, rate: RATE }));
      const step = 60 / slow / 4;
      const still = groove.bass.tones.filter(({ to }) => to === undefined);
      expect(still.length, groove.id).toBeGreaterThan(8);
      for (const tone of still) {
        // A kick that is tuned begins higher and falls onto its note: so not from its first moment on.
        const from = Math.round((swung(tone.at, feel) * step + 0.12) * RATE);
        const to = from + Math.round(0.3 * RATE);
        const at = (off: number) => strength(sound, from, to, hz(tone.midi + off));
        // The note itself, and not the key beside it, nor a quarter of a tone off.
        for (const off of [-1, -0.5, 0.5, 1])
          expect(at(0), `${groove.id} ${tone.midi} at ${tone.at}`).toBeGreaterThan(at(off));
      }
    }
  });

  it('is silent when everything is left out, and each line alone is heard', () => {
    for (const groove of all) {
      expect(peak(middle(only(groove.id, []))), groove.id).toBe(0);
      for (const lane of lanesOf(groove))
        expect(peak(middle(only(groove.id, [lane]))), `${groove.id} ${lane}`).toBeGreaterThan(0.02);
    }
  });

  it('no style is louder than another, as the ear hears it', () => {
    /** How loud something is to the ear, by the way broadcasters measure it (ITU-R BS.1770). */
    const loudness = (side: Float32Array, rate: number) => {
      const pass = (x: Float32Array, b: number[], a: number[]) => {
        const out = new Float32Array(x.length);
        let [x1, x2, y1, y2] = [0, 0, 0, 0];
        for (let i = 0; i < x.length; i += 1) {
          const y = b[0]! * x[i]! + b[1]! * x1 + b[2]! * x2 - a[0]! * y1 - a[1]! * y2;
          [x2, x1, y2, y1] = [x1, x[i]!, y1, y];
          out[i] = y;
        }
        return out;
      };
      const [k, q] = [Math.tan((Math.PI * 1681.974) / rate), 0.70718];
      const [vh, vb] = [10 ** (3.99984 / 20), 10 ** ((3.99984 / 20) * 0.49967)];
      const n = 1 + k / q + k * k;
      const bright = pass(
        side,
        [(vh + (vb * k) / q + k * k) / n, (2 * (k * k - vh)) / n, (vh - (vb * k) / q + k * k) / n],
        [(2 * (k * k - 1)) / n, (1 - k / q + k * k) / n],
      );
      const [l, p] = [Math.tan((Math.PI * 38.1355) / rate), 0.50033];
      const m = 1 + l / p + l * l;
      return power(pass(bright, [1, -2, 1], [(2 * (l * l - 1)) / m, (1 - l / p + l * l) / m]));
    };
    const rate = 44_100;
    const levels = all.map((groove) => {
      const { left, right } = only(groove.id, lanesOf(groove), {}, rate);
      return -0.691 + 10 * Math.log10(loudness(left, rate) + loudness(right, rate));
    });
    for (const level of levels) expect(Math.abs(level + 16)).toBeLessThan(0.5);
  });

  it('is played to the end of the bar as a drummer would hear it: the app’s own ear finds its tempo', () => {
    for (const groove of all) {
      const sound = middle(only(groove.id, lanesOf(groove), {}, 22_050));
      const meter = new SoundMeter(22_050);
      for (let i = 0; i < 20 * 22_050; i += 512)
        meter.push(Float32Array.from({ length: 512 }, (_, k) => sound[(i + k) % sound.length]!));
      const { bpm } = meter.read()!.tempo!;
      const times = bpm / groove.bpm;
      const near = [0.5, 1, 2].find((x) => Math.abs(times / x - 1) < 0.01);
      expect(near, `${groove.id}: ${groove.bpm} was heard as ${bpm.toFixed(1)}`).toBeDefined();
    }
  });
});

describe('a beat taken apart', () => {
  it('leaves out what it is told to, and nothing else', () => {
    const groove = grooveOf('west');
    const bare = changed(groove, { without: ['Bass', 'Clap', 'Keys'] });
    expect(bare.rows.map(({ called }) => called)).toEqual([
      'Hi-hat',
      'Open hat',
      'Tambourine',
      'Kick',
    ]);
    expect(bare.bass.tones).toEqual([]);
    expect(bare.keys).toEqual([]);
    expect(changed(groove, {})).toEqual(groove);
    // What stays sounds as it did.
    const kicks = middle(only('west', ['Kick']));
    const both = middle(only('west', ['Kick', 'Hi-hat']));
    expect(peak(both.map((x, i) => x - kicks[i]!))).toBeGreaterThan(0.05);
  });

  it('ironed flat, nothing is late, or every stroke is as loud as the next', () => {
    const groove = grooveOf('boombap');
    const straight = changed(groove, { straight: true });
    expect(straight.swing).toBe(0.5);
    expect(straight.rows.every(({ late }) => late === 0)).toBe(true);
    const even = changed(groove, { even: true });
    for (const one of even.rows) {
      const louds = new Set(strokesOf(one, feelOf(even)).map(({ loud }) => loud));
      expect([...louds], one.called).toEqual([0.8]);
      const steps = (which: typeof one) => strokesOf(which, feelOf(groove)).map(({ step }) => step);
      expect(steps(one)).toEqual(steps(row('boombap', one.called)));
    }
    // And as it is, they are not.
    const hats = strokesOf(row('boombap', 'Hi-hat'), feelOf(groove)).map(({ loud }) => loud);
    expect(Math.max(...hats)).toBeGreaterThan(1.5 * Math.min(...hats));
  });
});

describe('the picture of a beat', () => {
  const draw = (id: GrooveId, changes: Changes = {}) => {
    const groove = changed(grooveOf(id), changes);
    return pictureOf(groove, grooveOf(id), feelOf(groove));
  };

  it('has a line for everything that sounds, and a mark for every stroke and every note', () => {
    for (const groove of all) {
      const lines = draw(groove.id);
      expect(lines.map(({ lane }) => lane)).toEqual(lanesOf(groove));
      for (const { lane, bars } of lines) {
        const count = bars.flat().length;
        const written = groove.rows.find(({ called }) => called === lane);
        expect(count, `${groove.id} ${lane}`).toBe(
          written
            ? strokesOf(written, feelOf(groove)).length
            : lane === 'Bass'
              ? groove.bass.tones.length
              : groove.keys.flatMap(({ tones }) => tones).length,
        );
        for (const mark of bars.flat()) {
          expect(mark.x).toBeGreaterThan(-0.5);
          expect(mark.x).toBeLessThan(STEPS + 0.1);
          expect(mark.wide).toBeGreaterThan(0.1);
          for (const y of [mark.low, mark.high, mark.to ?? 0]) {
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it('shows what is loud as higher, what is late further right, and what is left out as empty', () => {
    const [hats] = draw('boombap');
    const [first, second] = hats!.bars[0]!;
    expect(first!.high).toBeGreaterThan(second!.high);
    // The swung stroke before the third beat stands to the right of its step.
    const late = hats!.bars[0]!.find(({ step }) => step === 7)!;
    expect(late.x).toBeGreaterThan(7.1);
    const flat = draw('boombap', { straight: true })[0]!.bars[0]!.find(({ step }) => step === 7)!;
    expect(flat.x).toBeCloseTo(7);
    const snare = draw('boombap').find(({ lane }) => lane === 'Snare')!;
    expect(snare.bars[0]![0]!.x).toBeGreaterThan(4.03);
    const out = draw('boombap', { without: ['Snare'] }).find(({ lane }) => lane === 'Snare')!;
    expect(out.bars.flat()).toEqual([]);
    expect(out.kind).toBe('strokes');
  });

  it('lights a stroke for its step, and a note for as long as it lasts', () => {
    const lines = draw('drill');
    const kick = lines.find(({ lane }) => lane === 'Kick')!.bars[0]![0]!;
    expect([null, 0, 1, 16].map((at) => isLit(kick, at))).toEqual([false, true, false, false]);
    const bass = lines.find(({ lane }) => lane === 'Bass')!.bars[0]![0]!;
    expect([0, 7, 8].map((at) => isLit(bass, at))).toEqual([true, true, false]);
    // The bass that slides ends higher than it began.
    const slide = lines.find(({ lane }) => lane === 'Bass')!.bars[0]!.at(-1)!;
    expect(slide.to).toBeGreaterThan(slide.low);
  });
});
