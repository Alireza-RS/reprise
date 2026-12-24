// How fast this learner forgets, fitted to their own record.
//
// The forgetting model was fitted to the flashcards of thousands of other
// people. It says how likely something is to be recalled after so many days.
// Somebody may forget faster than that, or more slowly, and the notes of a
// staff may fade at another speed than a passage under the fingers. One
// number is enough to say so: 1.5 means that a day does to this memory what a
// day and a half does to the one in the model. The waits are divided by it.
//
// A wrong answer can also be a slip, and slips happen as often after an hour
// as after a month. If they were taken for forgetting, somebody with quick
// fingers would be asked about everything every day, and would slip as often
// as before. So the share of slips is worked out along with the speed. What
// tells the two apart is what went wrong on the same day it had been right:
// that was not forgotten.
//
// Most answers are right whatever the speed: at the usual waits, forgetting
// twice as fast means one or two more in a hundred wrong. So it starts out
// from the model, and each answer pulls a little. Answers that came long after
// they were due pull more.

/** Kinds of things that may fade at a speed of their own. */
export type Kind = 'notes' | 'passages' | 'others';
export const KINDS: readonly Kind[] = ['notes', 'passages', 'others'];

export const kindOf = (skill: string): Kind =>
  /^(reading|keys|guitar\.note)\./.test(skill)
    ? 'notes'
    : skill.startsWith('song.')
      ? 'passages'
      : 'others';

/** One answer about something that had been right before. */
export interface Recalled {
  kind: Kind;
  day: string;
  isRight: boolean;
  /** The chance of getting it right without knowing it. */
  guess: number;
  /**
   * The chance the model gives of recalling it then, to somebody who forgets
   * so many times as fast as it expects. Null for something that had been
   * right earlier on the same day.
   */
  chance: ((speed: number) => number) | null;
}

export interface Pace {
  /** How many times as fast as the model expects things fade. */
  speed: number;
  /** The share of answers that go wrong though the thing is known. */
  slips: number;
}

/** The pace of everything together, and of each kind where there is enough of it to tell. */
export interface Paces extends Record<Kind | 'all', Pace> {
  /** How many answers on a later day they were worked out from. */
  from: number;
}

/** From so many answers on a later day on, the waits follow the learner's own record. */
export const ENOUGH = 100;
/** And from so many of one kind on, those of that kind follow its own. */
export const ENOUGH_OF_ONE = 40;
/** The speed is never taken to be more than this many times that of the model, or less than one over it. */
const MOST = 2;
/** Older answers than these are left out: memory changes, and so does the player. */
const LATEST = 1200;

/** How far from the model most people are taken to be, and how far one kind of thing from the learner's others. */
const SPREAD = 0.35;
const SPREAD_OF_ONE = 0.25;

/** The speeds that are looked at, by their logarithm, and the shares of slips, from 1 in 200 to 4 in 10. */
const STEPS = 17;
const LOGS = Array.from({ length: STEPS }, (_, i) => Math.log(MOST) * ((2 * i) / (STEPS - 1) - 1));
const SPEEDS = LOGS.map(Math.exp);
const SLIPS = Array.from({ length: 20 }, (_, i) => 0.005 * 80 ** (i / 19));
/** Before any answer, 1 in 30 is taken to be a slip: what somebody careful comes to. */
const CAREFUL = 30;

/** An answer, with its chance worked out for every speed that is looked at. */
interface Row {
  kind: Kind;
  isRight: boolean;
  isLater: boolean;
  guess: number;
  chances: readonly number[];
}

const NOT_FORGOTTEN = SPEEDS.map(() => 1);

/**
 * The speed and the share of slips that explain some answers. Not the single
 * likeliest pair, which jumps about while there is little to go by, but the
 * average of all pairs, each counted by how likely it is.
 */
function explain(rows: readonly Row[], expected: number, spread: number): Pace {
  const logs = SLIPS.flatMap((slips) =>
    LOGS.map((log, i) => {
      // What is thought of this pair before any answer, and then after each of them.
      const off = (log - expected) / spread;
      let sum = 2 * Math.log(slips) + (CAREFUL - 1) * Math.log(1 - slips) - (off * off) / 2;
      for (const { isRight, guess, chances } of rows) {
        const chance = chances[i]!;
        const right = chance * (1 - slips) + (1 - chance) * guess;
        sum += Math.log(isRight ? right : 1 - right);
      }
      return sum;
    }),
  );
  const top = Math.max(...logs);
  let [all, log, slip] = [0, 0, 0];
  logs.forEach((value, at) => {
    const weight = Math.exp(value - top);
    all += weight;
    log += weight * LOGS[at % STEPS]!;
    slip += weight * SLIPS[Math.floor(at / STEPS)]!;
  });
  return { speed: Math.exp(log / all), slips: slip / all };
}

/** How fast things fade for a learner, from their answers, or null while there are not enough of them. */
export function pacesOf(recalled: readonly Recalled[]): Paces | null {
  const latest = recalled.slice(-LATEST);
  const from = latest.filter((r) => r.chance).length;
  if (from < ENOUGH) return null;
  const rows = latest.map(({ kind, isRight, guess, chance }): Row => {
    const chances = chance ? SPEEDS.map(chance) : NOT_FORGOTTEN;
    return { kind, isRight, guess, isLater: chance !== null, chances };
  });
  const all = explain(rows, 0, SPREAD);
  const own = (kind: Kind): Pace => {
    const some = rows.filter((row) => row.kind === kind);
    const isEnough = some.filter((row) => row.isLater).length >= ENOUGH_OF_ONE;
    return isEnough ? explain(some, Math.log(all.speed), SPREAD_OF_ONE) : all;
  };
  return { all, notes: own('notes'), passages: own('passages'), others: own('others'), from };
}
