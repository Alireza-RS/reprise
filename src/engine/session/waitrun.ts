// Wait mode: the app waits for each right note of a passage, in order, with
// no timing judged. A wrong note is named and counted; the right note moves
// on. Repeated notes each need a fresh press.

import type { ScoreNote } from '../score/score';
import { gradeRun } from './grade';
import type { Grade } from '../schedule/scheduler';

export type PressSource = 'midi' | 'mic' | 'screen' | 'keys';

export interface Press {
  midi: number;
  /** Milliseconds on any steady clock. */
  t: number;
  source: PressSource;
  /** For the microphone: true when this is the follow-up saying the note was really held. */
  confirm?: boolean;
}

export type PressResult =
  | { kind: 'right'; index: number; done: boolean }
  | { kind: 'wrong'; index: number; expected: number; got: number }
  | { kind: 'ignored' };

export interface WrongPress {
  index: number;
  expected: number;
  got: number;
}

/** A keyboard's harmony effect adds notes within a few milliseconds of the played one. */
const CHORD_WINDOW_MS = 50;

export class WaitRun {
  readonly targets: number[];
  /** The little notes before each of them, which may be played or left out. */
  private readonly little: (readonly number[] | undefined)[];
  index = 0;
  readonly wrong: WrongPress[] = [];
  private pending: { got: number; t: number } | null = null;
  private lastRightAt = -Infinity;

  constructor(notes: readonly Pick<ScoreNote, 'midi' | 'little'>[]) {
    this.targets = notes.map((n) => Math.round(n.midi));
    this.little = notes.map((n) => n.little);
  }

  get done(): boolean {
    return this.index >= this.targets.length;
  }

  get expected(): number | null {
    return this.targets[this.index] ?? null;
  }

  /** Commits a wrong cable note once the chord window has passed with no right note. */
  flush(t: number): PressResult {
    if (this.pending && t - this.pending.t >= CHORD_WINDOW_MS && !this.done) {
      const wrong = {
        index: this.index,
        expected: this.targets[this.index]!,
        got: this.pending.got,
      };
      this.pending = null;
      this.wrong.push(wrong);
      return { kind: 'wrong', ...wrong };
    }
    return { kind: 'ignored' };
  }

  press(press: Press): PressResult {
    if (this.done) return { kind: 'ignored' };
    const expected = this.targets[this.index]!;
    const midi = Math.round(press.midi);
    if (midi !== expected && this.little[this.index]?.includes(midi)) return { kind: 'ignored' };

    if (press.source === 'mic') {
      // The start of a note is enough to accept a right one. A wrong one
      // only counts once it has been held, so detector flicker is not punished.
      if (!press.confirm) return midi === expected ? this.advance(press.t) : { kind: 'ignored' };
      if (midi === expected) return { kind: 'ignored' }; // already accepted at its start
      // The held note of the step just passed, still sounding: not a mistake.
      if (
        this.index > 0 &&
        midi === this.targets[this.index - 1] &&
        press.t - this.lastRightAt < 250
      )
        return { kind: 'ignored' };
      const wrong = { index: this.index, expected, got: midi };
      this.wrong.push(wrong);
      return { kind: 'wrong', ...wrong };
    }

    if (midi === expected) {
      this.pending = null;
      return this.advance(press.t);
    }
    if (press.source === 'midi') {
      // Extra notes right after a right one belong to the same chord.
      if (press.t - this.lastRightAt < CHORD_WINDOW_MS) return { kind: 'ignored' };
      // Hold judgement briefly: the right note may be among notes arriving together.
      const earlier =
        this.pending && press.t - this.pending.t >= CHORD_WINDOW_MS ? this.flush(press.t) : null;
      if (!this.pending) this.pending = { got: midi, t: press.t };
      return earlier ?? { kind: 'ignored' };
    }
    const wrong = { index: this.index, expected, got: midi };
    this.wrong.push(wrong);
    return { kind: 'wrong', ...wrong };
  }

  private advance(t: number): PressResult {
    const index = this.index;
    this.index += 1;
    this.lastRightAt = t;
    return { kind: 'right', index, done: this.done };
  }

  /** The mark for the whole run, once finished. */
  result(): { correct: boolean; grade: Grade; wrong: number; total: number } {
    return {
      ...gradeRun(this.wrong.length, this.targets.length),
      wrong: this.wrong.length,
      total: this.targets.length,
    };
  }

  /** The target that drew the most wrong presses, or null when the run was clean. */
  hardest(): number | null {
    const counts = new Map<number, number>();
    for (const w of this.wrong) counts.set(w.expected, (counts.get(w.expected) ?? 0) + 1);
    let best: number | null = null;
    for (const [midi, n] of counts) if (best === null || n > counts.get(best)!) best = midi;
    return best;
  }
}
