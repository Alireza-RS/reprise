// Measures how late (or early) an input's events arrive, so that timing
// marks are fair.
//
// Two different things get measured, and they must not be confused:
//
//  - Tapping along to clicks gives the usual gap between the click and the
//    tap as the app stamps it. That gap mixes the device's delay with the
//    person: people tapping to a steady click tend to land a little ahead of
//    it. So this number describes one person on one device. It is the right
//    thing to subtract when judging that person's timing against their own
//    normal, and the wrong thing to call "the device's latency".
//
//  - The loopback check plays clicks through the speakers and times their
//    arrival at the microphone. No person is involved, so this is the
//    device's round trip: the time for sound to leave and come back in.

import { median, robustSpread } from './match';

/**
 * Inputs that reach the app the same way share one measurement:
 *  - touch: a tap or click on the screen (the tap button, the on-screen keys)
 *  - keys: the computer keyboard
 *  - midi: the keyboard cable
 *  - mic: anything heard through the microphone
 */
export type CalKind = 'touch' | 'keys' | 'midi' | 'mic';

export function calKind(source: string): CalKind {
  if (source === 'keys' || source === 'midi' || source === 'mic') return source;
  return 'touch';
}

/** The first few clicks are for finding the beat; they are not measured. */
export const CALIBRATION_SKIP = 4;
/** Fewest matched taps that give a number worth keeping. */
export const CALIBRATION_MIN = 8;
/** Taps scattered more widely than this (in ms) are too uneven to calibrate from. */
export const CALIBRATION_MAX_SPREAD = 60;

export type TapAlongResult =
  | { ok: true; offset: number; spread: number; n: number }
  | { ok: false; reason: 'too-few' | 'uneven'; n: number; spread: number };

/**
 * The usual gap from click to tap, from one go at tapping along.
 * Times are in milliseconds on one clock. A positive offset means the taps
 * arrive after the clicks.
 */
export function tapAlong(
  clickMs: readonly number[],
  tapMs: readonly number[],
  options: { skip?: number; min?: number } = {},
): TapAlongResult {
  const skip = options.skip ?? CALIBRATION_SKIP;
  const min = options.min ?? CALIBRATION_MIN;
  const gaps: number[] = [];
  for (let i = 1; i < clickMs.length; i += 1) gaps.push(clickMs[i]! - clickMs[i - 1]!);
  const reach = gaps.length > 0 ? median(gaps) * 0.45 : 250;
  const diffs: number[] = [];
  const taken = new Set<number>();
  clickMs.forEach((click, index) => {
    if (index < skip) return;
    let best = -1;
    tapMs.forEach((tap, j) => {
      if (taken.has(j) || Math.abs(tap - click) > reach) return;
      if (best < 0 || Math.abs(tap - click) < Math.abs(tapMs[best]! - click)) best = j;
    });
    if (best >= 0) {
      taken.add(best);
      diffs.push(tapMs[best]! - click);
    }
  });
  const spread = robustSpread(diffs);
  if (diffs.length < min) return { ok: false, reason: 'too-few', n: diffs.length, spread };
  if (spread > CALIBRATION_MAX_SPREAD)
    return { ok: false, reason: 'uneven', n: diffs.length, spread };
  return { ok: true, offset: median(diffs), spread, n: diffs.length };
}

export type LoopbackResult =
  | { ok: true; delay: number; spread: number; n: number }
  | { ok: false; reason: 'not-heard' | 'unstable'; n: number; spread: number };

/**
 * The round trip of sound out of the speakers and back in through the
 * microphone: for each click played, the first time the click's own pitch
 * was heard after it.
 */
export function loopback(
  clickMs: readonly number[],
  heardMs: readonly number[],
  options: { maxDelayMs?: number; maxSpread?: number } = {},
): LoopbackResult {
  const maxDelay = options.maxDelayMs ?? 500;
  const maxSpread = options.maxSpread ?? 15;
  const heard = [...heardMs].sort((a, b) => a - b);
  const delays: number[] = [];
  clickMs.forEach((click, index) => {
    const next = clickMs[index + 1] ?? Infinity;
    const until = Math.min(click + maxDelay, next - 5);
    const first = heard.find((t) => t >= click - 5 && t < until);
    if (first !== undefined) delays.push(first - click);
  });
  const spread = robustSpread(delays);
  if (delays.length < Math.max(3, Math.ceil(clickMs.length * 0.6)))
    return { ok: false, reason: 'not-heard', n: delays.length, spread };
  if (spread > maxSpread) return { ok: false, reason: 'unstable', n: delays.length, spread };
  return { ok: true, delay: median(delays), spread, n: delays.length };
}
