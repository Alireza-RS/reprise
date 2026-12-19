import { describe, expect, it } from 'vitest';
import {
  RUN_ENOUGH_MS,
  RUN_GAP_MS,
  runIsLong,
  runLength,
  touchRun,
} from '../src/engine/session/run';

const MIN = 60_000;

describe('one sitting of practice', () => {
  it('grows with each try and counts from the first one', () => {
    let run = touchRun(null, 1000);
    expect(runLength(run, 1000)).toBe(0);
    run = touchRun(run, 1000 + 5 * MIN);
    run = touchRun(run, 1000 + 12 * MIN);
    expect(runLength(run, 1000 + 12 * MIN)).toBe(12 * MIN);
    expect(runIsLong(run, 1000 + 12 * MIN)).toBe(false);
  });

  it('is long after about 25 minutes with no long pause', () => {
    let run = touchRun(null, 0);
    for (let t = 2 * MIN; t <= 26 * MIN; t += 2 * MIN) run = touchRun(run, t);
    expect(runLength(run, 26 * MIN)).toBeGreaterThanOrEqual(RUN_ENOUGH_MS);
    expect(runIsLong(run, 26 * MIN)).toBe(true);
  });

  it('starts again after a pause of more than ten minutes', () => {
    let run = touchRun(null, 0);
    run = touchRun(run, 24 * MIN - 1);
    // Looking at the clock after the pause: the old sitting no longer counts.
    expect(runLength(run, 24 * MIN + RUN_GAP_MS + 1)).toBe(0);
    run = touchRun(run, 24 * MIN + RUN_GAP_MS + 1);
    expect(run.start).toBe(24 * MIN + RUN_GAP_MS + 1);
    run = touchRun(run, 24 * MIN + RUN_GAP_MS + 3 * MIN);
    expect(runIsLong(run, 24 * MIN + RUN_GAP_MS + 3 * MIN)).toBe(false);
  });

  it('is not fooled by a clock that jumps backwards', () => {
    const run = touchRun({ start: 50 * MIN, last: 60 * MIN }, 10 * MIN);
    expect(run).toEqual({ start: 10 * MIN, last: 10 * MIN });
    expect(runLength({ start: 50 * MIN, last: 60 * MIN }, 10 * MIN)).toBe(0);
  });
});
