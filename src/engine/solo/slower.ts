// The same voice, slower, or higher or lower, and still the same voice.
//
// A record that is turned slower gets deeper as well: every vibration is
// drawn out with everything else. To keep the height, the vibrations have to
// stay as long as they are, and there have to be more of them. That is what is
// done here. The sound is cut at every vibration of the throat, and for half
// the speed each of them is put down twice, one after the other, each passing
// over smoothly into the next. For another height they are put closer together
// or further apart. The colour of the voice, which is the shape of each single
// vibration, stays as it was: so a voice that is moved does not become a mouse
// or a giant.
//
// Where nothing vibrates, in a consonant or a breath, or where several notes
// sound at once, there is nothing to cut at. There somewhat longer pieces are
// taken, each from the place near by where it goes on best from the last one.

import { midiToHz } from '../music/pitch';
import { stretches, type VoicePoint } from '../voice/line';

export interface Slowly {
  /** 1 is as it was sung, 0.5 half as fast. */
  speed: number;
  /** How far it is moved, in cents. */
  cents?: number;
}

/**
 * Points no further apart than this belong to one sound, in ms. Where the voice jumps between two notes
 * there is no point for up to a fiftieth of a second, and its vibrations go on all the same: cut there,
 * the short high notes of a tahrir would be smeared.
 */
const JOINED = 23;
/** So far from where it is due the next vibration may begin, as a share of its length. */
const EARLY = 0.22;
/** Pieces of what does not vibrate are so long, and are looked for so far around their place, in seconds. */
const PIECE = 0.018;
const SEARCHED = 0.007;
/** Without a pitch for longer than this, in seconds, it is not a consonant but something else that sounds, and it is moved too. */
const CONSONANT = 0.35;

/** A place in the sound between two of its samples, on a curve through the four nearest. */
function at(x: Float32Array, place: number): number {
  const i = Math.floor(place);
  const t = place - i;
  const [a, b, c, d] = [x[i - 1] ?? 0, x[i] ?? 0, x[i + 1] ?? 0, x[i + 2] ?? 0];
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

/** How well what lies around one place fits what lies around another, looked at every few samples. */
function likeness(x: Float32Array, a: number, b: number, half: number, step: number): number {
  let [both, one, other] = [0, 1e-12, 1e-12];
  for (let k = -half; k <= half; k += step) {
    const [p, q] = [x[a + k] ?? 0, x[b + k] ?? 0];
    both += p * q;
    one += p * p;
    other += q * q;
  }
  return both / Math.sqrt(one * other);
}

/** One sound with a pitch: where each of its vibrations is, in samples. */
interface Sounding {
  from: number;
  to: number;
  marks: number[];
}

/** Follows the vibrations of one sound from its loudest place to both of its ends. */
function marksIn(x: Float32Array, hz: number, points: readonly VoicePoint[]): Sounding {
  const placeOf = (ms: number) => (ms / 1000) * hz;
  const [from, to] = [placeOf(points[0]!.ms), placeOf(points.at(-1)!.ms)];
  // The point nearest to a place. Between two notes some points are missing, so it is looked for by its time.
  let near = 0;
  const periodAt = (place: number): number => {
    const ms = (place / hz) * 1000;
    const isNearer = (k: number) =>
      k in points && Math.abs(points[k]!.ms - ms) < Math.abs(points[near]!.ms - ms);
    while (isNearer(near + 1)) near += 1;
    while (isNearer(near - 1)) near -= 1;
    return hz / midiToHz(points[near]!.midi);
  };
  const loudest = points.reduce((best, p) => (p.level > best.level ? p : best));
  let start = Math.round(placeOf(loudest.ms));
  const half = Math.round(periodAt(start) / 2);
  for (let i = start - half, c = start, most = 0; i <= c + half; i += 1)
    if (Math.abs(x[i] ?? 0) > most) [most, start] = [Math.abs(x[i]!), i];
  const follow = (way: 1 | -1): number[] => {
    const out: number[] = [];
    let last = start;
    for (;;) {
      const period = periodAt(last + (way * periodAt(last)) / 2);
      const due = last + way * period;
      if (way > 0 ? due > to + period / 2 : due < from - period / 2) return out;
      const reach = Math.max(2, Math.round(period * EARLY));
      const wide = Math.round(period * 0.6);
      const step = Math.max(1, Math.floor(period / 40));
      const [a, b] = [Math.round(last), Math.round(due)];
      const fits: number[] = [];
      for (let d = -reach - 1; d <= reach + 1; d += 1)
        fits.push(likeness(x, a, b + d, wide, step) - 0.12 * (d / reach) ** 2);
      let best = 1;
      for (let i = 1; i < fits.length - 1; i += 1) if (fits[i]! > fits[best]!) best = i;
      const [p, q, r] = [fits[best - 1]!, fits[best]!, fits[best + 1]!];
      const bend = p - 2 * q + r;
      const shift = bend < 0 ? Math.max(-0.5, Math.min(0.5, (p - r) / (2 * bend))) : 0;
      last = b + (best - reach - 1) + shift + (last - a);
      out.push(last);
    }
  };
  return { from, to, marks: [...follow(-1).reverse(), start, ...follow(1)] };
}

/**
 * A stretch of sound played slower, and moved by some cents. `line` is the fine
 * line of the voice in it, its times counted from the first sample.
 */
export function slowed(
  x: Float32Array,
  hz: number,
  line: readonly VoicePoint[],
  { speed, cents = 0 }: Slowly,
): Float32Array {
  if (speed === 1 && cents === 0) return x.slice();
  const ratio = 2 ** (cents / 1200);
  const sounds = stretches(line, JOINED)
    .filter((points) => points.length >= 4)
    .map((points) => marksIn(x, hz, points))
    .filter(({ marks }) => marks.length >= 3);
  const out = new Float32Array(Math.ceil(x.length / speed));
  const piece = Math.round(PIECE * hz);
  const reach = Math.round(SEARCHED * hz);

  /** Which sound is being played, and which of its vibrations. */
  let sound = 0;
  let mark = 0;
  /** What is put down at a place: one source, or two that are mixed, and how fast it is read. */
  interface Grain {
    due: number;
    places: [place: number, share: number][];
    rate: number;
  }
  const grainAt = (due: number, before: Grain | null): Grain & { next: number } => {
    const place = due * speed;
    while (sound < sounds.length && place > sounds[sound]!.marks.at(-1)!)
      [sound, mark] = [sound + 1, 0];
    const its = sounds[sound];
    if (its && place >= its.marks[0]!) {
      const { marks } = its;
      while (mark < marks.length - 2 && marks[mark + 1]! <= place) mark += 1;
      const [a, b] = [marks[mark]!, marks[mark + 1]!];
      const share = Math.min(1, Math.max(0, (place - a) / (b - a)));
      return {
        due,
        places: [
          [a, 1 - share],
          [b, share],
        ],
        rate: 1,
        next: due + (b - a) / ratio,
      };
    }
    // Nothing vibrates here. Until something does, piece after piece.
    const [last, coming] = [sounds[sound - 1]?.marks.at(-1) ?? 0, its?.marks[0] ?? x.length];
    const rate = coming - last > CONSONANT * hz ? ratio : 1;
    const next = Math.min(
      due + piece,
      Math.max(due + piece / 3, its ? its.marks[0]! / speed : Infinity),
    );
    if (!before) return { due, places: [[place, 1]], rate, next };
    const goesOn =
      before.places.reduce((best, one) => (one[1] > best[1] ? one : best))[0] +
      (due - before.due) * before.rate;
    let best = { off: 0, fit: -Infinity };
    for (let off = -reach; off <= reach; off += 3) {
      const fit =
        likeness(x, Math.round(goesOn), Math.round(place) + off, piece >> 1, 5) -
        0.02 * Math.abs(off / reach);
      if (fit > best.fit) best = { off, fit };
    }
    return { due, places: [[Math.round(place) + best.off, 1]], rate, next };
  };

  /** Adds a piece to what is there. It comes up from `from` on, is there in full when it is due, and gone at `to`. */
  const lay = ({ due, places, rate }: Grain, from: number, to: number): void => {
    for (const [start, end, way] of [
      [from, due, -1],
      [due, to, 1],
    ] as const) {
      const [first, last] = [Math.ceil(start), Math.min(out.length, Math.ceil(end))];
      for (const [place, share] of places) {
        if (share <= 0 || last <= first) continue;
        // It comes and goes as half a wave does. Each value of one follows from the two before it.
        const angle = Math.PI / (end - start);
        const twice = 2 * Math.cos(angle);
        let now = Math.cos(angle * (first - start));
        let before = Math.cos(angle * (first - 1 - start));
        // At its own pace every sample of it lies in the same way between its neighbours.
        const shift = place - due;
        const i = Math.floor(shift);
        const t = shift - i;
        const a = 0.5 * t * (t * (2 - t) - 1);
        const b = 1 + 0.5 * t * t * (3 * t - 5);
        const c = 0.5 * t * (1 + t * (4 - 3 * t));
        const d = 0.5 * t * t * (t - 1);
        for (let n = first; n < last; n += 1) {
          const k = n + i;
          const sample =
            rate !== 1
              ? at(x, place + (n - due) * rate)
              : k >= 1 && k + 2 < x.length
                ? a * x[k - 1]! + b * x[k]! + c * x[k + 1]! + d * x[k + 2]!
                : 0;
          out[n]! += share * (0.5 + 0.5 * way * now) * sample;
          [before, now] = [now, twice * now - before];
        }
      }
    }
  };
  let last = 0;
  let one = grainAt(0, null);
  while (last < out.length) {
    const other = grainAt(one.next, one);
    lay(one, last, other.due);
    last = one.due;
    one = other;
    if (last >= out.length) break;
  }
  return out;
}
