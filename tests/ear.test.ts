import { describe, expect, it } from 'vitest';
import { Ear, type HeardNote } from '../src/engine/input/ear';
import { renderClick } from '../src/engine/time/clicksound';
import { RATE, midiHz, render, type ToneSpec } from './helpers/synth';

/** Feeds a whole sound to an ear in the 512-sample blocks the microphone delivers. */
function hear(samples: Float32Array, ear = new Ear(RATE)) {
  const notes: HeardNote[] = [];
  const onsets: number[] = [];
  let loudestRaw = 0;
  let loudestClean = 0;
  for (let i = 0; i + 512 <= samples.length; i += 512) {
    const out = ear.push(samples.subarray(i, i + 512), ((i + 512) / RATE) * 1000);
    if (out.note) notes.push(out.note);
    onsets.push(...out.onsets);
    loudestRaw = Math.max(loudestRaw, out.frame.raw);
    loudestClean = Math.max(loudestClean, out.frame.rms);
  }
  return {
    notes,
    onsets,
    loudestRaw,
    loudestClean,
    starts: notes.filter((n) => n.stage === 'start'),
    confirms: notes.filter((n) => n.stage === 'confirm'),
  };
}

const struck = (midi: number, at: number, dur = 0.45): ToneSpec => ({
  hz: midiHz(midi),
  at,
  dur,
  decay: 0.18,
  gain: 0.5,
});

/** Clicks on every beat, as loud as they would be from a laptop's own speakers. */
function clicks(times: number[], seconds: number, peak = 0.5): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE));
  times.forEach((at, i) => {
    const click = renderClick(RATE, i % 4 === 0, peak);
    const start = Math.round(at * RATE);
    for (let j = 0; j < click.length && start + j < out.length; j += 1)
      out[start + j]! += click[j]!;
  });
  return out;
}

function mix(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(Math.max(a.length, b.length));
  for (let i = 0; i < a.length; i += 1) out[i]! += a[i]!;
  for (let i = 0; i < b.length; i += 1) out[i]! += b[i]!;
  return out;
}

describe('the ear: microphone sound to notes with their starts', () => {
  // C D E E D C, one every half second, each struck and left to fade.
  const tune = [60, 62, 64, 64, 62, 60];
  const times = tune.map((_, i) => 0.3 + i * 0.5);
  const playing = render(
    tune.map((midi, i) => struck(midi, times[i]!)),
    3.6,
  );

  it('hears each struck note and places its start to within a few milliseconds', () => {
    const heard = hear(playing);
    expect(heard.starts.map((n) => n.midi)).toEqual(tune);
    expect(heard.confirms.map((n) => n.midi)).toEqual(tune);
    heard.starts.forEach((n, i) => {
      expect(n.onsetSeen, `note ${i}`).toBe(true);
      expect(Math.abs(n.onset - times[i]! * 1000), `note ${i}`).toBeLessThan(6);
      // The pitch itself is only readable later, and by an amount that varies.
      expect(n.t - n.onset).toBeGreaterThan(4);
      expect(n.t - n.onset).toBeLessThan(70);
    });
    // The follow-up carries the same start as the first report.
    heard.confirms.forEach((n, i) => expect(n.onset).toBe(heard.starts[i]!.onset));
  });

  it('hears exactly the same with the metronome clicking loudly on top', () => {
    const beats = [0.3, 0.8, 1.3, 1.8, 2.3, 2.8, 3.3];
    const withTicks = mix(playing, clicks(beats, 3.6));
    const plain = hear(playing);
    const clicked = hear(withTicks);
    expect(clicked.loudestRaw).toBeGreaterThan(plain.loudestRaw * 1.2);
    expect(clicked.starts.map((n) => n.midi)).toEqual(tune);
    expect(clicked.confirms.length).toBe(tune.length);
    clicked.starts.forEach((n, i) => {
      expect(Math.abs(n.onset - plain.starts[i]!.onset), `note ${i}`).toBeLessThan(2);
    });
    expect(clicked.onsets.length).toBe(plain.onsets.length);
  });

  it('hears nothing at all in clicks alone', () => {
    const heard = hear(clicks([0.2, 0.7, 1.2, 1.7], 2.2));
    expect(heard.notes).toEqual([]);
    expect(heard.onsets).toEqual([]);
    expect(heard.loudestRaw).toBeGreaterThan(0.1);
    expect(heard.loudestClean).toBeLessThan(0.004);
  });

  it('does not take a click on top of a held note for the note being struck again', () => {
    const held = render([{ hz: midiHz(67), at: 0.2, dur: 2.4, gain: 0.4 }], 2.8);
    const heard = hear(mix(held, clicks([0.7, 1.2, 1.7, 2.2], 2.8)));
    expect(heard.starts.length).toBe(1);
    expect(heard.starts[0]!.midi).toBe(67);
  });

  it('estimates the start of a note that follows smoothly, with no jump in loudness to see', () => {
    // An organ-like line: each note takes over from the last at the same loudness.
    const line = [60, 64, 67, 64];
    const at = line.map((_, i) => 0.3 + i * 0.6);
    const organ = render(
      line.map((midi, i) => ({ hz: midiHz(midi), at: at[i]!, dur: 0.6, gain: 0.4 })),
      3,
    );
    const heard = hear(organ);
    expect(heard.starts.map((n) => n.midi)).toEqual(line);
    heard.starts.slice(1).forEach((n, i) => {
      expect(Math.abs(n.onset - at[i + 1]! * 1000), `note ${i + 1}`).toBeLessThan(30);
    });
  });

  it('can stop making notes while still reporting pitch', () => {
    const ear = new Ear(RATE);
    ear.tracking = false;
    let clear = 0;
    const sound = render([struck(69, 0.1, 0.8)], 1);
    for (let i = 0; i + 512 <= sound.length; i += 512) {
      const out = ear.push(sound.subarray(i, i + 512), ((i + 512) / RATE) * 1000);
      expect(out.note).toBeNull();
      if (out.frame.clarity > 0.9 && Math.abs(out.frame.hz - 440) < 5) clear += 1;
    }
    expect(clear).toBeGreaterThan(20);
  });

  it('forgets the note in progress when asked', () => {
    const ear = new Ear(RATE);
    const sound = render([{ hz: midiHz(60), at: 0, dur: 1.2, gain: 0.4 }], 1.2);
    const first = hear(sound.subarray(0, RATE * 0.5), ear);
    expect(first.starts.length).toBe(1);
    ear.resetNotes();
    // The same note still sounding is heard as a note again after the reset.
    const blocks: HeardNote[] = [];
    for (let i = RATE * 0.5; i + 512 <= sound.length; i += 512) {
      const out = ear.push(sound.subarray(i, i + 512), ((i + 512) / RATE) * 1000);
      if (out.note) blocks.push(out.note);
    }
    expect(blocks.filter((n) => n.stage === 'start').length).toBe(1);
  });
});
