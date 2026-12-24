// One note, held: how long, how high, how steady, and how it was reached.

import { foldCents } from '../music/pitch';
import { rules } from '../rules';
import { lengthOf, middle, smoothed, stretches, type VoicePoint } from './line';

/** The last part of a breath, in ms, in which a note may begin to sink. */
const LAST = 700;

export interface Waver {
  /** Waves a second. */
  rate: number;
  /** How far it goes to either side, in cents. */
  cents: number;
}

export interface Held {
  /** From the first to the last sound of the breath, in ms. */
  ms: number;
  /** The note itself, as a piano key with decimals. */
  midi: number;
  /** Time from the first sound until the voice stayed near the note, in ms. */
  settleMs: number;
  /** How far the voice was from the note when it came in, in cents. Below is negative. */
  startCents: number;
  /** How far it strayed from the note while it was held, on average, in cents. */
  wobble: number;
  /** How far it moved in the last moments, in cents. Sinking is negative. */
  sag: number;
  /** A regular, quick waver around the note, where there is one. */
  waver: Waver | null;
}

/** The longest sound made on one breath. */
export function longestBreath(points: readonly VoicePoint[]): VoicePoint[] {
  return stretches(points).reduce<VoicePoint[]>(
    (best, one) => (lengthOf(one) > lengthOf(best) ? one : best),
    [],
  );
}

/** How long the voice sounded in all, in ms, whatever silences lie between. */
export const soundingFor = (points: readonly VoicePoint[]): number =>
  stretches(points).reduce((sum, one) => sum + lengthOf(one), 0);

/** The voice has been silent for so long, in ms, that the breath is over. */
export const hasStopped = (points: readonly VoicePoint[], now: number, after = 700): boolean =>
  points.length > 0 && now - points.at(-1)!.ms > after;

/** Looks for waves of a steady size, four to eight in a second. */
function waverIn(points: readonly VoicePoint[], even: readonly VoicePoint[]): Waver | null {
  const seconds = lengthOf(points) / 1000;
  if (seconds < 0.8) return null;
  const off = points.map((p, i) => (p.midi - even[i]!.midi) * 100);
  let crossings = 0;
  for (let i = 1; i < off.length; i += 1) if (off[i - 1]! < 0 !== off[i]! < 0) crossings += 1;
  const rate = crossings / 2 / seconds;
  // Of a wave that swings evenly to both sides, the mean distance is two pi-ths of the furthest.
  const cents = (off.reduce((sum, x) => sum + Math.abs(x), 0) / off.length) * (Math.PI / 2);
  return rate >= 4 && rate <= 8 && cents >= 15 ? { rate, cents } : null;
}

/** What one held sound was like. Null for one too short to say anything about. */
export function heldNote(points: readonly VoicePoint[]): Held | null {
  const ms = lengthOf(points);
  if (points.length < 12 || ms < 250) return null;
  const from = points[0]!.ms;
  const even = smoothed(points);
  // The note is where the voice was in the middle of it, neither while it came in nor while it went out.
  const inner = even.filter((p) => p.ms >= from + ms * 0.25 && p.ms <= from + ms * 0.85);
  const midi = middle(inner.map((p) => p.midi));
  const cents = (p: VoicePoint) => (p.midi - midi) * 100;
  // Settled: from here on it stays near, for a quarter of a second at the least.
  let settled = even.findIndex(
    (p, i) =>
      Math.abs(cents(p)) <= 30 &&
      even.slice(i).every((q) => q.ms > p.ms + 250 || Math.abs(cents(q)) <= 40),
  );
  if (settled < 0) settled = even.length - 1;
  const settleMs = even[settled]!.ms - from;
  const lasts = Math.min(LAST, ms * 0.3);
  const held = even.slice(settled).filter((p) => p.ms <= from + ms - lasts);
  const end = even.filter((p) => p.ms >= from + ms - Math.min(250, ms * 0.15));
  return {
    ms,
    midi,
    settleMs,
    startCents: middle(points.filter((p) => p.ms <= from + 60).map(cents)),
    wobble: held.length ? held.reduce((sum, p) => sum + Math.abs(cents(p)), 0) / held.length : 0,
    sag: middle(end.map(cents)),
    waver: waverIn(points.slice(settled), even.slice(settled)),
  };
}

/** How far a sung note is from the one asked for, in cents. The same name in another octave counts as the same note. */
export const missBy = (midi: number, target: number): number => foldCents((midi - target) * 100);

/**
 * How long the voice has been on a note without a break, in ms, up to now.
 * What a learner watches while finding a note: it grows while the line stays
 * inside the band and starts again when it leaves.
 */
export function timeOn(
  points: readonly VoicePoint[],
  target: number,
  now: number,
  within = rules().onNoteWithin,
): number {
  const [last] = stretches(points).slice(-1);
  if (!last || now - last.at(-1)!.ms > 200) return 0;
  const even = smoothed(last, 120);
  let i = even.length;
  while (i > 0 && Math.abs(missBy(even[i - 1]!.midi, target)) <= within) i -= 1;
  return i === even.length ? 0 : even.at(-1)!.ms - even[i]!.ms;
}
