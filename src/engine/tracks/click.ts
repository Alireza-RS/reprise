// The beats of a recording, out of the click that was made with it. Studios
// record to a click, and some shops sell it along with the instruments: a
// short stroke on every beat, and another kind of stroke on the first of each
// bar. Where the tempo moves, the click moves with it. So it says for certain
// what can only be guessed from the music.

/** A stroke is a stroke from so much of the loudest one on. */
const LEAST = 0.15;
/** So long after one stroke no other can come, in seconds: that would be five hundred a minute. */
const APART = 0.12;
/** How finely it is looked at, in slices to a second. */
const SLICES = 1000;
/** Of each stroke so much is held against the others, in seconds. */
const LOOKED_AT = 0.025;

interface Stroke {
  at: number;
  /** How loud it is, and how often in a second it crosses the middle line: the higher the stroke, the oftener. */
  loud: number;
  high: number;
}

function strokesIn(samples: Float32Array, hz: number): Stroke[] {
  const wide = hz / SLICES;
  const loudIn = (from: number, to: number) => {
    let most = 0;
    for (let i = Math.max(0, Math.floor(from)); i < Math.min(samples.length, to); i += 1)
      most = Math.max(most, Math.abs(samples[i]!));
    return most;
  };
  const least = LEAST * loudIn(0, samples.length);
  const strokes: Stroke[] = [];
  if (least === 0) return strokes;
  for (let slice = 0; slice * wide < samples.length; slice += 1) {
    const from = slice * wide;
    if (loudIn(from, from + wide) < least) continue;
    let crossed = 0;
    const until = Math.min(samples.length, Math.floor(from + LOOKED_AT * hz));
    for (let i = Math.floor(from) + 1; i < until; i += 1)
      if (samples[i]! > 0 !== samples[i - 1]! > 0) crossed += 1;
    strokes.push({
      at: slice / SLICES,
      loud: Math.log(loudIn(from, until)),
      high: Math.log((1 + crossed) / LOOKED_AT),
    });
    slice += APART * SLICES - 1;
  }
  return strokes;
}

/** Two kinds of strokes lie at least so far apart, as a share: a quarter louder, or a tenth higher. */
const LOUDER = Math.log(1.25);
const HIGHER = Math.log(1.1);

/**
 * Which strokes are of the rarer kind, if there are two kinds: those are the
 * ones. The strokes are put in order, by one of what is known of them, and cut
 * where the widest gap is.
 */
function rarer(values: readonly number[], least: number): boolean[] | null {
  const sorted = values.toSorted((a, b) => a - b);
  let cut = 0;
  for (let i = 1; i < sorted.length; i += 1)
    if (sorted[i]! - sorted[i - 1]! > sorted[cut + 1]! - sorted[cut]!) cut = i - 1;
  if (sorted.length < 2 || sorted[cut + 1]! - sorted[cut]! < least) return null;
  const between = (sorted[cut]! + sorted[cut + 1]!) / 2;
  const isAbove = 2 * (sorted.length - 1 - cut) <= sorted.length;
  return values.map((value) => value > between === isAbove);
}

/** Where a bar begins, in seconds, and how many beats it has. */
export type ClickedBar = [at: number, beats: number];

/** The most beats that a bar is taken to have. */
const MOST = 12;
/** Where all strokes are of one kind, a bar has four of them, as in most music. */
const USUAL = 4;

/** The bars that a click tells. Null where these are not the strokes of one. */
export function barsOfClick(samples: Float32Array, hz: number): ClickedBar[] | null {
  const strokes = strokesIn(samples, hz);
  if (strokes.length < 2 * USUAL) return null;
  const ones =
    rarer(
      strokes.map(({ high }) => high),
      HIGHER,
    ) ??
    rarer(
      strokes.map(({ loud }) => loud),
      LOUDER,
    );
  const starts = ones?.flatMap((isOne, i) => (isOne ? [i] : [])) ?? [];
  const isTold =
    starts.length >= 2 && starts.every((start, i) => i === 0 || start - starts[i - 1]! <= MOST);
  const begins = isTold ? starts : strokes.flatMap((_, i) => (i % USUAL === 0 ? [i] : []));
  // What is struck before the first one counts in: a bar of its own.
  const all = begins[0] === 0 ? begins : [0, ...begins];
  return all.map((start, i): ClickedBar => [
    strokes[start]!.at,
    (all[i + 1] ?? strokes.length) - start,
  ]);
}

const middle = (values: readonly number[]): number =>
  values.toSorted((a, b) => a - b)[values.length >> 1] ?? 0;

/** How fast the bars go on the whole, and the slowest and the fastest of them, in beats a minute. */
export function speedOf(bars: readonly ClickedBar[]): { bpm: number; from: number; to: number } {
  const each = bars.slice(1).flatMap(([at], i) => {
    const [before, beats] = bars[i]!;
    return at > before ? [(60 * beats) / (at - before)] : [];
  });
  return { bpm: middle(each), from: Math.min(...each), to: Math.max(...each) };
}
