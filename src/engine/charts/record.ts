// Running along with a record that somebody else plays. The app cannot hear
// where the record is. It is told: whoever listens taps on a bar at the moment
// it begins. From one tap it knows where the record is, and from two that lie
// far enough apart also how fast it turns, for no record player turns at
// exactly the speed the record was made with.

export interface Tap {
  /** On the clock on the wall, in seconds. */
  real: number;
  /** On the record, in seconds: where the bar that was tapped begins. */
  at: number;
}

export interface RecordClock {
  /** How many seconds of the record go by in one second: 1 where it runs as fast as the one that was written down. */
  rate: number;
  /** Where the record is at some moment of the clock on the wall. */
  at(real: number): number;
}

/** Two taps nearer to each other than this say nothing about the speed: a hand is a tenth of a second late or early. */
const APART = 20;
/** No record turns faster or slower than by this share. More than that is a tap on the wrong bar. */
const MOST = 0.06;
/** A tap that is so far from where the record should be, in seconds, says that somebody has moved the needle. */
const MOVED = 2.5;

/**
 * What the taps say. After a tap that does not fit to those before it only that one counts, for then
 * the needle was moved or another place was meant.
 */
export function clockOf(taps: readonly Tap[]): RecordClock {
  let from = 0;
  let clock = steady(taps.slice(0, 1));
  for (let i = 1; i < taps.length; i += 1) {
    const { real, at } = taps[i]!;
    if (Math.abs(clock.at(real) - at) > MOVED) from = i;
    clock = steady(taps.slice(from, i + 1));
  }
  return clock;
}

/** The line through all of the taps, or through the last one alone when they lie too near to each other. */
function steady(taps: readonly Tap[]): RecordClock {
  const last = taps.at(-1);
  if (!last) return { rate: 1, at: () => 0 };
  let rate = 1;
  let [real, at] = [last.real, last.at];
  if (last.real - taps[0]!.real >= APART) {
    real = taps.reduce((sum, tap) => sum + tap.real, 0) / taps.length;
    at = taps.reduce((sum, tap) => sum + tap.at, 0) / taps.length;
    const up = taps.reduce((sum, tap) => sum + (tap.real - real) * (tap.at - at), 0);
    const along = taps.reduce((sum, tap) => sum + (tap.real - real) ** 2, 0);
    rate = Math.min(1 + MOST, Math.max(1 - MOST, up / along));
  }
  return { rate, at: (now) => at + (now - real) * rate };
}
