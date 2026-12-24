// Forty seconds of music made up for the lessons, of which everything is
// known: a plucked pattern over a bass and soft drums, and after fifteen
// seconds the trumpets come in, and the drums get busy. It is worked out
// sample by sample, so that the app can listen to it with the same code that
// listens to records.

import { dice } from '../../engine/random';

export const PIECE = {
  rate: 22_050,
  bpm: 96,
  /** Home is G, and the first chord is not. */
  pc: 7,
  mode: 'major',
  /** The trumpets come in with the seventh bar. */
  trumpets: 15,
  seconds: 40,
} as const;

/** One chord a bar, and round again: C, G, D, G. The lowest note comes first. */
const CHORDS = [
  [48, 52, 55],
  [43, 47, 50],
  [50, 54, 57],
  [43, 47, 50],
] as const;
/** What the trumpets play over one round: from which half beat, how many half beats long, which piano key. */
const TUNE = [
  [0, 3, 67],
  [3, 1, 69],
  [4, 4, 72],
  [8, 3, 71],
  [11, 1, 69],
  [12, 4, 67],
  [16, 2, 69],
  [18, 2, 66],
  [20, 4, 69],
  [24, 3, 71],
  [27, 1, 69],
  [28, 4, 67],
] as const;

interface Colour {
  /** How many overtones there are, counting the lowest, and how fast they get weaker upwards. */
  tops: number;
  fall: number;
  /** Seconds until it is at its loudest, and until it has died down to a third. */
  attack: number;
  decay: number;
}
const BASS: Colour = { tops: 5, fall: 1.4, attack: 0.008, decay: 0.8 };
const PLUCKED: Colour = { tops: 7, fall: 1.3, attack: 0.004, decay: 0.45 };
const TRUMPET: Colour = { tops: 16, fall: 0.75, attack: 0.03, decay: 60 };

/** The first `seconds` of the piece. */
export function makePiece(seconds: number = PIECE.seconds): Float32Array {
  const { rate, trumpets } = PIECE;
  const beat = 60 / PIECE.bpm;
  const out = new Float32Array(Math.round(seconds * rate));
  const roll = dice(3);

  const tone = (midi: number, from: number, length: number, gain: number, colour: Colour) => {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const start = Math.round(from * rate);
    const count = Math.min(out.length - start, Math.round(length * rate));
    for (let h = 1; h <= colour.tops && h * hz < rate * 0.45; h += 1) {
      // A point that goes round, a little nearer to the middle each time: its height is the vibration.
      const angle = (2 * Math.PI * h * hz) / rate;
      // The high ones of a plucked string die first.
      const less = Math.exp(-(1 + 0.3 * (h - 1)) / (colour.decay * rate));
      const [across, up] = [Math.cos(angle) * less, Math.sin(angle) * less];
      let [x, y] = [gain / h ** colour.fall, 0];
      for (let i = 0; i < count; i += 1) {
        out[start + i]! += y * Math.min(1, i / rate / colour.attack, (count - i) / rate / 0.02);
        const next = x * across - y * up;
        y = x * up + y * across;
        x = next;
      }
    }
  };
  const thump = (from: number) => {
    const start = Math.round(from * rate);
    let phase = 0;
    for (let i = 0; i < Math.min(out.length - start, 0.25 * rate); i += 1) {
      const t = i / rate;
      phase += (2 * Math.PI * (48 + 70 * Math.exp(-t / 0.03))) / rate;
      out[start + i]! += 0.28 * Math.exp(-t / 0.07) * Math.sin(phase);
    }
  };
  const brush = (from: number, gain: number) => {
    const start = Math.round(from * rate);
    let last = 0;
    for (let i = 0; i < Math.min(out.length - start, 0.12 * rate); i += 1) {
      const white = roll() * 2 - 1;
      out[start + i]! += gain * Math.exp(-i / rate / 0.03) * (white - last);
      last = white;
    }
  };

  for (let half = 0; half * beat * 0.5 < seconds; half += 1) {
    const at = half * beat * 0.5;
    const chord = CHORDS[Math.floor(half / 8) % 4]!;
    if (half % 4 === 0) tone(chord[0] - 12, at, 1.9 * beat, 0.2, BASS);
    tone(chord[[0, 1, 2, 1][half % 4]!]! + 12, at, 0.9 * beat, 0.1, PLUCKED);
    if (half % 4 === 0) thump(at);
    if (half % 4 === 2) brush(at, 0.08);
    if (at < trumpets) continue;
    brush(at + beat * 0.25, 0.1);
    for (const [from, long, midi] of TUNE)
      if (from === half % 32)
        for (const below of [0, 12])
          tone(midi - below, at, long * 0.46 * beat, below ? 0.06 : 0.12, TRUMPET);
  }
  return out;
}
