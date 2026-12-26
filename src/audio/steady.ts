// A bowed or blown note is carried on by a stretch of some two seconds that
// runs round for as long as the key is held. No player keeps a tone so steady
// that it could begin again unnoticed: where it swells a little on the way it
// would swell again every two seconds, and a long note would pulse.
//
// So the slow part of that is evened out before the first note sounds. What
// sways several times a second is the player's hand, and stays as it is.

/** Loudness is taken in steps of this, and what is slower than this counts as slow: both in seconds. */
const STEP = 0.01;
const SLOW = 0.4;
/** Before the stretch it begins to be evened over this, and never by more than this many times. */
const EASES_IN = 0.3;
const MOST = 2;

/** Evens out, in place, the stretch of a recording from one sample to another, which runs round. `behind` samples after it repeat its beginning. */
export function makeSteady(
  x: Float32Array,
  rate: number,
  from: number,
  to: number,
  behind = 0,
): void {
  const long = to - from;
  const count = Math.round(long / rate / STEP);
  if (count < SLOW / STEP) return;
  const power = Array.from({ length: count }, (_, m) => {
    const [first, last] = [from + (m * long) / count, from + ((m + 1) * long) / count];
    let sum = 0;
    for (let i = Math.round(first); i < last; i += 1) sum += x[i]! ** 2;
    return sum / (last - first);
  });
  const middle = power.reduce((sum, p) => sum + p, 0) / count;
  if (!(middle > 0)) return;
  // Round and round: what lies before the beginning is the end.
  const reach = Math.round(SLOW / STEP / 2);
  const weights = Array.from(
    { length: 2 * reach + 1 },
    (_, i) => 1 + Math.cos((Math.PI * (i - reach)) / (reach + 1)),
  );
  const whole = weights.reduce((sum, w) => sum + w, 0);
  const gains = power.map((_, m) => {
    const slow = weights.reduce(
      (sum, w, i) => sum + w * power[(m + i - reach + count) % count]!,
      0,
    );
    return Math.min(MOST, Math.max(1 / MOST, Math.sqrt((middle * whole) / slow)));
  });
  const gainAt = (i: number): number => {
    const place = (i / long) * count - 0.5 + count;
    const m = Math.floor(place);
    const [one, next] = [gains[m % count]!, gains[(m + 1) % count]!];
    return one + (next - one) * (place - m);
  };
  const eases = Math.min(from, Math.round(EASES_IN * rate));
  const first = gainAt(0);
  for (let i = 1; i <= eases; i += 1) x[from - i]! *= 1 + (first - 1) * (1 - i / eases);
  for (let i = 0; i < long + behind && from + i < x.length; i += 1)
    x[from + i]! *= gainAt(i % long);
}
