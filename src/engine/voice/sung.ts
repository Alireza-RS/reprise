// A passage as it was sung, held against the notes it was meant to be.
//
// A key on a piano is struck, and there is the note, at one moment and at one
// pitch. A voice arrives. It may slide up into a note, settle on it, waver,
// sink, and pass over into the next one without any moment at which the old
// note ends and the new one begins. So before a note can be judged it has to
// be cut out of the line, and that is most of the work here:
//
//  1. How far away from the written notes is the whole of it? Somebody who
//     sings an octave lower sings the same tune, and that is no mistake. One
//     who sings it all three semitones lower has the shape right and the key
//     wrong, which is another thing than getting twelve notes wrong.
//  2. How late is the whole of it?
//  3. Where does each note pass over into the next? Near its written moment,
//     and there where the line goes from being nearer to the one to being
//     nearer to the other, or where the voice comes in after a breath.
//
// Then each note is read where it had settled, not where it was on its way.

import { foldCents } from '../music/pitch';
import { rules } from '../rules';
import { lengthOf, middle, smoothed, stretches, type VoicePoint } from './line';

export interface SungTarget {
  /** When it starts, in ms from the beginning of the passage. */
  ms: number;
  /** How long it is written to last. */
  lengthMs: number;
  midi: number;
  /** What it is called in the key it is sung in. */
  name?: string;
}

export type SungOutcome = 'right' | 'low' | 'high' | 'missing';

export interface SungNote {
  outcome: SungOutcome;
  /** The height it was sung at, as a piano key with decimals. Null when it was not heard. */
  midi: number | null;
  /** Distance from the note asked for once the voice had settled, in cents. Below is negative. Null when it was not heard. */
  off: number | null;
  /** The part of the line that is this note, in ms. */
  from: number;
  to: number;
  /** How much of its written length was heard, 0 to 1. */
  heard: number;
  /** Where the voice came in, in cents from the note asked for, when it came in out of silence. */
  start: number | null;
  /** How long it took to settle, in ms. */
  settle: number | null;
  /** How far it strayed while it was held, on average, in cents. A quick waver does not count. Null for a short note. */
  wobble: number | null;
  /** How far a long note moved in its last part, in cents. Sinking is negative. */
  sag: number | null;
  /** How long after its written moment it began, in ms. Null when nothing in the line shows where it began. */
  late: number | null;
  /** Silence between this note and the one before, where none is written, in ms. */
  gap: number;
}

export interface Sung {
  notes: SungNote[];
  right: number;
  total: number;
  /** The whole of it was sung this many octaves away from where it is written. Not a mistake. */
  octaves: number;
  /** The tune was right and the key was not: the whole of it lay this many semitones away. */
  moved: number;
  /** The middle of all the distances, in cents: whether it lay low or high as a whole. */
  overall: number | null;
  /** How far the voice moved away from the key between the first note and the last, in cents. */
  drift: number | null;
  /** How late the whole of it was, in ms. */
  lag: number;
}

/** How far a note may begin from its written moment, at the most, in ms, and as a share of the shorter note beside it. */
const FREE = 350;
const FREE_SHARE = 0.45;
/** How late or early a whole passage may be and still be recognised, in ms. */
const FURTHEST_LAG = 1000;
/** A note heard for less than this share of its length, or for less than this many ms, was not sung. */
const LEAST_SHARE = 0.3;
const LEAST_MS = 70;
/** A distance in semitones beyond which a voice is simply not on the note. */
const FAR = 2;
/** From this far off, a whole passage is in another key and not a little low or high. In semitones. */
const OTHER_KEY = 0.75;

const sum = (values: readonly number[]) => values.reduce((total, x) => total + x, 0);

/** The place where most values lie within `width` of each other, and the share of them that does. */
function crowd(values: readonly number[], width: number): { at: number; share: number } {
  const sorted = [...values].sort((a, b) => a - b);
  let best = { from: 0, to: 0 };
  let from = 0;
  for (let to = 0; to < sorted.length; to += 1) {
    while (sorted[to]! - sorted[from]! > width) from += 1;
    if (to - from > best.to - best.from) best = { from, to };
  }
  const inside = sorted.slice(best.from, best.to + 1);
  return { at: middle(inside), share: inside.length / Math.max(1, sorted.length) };
}

/** The distance of every point from the note written at its moment, when the whole is taken to be `lag` ms late. */
function distances(
  points: readonly VoicePoint[],
  targets: readonly SungTarget[],
  lag: number,
): number[] {
  const out: number[] = [];
  let i = 0;
  for (const p of points) {
    const at = p.ms - lag;
    while (i < targets.length - 1 && targets[i + 1]!.ms <= at) i += 1;
    const target = targets[i]!;
    if (at >= target.ms && at < target.ms + target.lengthMs) out.push(p.midi - target.midi);
  }
  return out;
}

/** The lateness and the distance at which the most of the line lies on its notes. */
function place(points: readonly VoicePoint[], targets: readonly SungTarget[]) {
  let best = { lag: 0, by: 0, share: 0, worth: -1 };
  const try_ = (lag: number) => {
    const all = distances(points, targets, lag);
    if (all.length < 5) return;
    const { at, share } = crowd(all, 1);
    // A little is given to being on time: a held note fits at any lateness.
    const worth = (share * all.length) / points.length - Math.abs(lag) / 6000;
    if (worth > best.worth) best = { lag, by: at, share, worth };
  };
  // Somebody who comes in a whole beat late sings the same tune, late.
  for (let lag = -FURTHEST_LAG; lag <= FURTHEST_LAG; lag += 50) try_(lag);
  const { lag } = best;
  for (const near of [-40, -30, -20, -10, 10, 20, 30, 40]) try_(lag + near);
  return best;
}

interface Cut {
  ms: number;
  /** Whether something in the line shows it: the voice coming in, closing for a moment, or going to another height. */
  isSeen: boolean;
}

const share = (value: number, none: number, full: number) =>
  Math.max(0, Math.min(1, (value - none) / (full - none)));

/** The mean height, or loudness, of the line between two distances from a place in it, in ms. */
function meanAround(
  points: readonly VoicePoint[],
  k: number,
  from: number,
  to: number,
  what: 'midi' | 'level',
): number | null {
  const at = points[k]!.ms;
  const way = from < 0 || to < 0 ? -1 : 1;
  let total = 0;
  let count = 0;
  for (let i = way < 0 ? k - 1 : k; i >= 0 && i < points.length; i += way) {
    const by = points[i]!.ms - at;
    if (way < 0 ? by < from : by > to) break;
    if (way < 0 ? by > to : by < from) continue;
    total += points[i]![what];
    count += 1;
  }
  return count ? total / count : null;
}

/** A silence at least this long, in ms, is one: shorter ones are flickers of the reading. */
const SILENCE = 35;
/** How far around a place it is looked for what changes there, in ms. */
const AROUND = 110;

/** Whether the voice sounds without a break all around a place in the line. */
function soundsAround(points: readonly VoicePoint[], k: number): boolean {
  for (const way of [-1, 1])
    for (let i = k; points[i + way]; i += way) {
      if (Math.abs(points[i + way]!.ms - points[i]!.ms) > SILENCE) return false;
      if (Math.abs(points[i + way]!.ms - points[k]!.ms) > AROUND) break;
    }
  return true;
}

/** How clearly something new begins at a place in the line: 0 for nothing, 1 for a change of note, 2 after a silence. */
function newsAt(points: readonly VoicePoint[], k: number): number {
  const silence = points[k]!.ms - (points[k - 1]?.ms ?? -Infinity);
  const step = (near: number, far: number) => {
    const earlier = meanAround(points, k, -far, -near, 'midi');
    const later = meanAround(points, k, near, far, 'midi');
    return earlier === null || later === null ? 0 : Math.abs(later - earlier);
  };
  // Nothing begins as clearly as a voice that was silent. Whoever slides into a note from the
  // height of the one before has begun the new one where the voice is back, and not where it passes over.
  if (silence > SILENCE)
    return (
      Math.max(share(silence, 20, 80), share(step(0, silence + 60), 0.4, 1.4)) +
      share(silence, 40, 100)
    );
  // Close to a silence, what is new begins after it and not beside it.
  if (!soundsAround(points, k)) return 0;
  // From before the passing over to after it, and how steep it is right here.
  const passes = 0.7 * share(step(50, AROUND), 0.4, 1.4) + 0.3 * share(step(5, 35), 0.1, 0.8);
  // A consonant closes the mouth: for a moment it is quieter than before and after.
  const around = Math.min(
    meanAround(points, k, -100, -40, 'level') ?? 0,
    meanAround(points, k, 40, 100, 'level') ?? 0,
  );
  const here = meanAround(points, k, 0, 15, 'level') ?? 0;
  const closes = around > 0 ? share(1 - here / around, 0.25, 0.7) : 0;
  return Math.max(passes, closes);
}

/**
 * Where one note passes over into the next, both given as heights, within `free` ms of the
 * written moment. What counts most is that something changes there. A wrong note has its
 * beginning and end too, though it is no nearer to its own height than to its neighbour's.
 * After a breath a note may begin later than that, up to the moment `latest`.
 */
function cutBetween(
  points: readonly VoicePoint[],
  written: number,
  free: number,
  latest: number,
  before: number,
  after: number,
): Cut {
  const near = points.flatMap((p, i) => (Math.abs(p.ms - written) <= free ? [i] : []));
  const next = points.findIndex((p) => p.ms > written + free);
  const isBack = next > 0 && points[next]!.ms - points[next - 1]!.ms > SILENCE;
  if (isBack && points[next]!.ms <= latest) near.push(next);
  if (near.length === 0) return { ms: written, isSeen: false };
  const cost = (i: number, midi: number) => Math.min(FAR, Math.abs(points[i]!.midi - midi));
  /** With the cut before a point, those from there on belong to the later note. */
  let total = sum(near.map((i) => cost(i, after)));
  let best = { ms: written, cost: 0.5, news: 0 };
  for (const i of near) {
    const { ms } = points[i]!;
    const news = newsAt(points, i);
    const all = total / near.length + 0.5 * ((ms - written) / free) ** 2 - news;
    if (all < best.cost) best = { ms, cost: all, news };
    total += cost(i, before) - cost(i, after);
  }
  return { ms: best.ms, isSeen: best.news > 0.35 };
}

function readNote(
  points: readonly VoicePoint[],
  target: SungTarget,
  cut: Cut,
  height: number,
  lastBefore: number | null,
): SungNote {
  const pieces = stretches(points);
  const spacing =
    points.length > 1 ? middle(points.slice(1).map((p, i) => p.ms - points[i]!.ms)) : 0;
  const heardMs = sum(pieces.map((piece) => lengthOf(piece) + spacing));
  const heard = Math.min(1, heardMs / target.lengthMs);
  const from = points[0]?.ms ?? cut.ms;
  const to = points.at(-1)?.ms ?? cut.ms;
  const nothing = {
    midi: null,
    off: null,
    start: null,
    settle: null,
    wobble: null,
    sag: null,
    late: null,
    gap: 0,
  };
  if (heard < LEAST_SHARE || heardMs < LEAST_MS)
    return { outcome: 'missing', from, to, heard, ...nothing };
  const even = smoothed(points, 120);
  const cents = (p: VoicePoint) => foldCents((p.midi - height) * 100);
  const long = to - from;
  const inner = even.filter(
    (p) => p.ms >= from + Math.min(180, long * 0.35) && p.ms <= to - Math.min(60, long * 0.1),
  );
  const settledPart = inner.length >= 4 ? inner : even;
  const off = middle(settledPart.map(cents));
  const slow = long >= 500 ? smoothed(inner) : [];
  const settled = even.find(
    (p, i) =>
      Math.abs(cents(p) - off) <= 40 &&
      even.slice(i).every((q) => q.ms > p.ms + 120 || Math.abs(cents(q) - off) <= 50),
  );
  const silence = lastBefore === null ? Infinity : from - lastBefore;
  const end = even.filter((p) => p.ms >= to - long * 0.15);
  const within = rules().onNoteWithin;
  return {
    outcome: Math.abs(off) <= within ? 'right' : off < 0 ? 'low' : 'high',
    midi: middle(settledPart.map((p) => p.midi)),
    off,
    from,
    to,
    heard,
    start: silence > 60 ? middle(points.filter((p) => p.ms <= from + 50).map(cents)) : null,
    settle: settled ? settled.ms - from : null,
    wobble: slow.length
      ? sum(slow.map((p) => Math.abs(foldCents((p.midi - height) * 100) - off))) / slow.length
      : null,
    sag: long >= 700 ? middle(end.map(cents)) - off : null,
    late: cut.isSeen ? cut.ms - target.ms : null,
    gap: Number.isFinite(silence) ? Math.max(0, silence - spacing) : 0,
  };
}

/** The middle of the slopes between all pairs of notes: one wrong note does not tip it. */
function driftOf(notes: readonly SungNote[]): number | null {
  const sure = notes.filter((n) => n.off !== null && Math.abs(n.off) <= 150);
  if (sure.length < 5) return null;
  const slopes: number[] = [];
  for (let i = 0; i < sure.length; i += 1)
    for (let j = i + 1; j < sure.length; j += 1)
      if (sure[j]!.from > sure[i]!.from)
        slopes.push((sure[j]!.off! - sure[i]!.off!) / (sure[j]!.from - sure[i]!.from));
  return middle(slopes) * (sure.at(-1)!.from - sure[0]!.from);
}

/** Cuts the line into its notes, with the whole taken to lie `by` semitones away and to be `lag` ms late. */
function cutInto(
  points: readonly VoicePoint[],
  targets: readonly SungTarget[],
  by: number,
  heights: (target: SungTarget) => number,
  lag: number,
): SungNote[] {
  const cuts: Cut[] = [];
  for (const [i, target] of targets.entries()) {
    const written = target.ms + lag;
    const latest = written + Math.min(FREE, target.lengthMs * 0.7);
    const before = targets[i - 1];
    if (!before) {
      const first = points.find((p) => p.ms >= written - FREE);
      const isNear = !!first && first.ms <= latest;
      cuts.push({ ms: isNear ? first.ms : written, isSeen: isNear });
      continue;
    }
    const free = Math.min(FREE, FREE_SHARE * Math.min(before.lengthMs, target.lengthMs));
    // Where the note before began this one does not.
    const left = points.filter((p) => p.ms > cuts[i - 1]!.ms);
    cuts.push(cutBetween(left, written, free, latest, before.midi + by, target.midi + by));
  }
  let lastBefore: number | null = null;
  return targets.map((target, i) => {
    const next = targets[i + 1];
    const end = target.ms + target.lengthMs;
    const isJoined = !!next && next.ms - end < 60;
    const until = next ? cuts[i + 1]!.ms : end + lag + FREE;
    const mine = points.filter(
      (p) =>
        p.ms >= cuts[i]!.ms - 0.5 && p.ms < until - 0.5 && (isJoined || p.ms <= end + lag + FREE),
    );
    const before = targets[i - 1];
    const followsOn = !!before && target.ms - (before.ms + before.lengthMs) < 60;
    const note = readNote(mine, target, cuts[i]!, heights(target), lastBefore);
    if (mine.length > 0) lastBefore = mine.at(-1)!.ms;
    return followsOn ? note : { ...note, gap: 0 };
  });
}

/** What was sung, note by note. The times of the points count from the beginning of the passage. */
export function judgeSung(points: readonly VoicePoint[], targets: readonly SungTarget[]): Sung {
  const first = targets[0]?.ms ?? 0;
  const last = targets.at(-1);
  const end = last ? last.ms + last.lengthMs : 0;
  const found = place(points, targets);
  const inside = points.filter(
    (p) => p.ms >= first + found.lag - FREE && p.ms <= end + found.lag + FREE,
  );
  const octaves = Math.round(found.by / 12) || 0;
  const rest = found.by - 12 * octaves;
  const read = (moved: number, by: number) => {
    const notes = cutInto(
      inside,
      targets,
      by,
      (target) => target.midi + 12 * octaves + moved,
      found.lag,
    );
    return { notes, right: notes.filter((n) => n.outcome === 'right').length };
  };
  const isNear = Math.abs(rest) <= OTHER_KEY;
  let moved = 0;
  let { notes, right } = read(0, 12 * octaves + (isNear ? rest : 0));
  if (!isNear && targets.length >= 3) {
    // In another key only if it really is the same tune there, and was not one here.
    const there = read(Math.round(rest), found.by);
    if (there.right >= Math.max(3, targets.length * 0.6) && there.right > right * 2)
      [moved, notes, right] = [Math.round(rest), there.notes, there.right];
  }
  const offs = notes.flatMap((n) => (n.off === null ? [] : [n.off]));
  return {
    notes,
    right,
    total: targets.length,
    octaves,
    moved,
    overall: offs.length ? middle(offs) : null,
    drift: driftOf(notes),
    lag: found.lag,
  };
}
