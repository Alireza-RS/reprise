// Judges playing against the beat: which notes were on time, which were
// early or late and by how much, which were left out, and what was played
// that should not have been.
//
// "On time" needs a definition. Nobody lands exactly on a click; trained
// players scatter by a few hundredths of a second around it. So each written
// note gets a window of time around the moment it should start. A tap inside
// the window is a hit, and its distance from the centre is the timing error.
// The window is 110 ms either side for slow notes, unless the learner has set
// another (engine/rules), and narrows for quick ones, so that a tap can never
// belong to two notes at once.

import { rules } from '../rules';
import type { Grade } from '../schedule/scheduler';
import { isLittleBefore } from '../score/little';
import { gradeRun } from '../session/grade';
import { shortestGap, type Onset, type Timeline } from './timeline';

/** The window does not narrow below this for quick notes, unless a narrower one was asked for. In milliseconds. */
export const MIN_WINDOW_MS = 45;
/** Share of the gap between the two closest notes that the window may take up, either side. */
const WINDOW_SHARE = 0.4;
/** A stored calibration is doubted when a steady run sits this far from it. */
export const STALE_MS = 80;
/** Extra notes from the cable this soon after a right one belong to the same key press (a harmony effect). */
const COMPANION_MS = 50;

export function windowFor(onsets: readonly Pick<Onset, 'ms'>[]): number {
  const widest = rules().hitWindowMs;
  return Math.max(
    Math.min(MIN_WINDOW_MS, widest),
    Math.min(widest, shortestGap(onsets) * WINDOW_SHARE),
  );
}

/** Whether notes that scatter this much around their own middle are too uneven to pass as "good". */
export function isLoose(spread: number | null): boolean {
  return spread !== null && spread > rules().evenWithinMs;
}

export interface PlayedEvent {
  /** When it happened, in milliseconds from the passage's first bar line, as the input stamped it. */
  ms: number;
  /** midi, mic, screen, keys or pad. */
  source: string;
  /** The pitch, when the input knows one. */
  midi?: number;
  /** Microphone notes only: false while the note has not been held long enough to be certain of. */
  sure?: boolean;
  /** For a tap: the key it was made with, where it was one. (A tap has no pitch that could be wrong.) */
  key?: number;
}

export interface Hit {
  onset: number;
  /** Signed error in milliseconds after the input's usual offset is taken off. Negative is early. */
  error: number;
  source: string;
}

export interface WrongPitch {
  onset: number;
  got: number;
  error: number;
  source: string;
}

export interface Extra {
  ms: number;
  source: string;
  midi?: number;
  /** held: inside a note that should still be sounding. rest: in a silence. near: a second strike on a note already played. */
  where: 'held' | 'rest' | 'near';
  /** The note it fell inside or next to. */
  onset: number | null;
}

export interface MatchResult {
  windowMs: number;
  hits: Hit[];
  /** Notes with nothing in their window. */
  missed: number[];
  wrongPitch: WrongPitch[];
  extras: Extra[];
  /** Middle value of the hits' errors, and how widely they scatter around it. Null with too few hits. */
  medianError: number | null;
  spread: number | null;
  wrong: number;
  total: number;
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Scatter of values around their median, scaled so that for bell-shaped
 * data it equals the standard deviation. One wild value barely moves it.
 */
export function robustSpread(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const mid = median(values);
  return 1.4826 * median(values.map((v) => Math.abs(v - mid)));
}

/**
 * Matches what was played to what was written.
 * `offsets` holds, for each input, how late its events are usually stamped;
 * that much is taken off before comparing.
 */
export function matchPlayed(
  timeline: Pick<Timeline, 'onsets' | 'beatMs' | 'lengthMs'>,
  played: readonly PlayedEvent[],
  offsets: Readonly<Record<string, number | undefined>> = {},
): MatchResult {
  const { onsets, beatMs } = timeline;
  const windowMs = windowFor(onsets);
  const events = played
    .map((e) => ({ ...e, at: e.ms - (offsets[e.source] ?? 0) }))
    .sort((a, b) => a.at - b.at);
  const used = new Array<boolean>(events.length).fill(false);
  const hits: Hit[] = [];
  const missed: number[] = [];
  const wrongPitch: WrongPitch[] = [];
  const hitAt = new Map<number, { at: number; source: string }>();

  onsets.forEach((onset, i) => {
    let right = -1;
    let other = -1;
    events.forEach((e, j) => {
      if (used[j]) return;
      const d = Math.abs(e.at - onset.ms);
      if (d > windowMs) return;
      const samePitch = onset.midi === null || e.midi === undefined || e.midi === onset.midi;
      if (samePitch) {
        if (right < 0 || d < Math.abs(events[right]!.at - onset.ms)) right = j;
      } else if (e.sure !== false) {
        if (other < 0 || d < Math.abs(events[other]!.at - onset.ms)) other = j;
      }
    });
    if (right >= 0) {
      const e = events[right]!;
      used[right] = true;
      hits.push({ onset: i, error: e.at - onset.ms, source: e.source });
      hitAt.set(i, { at: e.at, source: e.source });
    } else if (other >= 0) {
      const e = events[other]!;
      used[other] = true;
      wrongPitch.push({ onset: i, got: e.midi!, error: e.at - onset.ms, source: e.source });
    } else {
      missed.push(i);
    }
  });

  const extras: Extra[] = [];
  events.forEach((e, j) => {
    if (used[j] || e.sure === false) return;
    // Taps during the count-in and after the last bar are not part of the passage.
    if (e.at < -windowMs || e.at > timeline.lengthMs) return;
    if (isLittleBefore({ midi: e.midi, ms: e.at }, onsets)) return;
    if (
      e.source === 'midi' &&
      [...hitAt.values()].some((h) => h.source === 'midi' && Math.abs(h.at - e.at) <= COMPANION_MS)
    )
      return;
    // Which note was it inside or next to?
    let before = -1;
    for (let i = 0; i < onsets.length; i += 1) if (onsets[i]!.ms <= e.at) before = i;
    const next = onsets[before + 1];
    let where: Extra['where'] = 'rest';
    let onset: number | null = null;
    if (next && next.ms - e.at <= windowMs) {
      where = 'near';
      onset = before + 1;
    } else if (before >= 0) {
      const o = onsets[before]!;
      onset = before;
      if (e.at - o.ms <= windowMs) where = 'near';
      else if (e.at < o.ms + o.beats * beatMs - windowMs / 2) where = 'held';
      else where = 'rest';
    }
    extras.push({
      ms: e.at,
      source: e.source,
      ...(e.midi !== undefined ? { midi: e.midi } : {}),
      where,
      onset,
    });
  });

  const errors = hits.map((h) => h.error);
  return {
    windowMs,
    hits,
    missed,
    wrongPitch,
    extras,
    medianError: errors.length > 0 ? median(errors) : null,
    spread: errors.length >= 3 ? robustSpread(errors) : null,
    wrong: missed.length + wrongPitch.length + extras.length,
    total: onsets.length,
  };
}

export interface ShiftEstimate {
  /** How far, on the whole, the taps sat from the notes. Positive is late. */
  shift: number;
  spread: number;
  n: number;
}

/**
 * The single shift that best lines a run of taps up with the notes, found
 * from the run itself. It is only looked for within `rangeMs`, which must
 * stay under half the gap between notes: beyond that, "every tap late"
 * cannot be told from "every tap early".
 */
export function estimateShift(
  onsetMs: readonly number[],
  tapMs: readonly number[],
  rangeMs: number,
): ShiftEstimate | null {
  if (onsetMs.length === 0 || tapMs.length === 0) return null;
  const sorted = [...onsetMs].sort((a, b) => a - b);
  const nearest = (t: number): number => {
    let lo = 0;
    let hi = sorted.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]! < t) lo = mid + 1;
      else hi = mid;
    }
    const after = sorted[lo]!;
    const before = sorted[Math.max(0, lo - 1)]!;
    return Math.abs(t - before) <= Math.abs(after - t) ? t - before : t - after;
  };
  let shift = 0;
  let diffs: number[] = [];
  for (let pass = 0; pass < 3; pass += 1) {
    const limit = pass === 0 ? rangeMs : Math.max(40, rangeMs / 2);
    diffs = tapMs.map((t) => nearest(t - shift)).filter((d) => Math.abs(d) <= limit);
    if (diffs.length < 3) return null;
    shift += median(diffs);
  }
  return { shift, spread: robustSpread(diffs), n: diffs.length };
}

export interface OffsetChoice {
  /** Milliseconds taken off this input's times before judging. */
  offset: number;
  /**
   * stored: the input's calibration was used.
   * run: the run's own middle was used, so the run was judged on evenness.
   * none: nothing to go on; times were taken as stamped.
   */
  basis: 'stored' | 'run' | 'none';
  /** True when a calibration exists but a steady run sat far from it: the sound path has probably changed. */
  stale: boolean;
  estimate: ShiftEstimate | null;
}

export function chooseOffset(
  stored: number | undefined,
  estimate: ShiftEstimate | null,
): OffsetChoice {
  if (stored !== undefined) {
    if (
      estimate &&
      estimate.n >= 6 &&
      estimate.spread <= 40 &&
      Math.abs(estimate.shift - stored) > STALE_MS
    )
      return { offset: estimate.shift, basis: 'run', stale: true, estimate };
    return { offset: stored, basis: 'stored', stale: false, estimate };
  }
  if (estimate && estimate.n >= 4)
    return { offset: estimate.shift, basis: 'run', stale: false, estimate };
  return { offset: 0, basis: 'none', stale: false, estimate };
}

/** Something the pattern of errors says, beyond the count of them. */
export type TimingNote =
  /** The note after a long note came in early, or a whole beat early: the long note was not counted through. */
  | { kind: 'long-cut-short'; count: number; of: number; beats: number }
  | { kind: 'tapped-in-rest'; count: number }
  | { kind: 'tapped-held-note'; count: number }
  /** Taps sat ahead of or behind the beat as a whole (only meaningful against a stored calibration). */
  | { kind: 'ahead' | 'behind'; ms: number }
  | { kind: 'uneven'; spread: number };

export interface RunJudgement {
  match: MatchResult;
  offsets: Record<string, OffsetChoice>;
  correct: boolean;
  grade: Grade;
  /** The input most of the playing came through. */
  source: string;
  notes: TimingNote[];
}

export interface JudgeOptions {
  /** Usual offset of each input, from calibration. */
  stored?: Readonly<Record<string, number | undefined>>;
  /** Cable notes below this key belong to the left hand and are left out of the melody. */
  ignoreBelow?: number;
}

/** Reads the pattern in a run's errors. */
export function timingNotes(
  timeline: Pick<Timeline, 'onsets' | 'beatMs'>,
  match: MatchResult,
  calibrated: boolean,
): TimingNote[] {
  const notes: TimingNote[] = [];
  const { onsets } = timeline;
  const errorOf = new Map(match.hits.map((h) => [h.onset, h.error]));

  // After a long note: early by a clear margin, or replaced by a tap inside the long note.
  const afterLong = onsets.map((o, i) => ({ o, i })).filter(({ o }) => o.previousBeats >= 2);
  if (afterLong.length > 0) {
    const others = match.hits.filter((h) => onsets[h.onset]!.previousBeats < 2).map((h) => h.error);
    const usual = others.length > 0 ? median(others) : 0;
    let cut = 0;
    let longest = 0;
    for (const { o, i } of afterLong) {
      const error = errorOf.get(i);
      const early = error !== undefined && error - usual <= -45;
      const jumped =
        error === undefined && match.extras.some((x) => x.where === 'held' && x.onset === i - 1);
      if (early || jumped) {
        cut += 1;
        longest = Math.max(longest, o.previousBeats);
      }
    }
    if (cut >= 2 || (cut === 1 && afterLong.length === 1))
      notes.push({ kind: 'long-cut-short', count: cut, of: afterLong.length, beats: longest });
  }

  const inRest = match.extras.filter((x) => x.where === 'rest').length;
  if (inRest > 0) notes.push({ kind: 'tapped-in-rest', count: inRest });
  const inHeld = match.extras.filter((x) => x.where === 'held').length;
  if (inHeld > 0 && !notes.some((n) => n.kind === 'long-cut-short'))
    notes.push({ kind: 'tapped-held-note', count: inHeld });

  if (calibrated && match.medianError !== null && match.hits.length >= 4) {
    if (match.medianError <= -45) notes.push({ kind: 'ahead', ms: -match.medianError });
    else if (match.medianError >= 45) notes.push({ kind: 'behind', ms: match.medianError });
  }
  if (match.spread !== null && isLoose(match.spread))
    notes.push({ kind: 'uneven', spread: match.spread });
  return notes;
}

/** Judges one run of a timed passage: matching, the offset used for each input, the mark, and what the errors say. */
export function judgeRun(
  timeline: Timeline,
  played: readonly PlayedEvent[],
  options: JudgeOptions = {},
): RunJudgement {
  const stored = options.stored ?? {};
  const melody = played.filter(
    (e) =>
      !(options.ignoreBelow !== undefined && e.midi !== undefined && e.midi < options.ignoreBelow),
  );
  const onsetMs = timeline.onsets.map((o) => o.ms);
  const range = Math.min(250, shortestGap(timeline.onsets) * 0.45);
  const offsets: Record<string, OffsetChoice> = {};
  const counts = new Map<string, number>();
  for (const e of melody) counts.set(e.source, (counts.get(e.source) ?? 0) + 1);
  for (const source of counts.keys()) {
    const taps = melody.filter((e) => e.source === source && e.sure !== false).map((e) => e.ms);
    offsets[source] = chooseOffset(stored[source], estimateShift(onsetMs, taps, range));
  }
  const match = matchPlayed(
    timeline,
    melody,
    Object.fromEntries(Object.entries(offsets).map(([s, c]) => [s, c.offset])),
  );
  const base = gradeRun(match.wrong, match.total);
  let grade = base.grade;
  if (base.correct && grade === 3 && isLoose(match.spread)) grade = 2;
  let source = 'pad';
  let most = 0;
  for (const [s, n] of counts) {
    if (n > most) {
      most = n;
      source = s;
    }
  }
  const calibrated = offsets[source]?.basis === 'stored';
  return {
    match,
    offsets,
    correct: base.correct && match.total > 0,
    grade: match.total > 0 ? grade : 1,
    source,
    notes: timingNotes(timeline, match, calibrated),
  };
}
