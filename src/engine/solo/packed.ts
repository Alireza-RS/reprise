// The line of a solo as a small file: three bytes for every moment. Ten
// minutes of singing are 360 thousand bytes that way, which is less than half
// a minute of the sound itself.

import type { VoicePoint } from '../voice/line';
import { STEP } from './fine';

/** Which way of reading and writing a line this is. A line that was made another way is made anew, where it can be. */
const WAY = 1;
/** Bytes for the way, and for each moment. */
const HEAD = 1;
const EACH = 3;
/** Loudness goes in steps of so many decibels, down from the loudest there can be. */
const DECIBELS = 0.35;

export function packLine(line: readonly VoicePoint[]): Uint8Array<ArrayBuffer> {
  const count = line.length > 0 ? Math.round(line.at(-1)!.ms / STEP) + 1 : 0;
  const bytes = new Uint8Array(HEAD + count * EACH);
  bytes[0] = WAY;
  for (const { ms, midi, level } of line) {
    const at = HEAD + Math.round(ms / STEP) * EACH;
    // In hundredths of a half step. Nothing at all stands for silence.
    const height = Math.max(1, Math.round(midi * 100));
    bytes[at] = height >> 8;
    bytes[at + 1] = height & 255;
    const down = (-20 * Math.log10(Math.max(level, 1e-6))) / DECIBELS;
    bytes[at + 2] = 255 - Math.min(255, Math.max(0, Math.round(down)));
  }
  return bytes;
}

/** Null where it was written another way. */
export function unpackLine(bytes: Uint8Array): VoicePoint[] | null {
  if (bytes[0] !== WAY || (bytes.length - HEAD) % EACH !== 0) return null;
  const line: VoicePoint[] = [];
  for (let at = HEAD, k = 0; at < bytes.length; at += EACH, k += 1) {
    const height = 256 * bytes[at]! + bytes[at + 1]!;
    if (height > 0)
      line.push({
        ms: k * STEP,
        midi: height / 100,
        level: 10 ** (((bytes[at + 2]! - 255) * DECIBELS) / 20),
      });
  }
  return line;
}
