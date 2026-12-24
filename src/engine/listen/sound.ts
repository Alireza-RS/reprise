// What a record says about itself while it plays: how fast its beat goes, how
// busy it is, how bright it sounds, how far its loudness swings, and which key
// it is most likely in. All of it is counted from the sound alone.
//
// The sound is cut into slices, a hundred to the second, and each slice is
// split by frequency. After that every question has one idea behind it:
//
// - Where does a note begin? Where many frequencies grow at once.
// - How fast is the beat? The time after which those beginnings come round again.
// - How busy is it? How many beginnings there are in a second.
// - How bright is it? Where the balance point of all frequencies lies.
// - How far does the loudness swing? From its quiet tenth to its loud tenth.
// - Which key? The one whose seven notes there is the most of.
//
// The sound may come from a microphone in a room, so nothing here depends on
// how loud it is, and a record player that runs a little fast or slow is
// allowed for.

import { Declicker } from '../dsp/declick';
import { HIGHEST, Halver } from '../dsp/halve';
import { balancePoint, SpectrumReader } from '../dsp/spectrum';
import { hzToMidi, midiToHz } from '../music/pitch';
import type { Mode } from '../music/scales';
import { rankKeys, type Skylines } from './keyfind';

/** Slices in a second. */
export const SLICES = 100;
/** From here up to `HIGHEST` frequencies are listened to for beginnings and for brightness, in hertz. */
const LOWEST = 60;
/** Each band of frequencies reaches this many times as high as it begins. */
const BAND = 2 ** (1 / 5);
/** The piano keys between which the notes of chords and tunes are looked for. */
const NOTES_FROM = 40;
const NOTES_TO = 86;
/** Up to this key a note belongs to the bass. */
const BASS_TO = 55;
/** Parts of a semitone that are told apart when the notes are looked for. */
const FINE = 10;
const NAMES = 12 * FINE;
const NOTES = Array.from({ length: 12 }, (_, i) => i);
/**
 * A string that sounds one note sounds its overtones too, and the third of them
 * has another name: it lies a fifth higher. So whatever is heard counts for
 * itself, and a little for the note a fifth below it that it may belong to.
 */
const FIFTH = 7;
const MAY_BELONG = 0.3;
/** How much the bass counts beside everything together, and how much it says for a key that its home note is there. */
const BASS = 0.3;
const HOME = 0.5;
/** Whatever is so many times weaker than the strongest frequency of its moment is hiss. */
const HISS = 300;

/**
 * How much there is of each note in music that stays in a key, counted up from
 * its home note: home most, then the other two notes of its chord, then the
 * rest of the scale, and foreign notes hardly at all.
 */
const IN_A_KEY: Skylines = {
  major: [2, 0, 1, 0, 1.4, 1, 0, 1.6, 0, 1, 0, 0.9],
  minor: [2, 0, 1, 1.4, 0, 1, 0, 1.6, 0.9, 0.1, 0.9, 0.3],
};

export interface Sound {
  /** Seconds of sound that all of this rests on. */
  seconds: number;
  /** Beats a minute, and how plain the beat is: 0 is none at all, 1 is a metronome. Null when nothing comes round again. */
  tempo: { bpm: number; plain: number } | null;
  /** How many notes or hits begin in a second. */
  starts: number;
  /** Where the note between two beats falls: 0.5 is halfway, 0.67 is the long-short of swing. Null when there is none, or no telling. */
  between: number | null;
  /** The middle of the balance points of all slices, in hertz. */
  brightness: number;
  /** From the quiet tenth of it to the loud tenth, in decibels. */
  range: number;
  /** The likeliest key, how far it is ahead of the next, and how many cents the record runs sharp. */
  key: { pc: number; mode: Mode; ahead: number; cents: number } | null;
}

/** From here on the likeliest key was right in nine of ten made-up records, and below it in half. */
export const SURELY_KEY = 0.1;
/** Between two beats: up to here it is straight, and from there on it swings. */
export const STRAIGHT = 0.57;
export const SWUNG = 0.6;

/** A row of numbers that grows. */
class Row {
  private values = new Float32Array(4096);
  length = 0;
  constructor(readonly width = 1) {}
  /** Room for one more entry, to be written into. */
  next(): Float32Array {
    const from = this.length * this.width;
    if (from + this.width > this.values.length) {
      const more = new Float32Array(this.values.length * 2);
      more.set(this.values);
      this.values = more;
    }
    this.length += 1;
    return this.values.subarray(from, from + this.width);
  }
  at(i: number): Float32Array {
    return this.values.subarray(i * this.width, (i + 1) * this.width);
  }
  get all(): Float32Array {
    return this.values.subarray(0, this.length * this.width);
  }
}

const mean = (x: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < x.length; i += 1) sum += x[i]!;
  return x.length > 0 ? sum / x.length : 0;
};
/** The value below which a share of all of them lies. */
function below(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const at = share * (sorted.length - 1);
  const low = Math.floor(at);
  const high = Math.min(sorted.length - 1, low + 1);
  return sorted[low]! + (at - low) * (sorted[high]! - sorted[low]!);
}

/** Listens to a sound piece by piece and answers for any stretch of it. */
export class SoundMeter {
  private readonly sampleRate: number;
  private readonly halver: Halver;
  /** Samples from one slice to the next. Not a whole number for every rate there is. */
  private readonly step: number;
  private readonly declicker: Declicker;
  private readonly short: SpectrumReader;
  private readonly long: SpectrumReader;
  /** The first and the last line of the spectrum in each band. */
  private readonly bands: [number, number][] = [];
  /** The latest samples. Slices are cut from it, and what has been used is thrown away. */
  private tape = new Float32Array(1 << 16);
  private filled = 0;
  /** Where the next slice begins on the tape, and the next long look at the notes. */
  private at = 0;
  private notesAt = 0;
  private readonly levels: Row;
  private readonly loudness = new Row();
  private readonly balance = new Row();
  /** How much there is of each name in each long look: of all notes, and of the bass alone. */
  private readonly notes = new Row(2 * NAMES);
  private readonly spectrum: Float32Array;
  private readonly fine: Float32Array;

  constructor(given: number) {
    this.halver = new Halver(given);
    const { sampleRate } = this.halver;
    this.sampleRate = sampleRate;
    this.step = sampleRate / SLICES;
    this.declicker = new Declicker(sampleRate);
    // A slice is about a twentieth of a second, and a look at the notes about a sixth.
    const near = (seconds: number) => 2 ** Math.round(Math.log2(seconds * sampleRate));
    this.short = new SpectrumReader(near(0.043));
    this.long = new SpectrumReader(near(0.18));
    this.spectrum = new Float32Array(this.short.size / 2);
    this.fine = new Float32Array(this.long.size / 2);
    const perLine = sampleRate / this.short.size;
    const last = Math.min(this.short.size / 2 - 1, Math.floor(HIGHEST / perLine));
    for (let from = Math.max(1, Math.round(LOWEST / perLine)); from <= last;) {
      const to = Math.min(last, Math.max(from, Math.round(from * BAND) - 1));
      this.bands.push([from, to]);
      from = to + 1;
    }
    this.levels = new Row(this.bands.length);
  }

  /** How many seconds have been listened to. */
  get seconds(): number {
    return this.loudness.length / SLICES;
  }

  /** How loud each slice was, from 0 to 1. */
  get loud(): Float32Array {
    return this.loudness.all;
  }

  push(sound: Float32Array): void {
    const samples = this.declicker.push(this.halver.push(sound));
    for (let from = 0; from < samples.length;) {
      if (this.filled === this.tape.length) this.makeRoom();
      const count = Math.min(samples.length - from, this.tape.length - this.filled);
      for (let i = 0; i < count; i += 1) this.tape[this.filled + i] = samples[from + i]!;
      this.filled += count;
      from += count;
      while (this.at + this.short.size <= this.filled) this.slice();
      while (this.notesAt + this.long.size <= this.filled) this.lookAtNotes();
    }
  }

  private makeRoom(): void {
    const used = Math.min(Math.floor(this.at), this.notesAt);
    this.tape.copyWithin(0, used, this.filled);
    this.filled -= used;
    this.at -= used;
    this.notesAt -= used;
  }

  private slice(): void {
    const { size } = this.short;
    const lines = this.short.read(this.tape, Math.floor(this.at), this.spectrum);
    const perLine = this.sampleRate / size;
    const first = this.bands[0]![0];
    const last = this.bands.at(-1)![1];
    const heard = lines.subarray(first, last + 1);
    // Added up here and not from the samples, because a turntable rumbles below every note. The reader
    // lets the squares of all frequencies add up to three times the square of the loudness.
    this.loudness.next()[0] = Math.sqrt(heard.reduce((sum, x) => sum + x * x, 0) / 3);
    this.balance.next()[0] = balancePoint(heard, (k) => (first + k) * perLine) ?? 0;
    const out = this.levels.next();
    this.bands.forEach(([from, to], b) => {
      let sum = 0;
      for (let k = from; k <= to; k += 1) sum += lines[k]!;
      out[b] = sum;
    });
    this.at += this.step;
  }

  /** Finds the peaks of the spectrum and notes which of the twelve names each has, to a tenth of a semitone. */
  private lookAtNotes(): void {
    const { size } = this.long;
    const lines = this.long.read(this.tape, this.notesAt, this.fine);
    this.notesAt += size / 2;
    const row = this.notes.next();
    const [all, bass] = [row.subarray(0, NAMES), row.subarray(NAMES)];
    const perLine = this.sampleRate / size;
    const to = Math.min(lines.length - 2, Math.floor(midiToHz(NOTES_TO) / perLine));
    let top = 0;
    for (let k = 2; k <= to; k += 1) top = Math.max(top, lines[k]!);
    for (let k = Math.max(2, Math.floor(midiToHz(NOTES_FROM) / perLine)); k <= to; k += 1) {
      const here = lines[k]!;
      if (here < top / HISS || here <= lines[k - 1]! || here < lines[k + 1]!) continue;
      // The top of the bow through three neighbours lies nearer to the note than the middle one does.
      const [l, c, r] = [lines[k - 1]!, here, lines[k + 1]!].map((x) => Math.log(x + 1e-12));
      const shift = (l! - r!) / (2 * (l! - 2 * c! + r!) || 1);
      const midi = hzToMidi((k + Math.max(-0.5, Math.min(0.5, shift))) * perLine);
      const name = Math.round(midi * FINE) % NAMES;
      const strength = Math.sqrt(here);
      all[name]! += strength;
      all[(name + NAMES - FIFTH * FINE) % NAMES]! += MAY_BELONG * strength;
      if (midi < BASS_TO) bass[name]! += strength;
    }
    // A moment with many notes counts no more than one with few, and a soft one a little less than a loud one.
    for (const part of [all, bass]) {
      const sum = mean(part) * NAMES;
      if (sum > 0) for (let n = 0; n < NAMES; n += 1) part[n]! *= Math.sqrt(top) / sum;
    }
  }

  /** What was heard between two moments, or null when that is too short or was as good as silent. */
  read(from = 0, to = this.seconds): Sound | null {
    const first = Math.max(0, Math.round(from * SLICES));
    const last = Math.min(this.loudness.length, Math.round(to * SLICES));
    if (last - first < 3 * SLICES) return null;
    const loud = Array.from({ length: last - first }, (_, i) => this.loudness.at(first + i)[0]!);
    const top = below(loud, 0.99);
    if (top < 0.001) return null;
    const growth = this.growth(first, last);
    const starts = beginnings(growth);
    const tempo = tempoOf(growth);
    const sounding = loud.flatMap((level, i) => (level > top / 30 ? [first + i] : []));
    return {
      seconds: (last - first) / SLICES,
      tempo,
      starts: starts.length / ((last - first) / SLICES),
      between: tempo && tempo.plain > 0.2 ? betweenBeats(growth, starts, tempo.bpm) : null,
      brightness: below(
        sounding.map((i) => this.balance.at(i)[0]!),
        0.5,
      ),
      range: rangeOf(loud),
      key: this.keyOf(first, last),
    };
  }

  /**
   * How much each slice adds to the one before the last, over all bands.
   * Strengths are compared as the ear compares them, by their logarithm, and
   * measured against the loudest, so that turning the sound up changes
   * nothing. A band is held against its neighbours as well: a voice that
   * wavers moves from one band into the next, and nothing new begins by that.
   */
  private growth(first: number, last: number): number[] {
    const width = this.bands.length;
    const tops: number[] = [];
    for (let i = first; i < last; i += 1) tops.push(Math.max(...this.levels.at(i)));
    const scale = 100 / Math.max(1e-9, below(tops, 0.99));
    const out: number[] = [0, 0];
    const logs = (i: number) => this.levels.at(i).map((x) => Math.log1p(scale * x));
    let [before, between] = [logs(first), logs(first + 1)];
    for (let i = first + 2; i < last; i += 1) {
      const now = logs(i);
      let sum = 0;
      for (let b = 0; b < width; b += 1) {
        const most = Math.max(
          before[b]!,
          before[Math.max(0, b - 1)]!,
          before[Math.min(width - 1, b + 1)]!,
        );
        if (now[b]! > most) sum += now[b]! - most;
      }
      out.push(sum / width);
      [before, between] = [between, now];
    }
    return out;
  }

  private keyOf(first: number, last: number): Sound['key'] {
    // The long looks are taken at a pace of their own.
    const perSecond = this.sampleRate / (this.long.size / 2);
    const from = Math.floor((first / SLICES) * perSecond);
    const to = Math.min(this.notes.length, Math.ceil((last / SLICES) * perSecond));
    const sum = new Float64Array(2 * NAMES);
    for (let i = from; i < to; i += 1) this.notes.at(i).forEach((x, n) => (sum[n]! += x));
    const [all, bass] = [sum.subarray(0, NAMES), sum.subarray(NAMES)];
    if (mean(all) === 0) return null;
    /** How much there is of a note, if all of them lie `off` tenths of a semitone away from ours. */
    const near = (of: Float64Array, note: number, off: number) => {
      let out = 0;
      for (let d = -3; d <= 3; d += 1)
        out += (1 - Math.abs(d) / FINE) * of[(note * FINE + off + d + NAMES) % NAMES]!;
      return out;
    };
    // How far off they lie is where most of them gather.
    let best = { off: 0, sum: -1 };
    for (let off = -FINE / 2; off < FINE / 2; off += 1) {
      const gathered = NOTES.reduce((so, note) => so + near(all, note, off), 0);
      if (gathered > best.sum) best = { off, sum: gathered };
    }
    const shares = (of: Float64Array) => {
      const each = NOTES.map((note) => near(of, note, best.off));
      const whole = each.reduce((a, b) => a + b, 0) || 1;
      return each.map((x) => x / whole);
    };
    const [notes, low] = [shares(all), shares(bass)];
    const ranked = rankKeys(
      notes.map((x, note) => x + BASS * low[note]!),
      IN_A_KEY,
    )
      .map((guess) => ({ ...guess, fit: guess.fit + HOME * low[guess.pc]! }))
      .sort((a, b) => b.fit - a.fit);
    const [likeliest, next] = ranked;
    return {
      pc: likeliest!.pc,
      mode: likeliest!.mode,
      ahead: likeliest!.fit - next!.fit,
      cents: (best.off * 100) / FINE,
    };
  }
}

/** A growth smaller than this is the waver of a voice or the hiss of a record. A soft drum reaches about twice as much. */
const LEAST = 0.06;
/** And what begins stands out from the third of a second before it. */
const OUT = 1.1;

/** The slices in which something begins: tops that stand out from what is around them. */
export function beginnings(growth: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i + 1 < growth.length; i += 1) {
    const here = growth[i]!;
    let isTop = here >= LEAST;
    for (let j = Math.max(0, i - 3); isTop && j <= Math.min(growth.length - 1, i + 3); j += 1)
      if (growth[j]! > here || (growth[j]! === here && j < i)) isTop = false;
    if (isTop && here > OUT * mean(growth.slice(Math.max(0, i - 30), i + 11))) out.push(i);
  }
  return out;
}

/** The tempo that most people tap to unless something speaks for another, and how strongly it draws, in octaves. */
const USUAL = 120;
const DRAW = 0.8;
const SLOWEST = 45;
const FASTEST = 210;

/** Held against itself, shifted by some time: how much of the pattern is there again after each number of slices. */
function comesRound(growth: readonly number[], longest: number): number[] {
  // What matters is what stands out from its surroundings, not the slow swell of the whole.
  const clean = growth.map((x, i) => {
    const around = growth.slice(Math.max(0, i - 40), i + 41);
    return Math.max(0, x - mean(around));
  });
  const middle = mean(clean);
  const flat = clean.map((x) => x - middle);
  const out: number[] = [];
  for (let lag = 0; lag <= longest; lag += 1) {
    let sum = 0;
    for (let i = lag; i < flat.length; i += 1) sum += flat[i]! * flat[i - lag]!;
    out.push(sum / (flat.length - lag));
  }
  return out.map((x) => (out[0]! > 0 ? x / out[0]! : 0));
}

/** How fast the beat goes: the gap at which the beginnings keep coming round, twice, three times and more. */
export function tempoOf(growth: readonly number[]): Sound['tempo'] {
  const longest = Math.min(8 * SLICES, Math.floor(growth.length / 2));
  const again = comesRound(growth, longest);
  const at = (lag: number) => {
    const low = Math.floor(lag);
    // Beats do not fall on slices exactly, and players do not play like clocks.
    const near = [low - 1, low, low + 1, low + 2].map((l) => again[l] ?? 0);
    return Math.max(...near);
  };
  let best = { bpm: 0, score: 0, plain: 0 };
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm *= 1.0025) {
    const beat = (60 * SLICES) / bpm;
    const times = Math.min(6, Math.floor(longest / beat));
    if (times < 2) continue;
    const returns = Array.from({ length: times }, (_, k) => at((k + 1) * beat));
    // Where every other return is missing altogether, this is only half of a beat.
    if (returns.filter((there) => there <= 0).length * 2 >= times) continue;
    const plain = mean(returns);
    const score = plain * Math.exp(-0.5 * (Math.log2(bpm / USUAL) / DRAW) ** 2);
    if (score > best.score) best = { bpm, score, plain };
  }
  return best.score > 0
    ? { bpm: finer(again, best.bpm, longest), plain: Math.min(1, best.plain) }
    : null;
}

/** Each return of the beat says how long a beat is, and the later ones say it more exactly: an error is shared by more of them. */
function finer(again: readonly number[], bpm: number, longest: number): number {
  const beat = (60 * SLICES) / bpm;
  let [sum, weights] = [0, 0];
  for (let k = 1; (k + 0.1) * beat < longest; k += 1) {
    const near = Math.round(k * beat);
    const reach = Math.max(2, Math.round(0.01 * near));
    let top = near;
    for (let lag = near - reach; lag <= near + reach; lag += 1)
      if ((again[lag] ?? 0) > (again[top] ?? 0)) top = lag;
    const [l, c, r] = [again[top - 1] ?? 0, again[top] ?? 0, again[top + 1] ?? 0];
    if (c <= 0 || c < l || c < r) continue;
    const peak = top + (l - r) / (2 * (l - 2 * c + r) || 1);
    sum += c * k * peak;
    weights += c * k * k;
  }
  const better = weights > 0 ? (60 * SLICES * weights) / sum : bpm;
  return Math.abs(better / bpm - 1) < 0.02 ? better : bpm;
}

/**
 * Where the beginnings between two beats lie, as a share of the beat, if they
 * gather in one place. Asked of a quarter of a minute at a time, since no band
 * keeps its tempo to a hair for longer. The middle answer counts.
 */
export function betweenBeats(
  growth: readonly number[],
  starts: readonly number[],
  bpm: number,
): number | null {
  const piece = 15 * SLICES;
  const pieces = Math.max(1, Math.floor(growth.length / piece));
  const places: number[] = [];
  for (let i = 0; i < pieces; i += 1) {
    const [from, to] = [i * piece, i + 1 === pieces ? growth.length : (i + 1) * piece];
    const place = betweenIn(
      growth.slice(from, to),
      starts.flatMap((at) => (at >= from && at < to ? [at - from] : [])),
      bpm,
    );
    if (place !== null) places.push(place);
  }
  return places.length * 3 >= pieces && places.length > 0 ? below(places, 0.5) : null;
}

function betweenIn(
  growth: readonly number[],
  starts: readonly number[],
  bpm: number,
): number | null {
  // First the beats themselves: the tempo to a hair and the moment of the first one, where most falls on them.
  let grid = { beat: 0, first: 0, sum: -1 };
  for (let near = 0.99; near <= 1.0101; near += 0.001) {
    const beat = (60 * SLICES) / (bpm * near);
    for (let first = 0; first < beat; first += 1) {
      let sum = 0;
      let count = 0;
      for (let t = first; t < growth.length; t += beat) {
        const at = Math.round(t);
        sum += Math.max(growth[at - 1] ?? 0, growth[at] ?? 0, growth[at + 1] ?? 0);
        count += 1;
      }
      if (sum / count > grid.sum) grid = { beat, first, sum: sum / count };
    }
  }
  const inside: { place: number; weight: number }[] = [];
  let all = 0;
  for (const at of starts) {
    const place = ((((at - grid.first) / grid.beat) % 1) + 1) % 1;
    const weight = growth[at]!;
    all += weight;
    if (place > 0.36 && place < 0.8) inside.push({ place, weight });
  }
  const sumOf = (of: typeof inside) => of.reduce((sum, { weight }) => sum + weight, 0);
  if (inside.length < 6 || sumOf(inside) < 0.12 * all) return null;
  let best: typeof inside = [];
  for (const { place: from } of inside) {
    const near = inside.filter(({ place }) => place >= from && place < from + 0.11);
    if (sumOf(near) > sumOf(best)) best = near;
  }
  if (sumOf(best) < 0.6 * sumOf(inside)) return null;
  return best.reduce((sum, { place, weight }) => sum + place * weight, 0) / sumOf(best);
}

/** From the quiet tenth to the loud tenth, in blocks of four tenths of a second, in decibels. */
export function rangeOf(loud: readonly number[]): number {
  const block = 0.4 * SLICES;
  const levels: number[] = [];
  for (let from = 0; from + block <= loud.length; from += block / 2) {
    const power = mean(loud.slice(from, from + block).map((x) => x * x));
    levels.push(10 * Math.log10(Math.max(power, 1e-12)));
  }
  // Silence before the music and after it is not part of it.
  const top = Math.max(...levels);
  const inside = levels.filter((level) => level > top - 45);
  return below(inside, 0.9) - below(inside, 0.1);
}
