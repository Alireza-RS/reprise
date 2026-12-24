// Taking the crackle out of an old record, so that a speck of dust does not
// count as a note.
//
// Music goes on the way it was going. Whatever sounds, each sample can be
// foretold quite well from the two dozen before it, and just as well from the
// two dozen after it. A speck of dust cannot be foretold from either side. So
// the habit of the sound is worked out for every fiftieth of a second, and
// where it is broken it is asked from both sides:
//
//  - A speck breaks it for less than a thousandth of a second, and before and
//    after that everything goes on as it was.
//  - A note that begins breaks it only for somebody who comes from before.
//    From behind, it is there already until the moment it begins.
//  - A drum breaks it for much longer.
//
// Only the first is cut out, and the gap is filled with what the habit says
// would have been there.

/** So many samples foretell the next one. */
const ORDER = 24;
/** Samples whose habit is worked out together, and those around them that help. */
const SECTION = 1024;
const AROUND = 512;
/** So many times as far off as is usual is a break. */
const BREAK = 6;
/** Longest speck, in seconds. */
const LONGEST = 0.0012;
/** What is off by less than this cannot be heard. */
const LEAST = 2e-5;

/** The habit of a stretch of sound: how each sample follows from those before it. The first number is 1. */
function habitOf(wave: Float32Array, from: number, to: number): Float64Array {
  const length = to - from;
  const faded = new Float64Array(length);
  for (let i = 0; i < length; i += 1)
    faded[i] = (wave[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / length));
  const like = new Float64Array(ORDER + 1);
  for (let lag = 0; lag <= ORDER; lag += 1)
    for (let i = lag; i < length; i += 1) like[lag]! += faded[i]! * faded[i - lag]!;
  const habit = new Float64Array(ORDER + 1);
  habit[0] = 1;
  // A touch of noise keeps the sums from dividing by nothing when a sound is all too regular.
  let left = like[0]! * (1 + 1e-7) + 1e-12;
  const before = new Float64Array(ORDER + 1);
  for (let n = 1; n <= ORDER; n += 1) {
    let sum = like[n]!;
    for (let k = 1; k < n; k += 1) sum += habit[k]! * like[n - k]!;
    const turn = -sum / left;
    before.set(habit);
    for (let k = 1; k < n; k += 1) habit[k] = before[k]! + turn * before[n - k]!;
    habit[n] = turn;
    left *= 1 - turn * turn;
  }
  return habit;
}

/** Fills a gap so that the habit is broken as little as possible around it. */
function fill(wave: Float32Array, from: number, to: number, habit: Float64Array): void {
  const size = to - from;
  const pull = new Float64Array(ORDER + 1);
  for (let lag = 0; lag <= ORDER; lag += 1)
    for (let k = 0; k + lag <= ORDER; k += 1) pull[lag]! += habit[k]! * habit[k + lag]!;
  // As many equations as samples are missing. They are solved from the first to the last and back.
  const rows: Float64Array[] = [];
  const wanted = new Float64Array(size);
  for (let i = 0; i < size; i += 1) {
    for (let lag = 1; lag <= ORDER; lag += 1) {
      const [left, right] = [from + i - lag, from + i + lag];
      if (left < from) wanted[i]! -= pull[lag]! * (wave[left] ?? 0);
      if (right >= to) wanted[i]! -= pull[lag]! * (wave[right] ?? 0);
    }
    rows.push(Float64Array.from({ length: size }, (_, j) => pull[Math.abs(i - j)] ?? 0));
  }
  for (let i = 0; i < size; i += 1)
    for (let j = i + 1; j < size; j += 1) {
      const share = rows[j]![i]! / rows[i]![i]!;
      if (share === 0) continue;
      for (let k = i; k < size; k += 1) rows[j]![k]! -= share * rows[i]![k]!;
      wanted[j]! -= share * wanted[i]!;
    }
  for (let i = size - 1; i >= 0; i -= 1) {
    let sum = wanted[i]!;
    for (let k = i + 1; k < size; k += 1) sum -= rows[i]![k]! * wave[from + k]!;
    wave[from + i] = sum / rows[i]![i]!;
  }
}

/** Takes a sound piece by piece and gives it back without its crackle, about a thirtieth of a second later. */
export class Declicker {
  private readonly longest: number;
  /** How much has to be there after a section before it is looked at. */
  private readonly after: number;
  /** What has not been given back yet, and before it the last bit of what has. */
  private tape = new Float32Array(0);
  private done = 0;
  /** For each sample of a section and a little more: how far it is from what those before it foretell, and those after it. */
  private readonly ahead: Float32Array;
  private readonly behind: Float32Array;

  constructor(sampleRate: number) {
    this.longest = Math.max(3, Math.round(LONGEST * sampleRate));
    this.ahead = new Float32Array(SECTION + this.longest + ORDER);
    this.behind = new Float32Array(SECTION + this.longest + ORDER);
    this.after = Math.max(AROUND, this.longest + 3 * ORDER);
  }

  /** Takes the next samples and gives back those that are settled by them. */
  push(samples: ArrayLike<number>): Float32Array {
    const joined = new Float32Array(this.tape.length + samples.length);
    joined.set(this.tape);
    joined.set(samples, this.tape.length);
    const first = this.done;
    while (this.done + SECTION + this.after <= joined.length) {
      this.clean(joined, this.done, this.done + SECTION);
      this.done += SECTION;
    }
    const settled = joined.slice(first, this.done);
    const from = Math.max(0, this.done - AROUND);
    this.tape = joined.slice(from);
    this.done -= from;
    return settled;
  }

  private clean(wave: Float32Array, from: number, to: number): void {
    const habit = habitOf(wave, from - AROUND, to + AROUND);
    const { ahead, behind } = this;
    /** How far each sample is from what those before it foretell, and those after it. */
    const compare = (first: number, last: number) => {
      for (let i = Math.max(from, first); i <= Math.min(last, from + ahead.length - 1); i += 1) {
        let [a, b] = [0, 0];
        for (let k = 0; k <= ORDER; k += 1) {
          a += habit[k]! * (i >= k ? wave[i - k]! : 0);
          b += habit[k]! * wave[i + k]!;
        }
        ahead[i - from] = Math.abs(a);
        behind[i - from] = Math.abs(b);
      }
    };
    compare(from, from + ahead.length - 1);
    const usual = ahead.slice(0, SECTION).sort()[SECTION >> 1]!;
    const limit = BREAK * Math.max(LEAST, usual);
    for (let i = from; i < to; i += 1) {
      if (ahead[i - from]! <= limit) continue;
      // Up to where it is broken for somebody who comes from behind.
      let last = i - 1;
      for (let k = i; k < i + this.longest + ORDER; k += 1) if (behind[k - from]! > limit) last = k;
      if (last >= i && last - i < this.longest) {
        fill(wave, i, last + 1, habit);
        compare(i - ORDER, last + ORDER);
        i = last;
      } else {
        // A note or a drum: on to where nothing is broken any more.
        let quiet = 0;
        while (i < to && quiet < ORDER) {
          i += 1;
          quiet = i < to && ahead[i - from]! > limit ? 0 : quiet + 1;
        }
      }
    }
  }
}
