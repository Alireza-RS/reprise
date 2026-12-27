// Two hands at the player's own speed: the app waits at each moment until
// every key of it has gone down, in whatever order, and then goes on.

import type { Grade } from '../schedule/scheduler';
import { gradeRun } from '../session/grade';
import type { Moment, Side } from './meet';

export type HandsPress =
  | { kind: 'right'; index: number; isComplete: boolean; isDone: boolean }
  | { kind: 'wrong'; index: number; got: number }
  | { kind: 'ignored' };

/** Keys that go down within so many milliseconds are one press, also with an effect of the keyboard in it. */
const TOGETHER = 50;

const IGNORED: HandsPress = { kind: 'ignored' };

export class HandsWait {
  index = 0;
  readonly wrong: { index: number; got: number }[] = [];
  /** At each moment for both hands: so much later the left one began, in milliseconds. */
  readonly apart: number[] = [];
  private down = new Map<number, number>();
  private held: { got: number; t: number } | null = null;
  private lastRight = -Infinity;

  constructor(readonly moments: readonly Moment[]) {}

  get isDone(): boolean {
    return this.index >= this.moments.length;
  }

  /** The keys that this moment still waits for. */
  get missing(): number[] {
    const notes = this.moments[this.index]?.notes ?? [];
    return notes.map(({ midi }) => midi).filter((midi) => !this.down.has(midi));
  }

  press(midi: number, t: number): HandsPress {
    if (this.isDone) return IGNORED;
    if (this.missing.includes(midi)) {
      this.down.set(midi, t);
      this.held = null;
      this.lastRight = t;
      const { index } = this;
      const isComplete = this.missing.length === 0;
      if (isComplete) this.goOn();
      return { kind: 'right', index, isComplete, isDone: this.isDone };
    }
    // A key of this moment once more, or one that came along with a right one, or a little note.
    if (this.down.has(midi) || t - this.lastRight < TOGETHER) return IGNORED;
    if (this.moments[this.index]!.notes.some(({ little }) => little?.includes(midi)))
      return IGNORED;
    // It is held back a little: the right one may be among those that arrive just now.
    const earlier = this.flush(t);
    this.held ??= { got: midi, t };
    return earlier;
  }

  /** Counts a wrong key once its moment has passed without a right one. */
  flush(t: number): HandsPress {
    if (!this.held || t - this.held.t < TOGETHER || this.isDone) return IGNORED;
    const wrong = { index: this.index, got: this.held.got, t: this.held.t };
    this.held = null;
    this.wrong.push(wrong);
    return { kind: 'wrong', ...wrong };
  }

  private goOn(): void {
    const { turn, notes } = this.moments[this.index]!;
    if (turn === 'both') {
      const begin = (side: Side) =>
        Math.min(...notes.filter((n) => n.side === side).map((n) => this.down.get(n.midi)!));
      this.apart.push(begin('left') - begin('right'));
    }
    this.down = new Map();
    this.index += 1;
  }

  /** (Counted against the keys and not against the places: a place for both hands has two chances to go wrong.) */
  result(): { correct: boolean; grade: Grade; wrong: number; total: number } {
    const wrong = this.wrong.length;
    const total = this.moments.reduce((sum, { notes }) => sum + notes.length, 0);
    return { ...gradeRun(wrong, total), wrong, total };
  }
}
