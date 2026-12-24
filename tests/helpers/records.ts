// Records that never were: a few bars of an invented song with drums, bass,
// chords and a voice, of which everything is known that the app has to find
// out. The hiss, the hum and the crackle of an old record lie on top, and they
// may have gone through a room and a small microphone. No recording of anybody
// was used, so this says how the app does on records of this kind.

import { dice } from '../../src/engine/random';

export interface Made {
  bpm: number;
  /** 0 for C to 11 for B. */
  pc: number;
  mode: 'major' | 'minor';
  /** Beats in a bar. */
  meter: 3 | 4;
  drums: 'none' | 'soft' | 'beat' | 'swing';
  chords: 'pad' | 'strum' | 'broken';
  voice: boolean;
  /** Notes of the tune per beat. */
  busy: number;
  /** How many cents the record runs sharp. */
  sharp: number;
  /** What it went through before it reached the app. */
  through: 'file' | 'room';
}

const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] } as const;
/** Steps of the scale that the chords stand on, bar by bar. */
const WAYS = {
  major: [
    [0, 5, 3, 4],
    [0, 3, 4, 0],
    [0, 4, 5, 3],
    [1, 4, 0, 0],
  ],
  minor: [
    [0, 3, 4, 0],
    [0, 5, 2, 6],
    [0, 3, 0, 4],
    [0, 6, 5, 4],
  ],
} as const;

/** An invented song. What is not told is thrown with dice. */
export function madeUp(seed: number, told: Partial<Made> = {}): Made {
  const roll = dice(seed);
  const one = <T>(of: readonly T[]) => of[Math.floor(roll() * of.length)]!;
  return {
    bpm: Math.round(62 + roll() * 110),
    pc: Math.floor(roll() * 12),
    mode: roll() < 0.6 ? 'major' : 'minor',
    meter: roll() < 0.2 ? 3 : 4,
    drums: one(['none', 'soft', 'beat', 'beat', 'swing']),
    chords: one(['pad', 'strum', 'broken']),
    voice: roll() < 0.8,
    busy: one([0.5, 1, 1, 2]),
    sharp: Math.round((roll() - 0.5) * 50),
    through: one(['file', 'room']),
    ...told,
  };
}

const WAVE = 1024;
const waves = new Map<string, Float32Array>();
/** One vibration with so many overtones, each weaker than the last. */
function waveOf(tops: number, fall: number): Float32Array {
  const name = `${tops} ${fall}`;
  let wave = waves.get(name);
  if (!wave) {
    wave = new Float32Array(WAVE + 1);
    for (let h = 1; h <= tops; h += 1)
      for (let i = 0; i <= WAVE; i += 1)
        wave[i]! += Math.sin((2 * Math.PI * h * i) / WAVE + h * h) / h ** fall;
    waves.set(name, wave);
  }
  return wave;
}

/** Sounds the song for some seconds. `begun` gathers the moments at which something begins. */
export function record(
  made: Made,
  seconds: number,
  rate = 22_050,
  seed = 1,
  begun: number[] = [],
): Float32Array {
  const roll = dice(seed * 7919 + 13);
  const out = new Float32Array(Math.ceil(seconds * rate));
  const beat = 60 / made.bpm;
  const scale = SCALES[made.mode];
  const way = WAYS[made.mode][Math.floor(roll() * 4)]!;
  /** The piano key of a step of the scale. */
  const key = (step: number, base: number) =>
    base + made.pc + scale[((step % 7) + 7) % 7]! + 12 * Math.floor(step / 7);

  const tone = (
    midi: number,
    from: number,
    length: number,
    gain: number,
    o: { attack: number; decay: number; tops: number; fall: number; waver?: number },
  ) => {
    begun.push(from);
    const hz = 440 * 2 ** ((midi - 69 + made.sharp / 100) / 12);
    const wave = waveOf(Math.min(o.tops, Math.floor((rate * 0.45) / hz)), o.fall);
    const start = Math.max(0, Math.round(from * rate));
    const end = Math.min(out.length, Math.round((from + length + 0.05) * rate));
    let phase = roll();
    for (let i = start; i < end; i += 1) {
      const t = i / rate - from;
      const bend = o.waver ? 1 + o.waver * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 3) : 1;
      phase = (phase + (hz * bend) / rate) % 1;
      const level =
        Math.min(1, t / o.attack) *
        Math.exp(-t / o.decay) *
        Math.min(1, Math.max(0, (length + 0.05 - t) / 0.05));
      out[i]! += gain * level * wave[Math.floor(phase * WAVE)]!;
    }
  };
  const noise = (from: number, decay: number, gain: number, above: number) => {
    begun.push(from);
    const start = Math.round(from * rate);
    const end = Math.min(out.length, Math.round((from + decay * 5) * rate));
    const a = Math.exp((-2 * Math.PI * above) / rate);
    let low = 0;
    for (let i = Math.max(0, start); i < end; i += 1) {
      const white = roll() * 2 - 1;
      low = a * low + (1 - a) * white;
      out[i]! += gain * Math.exp(-(i - start) / rate / decay) * (white - low);
    }
  };
  const kick = (from: number, gain: number) => {
    begun.push(from);
    const start = Math.round(from * rate);
    let phase = 0;
    for (let i = Math.max(0, start); i < Math.min(out.length, start + rate * 0.25); i += 1) {
      const t = (i - start) / rate;
      phase += (2 * Math.PI * (45 + 80 * Math.exp(-t / 0.03))) / rate;
      out[i]! += gain * Math.exp(-t / 0.08) * Math.sin(phase);
    }
  };

  // Nobody plays like a clock.
  const human = () => (roll() - 0.5) * 0.016;
  const off = made.drums === 'swing' ? 0.66 : 0.5;
  const lead = 0.15 + roll() * beat;
  const bars = Math.ceil(seconds / (beat * made.meter)) + 1;
  let step = 7 + Math.floor(roll() * 3);
  for (let bar = 0; bar < bars; bar += 1) {
    const at = lead + bar * made.meter * beat;
    const root = way[bar % 4]!;
    const chord = [root, root + 2, root + 4];
    for (let b = 0; b < made.meter; b += made.meter === 3 ? 3 : 2)
      tone(key(b === 2 ? root + 4 : root, 36), at + b * beat + human(), beat * 1.7, 0.28, {
        attack: 0.01,
        decay: 0.7,
        tops: 6,
        fall: 1.2,
      });
    if (made.chords === 'pad')
      for (const s of chord)
        tone(key(s, 48), at + human(), beat * made.meter, 0.1, {
          attack: 0.12,
          decay: 6,
          tops: 12,
          fall: 1.1,
          waver: 0.003,
        });
    else if (made.chords === 'strum')
      for (let b = 0; b < made.meter; b += 1)
        chord.forEach((s, i) =>
          tone(key(s, 48), at + b * beat + i * 0.008 + human(), beat * 0.9, 0.09, {
            attack: 0.004,
            decay: 0.4,
            tops: 10,
            fall: 1.1,
          }),
        );
    else
      for (let half = 0; half < made.meter * 2; half += 1) {
        const when = at + (Math.floor(half / 2) + (half % 2 ? off : 0)) * beat + human();
        tone(key(chord[half % 3]!, 60), when, beat * 0.5, 0.1, {
          attack: 0.004,
          decay: 0.5,
          tops: 8,
          fall: 1.3,
        });
      }
    if (made.drums !== 'none')
      for (let b = 0; b < made.meter; b += 1) {
        const loud = made.drums === 'soft' ? 0.35 : 1;
        const t = at + b * beat;
        if (b === 0 || (made.meter === 4 && b === 2)) kick(t + human() / 2, 0.5 * loud);
        else noise(t + human() / 2, 0.06, 0.28 * loud, 1500);
        noise(t + human() / 2, 0.02, 0.12 * loud, 6000);
        if (made.drums !== 'soft') noise(t + off * beat + human() / 2, 0.02, 0.1 * loud, 6000);
      }
    if (made.voice)
      for (let t = 0; t < made.meter;) {
        const lengths =
          made.busy >= 2 ? [0.5, 0.5, 1] : made.busy >= 1 ? [0.5, 1, 1, 2] : [1, 2, 3];
        const length = Math.min(lengths[Math.floor(roll() * lengths.length)]!, made.meter - t);
        step = Math.max(4, Math.min(13, step + Math.floor(roll() * 5) - 2));
        // On the strong beats a tune mostly stands on a note of the chord.
        if (t % 2 === 0 && roll() < 0.7) step = chord[Math.floor(roll() * 3)]! + 7;
        const when = at + (Math.floor(t) + (t % 1 ? off : 0)) * beat + human() * 2;
        if (roll() > 0.12)
          tone(key(step, 60), when, length * beat * 0.92, 0.2, {
            attack: 0.05,
            decay: 4,
            tops: 14,
            fall: 1,
            waver: 0.012,
          });
        t += length;
      }
  }
  return through(made.through, worn(out, rate, roll), rate, roll);
}

/** What a needle adds: hiss, the hum of the mains, and about four specks of dust a second. */
function worn(out: Float32Array, rate: number, roll: () => number): Float32Array {
  for (let i = 0; i < out.length; i += 1)
    out[i]! += 0.004 * (roll() * 2 - 1) + 0.003 * Math.sin((2 * Math.PI * 50 * i) / rate);
  const long = Math.round(rate * 0.00045);
  for (let i = 0; i < out.length; i += Math.round((-Math.log(1 - roll()) / 4) * rate))
    for (let k = 0; k < long && i + k < out.length; k += 1)
      out[i + k]! += 0.05 * (roll() * 2 - 1) * (1 - k / long);
  return out;
}

/** Walls give the sound back a few times, and a small microphone hears neither the lowest nor the highest. */
const WALLS = [
  [0.013, 0.4],
  [0.029, 0.32],
  [0.047, 0.26],
  [0.071, 0.2],
  [0.113, 0.14],
  [0.17, 0.09],
  [0.26, 0.05],
] as const;

export function through(
  way: Made['through'],
  sound: Float32Array,
  rate: number,
  roll: () => number,
): Float32Array {
  if (way === 'file') return sound;
  const out = new Float32Array(sound);
  for (const [delay, gain] of WALLS) {
    const d = Math.round(delay * rate);
    for (let i = d; i < out.length; i += 1) out[i]! += gain * sound[i - d]!;
  }
  const a = Math.exp((-2 * Math.PI * 140) / rate);
  const b = Math.exp((-2 * Math.PI * 6500) / rate);
  let low = 0;
  let high = 0;
  for (let i = 0; i < out.length; i += 1) {
    low = a * low + (1 - a) * out[i]!;
    high = b * high + (1 - b) * (out[i]! - low);
    out[i] = high * 0.3 + 0.0006 * (roll() * 2 - 1);
  }
  return out;
}
