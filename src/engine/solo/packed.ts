// The line of a solo as a small file: three bytes for every moment. Ten
// minutes of singing are 360 thousand bytes that way, which is less than half
// a minute of the sound itself.

import type { VoicePoint } from '../voice/line';
import { STEP } from './fine';

/**
 * With which ear a line was made. All of them are written in the same way, but one that an older ear has made
 * is made anew where the recording is still there. (2: it is no longer led astray by a room that rings on.)
 */
const EAR = 2;
/** Bytes for the ear, and for each moment. */
const HEAD = 1;
const EACH = 3;
/** Loudness goes in steps of so many decibels, down from the loudest there can be. */
const DECIBELS = 0.35;

export function packLine(line: readonly VoicePoint[]): Uint8Array<ArrayBuffer> {
  const count = line.length > 0 ? Math.round(line.at(-1)!.ms / STEP) + 1 : 0;
  const bytes = new Uint8Array(HEAD + count * EACH);
  bytes[0] = EAR;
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

/** Whether an ear has made it that is no longer the best there is. */
export const isDated = (bytes: Uint8Array): boolean => bytes[0] !== EAR;

/** Null where this is no line. */
export function unpackLine(bytes: Uint8Array): VoicePoint[] | null {
  const [ear = 0] = bytes;
  if (ear < 1 || ear > EAR || (bytes.length - HEAD) % EACH !== 0) return null;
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
