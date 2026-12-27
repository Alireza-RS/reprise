// A plain tone that follows a line up and down.
//
// Of a record that was heard through the microphone only the line is kept.
// This is how the line can be heard again: no voice, and it does not pretend to
// be one. It is as soft as a flute, and has just enough overtones that the ear
// is sure of its height.

import { midiToHz } from '../music/pitch';
import { stretches, type VoicePoint } from '../voice/line';
import { STEP } from './fine';

/** How strong the first overtones are beside the lowest vibration. */
const OVERTONES = [1, 0.28, 0.1, 0.04] as const;
/** What is quieter than the loudest by this share is drawn nearer to it: the tone is for the height, not for the drama. */
const EVEN = 0.5;
/** It comes and goes within so many ms. */
const EDGE = 12;
/** Points no further apart than this belong together, in ms. */
const JOINED = 13;

/** The sound of a line that takes so many seconds. It is slower already where its times are. */
export function toneOf(line: readonly VoicePoint[], seconds: number, hz: number): Float32Array {
  const out = new Float32Array(Math.ceil(seconds * hz));
  const most = Math.max(
    1e-6,
    ...stretches(line, JOINED).map((one) => Math.max(...one.map(({ level }) => level))),
  );
  const edge = (EDGE / 1000) * hz;
  for (const points of stretches(line, Math.max(JOINED, 2.6 * STEP))) {
    if (points.length < 3) continue;
    const from = (points[0]!.ms / 1000) * hz;
    const to = (points.at(-1)!.ms / 1000) * hz;
    let turn = 0;
    let k = 0;
    for (let n = Math.ceil(from); n < Math.min(out.length, to); n += 1) {
      const ms = (n / hz) * 1000;
      while (k < points.length - 2 && points[k + 1]!.ms <= ms) k += 1;
      const [a, b] = [points[k]!, points[k + 1]!];
      const share = Math.min(1, Math.max(0, (ms - a.ms) / (b.ms - a.ms)));
      turn += (2 * Math.PI * midiToHz(a.midi + share * (b.midi - a.midi))) / hz;
      const loud = ((a.level + share * (b.level - a.level)) / most) ** EVEN;
      const ends = Math.min(1, (n - from) / edge, (to - n) / edge);
      let sum = 0;
      for (const [i, strong] of OVERTONES.entries()) sum += strong * Math.sin((i + 1) * turn);
      out[n] = 0.4 * loud * ends * sum;
    }
  }
  return out;
}
