import { describe, expect, it } from 'vitest';
import { LowPass, toDecibels, toneLevel } from '../src/engine/dsp/biquad';
import { rms } from '../src/engine/input/pitchtracker';
import { parseChord } from '../src/engine/music/chords';
import { builtInSongs } from '../src/engine/songs/library';
import {
  chordFamily,
  gradeWithChords,
  judgeChords,
  nameChord,
  singleFinger,
  type ChordKey,
} from '../src/engine/time/chordplay';
import {
  CLICK_ACCENT_HZ,
  CLICK_HZ,
  CLICK_SECONDS,
  LISTEN_BELOW_HZ,
  clickEnvelope,
  clickLevelAt,
  renderClick,
} from '../src/engine/time/clicksound';
import { ONSET_DEFAULTS, OnsetDetector } from '../src/engine/time/onsets';
import { passageTimeline } from '../src/engine/time/timeline';
import { RATE, midiHz, render } from './helpers/synth';

const sine = (hz: number, seconds: number, rate = RATE, gain = 1) => {
  const out = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < out.length; i += 1) out[i] = gain * Math.sin((2 * Math.PI * hz * i) / rate);
  return out;
};

/** Loudest stretch of a sound, measured over slices the size the listening code uses. */
function loudestSlice(samples: Float32Array, size = 64): number {
  let top = 0;
  for (let i = 0; i + size <= samples.length; i += size)
    top = Math.max(top, rms(samples.subarray(i, i + size)));
  return top;
}

/** A hand clap or a tap on the table: a burst of noise that dies away in a few hundredths of a second. */
function burst(at: number, seconds: number, rate = RATE, gain = 0.6, seed = 99): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate));
  let state = seed >>> 0;
  const start = Math.round(at * rate);
  for (let i = start; i < out.length; i += 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const t = (i - start) / rate;
    out[i] = gain * (state / 2 ** 31 - 1) * Math.exp(-t / 0.012);
  }
  return out;
}

function mix(...parts: Float32Array[]): Float32Array {
  const out = new Float32Array(Math.max(...parts.map((p) => p.length)));
  for (const part of parts) for (let i = 0; i < part.length; i += 1) out[i]! += part[i]!;
  return out;
}

function place(sound: Float32Array, at: number, seconds: number, rate = RATE): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate));
  out.set(
    sound.subarray(0, Math.max(0, out.length - Math.round(at * rate))),
    Math.round(at * rate),
  );
  return out;
}

/** Feeds a whole sound to a detector in blocks, as the microphone does, and returns the starts in ms. */
function starts(
  detector: OnsetDetector,
  samples: Float32Array,
  block = 512,
  rate = RATE,
): number[] {
  const out: number[] = [];
  for (let i = 0; i < samples.length; i += block) {
    const chunk = samples.subarray(i, Math.min(samples.length, i + block));
    const endMs = ((i + chunk.length) / rate) * 1000;
    out.push(...detector.push(chunk, endMs).map((o) => o.t));
  }
  return out;
}

describe('the low-pass filter in front of the listening code', () => {
  for (const rate of [44100, 48000]) {
    it(`lets notes through and holds the click back at ${rate} samples a second`, () => {
      const filter = new LowPass(rate, LISTEN_BELOW_HZ);
      // Flat where the notes are.
      for (const hz of [80, 262, 440, 1000]) {
        expect(Math.abs(toDecibels(filter.gainAt(hz))), `${hz} Hz`).toBeLessThan(0.05);
      }
      // Half power at the cutoff: that is what "cutoff" means.
      expect(toDecibels(filter.gainAt(LISTEN_BELOW_HZ))).toBeCloseTo(-3.01, 1);
      // A hundredth of the click, or less, gets through.
      expect(toDecibels(filter.gainAt(CLICK_HZ))).toBeLessThan(-40);
      expect(toDecibels(filter.gainAt(CLICK_ACCENT_HZ))).toBeLessThan(-50);
    });
  }

  it('does to real samples what its formula says', () => {
    for (const hz of [440, 1000, 2000, 3000, CLICK_HZ]) {
      const filter = new LowPass(RATE, LISTEN_BELOW_HZ);
      const out = filter.process(sine(hz, 0.5));
      // Measure after the filter has settled.
      const measured = rms(out.subarray(RATE / 4)) * Math.SQRT2;
      const predicted = filter.gainAt(hz);
      expect(Math.abs(measured - predicted), `${hz} Hz`).toBeLessThan(0.002 + predicted * 0.01);
    }
  });

  it('gives the same answer whether the sound arrives whole or in blocks', () => {
    const sound = render([{ hz: midiHz(60), at: 0.01, dur: 0.3, decay: 0.2 }], 0.4);
    const whole = new LowPass(RATE, LISTEN_BELOW_HZ).process(sound);
    const blocks = new LowPass(RATE, LISTEN_BELOW_HZ);
    const pieced = new Float32Array(sound.length);
    for (let i = 0; i < sound.length; i += 512) {
      pieced.set(blocks.process(sound.subarray(i, Math.min(sound.length, i + 512))), i);
    }
    for (let i = 0; i < sound.length; i += 97) expect(pieced[i]).toBeCloseTo(whole[i]!, 6);
  });

  it('can be reset to silence', () => {
    const filter = new LowPass(RATE, LISTEN_BELOW_HZ);
    filter.process(sine(300, 0.1));
    filter.reset();
    expect(rms(filter.process(new Float32Array(256)))).toBe(0);
  });

  it('comes in gentler orders too', () => {
    const second = new LowPass(RATE, 2000, 2);
    const fourth = new LowPass(RATE, 2000, 4);
    expect(toDecibels(second.gainAt(2000))).toBeCloseTo(-3.01, 1);
    expect(toDecibels(fourth.gainAt(2000))).toBeCloseTo(-3.01, 1);
    expect(second.gainAt(4400)).toBeGreaterThan(fourth.gainAt(4400));
    expect(fourth.gainAt(4400)).toBeGreaterThan(new LowPass(RATE, 2000, 6).gainAt(4400));
  });
});

describe("the metronome's click", () => {
  it('swells in smoothly, peaks at full loudness and is silent at both ends', () => {
    expect(clickLevelAt(0)).toBe(0);
    expect(clickLevelAt(CLICK_SECONDS)).toBe(0);
    expect(clickLevelAt(-1)).toBe(0);
    expect(clickLevelAt(0.002)).toBeCloseTo(1, 6);
    expect(clickLevelAt(0.001)).toBeCloseTo(0.5, 6);
    const curve = clickEnvelope(256, 0.4);
    expect(curve[0]).toBe(0);
    expect(curve[255]).toBeCloseTo(0, 6);
    expect(Math.max(...curve)).toBeCloseTo(0.4, 2);
  });

  for (const rate of [44100, 48000]) {
    for (const accent of [false, true]) {
      it(`all but vanishes behind the filter (${accent ? 'first beat' : 'other beats'}, ${rate})`, () => {
        // A click arriving at the microphone at half of full scale: very loud for a laptop's own speakers.
        const click = place(renderClick(rate, accent, 0.5), 0.05, 0.2, rate);
        expect(loudestSlice(click)).toBeGreaterThan(0.25);
        const heard = new LowPass(rate, LISTEN_BELOW_HZ).process(click);
        // Far below what counts as a sound to the note finder (0.01) and the tap finder (0.012).
        expect(loudestSlice(heard)).toBeLessThan(0.004);
        // ...and not found as a tap.
        const detector = new OnsetDetector(rate);
        expect(starts(detector, heard, 512, rate)).toEqual([]);
      });
    }
  }

  it('would be heard as a tap without the filter, which is why the filter is there', () => {
    const click = place(renderClick(RATE, false, 0.5), 0.05, 0.2);
    expect(starts(new OnsetDetector(RATE), click).length).toBe(1);
  });

  it('leaves a played note standing when a click lands on top of it', () => {
    const note = render([{ hz: midiHz(64), at: 0.02, dur: 0.5, decay: 0.3, gain: 0.3 }], 0.6);
    const withTick = mix(note, place(renderClick(RATE, true, 0.5), 0.25, 0.6));
    const clean = new LowPass(RATE, LISTEN_BELOW_HZ).process(note);
    const clicked = new LowPass(RATE, LISTEN_BELOW_HZ).process(withTick);
    let worst = 0;
    for (let i = 0; i < clean.length; i += 1)
      worst = Math.max(worst, Math.abs(clean[i]! - clicked[i]!));
    expect(worst).toBeLessThan(0.006);
  });
});

describe('measuring one pitch in a sound', () => {
  it('reads the loudness of a tone at its own pitch', () => {
    expect(toneLevel(sine(CLICK_HZ, 0.02, RATE, 0.3), CLICK_HZ, RATE)).toBeCloseTo(0.3, 2);
    // Over a slice as short as the tap finder uses, still close.
    const short = sine(CLICK_HZ, 64 / RATE, RATE, 0.3);
    expect(Math.abs(toneLevel(short, CLICK_HZ, RATE) - 0.3)).toBeLessThan(0.05);
  });

  it('reads almost nothing for a tone somewhere else', () => {
    expect(toneLevel(sine(440, 0.02, RATE, 0.5), CLICK_HZ, RATE)).toBeLessThan(0.01);
    expect(toneLevel(sine(1000, 64 / RATE, RATE, 0.3), CLICK_HZ, RATE)).toBeLessThan(0.05);
    expect(toneLevel(new Float32Array(0), CLICK_HZ, RATE)).toBe(0);
  });
});

describe('finding where sounds start', () => {
  it('places claps to within three thousandths of a second', () => {
    const times = [0.2, 0.7, 1.2, 1.7];
    const sound = mix(...times.map((at, i) => burst(at, 2.2, RATE, 0.6, 5 + i)));
    const found = starts(new OnsetDetector(RATE), sound);
    expect(found.length).toBe(times.length);
    found.forEach((t, i) => expect(Math.abs(t - times[i]! * 1000)).toBeLessThan(3));
  });

  it('gives the same starts whatever size the blocks arrive in', () => {
    const sound = mix(burst(0.1, 1.2, RATE, 0.5, 1), burst(0.6, 1.2, RATE, 0.5, 2));
    const reference = starts(new OnsetDetector(RATE), sound, 512);
    expect(reference.length).toBe(2);
    for (const block of [128, 500, 733, 4096]) {
      const found = starts(new OnsetDetector(RATE), sound, block);
      expect(found.length).toBe(reference.length);
      // The same slice of sound every time; only the arithmetic of the clock differs in its last digit.
      found.forEach((t, i) => expect(t).toBeCloseTo(reference[i]!, 6));
    }
  });

  it('finds a steady note once, at its start, however long it lasts', () => {
    const sound = render([{ hz: 330, at: 0.3, dur: 1.5, gain: 0.4, harmonics: [1, 0.3] }], 2);
    const found = starts(new OnsetDetector(RATE), sound);
    expect(found.length).toBe(1);
    expect(Math.abs(found[0]! - 300)).toBeLessThan(8);
  });

  it('counts one start for a sound and the bounce right after it', () => {
    const sound = mix(burst(0.2, 0.6, RATE, 0.5, 3), burst(0.23, 0.6, RATE, 0.5, 4));
    expect(starts(new OnsetDetector(RATE), sound).length).toBe(1);
    // Two taps a tenth of a second apart are two.
    const two = mix(burst(0.2, 0.6, RATE, 0.5, 3), burst(0.3, 0.6, RATE, 0.5, 4));
    expect(starts(new OnsetDetector(RATE), two).length).toBe(2);
    expect(ONSET_DEFAULTS.refractoryMs).toBeLessThan(100);
  });

  it('ignores the hiss of a quiet room', () => {
    const hiss = burst(0, 1, RATE, 0.004, 8).map((v, i) => v * Math.exp(i / RATE / 0.012));
    expect(starts(new OnsetDetector(RATE), Float32Array.from(hiss))).toEqual([]);
  });

  it('starts afresh after a reset', () => {
    const detector = new OnsetDetector(RATE);
    const sound = burst(0.1, 0.4, RATE, 0.5, 6);
    expect(starts(detector, sound).length).toBe(1);
    detector.reset();
    expect(starts(detector, sound).length).toBe(1);
  });

  it("can listen for the click's own pitch under a loud note, for the round-trip check", () => {
    const times = [0.25, 0.75, 1.25, 1.75];
    const note = render([{ hz: 440, at: 0, dur: 2.2, gain: 0.5, harmonics: [1, 0.5, 0.25] }], 2.2);
    const clicks = mix(...times.map((at) => place(renderClick(RATE, false, 0.2), at, 2.2)));
    const detector = new OnsetDetector(RATE, {
      level: (slice) => toneLevel(slice, CLICK_HZ, RATE),
      floor: 0.02,
    });
    const found = starts(detector, mix(note, clicks));
    expect(found.length).toBe(times.length);
    // The click takes two milliseconds to swell; it is found in its first few.
    found.forEach((t, i) => {
      expect(t - times[i]! * 1000).toBeGreaterThan(-1.5);
      expect(t - times[i]! * 1000).toBeLessThan(4);
    });
  });
});

describe('reading left-hand chords', () => {
  const chord = (symbol: string) => parseChord(symbol)!;

  it('sorts chord symbols into families', () => {
    expect(chordFamily(chord('C'))).toBe('major');
    expect(chordFamily(chord('Am'))).toBe('minor');
    expect(chordFamily(chord('G7'))).toBe('seventh');
    expect(chordFamily(chord('Dm7'))).toBe('minor-seventh');
    expect(chordFamily(chord('Cmaj7'))).toBe('other');
  });

  it('reads the single-finger way of naming a chord', () => {
    expect(singleFinger([48])).toEqual({ root: 0, family: 'major' });
    expect(singleFinger([46, 48])).toEqual({ root: 0, family: 'minor' }); // a black key to the left
    expect(singleFinger([47, 48])).toEqual({ root: 0, family: 'seventh' }); // a white key to the left
    expect(singleFinger([46, 47, 48])).toEqual({ root: 0, family: 'minor-seventh' });
    expect(singleFinger([56, 57])).toEqual({ root: 9, family: 'minor' });
    expect(singleFinger([45, 47, 48])).toBeNull(); // two white keys mean nothing in this scheme
    expect(singleFinger([40, 43, 45, 48])).toBeNull();
    expect(singleFinger([])).toBeNull();
    expect(singleFinger([48, 48])).toEqual({ root: 0, family: 'major' });
  });

  it('names the plainest chord that fits a handful of notes', () => {
    expect(nameChord([48, 52, 55])).toBe('C');
    expect(nameChord([55, 59, 62])).toBe('G');
    expect(nameChord([47, 50, 55])).toBe('G'); // the same three notes in another order
    expect(nameChord([57, 60, 64])).toBe('Am');
    expect(nameChord([55, 59, 62, 65])).toBe('G7');
    expect(nameChord([50, 53, 57, 60])).toBe('Dm7');
    expect(nameChord([60, 61])).toBe('C C#');
    expect(nameChord([])).toBe('nothing');
  });

  // Bars 3 and 4 of Stepping Stones: G for a bar, then C.
  const stones = builtInSongs().find((s) => s.id === 'stepping-stones')!.score;
  const passage = passageTimeline(stones, 3, 4, 60);
  const options = { windowMs: 110, beatMs: passage.beatMs, playedChannel: 1, split: 60 };
  const keys = (ms: number, midis: number[], channel = 1): ChordKey[] =>
    midis.map((midi, i) => ({ ms: ms + i * 4, midi, channel }));

  it('has the chord changes of the passage to judge against', () => {
    expect(passage.chords.map((c) => [c.ms, c.symbol])).toEqual([
      [0, 'G'],
      [4000, 'C'],
    ]);
  });

  it('accepts the chord fingered in any position below the tune', () => {
    const judged = judgeChords(
      passage.chords,
      [...keys(-20, [47, 50, 55]), ...keys(4015, [48, 52, 55])],
      options,
    );
    expect(judged).toEqual([
      { spot: 0, outcome: 'right', by: 'fingered', error: -20 },
      { spot: 1, outcome: 'right', by: 'fingered', error: 15 },
    ]);
  });

  it('accepts the single-finger way and a thin two-note shape', () => {
    const judged = judgeChords(
      passage.chords,
      [...keys(10, [43]), ...keys(4000, [48, 55])],
      options,
    );
    expect(judged.map((j) => [j.outcome, j.by])).toEqual([
      ['right', 'single-finger'],
      ['right', 'fingered'],
    ]);
  });

  it('names a wrong chord and notices a missing one', () => {
    const judged = judgeChords(passage.chords, keys(0, [41, 45, 48]), options);
    expect(judged[0]).toMatchObject({ outcome: 'wrong', by: 'fingered', got: 'F' });
    expect(judged[1]).toEqual({ spot: 1, outcome: 'missed' });
    // One wrong key played alone is read the single-finger way.
    expect(judgeChords(passage.chords, keys(0, [45]), options)[0]).toMatchObject({
      outcome: 'wrong',
      by: 'single-finger',
      got: 'A',
    });
  });

  it('does not take the tune itself, or a chord played far from the change, for the chord', () => {
    const melody = keys(0, [62, 64, 67]); // at and above the dividing key
    const lateChord = keys(900, [43, 47, 50]);
    const judged = judgeChords(passage.chords, [...melody, ...lateChord], options);
    expect(judged[0]).toEqual({ spot: 0, outcome: 'missed' });
  });

  it("reads the chord from the keyboard's own backing band, and ignores its drums", () => {
    const backing = [
      ...keys(5, [31], 2), // bass on channel 2 plays the root
      ...keys(5, [55, 59, 62], 3), // chord part on channel 3
      ...keys(0, [36, 42], 10), // drums
      ...keys(4004, [36], 2),
      ...keys(4004, [60, 64, 67], 3),
    ];
    expect(judgeChords(passage.chords, backing, options)).toEqual([
      { spot: 0, outcome: 'right', by: 'backing' },
      { spot: 1, outcome: 'right', by: 'backing' },
    ]);
    const wrong = judgeChords(passage.chords, keys(0, [53, 57, 60], 3), options);
    expect(wrong[0]).toMatchObject({ outcome: 'wrong', by: 'backing', got: 'F' });
    // Drums alone are not a chord.
    expect(judgeChords(passage.chords, keys(0, [36, 42], 10), options)[0]!.outcome).toBe('missed');
  });

  it('marks melody and chords together, and each hand has to pass on its own', () => {
    const right = [
      { spot: 0, outcome: 'right' as const },
      { spot: 1, outcome: 'right' as const },
    ];
    expect(gradeWithChords({ wrong: 0, total: 6 }, right)).toEqual({
      correct: true,
      grade: 3,
      wrong: 0,
      total: 8,
      chordsWrong: 0,
    });
    // One chord of two left out is half the chords: the tune being perfect does not carry it.
    const oneMissed = [right[0]!, { spot: 1, outcome: 'missed' as const }];
    expect(gradeWithChords({ wrong: 0, total: 6 }, oneMissed)).toMatchObject({
      correct: false,
      grade: 1,
      wrong: 1,
      total: 8,
      chordsWrong: 1,
    });
    // Each hand has to pass on its own. Eight chords under forty notes:
    const eight = (missed: number) =>
      Array.from({ length: 8 }, (_, spot) => ({
        spot,
        outcome: spot < missed ? ('missed' as const) : ('right' as const),
      }));
    // one chord in eight slipped is within the usual allowance, and is marked "hard";
    expect(gradeWithChords({ wrong: 0, total: 40 }, eight(1))).toMatchObject({
      correct: true,
      grade: 2,
      wrong: 1,
      total: 48,
    });
    // seven of eight left out would be 7 in 48 counted in one pile, inside the allowance. It must fail.
    expect(7 / 48).toBeLessThan(0.15);
    expect(gradeWithChords({ wrong: 0, total: 40 }, eight(7))).toMatchObject({
      correct: false,
      grade: 1,
    });
    // And the chords being perfect does not carry a tune full of slips.
    expect(gradeWithChords({ wrong: 8, total: 40 }, eight(0))).toMatchObject({
      correct: false,
      grade: 1,
      wrong: 8,
    });
    // A slip in each hand, each inside its own allowance, is still through.
    expect(gradeWithChords({ wrong: 2, total: 40 }, eight(1))).toMatchObject({
      correct: true,
      grade: 2,
      wrong: 3,
    });
  });
});
