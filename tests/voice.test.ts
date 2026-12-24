// The ear for voices, and what is read from the line of a voice. The singer is
// made up (helpers/voice.ts), so that every answer is known beforehand.

import { describe, expect, it } from 'vitest';
import { LowPass } from '../src/engine/dsp/biquad';
import { dice } from '../src/engine/random';
import { heldNote, longestBreath, missBy, soundingFor, timeOn } from '../src/engine/voice/held';
import { lengthOf, LiveLine, smoothed, stretches, type VoicePoint } from '../src/engine/voice/line';
import { furthestHeld, heldPitches, widthWords } from '../src/engine/voice/range';
import { lineOf, listenTo, RATE, sing, type Singer } from './helpers/voice';

const power = (x: Float32Array) => Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length);

/** A steady line, without going through any sound. */
const flat = (from: number, to: number, midi: number, level = 0.1): VoicePoint[] =>
  Array.from({ length: Math.round((to - from) / 10) }, (_, i) => ({
    ms: from + i * 10,
    midi,
    level,
  }));

describe('the ear for voices', () => {
  // A second and a half of one note, from the F of a deep bass to the B of a high soprano.
  const wrongAt = (midi: number, singer: Singer) => {
    const { live, points, moments } = listenTo(sing([{ at: 0, dur: 1.5, midi }], 1.5, singer));
    const share = (line: readonly VoicePoint[]) => ({
      heard: line.length / moments.length,
      wrong: line.filter((p) => Math.abs(p.midi - midi) > 0.3).length,
    });
    return { live: share(live), whole: share(points) };
  };

  it.each(['ah', 'ee', 'oo'] as const)('reads every height of a clear "%s"', (vowel) => {
    for (const midi of [41, 45, 48, 52, 55, 59, 62, 66, 69, 73, 76, 80, 83]) {
      const { live, whole } = wrongAt(midi, { vowel, breath: 0.1, seed: midi });
      expect(live.heard, `live ${midi}`).toBeGreaterThan(0.94);
      expect(whole.heard, `whole ${midi}`).toBeGreaterThan(0.96);
      expect(live.wrong + whole.wrong, `${midi}`).toBe(0);
    }
  });

  it('reads a voice with a great deal of breath in it', () => {
    // The breath is only 6 to 8 decibels weaker than the voice here, which is a loud whisper more than a voice.
    const low = (x: Float32Array) => new LowPass(RATE, 1200).process(x, new Float32Array(x.length));
    for (const midi of [41, 48, 55, 62, 69]) {
      const tone = [{ at: 0, dur: 1, midi }];
      const voice = low(sing(tone, 1, { breath: 0, stray: 0 }));
      const both = low(sing(tone, 1, { breath: 0.5, stray: 0 }));
      const breath = both.map((x, i) => x - voice[i]!);
      expect(20 * Math.log10(power(voice) / power(breath)), `${midi}`).toBeLessThan(8.5);
      const { live, whole } = wrongAt(midi, { breath: 0.5, seed: midi });
      expect(live.heard, `live ${midi}`).toBeGreaterThan(0.9);
      expect(whole.heard, `whole ${midi}`).toBeGreaterThan(0.95);
      expect(live.wrong + whole.wrong, `${midi}`).toBe(0);
    }
  });

  it('hears nothing in noise, hiss or rumble, and nothing in silence', () => {
    for (const seed of [1, 2, 3]) {
      const roll = dice(seed);
      let slow = 0;
      const hiss = Float32Array.from({ length: RATE * 4 }, () => (roll() - 0.5) * 0.2);
      const rumble = hiss.map((x) => (slow = slow * 0.99 + x * 0.2));
      for (const [name, sound] of Object.entries({ hiss, rumble, silence: hiss.map(() => 0) })) {
        const { live, points } = listenTo(sound);
        expect(live.length + points.length, `${name} ${seed}`).toBe(0);
      }
    }
  });

  it('does not take the hum of a fridge for a voice, and hears a voice over it', () => {
    const hum = (n: number) => 0.004 * Math.sin((2 * Math.PI * 100 * n) / RATE);
    const alone = Float32Array.from({ length: RATE * 6 }, (_, n) => hum(n));
    // The first moments may be taken for one: nothing has been learned about the room yet.
    expect(listenTo(alone).points.filter((p) => p.ms > 3000)).toEqual([]);
    const sung = sing([{ at: 4, dur: 1, midi: 57 }], 6).map((x, n) => x + hum(n));
    const heard = listenTo(sung).points.filter((p) => p.ms > 3000);
    expect(lengthOf(heard)).toBeGreaterThan(900);
    for (const p of heard) expect(Math.abs(p.midi - 57)).toBeLessThan(0.3);
  });

  it('works at the other usual sampling rate, and dates what it hears rightly', () => {
    // The same sound played at 44,100 samples a second lasts longer and lies lower.
    const slower = 12 * Math.log2(44_100 / RATE);
    const { points } = listenTo(sing([{ at: 0.5, dur: 1, midi: 60 }], 2), 44_100);
    const stretch = RATE / 44_100;
    expect(points[0]!.ms).toBeGreaterThan(500 * stretch - 15);
    expect(points[0]!.ms).toBeLessThan(500 * stretch + 40);
    expect(points.at(-1)!.ms).toBeGreaterThan(1500 * stretch - 60);
    expect(points.at(-1)!.ms).toBeLessThan(1500 * stretch + 30);
    for (const p of points) expect(Math.abs(p.midi - 60 - slower)).toBeLessThan(0.2);
  });

  it('dates a move from one note to the next to the moment it is made', () => {
    for (const move of [0.6, 0.603, 0.606, 0.609, 0.612]) {
      const points = lineOf(
        [
          { at: 0.1, dur: move - 0.1, midi: 55 },
          { at: move, dur: 0.6, midi: 59, joined: true, slide: 0.02 },
        ],
        1.4,
      );
      // Halfway up after a hundredth of a second, and looked at every hundredth of a second.
      const after = points.find((p) => p.midi > 57)!.ms - move * 1000 - 10;
      expect(after).toBeGreaterThan(0);
      expect(after).toBeLessThan(20);
    }
  });

  it('gives the likeliest reading first', () => {
    for (const midi of [45, 57, 69]) {
      const { moments } = listenTo(sing([{ at: 0, dur: 1, midi }], 1, { vowel: 'ee' }));
      const isFirst = moments.filter((m) => Math.abs((m.fits[0]?.midi ?? 0) - midi) < 0.3);
      expect(isFirst.length / moments.length, `${midi}`).toBeGreaterThan(0.9);
    }
  });

  it('gets used to a hum that begins later, and never to a note that is sung', () => {
    // A fan is switched on after a second of quiet, just loud enough to be taken for somebody humming.
    const heardIn = (level: number, from: number, to: number) => {
      const roll = dice(5);
      const sound = Float32Array.from(
        { length: RATE * to },
        (_, n) =>
          (roll() - 0.5) * 0.0006 +
          (n < RATE ? 0 : level * Math.SQRT2 * Math.sin((2 * Math.PI * 150 * n) / RATE)),
      );
      return listenTo(sound).points.filter((p) => p.ms > from * 1000).length;
    };
    expect(heardIn(0.002, 1, 5)).toBeGreaterThan(350);
    expect(heardIn(0.002, 56, 60)).toBe(0);
    // A soft voice is heard to its end, for as long as anybody can hold a note.
    expect(heardIn(0.008, 56, 60)).toBeGreaterThan(350);
  });

  it('follows a slide without a gap', () => {
    const points = lineOf([{ at: 0.2, dur: 1.4, midi: 60, from: -1200, slide: 1 }], 1.8);
    expect(stretches(points)).toHaveLength(1);
    const at = (ms: number) =>
      points.reduce((a, b) => (Math.abs(b.ms - ms) < Math.abs(a.ms - ms) ? b : a)).midi;
    expect(at(230)).toBeLessThan(49.5);
    expect(at(1400)).toBeCloseTo(60, 0);
    let last = 0;
    for (const p of points.filter((_, i) => i % 5 === 0)) {
      expect(p.midi).toBeGreaterThan(last - 0.25);
      last = p.midi;
    }
  });
});

describe('the line of a voice', () => {
  it('stays in its octave while it is sung, where two readings are about as good', () => {
    const line = new LiveLine();
    for (let i = 0; i < 60; i += 1) {
      // From the fourth moment on the octave above seems a little likelier every other time.
      const isAbove = i > 3 && i % 2 === 0;
      line.push({
        ms: i * 10,
        level: 0.1,
        fits: [
          { midi: 57, fit: 0.9 },
          { midi: 69, fit: isAbove ? 0.92 : 0.7 },
        ],
      });
    }
    expect(line.points.length).toBeGreaterThan(50);
    for (const p of line.points) expect(p.midi).toBe(57);
  });

  it('leaves an octave in which it began by mistake, after a third of a second', () => {
    const goesOver = (first: number, then: number, fits: (of: number) => number) => {
      const line = new LiveLine();
      for (let i = 0; i < 100; i += 1)
        line.push({
          ms: i * 10,
          level: 0.1,
          fits: [first, then]
            .filter((midi) => i >= 10 || midi === first)
            .map((midi) => ({ midi, fit: fits(midi) })),
        });
      const over = line.points.findIndex((p) => p.midi === then);
      if (over < 0) return null;
      for (const p of line.points.slice(over)) expect(p.midi).toBe(then);
      return line.points[over]!.ms - 100;
    };
    // What repeats after one vibration repeats after two as well: both fit, and the higher is right.
    const up = goesOver(50, 62, () => 0.95)!;
    expect(up).toBeGreaterThan(200);
    expect(up).toBeLessThan(330);
    // And down, where the higher one fits a little worse than it would if it were right.
    expect(goesOver(62, 50, (midi) => (midi === 50 ? 0.95 : 0.8))).toBeLessThan(330);
    // Where the higher one is only what the mouth makes strong, the line stays.
    expect(goesOver(50, 62, (midi) => (midi === 50 ? 0.97 : 0.9))).toBeNull();
  });

  it('comes right although something else was still sounding when the voice began', () => {
    for (const overlap of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
      const before = sing([{ at: 0.1, dur: 1, midi: 43 }], 4);
      const voice = sing([{ at: 1.1 - overlap, dur: 2.8, midi: 62, from: -1200, slide: 1.2 }], 4, {
        seed: 2,
      });
      const { live } = listenTo(before.map((x, n) => x + voice[n]!));
      expect(furthestHeld(live, 'up'), `${overlap}`).toBe(62);
    }
  });

  it('is cut where the voice stops, and not where a consonant closes the mouth', () => {
    const points = [...flat(0, 300, 60), ...flat(370, 600, 60), ...flat(800, 900, 62)];
    expect(stretches(points).map((s) => [s[0]!.ms, s.at(-1)!.ms])).toEqual([
      [0, 590],
      [800, 890],
    ]);
    expect(stretches(points, 60)).toHaveLength(3);
    expect(stretches([])).toEqual([]);
    expect([lengthOf([]), lengthOf(points)]).toEqual([0, 890]);
  });

  it('evens out a waver, and keeps what is slow', () => {
    const wavering = flat(0, 3000, 60).map((p) => ({
      ...p,
      midi: 60 + 0.5 * Math.sin((2 * Math.PI * 5.5 * p.ms) / 1000) + p.ms / 3000,
    }));
    for (const p of smoothed(wavering).slice(15, -15))
      expect(Math.abs(p.midi - 60 - p.ms / 3000)).toBeLessThan(0.1);
  });
});

describe('one held note', () => {
  const held = (tone: Parameters<typeof lineOf>[0][number], singer?: Singer) =>
    heldNote(longestBreath(lineOf([tone], tone.at + tone.dur + 0.4, singer)))!;

  it('says how high, how long and how steady', () => {
    const note = held({ at: 0.2, dur: 2, midi: 57.2 });
    expect(note.midi).toBeCloseTo(57.2, 1);
    expect(note.ms).toBeGreaterThan(1900);
    expect(note.ms).toBeLessThan(2060);
    expect(note.settleMs).toBeLessThan(60);
    expect(note.wobble).toBeLessThan(8);
    expect(Math.abs(note.sag)).toBeLessThan(10);
    expect(note.waver).toBeNull();
  });

  it('sees where the voice came from on its way to the note', () => {
    const below = held({ at: 0.2, dur: 2, midi: 57, from: -250, slide: 0.35 });
    expect(below.startCents).toBeLessThan(-200);
    expect(below.settleMs).toBeGreaterThan(180);
    expect(below.settleMs).toBeLessThan(420);
    expect(below.midi).toBeCloseTo(57, 1);
    expect(held({ at: 0.2, dur: 2, midi: 57, from: 150, slide: 0.2 }).startCents).toBeGreaterThan(
      100,
    );
  });

  it('sees a note sink as the breath runs out', () => {
    const { sag, wobble, midi } = held({ at: 0.2, dur: 5, midi: 52, sag: -80 });
    expect(sag).toBeLessThan(-45);
    expect(sag).toBeGreaterThan(-85);
    // What happens at the end is told apart from how it was held.
    expect(wobble).toBeLessThan(10);
    expect(midi).toBeCloseTo(52, 1);
  });

  it('takes vibrato for what it is, and not for unsteadiness', () => {
    const trained = held({ at: 0.2, dur: 3, midi: 57, vibrato: 45 });
    expect(trained.waver!.rate).toBeGreaterThan(4.8);
    expect(trained.waver!.rate).toBeLessThan(6.2);
    expect(trained.waver!.cents).toBeGreaterThan(35);
    expect(trained.waver!.cents).toBeLessThan(55);
    expect(trained.wobble).toBeLessThan(12);
    const shaky = held({ at: 0.2, dur: 4, midi: 57 }, { stray: 90 });
    expect(shaky.wobble).toBeGreaterThan(trained.wobble * 2);
  });

  it('adds up how long a voice sounded, and leaves the silences out', () => {
    const three = [...flat(0, 500, 60), ...flat(900, 1400, 62), ...flat(1900, 2500, 64)];
    // From its first moment to its last each is a hundredth of a second short of its length.
    expect(soundingFor(three)).toBe(490 + 490 + 590);
    expect(soundingFor([])).toBe(0);
  });

  it('looks at all of a long note but its very end', () => {
    // Straight for seven seconds, then somebody bumps into the singer, then straight again.
    const long = [...flat(0, 7200, 60), ...flat(7200, 8700, 61), ...flat(8700, 10_000, 60)];
    expect(heldNote(long)!.wobble).toBeGreaterThan(10);
    expect(heldNote(flat(0, 10_000, 60))!.wobble).toBeLessThan(1);
  });

  it('has an answer for a voice that never stayed anywhere', () => {
    const slide = Array.from({ length: 200 }, (_, i) => ({
      ms: i * 10,
      midi: 48 + i * 0.06,
      level: 0.1,
    }));
    const note = heldNote(slide)!;
    expect(note.settleMs).toBeGreaterThan(1500);
    expect(note.startCents).toBeLessThan(-400);
  });

  it('says nothing of a sound too short', () => {
    expect(heldNote(flat(0, 200, 60))).toBeNull();
    expect(heldNote([])).toBeNull();
    expect(longestBreath([])).toEqual([]);
  });

  it('counts the same name in another octave as the same note', () => {
    expect(missBy(69, 57)).toBe(0);
    expect(missBy(56.6, 57)).toBeCloseTo(-40);
    expect(missBy(44.9, 57)).toBeCloseTo(-10);
    expect(missBy(63.1, 57)).toBeCloseTo(-590);
  });

  it('measures how long the voice has been on the note until now', () => {
    const points = [...flat(0, 500, 55), ...flat(500, 1500, 57.2)];
    const grown = [600, 900, 1200, 1490].map((now) =>
      timeOn(
        points.filter((p) => p.ms <= now),
        57,
        now,
      ),
    );
    for (let i = 1; i < grown.length; i += 1) expect(grown[i]).toBeGreaterThan(grown[i - 1]!);
    expect(grown.at(-1)).toBeGreaterThan(900);
    expect(grown.at(-1)).toBeLessThan(1000);
    // Also when the voice came in right on the note.
    expect(timeOn(flat(0, 800, 57), 57, 790)).toBe(790);
    // Off the note, or silent for a fifth of a second: it starts again.
    expect(timeOn(points, 57, 1800)).toBe(0);
    expect(timeOn([...points, ...flat(1500, 1700, 59)], 57, 1700)).toBe(0);
    expect(timeOn(points, 45, 1490)).toBeGreaterThan(900);
    // How near counts is a setting.
    expect(timeOn(points, 57, 1490, 15)).toBe(0);
  });
});

describe('the range of a voice', () => {
  it('counts what was held, and nothing a slide passed through', () => {
    const points = lineOf(
      [
        { at: 0.2, dur: 1, midi: 55 },
        { at: 1.2, dur: 2.2, midi: 45, from: 1000, slide: 1.4, joined: true },
        // A growl lower still, let go at once.
        { at: 3.8, dur: 0.3, midi: 41 },
      ],
      4.4,
    );
    const pitches = heldPitches(points).map((h) => Math.round(h.midi));
    expect(pitches[0]).toBe(55);
    expect(pitches.at(-1)).toBe(45);
    expect(Math.min(...pitches)).toBe(45);
    expect(furthestHeld(points, 'down')).toBe(45);
    expect(furthestHeld(points, 'up')).toBe(55);
  });

  it('leaves out a creak that is hardly there', () => {
    const points = [...flat(0, 1000, 50), ...flat(1300, 2300, 38, 0.01)];
    expect(furthestHeld(points, 'down')).toBe(50);
    expect(furthestHeld([...points, ...flat(2600, 3400, 43, 0.05)], 'down')).toBe(43);
  });

  it('has nothing to say when nothing was held', () => {
    expect(furthestHeld([], 'down')).toBeNull();
    expect(furthestHeld(flat(0, 400, 50), 'up')).toBeNull();
    const slide = flat(0, 3000, 0).map((p) => ({ ...p, midi: 45 + p.ms / 200 }));
    expect(heldPitches(slide)).toEqual([]);
  });

  it('puts a width into words', () => {
    expect([3, 5, 8, 9, 12, 14, 15, 18, 22, 24, 30, 36].map(widthWords)).toEqual([
      'half an octave',
      'half an octave',
      'half an octave',
      'an octave',
      'an octave',
      'an octave',
      'an octave and a half',
      'an octave and a half',
      'two octaves',
      'two octaves',
      'two and a half octaves',
      'three octaves',
    ]);
    expect(widthWords(2)).toBe('a few semitones');
  });
});
