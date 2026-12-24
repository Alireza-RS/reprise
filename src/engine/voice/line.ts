// The line a voice draws, found among everything each moment could be
// (see ear.ts), and what can be done with such a line.
//
// The same question is answered twice. While somebody sings, the line has to
// be on the screen at once, so each moment is decided a fiftieth of a second
// later. Once they have stopped, the whole line is worked out again with all of
// it in view, and that one is judged.
//
// Where there is no voice there is no point: the line has gaps.

import { costOf, type Fit, type Moment, type VoicePoint } from './ear';

export type { VoicePoint } from './ear';

const byHeight = (a: number, b: number) => a - b;

/** The middle one in height, or the mean of the two in the middle. */
export function middle(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort(byHeight);
  const half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** Moments looked at together while somebody sings, and how many of them must agree. */
const TOGETHER = 5;
const AGREE = 3;
/** How close together heights must lie to agree, in semitones. */
const CLOSE = 1.2;

/** A moment in which nothing fits better than this is one without a voice. */
const SILENT = 0.55;

/** What a leap costs, wherever it goes. */
const LEAP = 1.6;

/** The line while it is being sung. */
export class LiveLine {
  readonly points: VoicePoint[] = [];
  private readonly recent: { ms: number; midi: number | null; level: number }[] = [];
  /** What it has cost so far to go on from the moment before where something far away fitted better. */
  private owed = 0;

  /** Takes the next moment. Gives back the point that is settled by it, if there is one. */
  push(moment: Moment): VoicePoint | null {
    const { recent } = this;
    const before = recent.at(-1)?.midi ?? null;
    const nearness = ({ midi }: Fit) =>
      before === null ? 0 : 0.15 * Math.exp(-Math.abs(midi - before));
    let best: Fit | null = null;
    let fittest: Fit | null = null;
    for (const one of moment.fits) {
      const cost = costOf(one);
      if (cost - nearness(one) < (best ? costOf(best) - nearness(best) : SILENT)) best = one;
      if (cost < (fittest ? costOf(fittest) : SILENT)) fittest = one;
    }
    // A line that has begun in the wrong octave would stay there to the end of the breath. It
    // leaves as soon as staying has cost more than a leap: then the whole line would leap too.
    if (best && fittest && Math.abs(best.midi - fittest.midi) > CLOSE) {
      this.owed += costOf(best) - costOf(fittest);
      if (this.owed > LEAP) best = fittest;
    } else this.owed = 0;
    recent.push({ ms: moment.ms, midi: best?.midi ?? null, level: moment.level });
    if (recent.length > TOGETHER) recent.shift();
    if (recent.length < TOGETHER) return null;
    const { ms, midi, level } = recent[TOGETHER >> 1]!;
    if (midi === null) return null;
    const around = recent.flatMap((one) =>
      one.midi !== null && Math.abs(one.midi - midi) <= CLOSE ? [one.midi] : [],
    );
    if (around.length < AGREE) return null;
    const point = { ms, midi: middle(around), level };
    this.points.push(point);
    return point;
  }
}

/** What it costs to begin or end a sound. */
const TURN = 0.35;
/** What a move costs for each semitone, until it costs as much as a leap. */
const MOVE = 0.35;

/**
 * The whole line at once: of all ways through the moments, the cheapest one.
 * A loose fit costs, a leap costs, and so do silence and every coming and
 * going between the two. Found by keeping, for each reading of each moment,
 * the cheapest way that leads there.
 */
export function wholeLine(moments: readonly Moment[]): VoicePoint[] {
  interface Step {
    midi: number | null;
    cost: number;
    from: number;
  }
  const steps: Step[][] = [];
  let before: Step[] = [{ midi: null, cost: 0, from: -1 }];
  for (const { fits } of moments) {
    const now: Step[] = [
      { midi: null as number | null, own: SILENT },
      ...fits.map((one) => ({ midi: one.midi as number | null, own: costOf(one) })),
    ].map(({ midi, own }) => {
      let cost = Infinity;
      let from = -1;
      before.forEach((step, i) => {
        const way =
          midi === null || step.midi === null
            ? midi === step.midi
              ? 0
              : TURN
            : Math.min(LEAP, MOVE * Math.abs(midi - step.midi));
        if (step.cost + way < cost) [cost, from] = [step.cost + way, i];
      });
      return { midi, cost: cost + own, from };
    });
    steps.push(now);
    before = now;
  }
  const line: VoicePoint[] = [];
  let at = before.reduce((best, step, i) => (step.cost < before[best]!.cost ? i : best), 0);
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i]![at]!;
    const { ms, level } = moments[i]!;
    if (step.midi !== null) line.push({ ms, midi: step.midi, level });
    at = step.from;
  }
  return line.reverse();
}

/** Longest silence inside one sound, in ms: a flicker of the reading, or the closing of a consonant. */
export const FLICKER = 90;

/** The line cut where the voice stopped for longer than `gap`. */
export function stretches(points: readonly VoicePoint[], gap = FLICKER): VoicePoint[][] {
  const out: VoicePoint[][] = [];
  for (const point of points) {
    const last = out.at(-1);
    if (last && point.ms - last.at(-1)!.ms <= gap) last.push(point);
    else out.push([point]);
  }
  return out;
}

export const lengthOf = (points: readonly VoicePoint[]): number =>
  points.length ? points.at(-1)!.ms - points[0]!.ms : 0;

/**
 * The line with everything quicker than `span` ms evened out: each point
 * becomes the mean of those around it. A trained voice wavers five or six
 * times a second around the note it sings, which is an ornament and no
 * unsteadiness, and over a fifth of a second it cancels out.
 */
export function smoothed(points: readonly VoicePoint[], span = 200): VoicePoint[] {
  let from = 0;
  let to = 0;
  let sum = 0;
  return points.map(({ ms, level }) => {
    while (to < points.length && points[to]!.ms <= ms + span / 2) sum += points[to++]!.midi;
    while (points[from]!.ms < ms - span / 2) sum -= points[from++]!.midi;
    return { ms, midi: sum / (to - from), level };
  });
}
