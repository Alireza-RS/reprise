// A finger on a table: the sound of a rhythm that has no notes. It is a short
// piece of noise with a little body beneath it, so nobody hears a tune in it.

import { audio, output } from './engine';

/** How long the noise is, in seconds. */
export const TAP_SECONDS = 0.0715;

let noise: { ctx: BaseAudioContext; buffer: AudioBuffer } | null = null;

/** Always the same one: numbers without a pattern that die away fast. */
function noiseOf(ctx: BaseAudioContext): AudioBuffer {
  if (noise?.ctx === ctx) return noise.buffer;
  const length = Math.round(TAP_SECONDS * ctx.sampleRate);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 11;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    const t = i / ctx.sampleRate;
    samples[i] = (seed / 1073741823.5 - 1) * Math.min(1, t / 0.001) * Math.exp(-t / 0.013);
  }
  noise = { ctx, buffer };
  return buffer;
}

/** One tap: how hard, from 0 to 1, and with the flat hand or with the tip of a finger. */
export function tap(when: number, gain: number, isHand: boolean, target: AudioNode = output()) {
  const ctx = audio();
  const source = ctx.createBufferSource();
  source.buffer = noiseOf(ctx);
  // The hand is slower than a finger, and what it hits sounds deeper.
  source.playbackRate.value = isHand ? 0.7 : 1;
  const wood = ctx.createBiquadFilter();
  wood.type = 'bandpass';
  wood.frequency.value = isHand ? 420 : 1500;
  wood.Q.value = 0.9;
  const level = ctx.createGain();
  // The deeper one lets less of the noise through.
  level.gain.value = gain * (isHand ? 5 : 2.6);
  source.connect(wood).connect(level).connect(target);
  source.start(when);
}
