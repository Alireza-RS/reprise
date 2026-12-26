// Sound that the tests make up for themselves, so that none of them needs a recording of anybody's.

import { dice } from '../src/engine/random';

/**
 * Eight bars of a beat: a bass drum on one and three, a snare of hiss on two
 * and four, and a hi-hat on every eighth. The file is exactly its bars.
 */
export function madeUpBeat(bpm: number, rate = 22_050): Float32Array {
  const beat = 60 / bpm;
  const sound = new Float32Array(Math.round(32 * beat * rate));
  const roll = dice(7);
  const put = (at: number, long: number, of: (t: number) => number) => {
    const from = Math.round(at * rate);
    for (let k = 0; k < long * rate && from + k < sound.length; k += 1)
      sound[from + k]! += of(k / rate);
  };
  for (let k = 0; k < 32; k += 1) {
    if (k % 2 === 0)
      put(k * beat, 0.16, (t) => 0.8 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 22));
    else put(k * beat, 0.1, (t) => 0.5 * (roll() * 2 - 1) * Math.exp(-t * 35));
    for (const half of [0, 0.5])
      put((k + half) * beat, 0.02, (t) => 0.12 * (roll() * 2 - 1) * Math.exp(-t * 200));
  }
  return sound;
}
