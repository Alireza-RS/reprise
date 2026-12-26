// Where the beats of a recording lie: how fast it goes, and where a bar begins.
//
// A beat is whatever comes again after the same time, over and over. So the
// recording is first turned into a line that says, two hundred times a second,
// how much BEGINS at that moment: a drum is struck, a note is played. What
// only goes on sounding says nothing about the beat.
//
// Then the line is laid over itself, moved along by some time. Where the two
// fit, that time is one in which the music repeats. What repeats best in a
// beat is the bar: a hi-hat ticks many times in it and a bass drum pushes
// against it, but after a bar all of them are where they were. So the bar is
// looked for first, and a beat is a quarter of it. Whether a bar or half of it
// or two is counted as "the bar" the sound alone does not say, and people do
// not agree on it either: the same trap beat is 70 to one and 140 to another.
// Here a beat is always counted between 58 and 116 times a minute, where most
// rap is counted. Half or twice as fast is one press away for whoever counts
// otherwise.
//
// Laying the line over itself tells the length of a beat to a few parts in a
// thousand. Over a whole song that is not enough: after three minutes the
// count would be a beat off. So the line is then folded, like a tape measure,
// at every beat. When the fold is right to one part in a hundred thousand,
// the strokes of the whole song land on a few spots; a little off, and they
// smear all along it. The sharpest fold gives the speed. (Astronomers find the
// turning of a pulsar the same way.)
//
// Where a bar begins is the least certain of it. The bar is turned, a
// sixteenth at a time, until it looks most like a bar of rap: a snare or a
// clap on two and four, a bass drum on the one, most of everything on the
// beats. A beat that pushes ahead of the count, or keeps its snare for the
// three, comes out wrong, and then somebody has to tap: `fromTaps`.
//
// None of this works on music whose speed moves, as it does when people play
// without a click. `sure` says whether it held.

/** How many slices of the line there are to a second. */
export const HOPS = 200;

/** How much begins in each slice. */
export interface Begins {
  /** In everything that sounds. */
  all: Float32Array;
  /** In what is low: bass drums. */
  low: Float32Array;
  /** In the middle: snares, claps, and whatever plays a tune. */
  mid: Float32Array;
  /**
   * In what cracks and has no weight: a snare or a clap. It is a burst of
   * noise, so it begins in the middle and in the hiss above it at once, where a
   * piano begins in the middle alone and a hi-hat in the hiss alone. And
   * nothing low begins with it, as it does with a bass drum under a hi-hat.
   */
  snare: Float32Array;
}

/** A filter that lets through what is slower than `hertz`: each sample goes a share of the way to the sound. */
const share = (hertz: number, rate: number) => 1 - Math.exp((-2 * Math.PI * hertz) / rate);

/** Under this is a bass drum, in hertz. Between the next two a snare has its body, and above the last is what hisses. */
const LOW_TO = 150;
const MID_FROM = 300;
const MID_TO = 3000;
const HIGH_FROM = 4000;
/** How much of the hiss counts: a hi-hat is struck on many more places than the beat. */
const HISS = 0.5;
/**
 * Loudness is compared as the ear compares it, by its logarithm, and measured
 * against the loud places of the recording. What is a hundred times fainter
 * than those hardly counts: the flutter inside a held note is not a stroke.
 */
const DEPTH = 30;
/**
 * Over how many slices the strength is taken, for the low, the middle and the
 * hiss. A slice is a two-hundredth of a second, and a low note swings only
 * fifty times in one: its strength from slice to slice goes up and down with
 * the swing itself, which would look like strokes without end.
 */
const OVER = [5, 2, 2] as const;
/**
 * Against how many slices before it a slice is held. A drum stick is there
 * within one, but a clap is several hands, and a bowed or blown note swells:
 * held only against the slice before, those would hardly begin at all.
 */
const RISE = 4;

function below(values: Float32Array, part: number): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(part * sorted.length))] ?? 0;
}

/** The line of what begins, from the sound itself: one channel, `rate` samples a second. */
export function beginsOf(samples: Float32Array, rate: number): Begins {
  const slices = Math.floor((samples.length / rate) * HOPS);
  const strength = [0, 1, 2].map(() => new Float32Array(slices));
  const [a, b, c, d] = [LOW_TO, MID_FROM, MID_TO, HIGH_FROM].map((hertz) => share(hertz, rate));
  // Each filter twice over: once leaves a third of a hi-hat in the middle, twice a tenth.
  const was = new Float64Array(8);
  const twice = (at: number, by: number, x: number) => {
    was[at]! += by * (x - was[at]!);
    was[at + 1]! += by * (was[at]! - was[at + 1]!);
    return was[at + 1]!;
  };
  let [slice, until, sums] = [0, rate / HOPS, [0, 0, 0]];
  for (let i = 0; i < samples.length && slice < slices; i += 1) {
    const x = samples[i]!;
    const low = twice(0, a!, x);
    const middle = twice(2, c!, x) - twice(4, b!, x);
    const top = x - twice(6, d!, x);
    sums[0]! += low * low;
    sums[1]! += middle * middle;
    sums[2]! += top * top;
    if (i + 1 >= until) {
      for (let band = 0; band < 3; band += 1) strength[band]![slice] = sums[band]!;
      sums = [0, 0, 0];
      slice += 1;
      until = ((slice + 1) * rate) / HOPS;
    }
  }
  const grown = strength.map((sharp, which) => {
    const over = OVER[which]!;
    const band = sharp.map((_, i) => {
      let sum = 0;
      for (let back = 0; back < over; back += 1) sum += sharp[i - back] ?? 0;
      return sum / over;
    });
    const loud = below(band, 0.98);
    const out = new Float32Array(slices);
    if (loud <= 0) return out;
    const heard = band.map((x) => Math.log1p((DEPTH * x) / loud));
    // What is found is later than the stroke, by about half of what it was taken over less a slice: it is put back there.
    const late = Math.floor((over - 1) / 2 + RISE / 2 - 1);
    for (let i = RISE; i < slices; i += 1) {
      const rose = heard[i]! - heard[i - RISE]!;
      if (rose > 0 && i >= late) out[i - late] = rose;
    }
    return out;
  });
  const [low, mid, hiss] = grown as [Float32Array, Float32Array, Float32Array];
  // A bass drum and what cracks above it are not found in the very same slice.
  const lowNear = (i: number) =>
    Math.max(low[i - 2] ?? 0, low[i - 1] ?? 0, low[i]!, low[i + 1] ?? 0, low[i + 2] ?? 0);
  return {
    all: low.map((x, i) => x + mid[i]! + HISS * hiss[i]!),
    low,
    mid,
    snare: mid.map((x, i) => Math.max(0, Math.sqrt(x * hiss[i]!) - lowNear(i))),
  };
}

/** A beat is counted at least so many times a minute, and less than twice as many. */
export const SLOWEST = 58;
export const FASTEST = 2 * SLOWEST;
/** How many of the speeds that fit best are looked at closely. */
const CLOSELY = 6;
/** There are four beats to a bar here, as in nearly all rap. */
export const IN_A_BAR = 4;

/**
 * How well a line fits itself when it is moved along by so many slices, for
 * every number of slices up to `longest`: 1 is as well as it fits unmoved. A
 * stroke is one slice long, and a hand or a machine may put it a slice early
 * or late, so each is first widened to a hundredth of a second on either side.
 */
function comesRound(line: Float32Array, longest: number): Float32Array {
  const n = line.length;
  const wide = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i += 1) {
    for (let step = -2; step <= 2; step += 1)
      wide[i]! += ((3 - Math.abs(step)) / 9) * (line[i + step] ?? 0);
    mean += wide[i]! / n;
  }
  const out = new Float32Array(longest + 1);
  for (let lag = 0; lag <= longest; lag += 1) {
    let sum = 0;
    for (let i = lag; i < n; i += 1) sum += (wide[i]! - mean) * (wide[i - lag]! - mean);
    out[lag] = sum / (n - lag);
  }
  const unmoved = out[0]!;
  return unmoved > 0 ? out.map((x) => x / unmoved) : out;
}

/** A stretch of a line folded at every `period` slices: what lands where on the fold, in bins a little narrower than a slice. */
function fold(line: Float32Array, from: number, to: number, period: number): Float64Array {
  const bins = Math.ceil(period);
  const sums = new Float64Array(bins);
  for (let i = from; i < to; i += 1) {
    const turn = i / period;
    sums[Math.min(bins - 1, Math.floor((turn - Math.floor(turn)) * bins))]! += line[i]!;
  }
  return sums;
}

/** How unevenly a fold is filled: nothing where everything is smeared along it, much where it lies on a few spots. */
function sharpness(sums: Float64Array): number {
  let [total, squares] = [0, 0];
  for (const sum of sums) [total, squares] = [total + sum, squares + sum * sum];
  const mean = total / sums.length;
  return mean > 0 ? squares / sums.length / (mean * mean) - 1 : 0;
}

/** Each bin with its neighbours on both sides, so many of them, the nearer the more: a stroke belongs to a spot, not to a bin. */
function spread(sums: Float64Array, reach: number): Float64Array {
  const bins = sums.length;
  const out = new Float64Array(bins);
  for (let bin = 0; bin < bins; bin += 1)
    for (let step = -reach; step <= reach; step += 1)
      out[bin]! += (1 - Math.abs(step) / (reach + 1)) * sums[(bin + step + 2 * bins) % bins]!;
  return out;
}

const highest = (sums: Float64Array): number => {
  let best = 0;
  for (let bin = 1; bin < sums.length; bin += 1) if (sums[bin]! > sums[best]!) best = bin;
  return best;
};

/** The length of a beat near `period` at which a stretch of the line folds most sharply. */
function sharpest(
  line: Float32Array,
  from: number,
  to: number,
  period: number,
  reach: number,
  step: number,
): number {
  const tried = Array.from({ length: 2 * reach + 1 }, (_, i) => period * (1 + (i - reach) * step));
  const sharp = tried.map((one) => sharpness(fold(line, from, to, one)));
  const best = sharp.indexOf(Math.max(...sharp));
  // Between three neighbours, the top of the curve through them.
  const [l, m, r] = [sharp[best - 1], sharp[best]!, sharp[best + 1]];
  if (l === undefined || r === undefined) return tried[best]!;
  const bend = l - 2 * m + r;
  return period * (1 + (best - reach + (bend < 0 ? (0.5 * (l - r)) / bend : 0)) * step);
}

/** What a stroke may be off the beat and still be that beat's, in slices: 35 thousandths of a second. */
const NEAR = 7;

/** How strongly something begins near a moment, in slices. */
function strokeNear(line: Float32Array, at: number, within = NEAR): number {
  let loud = 0;
  for (let i = Math.max(0, Math.ceil(at - within)); i <= at + within && i < line.length; i += 1)
    if (line[i]! > loud) loud = line[i]!;
  return loud;
}

/** Into how many steps a bar is cut to see what lies where in it: sixteenths. */
const STEPS = 16;
/**
 * What a bar of rap looks like, step by step. Most of what is played begins on
 * a beat, less between two beats, and least on the steps between those. The
 * snare or the clap is on two and four. A bass drum is on the one, and often
 * on the three.
 */
const SHAPE = {
  all: [1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0, 0.5, 0],
  snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  low: [1, 0, 0, 0, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 0, 0, 0],
} as const;
/** Music mostly begins on a one: so much is that worth, beside the three lines of the shape. */
const BEGINS_ON_ONE = 0.5;

/** How much begins on each step of the bar, bar after bar, against what begins on a step on the whole. */
function stepsOf(line: Float32Array, first: number, step: number): number[] {
  const sums = new Array<number>(STEPS).fill(0);
  for (let k = 0; first + k * step < line.length; k += 1)
    sums[k % STEPS]! += strokeNear(line, first + k * step, 3);
  const mean = sums.reduce((x, y) => x + y, 0) / STEPS;
  return sums.map((sum) => (mean > 0 ? sum / mean : 0));
}

export interface Found {
  /** How fast it is counted, in beats a minute. */
  bpm: number;
  /** Where the first bar begins, in seconds from the beginning of the recording. */
  first: number;
  /** How far the strokes of the whole recording land on the same spots, bar after bar: 0 is not at all, 1 is as a machine plays. */
  sure: number;
}

/** Below this there is no steady beat to count along with. */
export const SURELY = 0.5;
/** So well a bar fits the bar before it, at the least, where a machine or a drummer with a click plays: 1 is to the stroke. */
const COMES_ROUND = 0.35;
/** A speed this close to a whole number of beats a minute is that number: machines are set to whole numbers. */
const WHOLE = 0.012;

/**
 * The beat of a recording. With `about`, a speed someone tapped, only speeds
 * near that one are looked at: a hand says roughly how fast, and the recording
 * says it exactly.
 */
export function findBeat(begins: Begins, about?: number): Found | null {
  const { all, low, mid, snare } = begins;
  const body = low.map((x, i) => x + mid[i]!);
  const n = all.length;
  if (n < 4 * HOPS) return null;
  // What comes before the first sound is not music yet.
  const clear = 0.1 * below(all, 0.95);
  let start = 0;
  while (start < n && all[start]! <= clear) start += 1;
  if (clear <= 0 || n - start < 4 * HOPS) return null;

  // The bar first: what a bass drum, a snare and a tune do comes round with it. The two are laid
  // over themselves apart: a bass drum where a snare was is not the same thing come round.
  const longest = Math.min(n - 1, Math.ceil((2 * IN_A_BAR * 60 * HOPS) / SLOWEST));
  const [lows, mids] = [comesRound(low, longest), comesRound(mid, longest)];
  const again = lows.map((x, lag) => (x + mids[lag]!) / 2);
  const speeds: { period: number; fits: number }[] = [];
  const [from, to] = about ? [about / 1.08, about * 1.08] : [SLOWEST, FASTEST];
  // Strokes are short, so a bar fits itself only when it is moved by its own length to the slice: every length is tried.
  const shortest = Math.ceil((IN_A_BAR * 60 * HOPS) / to);
  for (let bar = shortest; bar < (IN_A_BAR * 60 * HOPS) / from && bar < longest; bar += 1)
    // Where one bar answers the bar before it, two bars fit better than one: either will do.
    speeds.push({ period: bar / IN_A_BAR, fits: Math.max(0, again[bar]!, again[2 * bar] ?? 0) });
  // Of neighbouring speeds only the best is a speed of its own.
  const tops = speeds
    .filter(
      (one, i) =>
        one.fits > 0 &&
        [-3, -2, -1, 1, 2, 3].every((step) => one.fits >= (speeds[i + step]?.fits ?? 0)),
    )
    .sort((x, y) => y.fits - x.fits)
    .slice(0, CLOSELY);

  let best: { period: number; score: number; fits: number } | null = null;
  const stretch = Math.min(n, start + 20 * HOPS);
  for (const top of tops) {
    // Folded over twenty seconds, a fold that is wrong by four parts in ten thousand smears.
    const period = sharpest(all, start, stretch, top.period, 20, 0.0002);
    // A beat is a pulse: folded at it, the drums and the tune lie on few spots. Folded at one and
    // a half beats, which a bar of six beats would give, they lie on three times as many.
    const score = top.fits * sharpness(fold(body, start, stretch, period));
    if (!best || score > best.score) best = { period, score, fits: top.fits };
  }
  if (!best) return null;

  // The longer the stretch that is folded, the finer the fold has to be, and the finer it can be found.
  let { period } = best;
  for (const seconds of [80, Infinity]) {
    const until = Math.min(n, start + seconds * HOPS);
    // One step moves the last stroke of the stretch by a thousandth of a second.
    period = sharpest(all, start, until, period, 12, 0.001 / ((until - start) / HOPS));
    if (until === n) break;
  }
  // A speed that holds folds the whole recording as sharply as its first twenty seconds. One
  // that moves does not: every stretch has spots of its own, and together they smear. And where
  // nothing comes round with the bar, there was no beat to begin with.
  const held =
    sharpness(fold(all, start, n, period)) /
    Math.max(1e-9, sharpness(fold(all, start, stretch, best.period)));
  const sure = Math.max(0, Math.min(1, held)) * Math.min(1, best.fits / COMES_ROUND);

  // Where in the bar everything lies. Folded at a quarter of a beat, nearly all of it is on one
  // spot: that is where the steps of the bar are. Then the bar is turned, step by step, until it
  // looks most like a bar of rap.
  const step = period / IN_A_BAR;
  const fine = spread(fold(all, start, n, step), 1);
  const grid = ((highest(fine) + 0.5) * step) / fine.length;
  const lines = {
    all: stepsOf(all, grid, step),
    snare: stepsOf(snare, grid, step),
    low: stepsOf(low, grid, step),
  };
  const opening = Math.round((start - grid) / step);
  const looks = Array.from({ length: STEPS }, (_, turn) => {
    let like = (((opening - turn) % STEPS) + STEPS) % STEPS === 0 ? BEGINS_ON_ONE : 0;
    for (const which of ['all', 'snare', 'low'] as const)
      for (let at = 0; at < STEPS; at += 1)
        like += (SHAPE[which][at]! * lines[which][(at + turn) % STEPS]!) / STEPS;
    return like;
  });
  const bar = IN_A_BAR * period;
  let begin = grid + looks.indexOf(Math.max(...looks)) * step;
  // (A one that comes out a hundredth of a second before the recording begins is its beginning.)
  begin -= Math.floor((begin + 3) / bar) * bar;

  const bpm = (60 * HOPS) / period;
  return {
    bpm: Math.abs(bpm - Math.round(bpm)) < WHOLE ? Math.round(bpm) : bpm,
    first: Math.max(0, begin / HOPS),
    sure,
  };
}

/** Fewer taps than this say nothing about the speed. */
export const FEWEST_TAPS = 4;

/**
 * The beat as someone tapped it along with the recording: one tap to a beat,
 * the first of them on a one, each in seconds from the beginning of the
 * recording. A hand says how fast to a few parts in a hundred and where to a
 * few hundredths of a second. The recording says both exactly, once it is
 * known where to look: the speed is the one near the tapped one at which the
 * recording folds most sharply, and the beat is the step of the bar that lies
 * nearest to where the taps were.
 */
export function fromTaps(begins: Begins, taps: readonly number[]): Found | null {
  if (taps.length < FEWEST_TAPS) return null;
  const gaps = taps.slice(1).map((tap, i) => tap - taps[i]!);
  const gap = [...gaps].sort((x, y) => x - y)[Math.floor(gaps.length / 2)]!;
  if (!(gap > 0.2 && gap < 2.5)) return null;
  const found = findBeat(begins, 60 / gap) ?? { bpm: 60 / gap, first: taps[0]!, sure: 0 };
  const beat = 60 / found.bpm;
  const step = beat / IN_A_BAR;
  // How far the taps lie from the beats that were found, as an angle: a tap just before a beat and one just after it are near each other.
  let [x, y] = [0, 0];
  for (const tap of taps) {
    const turn = (2 * Math.PI * (tap - found.first)) / beat;
    [x, y] = [x + Math.cos(turn), y + Math.sin(turn)];
  }
  const off = (Math.atan2(y, x) / (2 * Math.PI)) * beat;
  const on = found.first + Math.round(off / step) * step;
  const one = on + Math.round((taps[0]! - on) / beat) * beat;
  const bar = IN_A_BAR * beat;
  return { ...found, first: Math.max(0, one - Math.floor((one + 0.015) / bar) * bar) };
}

/** The same music counted half as fast, or twice as fast. The first bar begins where it began. */
export const halfAsFast = (found: Found): Found => ({ ...found, bpm: found.bpm / 2 });
export const twiceAsFast = (found: Found): Found => ({ ...found, bpm: found.bpm * 2 });

/** The first bar begins on the beat nearest to a moment, in seconds: someone said that there is a one. */
export function oneAt(found: Found, at: number): Found {
  const beat = 60 / found.bpm;
  const bar = IN_A_BAR * beat;
  const on = found.first + Math.round((at - found.first) / beat) * beat;
  return { ...found, first: on - Math.floor(on / bar + 1e-9) * bar };
}

/** How near a recording comes to whole bars, as a share of a bar, to count as cut to them: a thirtieth of a second at 90 beats a minute. */
const CUT = 0.012;

/**
 * A recording that begins on a bar line and is a whole number of bars long is
 * a loop that somebody cut to its bars. Then it is those bars from its first
 * sample to its last, whatever was heard to the thousandth: played round, not
 * a thousandth of it may be left out, and none of the silence after it added.
 */
export function cutToBars(found: Found, seconds: number): Found {
  const bar = (IN_A_BAR * 60) / found.bpm;
  const bars = Math.round(seconds / bar);
  if (bars < 1 || found.first > CUT * bar || Math.abs(seconds / bar - bars) > CUT) return found;
  return { ...found, first: 0, bpm: (bars * IN_A_BAR * 60) / seconds };
}

/** So much of its last bar a recording may lack and still have that bar, in seconds. */
const LACKS = 0.015;

/** How many whole bars there are from the first one to the end of a recording that is so long, in seconds. */
export function barsIn(found: Pick<Found, 'bpm' | 'first'>, seconds: number): number {
  const bar = (IN_A_BAR * 60) / found.bpm;
  // The first bar line is heard a few thousandths of a second late. A recording that ends on a bar
  // line then seems to lack that much of its last bar, and still has it.
  return Math.max(1, Math.floor((seconds - found.first + LACKS) / bar));
}

/**
 * What the app heard in a bar, for a picture of it: how much begins on each
 * sixteenth, bar after bar. Three lines: low sounds (a bass drum), the sharp
 * stroke that has no low sound in it (a snare or a clap), and everything. Each
 * step from 0 to 9, where 9 is the strongest step of its line. Counted rightly,
 * a bar of rap has its low sound on the first step and its sharp stroke on the
 * fifth and the thirteenth: the second and the fourth beat.
 */
export interface Heard {
  low: number[];
  snare: number[];
  all: number[];
}

export function heardIn(begins: Begins, { bpm, first }: Pick<Found, 'bpm' | 'first'>): Heard {
  const step = ((60 / bpm) * HOPS * IN_A_BAR) / STEPS;
  const line = (values: Float32Array) => {
    const steps = stepsOf(values, first * HOPS, step);
    const most = Math.max(...steps);
    return steps.map((one) => (most > 0 ? Math.round((9 * one) / most) : 0));
  };
  return { low: line(begins.low), snare: line(begins.snare), all: line(begins.all) };
}

/** How loud a sound is from its beginning to its end, in so many steps, each from 0 to 99: the loudest is 99. */
export function shapeOf(samples: Float32Array, steps = 240): number[] {
  const wide = Math.max(1, Math.floor(samples.length / steps));
  const loud = Array.from({ length: Math.min(steps, samples.length) }, (_, at) => {
    let sum = 0;
    for (let k = at * wide; k < (at + 1) * wide; k += 1) sum += samples[k]! * samples[k]!;
    return Math.sqrt(sum / wide);
  });
  const most = Math.max(...loud, 0);
  return loud.map((one) => (most > 0 ? Math.round((99 * one) / most) : 0));
}
