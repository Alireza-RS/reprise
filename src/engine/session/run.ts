// How long the learner has been practising in one sitting.
//
// The plan: after about 25 minutes the app suggests ending on the next
// success, so that the last memory of practice is a good one. A "sitting"
// is practice with no pause longer than ten minutes.

export interface RunState {
  /** When this sitting's first try happened, in milliseconds. */
  start: number;
  /** When its latest try happened. */
  last: number;
}

/** A pause longer than this starts a new sitting. */
export const RUN_GAP_MS = 10 * 60_000;
/** After this much practice the app suggests stopping on a success, unless the learner has set another length. */
export const RUN_ENOUGH_MS = 25 * 60_000;

/** Notes one more try at time `t`. */
export function touchRun(state: RunState | null, t: number): RunState {
  if (!state || t - state.last > RUN_GAP_MS || t < state.start) return { start: t, last: t };
  return { start: state.start, last: t };
}

/** Length of the sitting so far in milliseconds, or 0 when it has gone stale. */
export function runLength(state: RunState | null, t: number): number {
  if (!state || t - state.last > RUN_GAP_MS || t < state.start) return 0;
  return Math.max(0, state.last - state.start);
}

export function runIsLong(state: RunState | null, t: number, enoughMs = RUN_ENOUGH_MS): boolean {
  return runLength(state, t) >= enoughMs;
}
