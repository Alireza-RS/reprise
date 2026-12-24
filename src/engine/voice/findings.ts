// What a sung passage shows, beyond which notes were right.
//
// Twelve notes marked wrong are no help. What helps is the one thing behind
// them: the whole was in another key, or the jumps came out too short, or long
// notes sink when the breath runs low. Each finding is counted from the notes
// (never guessed), and names the skill underneath it. At most three are given,
// the one that explains most first.

import { middle } from './line';
import type { Sung, SungTarget } from './sung';

export type SungFinding =
  /** Hardly anything reached the microphone. */
  | { kind: 'faint'; heard: number; of: number }
  /** The tune was right, in another key. */
  | { kind: 'other-key'; semitones: number }
  /** The tune went up and down, and the voice stayed about where it was. */
  | { kind: 'level'; sung: number; asked: number }
  /** All of it a little low or high. */
  | { kind: 'all-off'; cents: number }
  /** It moved away from the key little by little. */
  | { kind: 'drift'; cents: number }
  /** Jumps came out too short or too wide. `note` is the place of the worst one. */
  | { kind: 'jumps'; count: number; of: number; cents: number; note: number }
  /** The highest notes stayed low, the others not. */
  | { kind: 'top-low'; cents: number; midi: number }
  /** Notes were reached from below or from above and not straight. */
  | { kind: 'slides'; count: number; of: number; cents: number }
  /** Long notes sank or rose towards their end. */
  | { kind: 'sags'; count: number; of: number; cents: number }
  /** Notes were not held still. */
  | { kind: 'unsteady'; cents: number }
  /** Notes began after or before the beat. */
  | { kind: 'late'; ms: number }
  /** The voice stopped between notes that are joined on paper. */
  | { kind: 'gaps'; count: number; of: number };

/** The skill underneath each finding. */
export const SKILL_BENEATH: Record<SungFinding['kind'], string | null> = {
  faint: null,
  'other-key': 'voice.match',
  level: 'voice.match',
  'all-off': 'voice.match',
  drift: 'voice.steady',
  jumps: 'voice.interval',
  'top-low': null,
  slides: 'voice.slide',
  sags: 'voice.steady',
  unsteady: 'voice.steady',
  late: 'voice.onset',
  gaps: 'voice.legato',
};

/** From this many ms on, a passage is late: when it is known how late the microphone runs, and when it is not. */
const LATE = 110;
const LATE_ANYHOW = 350;

/** From this many semitones on, two neighbouring notes make a jump. */
export const JUMP = 3;

const widthOf = (heights: readonly number[]) => Math.max(...heights) - Math.min(...heights);
const mean = (values: readonly number[]) =>
  values.reduce((sum, x) => sum + x, 0) / Math.max(1, values.length);

export interface FindingOptions {
  /**
   * True where it has been measured how late the microphone runs on this device. Without that a
   * passage a little late may only have been heard a little late, so only much of it is said.
   */
  isTimed?: boolean;
  most?: number;
}

export function sungFindings(
  sung: Sung,
  targets: readonly SungTarget[],
  options: FindingOptions = {},
): SungFinding[] {
  const out: SungFinding[] = [];
  const { notes } = sung;
  const heard = notes.filter((n) => n.off !== null);
  if (targets.length > 0 && heard.length < targets.length / 2)
    return [{ kind: 'faint', heard: heard.length, of: targets.length }];

  if (sung.moved !== 0) out.push({ kind: 'other-key', semitones: sung.moved });

  const heights = notes.flatMap((n) => (n.midi === null ? [] : [n.midi]));
  const asked = widthOf(targets.map((t) => t.midi));
  const reached = widthOf(heights);
  if (asked >= 3 && reached < asked * 0.4 && sung.right < sung.total / 2)
    return [{ kind: 'level', sung: reached, asked }];

  const { overall, drift } = sung;
  const offs = heard.map((n) => n.off!);
  // Low or high as a whole: most notes lie on the same side, and close to each other.
  const isAlike =
    overall !== null &&
    offs.filter((off) => Math.abs(off - overall) <= 40 && off * Math.sign(overall) >= 10).length >=
      offs.length * 0.7;
  const isMoving = drift !== null && Math.abs(drift) >= 45;
  if (isMoving) out.push({ kind: 'drift', cents: drift });
  else if (sung.moved === 0 && heard.length >= 3 && isAlike && Math.abs(overall) >= 25)
    out.push({ kind: 'all-off', cents: overall });

  // The jumps: how much of the distance from the note before was missing (or too much, below zero).
  // Only where the voice did not land on the note. If it did, the note before may have been the wrong one.
  const jumps = targets.flatMap((target, i) => {
    const before = notes[i - 1];
    const here = notes[i]!;
    const width = i > 0 ? target.midi - targets[i - 1]!.midi : 0;
    if (!before || before.off === null || here.off === null || Math.abs(width) < JUMP) return [];
    const way = -Math.sign(width);
    const landed = (here.off - (overall ?? 0)) * way;
    const jumped = (here.off - before.off) * way;
    const isMissed = Math.abs(landed) >= 50 && landed * jumped > 0;
    return [{ note: i, short: isMissed ? jumped : 0 }];
  });
  const missed = jumps.filter((j) => Math.abs(j.short) >= 50);
  const wayOf = Math.sign(mean(missed.map((j) => j.short)));
  const alike = missed.filter((j) => Math.sign(j.short) === wayOf);
  const worst = alike.reduce(
    (a, b) => (Math.abs(b.short) > Math.abs(a.short) ? b : a),
    alike[0] ?? { note: 0, short: 0 },
  );
  // One jump half a semitone out may be chance. Two are not, and a whole semitone is not either.
  const isSure = alike.length >= 2 || Math.abs(worst.short) >= 90;
  if (isSure && alike.length >= jumps.length / 2)
    out.push({
      kind: 'jumps',
      count: alike.length,
      of: jumps.length,
      cents: mean(alike.map((j) => j.short)),
      note: worst.note,
    });

  const top = Math.max(...targets.map((t) => t.midi));
  const isTop = (i: number) => targets[i]!.midi >= top - 1;
  const high = notes.flatMap((n, i) => (n.off !== null && isTop(i) ? [n.off] : []));
  const others = notes.flatMap((n, i) => (n.off !== null && !isTop(i) ? [n.off] : []));
  if (high.length >= 2 && others.length >= 3) {
    const low = middle(high) - middle(others);
    if (low <= -45 && !out.some((f) => f.kind === 'jumps'))
      out.push({ kind: 'top-low', cents: low, midi: top });
  }

  const attacks = heard.filter((n) => n.start !== null && n.settle !== null);
  const slid = attacks.filter((n) => Math.abs(n.start! - n.off!) >= 80 && n.settle! >= 100);
  if (slid.length >= 2 && slid.length >= attacks.length / 2)
    out.push({
      kind: 'slides',
      count: slid.length,
      of: attacks.length,
      cents: middle(slid.map((n) => n.start! - n.off!)),
    });

  const wobbles = heard.flatMap((n) => (n.wobble === null ? [] : [n.wobble]));
  const isUnsteady = wobbles.length >= 2 && middle(wobbles) >= 30;
  if (isUnsteady) out.push({ kind: 'unsteady', cents: middle(wobbles) });

  // Of a voice that strays all the time nothing can be said about the ends of its notes.
  const long = heard.filter((n) => n.sag !== null);
  const sagged = long.filter((n) => Math.abs(n.sag!) >= 30);
  if (!isUnsteady && sagged.length >= 1 && sagged.length >= long.length / 2)
    out.push({
      kind: 'sags',
      count: sagged.length,
      of: long.length,
      cents: middle(sagged.map((n) => n.sag!)),
    });

  // Where a wrong note began cannot be told well enough to call it late.
  const starts = notes.flatMap((n) =>
    n.late === null || n.off === null || Math.abs(n.off) > 100 ? [] : [n.late],
  );
  if (starts.length >= 3 && starts.length >= targets.length / 3) {
    const late = middle(starts);
    if (Math.abs(late) >= (options.isTimed ? LATE : LATE_ANYHOW))
      out.push({ kind: 'late', ms: late });
  }

  const joined = targets.filter((t, i) => {
    const before = targets[i - 1];
    return !!before && t.ms - (before.ms + before.lengthMs) < 60;
  }).length;
  const gaps = notes.filter((n) => n.gap >= 160).length;
  if (gaps >= 2 && gaps >= joined / 3) out.push({ kind: 'gaps', count: gaps, of: joined });

  return out.slice(0, options.most ?? 3);
}
