// Where a whole piece is played: a small room around it, and a hand on the desk
// that turns it down for a moment where many notes come at once, so that nothing
// crackles. Single notes do without: they have to come at once.

import { audio, output } from './engine';

/** How long the room rings, in seconds, and how much of it is heard. */
const RINGS = 1.3;
const SHARE = 0.2;

let made: { ctx: BaseAudioContext; into: GainNode } | null = null;

/** The answer of a room to a clap: ever fewer echoes, the high ones gone first. The two sides differ, or it would stand in the middle of the head. */
function roomOf(ctx: BaseAudioContext): AudioBuffer {
  const length = Math.round(RINGS * ctx.sampleRate);
  const room = ctx.createBuffer(2, length, ctx.sampleRate);
  // A simple row of numbers without a pattern, the same each time.
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  let power = 0;
  for (const side of [0, 1]) {
    const samples = room.getChannelData(side);
    let dark = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      dark += (0.5 - 0.42 * t) * (next() - dark);
      samples[i] = dark * Math.exp(-5.5 * t) * Math.min(1, i / (0.012 * ctx.sampleRate));
      power += samples[i]! ** 2;
    }
  }
  const even = 1 / Math.sqrt(power / 2);
  for (const side of [0, 1]) {
    const samples = room.getChannelData(side);
    for (let i = 0; i < length; i += 1) samples[i]! *= even;
  }
  return room;
}

/** Where the notes of a whole piece go. */
export function stage(): AudioNode {
  const ctx = audio();
  if (made?.ctx === ctx) return made.into;
  const into = ctx.createGain();
  const desk = ctx.createDynamicsCompressor();
  desk.threshold.value = -16;
  desk.knee.value = 12;
  desk.ratio.value = 4;
  desk.attack.value = 0.004;
  desk.release.value = 0.2;
  const room = ctx.createConvolver();
  room.normalize = false;
  room.buffer = roomOf(ctx);
  const share = ctx.createGain();
  share.gain.value = SHARE;
  into.connect(desk).connect(output());
  into.connect(room).connect(share).connect(output());
  made = { ctx, into };
  return into;
}
