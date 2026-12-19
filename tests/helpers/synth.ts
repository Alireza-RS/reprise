// Test sound, made from arithmetic: tones with harmonics and a decay, the
// way a struck or plucked string behaves. Used to feed the same code that
// listens to the microphone.

export const RATE = 48000;

export interface ToneSpec {
  /** Frequency in hertz. */
  hz: number;
  /** Start in seconds. */
  at: number;
  /** Length in seconds. */
  dur: number;
  /** Peak level, 0..1. */
  gain?: number;
  /** Seconds for the level to fall to about a third. 0 holds it steady, like an organ. */
  decay?: number;
  /** Relative strengths of harmonics 1, 2, 3 ... */
  harmonics?: number[];
  /** Vibrato depth in cents and rate in hertz. */
  vibrato?: { cents: number; hz: number };
}

export function midiHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Renders tones into one buffer of samples. */
export function render(tones: ToneSpec[], seconds: number, rate = RATE, noise = 0): Float32Array {
  const out = new Float32Array(Math.ceil(seconds * rate));
  for (const tone of tones) {
    const harmonics = tone.harmonics ?? [1, 0.5, 0.25, 0.12];
    const total = harmonics.reduce((a, b) => a + b, 0);
    const start = Math.floor(tone.at * rate);
    const length = Math.floor(tone.dur * rate);
    let phase = 0;
    for (let i = 0; i < length && start + i < out.length; i += 1) {
      const t = i / rate;
      const bend = tone.vibrato
        ? 2 ** ((tone.vibrato.cents * Math.sin(2 * Math.PI * tone.vibrato.hz * t)) / 1200)
        : 1;
      phase += (2 * Math.PI * tone.hz * bend) / rate;
      const attack = Math.min(1, t / 0.008);
      const release = Math.min(1, (tone.dur - t) / 0.02);
      const env = attack * release * (tone.decay ? Math.exp(-t / tone.decay) : 1);
      let sample = 0;
      for (let h = 0; h < harmonics.length; h += 1)
        sample += harmonics[h]! * Math.sin(phase * (h + 1));
      out[start + i]! += ((tone.gain ?? 0.5) * env * sample) / total;
    }
  }
  if (noise > 0) {
    let seed = 12345;
    for (let i = 0; i < out.length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      out[i]! += noise * (seed / 2 ** 31 - 1);
    }
  }
  return out;
}

/** A short click at each given time, for metronome and tapping tests. */
export function clicks(times: number[], seconds: number, rate = RATE, gain = 0.8): Float32Array {
  return render(
    times.map((at) => ({ hz: 1000, at, dur: 0.03, gain, decay: 0.008, harmonics: [1] })),
    seconds,
    rate,
  );
}
