// Hearing a guitar through the microphone: which chord a strum was, when the
// strums came, and how far a string is from its note.
//
// A strummed chord is several strings at once, so no single pitch can be read
// from it. What can be read is how strongly each of the twelve notes sounds,
// whatever its octave: an E minor chord is E, G and B, on six strings. A strum
// is told from another by that.
//
// Nothing here knows a browser, so that it can be tested on generated sound.

import { PitchDetector } from 'pitchy';
import { LowPass, toneLevel } from '../dsp/biquad';
import { midiToHz } from '../music/pitch';
import { LISTEN_BELOW_HZ } from '../time/clicksound';
import { OnsetDetector } from '../time/onsets';
import { CHORD_SHAPES, soundingOf, type ChordShape } from './chords';
import { centsFromString, nearestString, STRINGS } from './strings';

/**
 * The notes that are listened for in a strum: from the open fifth string up to the third fret of
 * the first, which is the highest note of these chords. Below that, neighbours lie closer together
 * than a third of a second of sound can tell apart; the lowest string is heard all the same, by
 * its second wave. Above it lie only the high waves of the low strings, and from the fifth wave on
 * those are notes that the chord has not got: the fifth wave of the low E is a G sharp.
 */
export const HEARD_FROM = 45;
export const HEARD_TO = 67;
/**
 * A string may be a little off its note and still count: each note is looked for at these
 * distances, in cents. Wider than this, and a strong low string would be heard as its neighbour
 * too: at the bottom of the band two notes are only seven waves a second apart.
 */
const BESIDE = [-20, 0, 20];
/**
 * How strong the waves of a plucked string are beside its lowest: the second is an octave up, the
 * third a fifth above that, the fourth two octaves up.
 */
const WAVES: readonly (readonly [number, number])[] = [
  [1, 1],
  [2, 0.5],
  [3, 0.35],
  [4, 0.25],
];

const unit = (values: number[]): number[] => {
  const length = Math.hypot(...values);
  return length > 0 ? values.map((value) => value / length) : values;
};

/** How strongly each of the twelve notes (C first) sounds in a stretch of sound, as a list of length one. */
export const notesIn = (sound: ArrayLike<number>, sampleRate: number, a4?: number): number[] =>
  unit(levelsIn(sound, sampleRate, a4));

/**
 * What a strum added: the notes after it, less what was ringing before it. A chord that is left
 * goes on sounding under the next one, on its open strings at least, and would be heard as part
 * of it. With it all that sounds after the strum, and the share of that which the strum brought.
 */
export function notesAdded(
  before: ArrayLike<number>,
  after: ArrayLike<number>,
  sampleRate: number,
  a4?: number,
): { notes: number[]; whole: number[]; share: number } {
  const was = levelsIn(before, sampleRate, a4);
  const now = levelsIn(after, sampleRate, a4);
  const more = now.map((level, i) => Math.max(0, level - was[i]!));
  const sum = (levels: number[]) => levels.reduce((all, level) => all + level, 0);
  return {
    notes: unit(more),
    whole: unit(now),
    share: sum(more) / Math.max(sum(now), Number.MIN_VALUE),
  };
}

/** The same in the sound's own measure, so that two stretches can be held against each other. */
function levelsIn(sound: ArrayLike<number>, sampleRate: number, a4?: number): number[] {
  // Faded in and out, so that a strong note does not spill into its neighbours.
  const n = sound.length;
  const shaped = new Float32Array(n);
  for (let i = 0; i < n; i += 1)
    shaped[i] = sound[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / Math.max(1, n - 1)));
  const twelve = new Array<number>(12).fill(0);
  for (let midi = HEARD_FROM; midi <= HEARD_TO; midi += 1) {
    let level = 0;
    for (const cents of BESIDE)
      level = Math.max(level, toneLevel(shaped, midiToHz(midi + cents / 100, a4), sampleRate));
    twelve[midi % 12] = twelve[midi % 12]! + level;
  }
  return twelve;
}

/** What a chord is expected to sound like, in the same form: every played string with its waves. */
export function profileOf(shape: ChordShape): number[] {
  const twelve = new Array<number>(12).fill(0);
  for (const { midi } of soundingOf(shape))
    for (const [wave, strength] of WAVES) {
      const at = Math.round(midi + 12 * Math.log2(wave));
      if (at >= HEARD_FROM && at <= HEARD_TO) twelve[at % 12] = twelve[at % 12]! + strength;
    }
  return unit(twelve);
}

const PROFILES = new Map<string, number[]>();
const profile = (name: string): number[] => {
  let known = PROFILES.get(name);
  if (!known) {
    const shape = CHORD_SHAPES[name];
    if (!shape) throw new Error(`There is no chord ${name}`);
    known = profileOf(shape);
    PROFILES.set(name, known);
  }
  return known;
};

/** How alike two such lists are: 1 is the same, 0 nothing in common. */
export const likeness = (a: readonly number[], b: readonly number[]): number =>
  a.reduce((sum, value, i) => sum + value * b[i]!, 0);

/** How much what was heard is like each of some chords, the most alike first. */
export function ranked(
  heard: readonly number[],
  names: readonly string[],
): { name: string; likeness: number }[] {
  return names
    .map((name) => ({ name, likeness: likeness(heard, profile(name)) }))
    .sort((a, b) => b.likeness - a.likeness);
}

/** What is heard has to be at least this much like a chord to be taken for it. */
export const LIKE_ENOUGH = 0.7;
/**
 * Where two chords are told apart, what speaks for the one has to be at least twice as strong as
 * what speaks for the other: that is a third of the way from the middle towards it.
 */
export const CLEARLY = 0.33;
/**
 * A note counts as heard where it is at least this strong beside what a clean strum of the chord
 * would give. A muted string gives nothing; a string that rings on from the chord before, or the
 * skirt of a neighbouring note, gives less than this.
 */
export const HEARD_AT_ALL = 0.25;

/** The notes (C is 0) that the played strings of a chord give, whatever their octave. */
const CLASSES = new Map<string, readonly number[]>();
export const notesOf = (name: string): readonly number[] => {
  let known = CLASSES.get(name);
  if (!known) {
    const shape = CHORD_SHAPES[name];
    if (!shape) throw new Error(`There is no chord ${name}`);
    known = [...new Set(soundingOf(shape).map(({ midi }) => midi % 12))];
    CLASSES.set(name, known);
  }
  return known;
};

/**
 * How strongly the notes that one chord has and another has not were heard, beside how strongly
 * a clean strum of it would give them: 1 is as much, 0 not at all.
 */
function ownNotes(heard: readonly number[], mine: string, other: string): number {
  const theirs = notesOf(other);
  const due = profile(mine);
  let got = 0;
  let owed = 0;
  for (const note of notesOf(mine)) {
    if (theirs.includes(note)) continue;
    got += heard[note]!;
    owed += due[note]!;
  }
  return owed > 0 ? got / owed : 0;
}

/**
 * Where something heard lies between two chords: 1 is the first alone, -1 the second alone, 0
 * the middle. Two chords often share most of their notes: C major and A minor share two of three,
 * and E minor and E major differ in one string. So what decides is only what the two do not
 * share. Where none of that was heard, nothing can be said, and the answer is the middle.
 */
export function sideOfTwo(heard: readonly number[], a: string, b: string): number {
  const forA = ownNotes(heard, a, b);
  const forB = ownNotes(heard, b, a);
  return Math.max(forA, forB) < HEARD_AT_ALL ? 0 : (forA - forB) / (forA + forB);
}

/**
 * Which of two chords a strum was. Null where it was neither clearly, or not a chord at all.
 * `whole` is everything that sounded after the strum, where `heard` is only what it added: a
 * strum that adds two notes to four that ring on is a chord all the same.
 */
export function oneOfTwo(
  heard: readonly number[],
  a: string,
  b: string,
  whole: readonly number[] = heard,
): string | null {
  const like = (name: string) =>
    Math.max(likeness(heard, profile(name)), likeness(whole, profile(name)));
  if (Math.max(like(a), like(b)) < LIKE_ENOUGH) return null;
  const side = sideOfTwo(heard, a, b);
  return Math.abs(side) < CLEARLY ? null : side > 0 ? a : b;
}

/** The notes of a chord that were not heard in a strum: every string that gives one of them is muted or on a wrong fret. */
export function unheardOf(heard: readonly number[], name: string): number[] {
  const due = profile(name);
  return notesOf(name).filter((note) => heard[note]! < HEARD_AT_ALL * due[note]!);
}

/**
 * A note that a chord has not got counts as heard where it is at least this strong in the whole
 * of what was heard. On made-up strings a clean strum shows at most 0.11 there, and one finger a
 * fret off shows 0.41 in the middle.
 */
export const FOREIGN = 0.25;

/** The strongest note (C is 0) that does not belong to a chord, where one was heard in a strum. */
export function strangeIn(heard: readonly number[], name: string): number | null {
  const due = profile(name);
  let most = FOREIGN;
  let note: number | null = null;
  for (let i = 0; i < 12; i += 1)
    if (due[i]! < 0.03 && heard[i]! >= most) {
      most = heard[i]!;
      note = i;
    }
  return note;
}

export interface ChordVerdict {
  /**
   * `yes`: it was the chord. `other`: it was clearly another one, named in `heardAs`. `unclear`:
   * it was like the chord, but one of its notes was missing or it could as well be `heardAs`.
   * `none`: nothing like any of the chords was heard.
   */
  verdict: 'yes' | 'other' | 'unclear' | 'none';
  heardAs: string | null;
  /** Notes of the chord (C is 0) that were not heard. */
  unheard: number[];
  /** A note that was heard and does not belong to the chord. */
  strange: number | null;
}

/**
 * Whether a strum was the chord that was asked for, among all the chords it could be taken for.
 * A strum tells the chord, not every string: a muted string whose note another string also gives
 * is not noticed here. For that, the strings are played one by one.
 */
export function wasChord(
  heard: readonly number[],
  asked: string,
  among: readonly string[],
): ChordVerdict {
  const [best] = ranked(heard, among);
  if (!best || best.likeness < LIKE_ENOUGH)
    return { verdict: 'none', heardAs: null, unheard: [], strange: null };
  const unheard = unheardOf(heard, asked);
  const strange = strangeIn(heard, asked);
  let doubt: string | null = null;
  let other: { name: string; likeness: number } | null = null;
  for (const name of among) {
    if (name === asked) continue;
    const side = sideOfTwo(heard, asked, name);
    if (side >= CLEARLY) continue;
    const like = likeness(heard, profile(name));
    if (side <= -CLEARLY && like >= LIKE_ENOUGH && unheardOf(heard, name).length === 0) {
      if (!other || like > other.likeness) other = { name, likeness: like };
    } else if (like >= LIKE_ENOUGH) doubt ??= name;
  }
  if (other) return { verdict: 'other', heardAs: other.name, unheard, strange };
  const isLike = likeness(heard, profile(asked)) >= LIKE_ENOUGH;
  if (doubt || unheard.length > 0 || strange !== null || !isLike)
    return { verdict: 'unclear', heardAs: doubt, unheard, strange };
  return { verdict: 'yes', heardAs: asked, unheard, strange };
}

export interface Strum {
  /** When it began, in ms on the caller's clock. */
  t: number;
  /** How strongly it made each of the twelve notes sound, or null where the next strum came too soon to tell. */
  notes: number[] | null;
  /** The same for everything that sounded after it, with what rang on from before. */
  whole: number[] | null;
}

/** A strum takes this long to cross the strings, and its noise this long to pass: what follows is read. */
const AFTER_STROKE_S = 0.03;
/** As much sound as is read after a strum, where the next one leaves that much. */
const READ_S = 0.3;
/** With less than this, the notes cannot be told. */
const READ_AT_LEAST_S = 0.12;
/** What rang before a strum is read from this much sound, up to a hundredth of a second before it. */
const BEFORE_S = 0.2;
const BEFORE_GAP_S = 0.01;
/** Strokes of one strum, from the first string to the last, are one start. Eighths at 120 beats a minute are 250 ms apart. */
const ONE_STRUM_MS = 110;
/**
 * How loud a guitar arrives depends on the microphone, and nothing here may depend on that. So a
 * strum is not held against a fixed loudness but against the room: it has to be this many times
 * brighter than the quietest tenth of a second heard so far, which is the room's own hiss. Hiss
 * alone never comes near eight times its own mean, and the room may grow four times as loud as
 * its quietest moment before the hiss could be taken for anything.
 */
const OVER_HISS = 8;
/** The tenth of a second, in slices of the detector. */
const HISS_SLICES = 12;
/**
 * Never finer than this, however silent the room. Measured: a strum is about 0.025 times its
 * own peak in brightness, so this lets through a guitar that arrives five hundred times under
 * full loudness; and the metronome's click, after both filters, is 0.00002 times its peak, so
 * even a click at full loudness stays under it.
 */
const FLOOR_AT_LEAST = 0.00005;
/** Until a tenth of a second of the room has been heard. */
const FLOOR_AT_FIRST = 0.002;
/**
 * Exact nothing for this many slices (a third of a second) is a room without any hiss: sound
 * fed in by wire, or a microphone that shuts itself between sounds. Shorter than that it is a
 * gap in what the microphone gave, and says nothing about the room.
 */
const SILENT_ROOM_SLICES = 38;
/**
 * A strum adds notes to what was ringing. A start that adds less than this share of what sounds
 * after it is no strum: fingers squeaking along a wound string on the way to the next chord are
 * bright and sudden, and bring no note with them. Measured on made-up strings: a squeak adds
 * nothing at all, a change of chord never under a third.
 */
export const ADDS_AT_LEAST = 0.08;

/**
 * Listens for strums. A string that is plucked again while it still rings does not get much
 * louder, but it gets brighter: its high waves have died away by then, and the pluck brings them
 * back. So the starts are looked for in the brightness of the sound, below where the metronome's
 * click lies.
 */
export class StrumEar {
  private readonly filter: LowPass;
  /** A second time through the same filter, for finding the starts: after that, nothing is left of the click. */
  private readonly again: LowPass;
  private readonly finder: OnsetDetector;
  private readonly kept: Float32Array;
  private clean = new Float32Array(512);
  private cleaner = new Float32Array(512);
  private written = 0;
  private before = 0;
  /** How bright the last slices were, and the quietest that a tenth of a second has been. */
  private readonly lately: number[] = [];
  private hiss = Infinity;
  private silentFor = 0;
  /** Starts that have not been read yet, by the number of their first sample. */
  private readonly waiting: number[] = [];

  constructor(
    readonly sampleRate: number,
    /** What the A above middle C is tuned to, where it is not 440. */
    readonly a4?: number,
  ) {
    this.filter = new LowPass(sampleRate, LISTEN_BELOW_HZ);
    this.again = new LowPass(sampleRate, LISTEN_BELOW_HZ);
    this.kept = new Float32Array(
      Math.ceil(sampleRate * (BEFORE_S + BEFORE_GAP_S + AFTER_STROKE_S + READ_S + 0.5)),
    );
    this.finder = new OnsetDetector(sampleRate, {
      // Slices of eight thousandths of a second, each held against the eighty before it. A clap
      // is found in slices six times shorter; in those, a chord that rings looks like a row of
      // starts, one for every swing of its lowest string. (Measured on 358 made-up strums that
      // ring into each other: none missed and one too many. With the short slices, 43 and 319.)
      hop: Math.round(sampleRate * 0.008),
      lookbackMs: 80,
      floor: FLOOR_AT_FIRST,
      floorNow: () =>
        Number.isFinite(this.hiss)
          ? Math.max(FLOOR_AT_LEAST, OVER_HISS * this.hiss)
          : FLOOR_AT_FIRST,
      rise: 1.35,
      refractoryMs: ONE_STRUM_MS,
      // How fast the sound moves from one sample to the next: high waves count for more than low ones.
      level: (slice) => {
        let sum = 0;
        for (let i = 0; i < slice.length; i += 1) {
          const step = slice[i]! - this.before;
          this.before = slice[i]!;
          sum += step * step;
        }
        const bright = Math.sqrt(sum / Math.max(1, slice.length));
        this.lately.push(bright);
        if (this.lately.length > HISS_SLICES) this.lately.shift();
        this.silentFor = bright > 0 ? 0 : this.silentFor + 1;
        if (this.silentFor >= SILENT_ROOM_SLICES) this.hiss = 0;
        else if (this.lately.length === HISS_SLICES && this.lately.every((one) => one > 0)) {
          let mean = 0;
          for (const one of this.lately) mean += one;
          this.hiss = Math.min(this.hiss, mean / HISS_SLICES);
        }
        return bright;
      },
    });
  }

  /**
   * Feeds a block of sound that ended at `endMs`. Returns the moments at which strums began in
   * it, for keeping time by, and the strums whose notes can be told by now, a third of a second
   * after each began.
   */
  push(samples: Float32Array, endMs: number): { starts: number[]; strums: Strum[] } {
    if (this.clean.length !== samples.length) this.clean = new Float32Array(samples.length);
    const clean = this.filter.process(samples, this.clean);
    for (let i = 0; i < clean.length; i += 1)
      this.kept[(this.written + i) % this.kept.length] = clean[i]!;
    this.written += clean.length;
    const perMs = this.sampleRate / 1000;
    const numberOf = (ms: number) => Math.round(this.written - (endMs - ms) * perMs);
    if (this.cleaner.length !== samples.length) this.cleaner = new Float32Array(samples.length);
    const starts: number[] = [];
    for (const { t } of this.finder.push(this.again.process(clean, this.cleaner), endMs)) {
      this.waiting.push(numberOf(t));
      starts.push(t);
    }

    const out: Strum[] = [];
    const skip = Math.round(AFTER_STROKE_S * this.sampleRate);
    const whole = Math.round(READ_S * this.sampleRate);
    while (this.waiting.length > 0) {
      const from = this.waiting[0]! + skip;
      const next = this.waiting[1];
      // What can be read ends where the next strum begins.
      const room = next === undefined ? whole : Math.min(whole, next - from);
      if (next === undefined && this.written < from + whole) break;
      const t = endMs - (this.written - this.waiting[0]!) / perMs;
      this.waiting.shift();
      if (room < READ_AT_LEAST_S * this.sampleRate) {
        out.push({ t, notes: null, whole: null });
        continue;
      }
      const sound = new Float32Array(room);
      for (let i = 0; i < room; i += 1) sound[i] = this.kept[(from + i) % this.kept.length]!;
      const began = from - skip;
      const lead = Math.round(BEFORE_S * this.sampleRate);
      const until = began - Math.round(BEFORE_GAP_S * this.sampleRate);
      const before = new Float32Array(lead);
      // (Before the very first sound there is nothing, and nothing is taken off.)
      if (until - lead >= 0)
        for (let i = 0; i < lead; i += 1)
          before[i] = this.kept[(until - lead + i) % this.kept.length]!;
      const { notes, whole: all, share } = notesAdded(before, sound, this.sampleRate, this.a4);
      // Bright and sudden, and no note came with it: not a strum.
      if (share < ADDS_AT_LEAST) continue;
      out.push({ t, notes, whole: all });
    }
    return { starts, strums: out };
  }
}

/** Counts how often a learner gets from one chord to the other. */
export class ChangeCounter {
  /** Arrivals at the other chord so far. */
  changes = 0;
  /** The chord that was heard last. */
  at: string | null = null;
  /** Strums that were neither chord clearly. */
  unclear = 0;

  constructor(readonly pair: readonly [string, string]) {}

  /** Takes a strum. Says which of the two it was, and whether it counted as a change. */
  take({ notes, whole }: Pick<Strum, 'notes' | 'whole'>): {
    heard: string | null;
    counted: boolean;
  } {
    const heard = notes ? oneOfTwo(notes, this.pair[0], this.pair[1], whole ?? notes) : null;
    if (!heard) {
      this.unclear += 1;
      return { heard: null, counted: false };
    }
    const counted = this.at !== null && heard !== this.at;
    if (counted) this.changes += 1;
    this.at = heard;
    return { heard, counted };
  }
}

/** Samples that the tuner looks at: a sixth of a second, which is fourteen waves of the lowest string. */
export const TUNER_WINDOW = 8192;
/** A new reading after this many samples. */
const TUNER_STEP = 2048;

export interface TunerReading {
  hz: number;
  /** How clearly one pitch stood out, from 0 to 1. */
  clarity: number;
  /** How loud the stretch was. */
  level: number;
  /** How loud the quietest stretch so far was: the room, with its hiss and its hum. */
  room?: number;
}

/**
 * A pitch reading that is slow and exact, for tuning. The ear that follows playing looks at a
 * twentieth of a second, in which the lowest string swings three and a half times: enough to
 * name the note, too little to tune by.
 */
export class LongEar {
  private readonly filter: LowPass;
  private readonly detector = PitchDetector.forFloat32Array(TUNER_WINDOW);
  private readonly window = new Float32Array(TUNER_WINDOW);
  private clean = new Float32Array(512);
  private filled = 0;
  private since = 0;
  private room = Infinity;

  constructor(readonly sampleRate: number) {
    this.filter = new LowPass(sampleRate, LISTEN_BELOW_HZ);
  }

  /** Feeds a block of sound. Returns a reading about twenty times a second, and null in between. */
  push(samples: Float32Array): TunerReading | null {
    if (this.clean.length !== samples.length) this.clean = new Float32Array(samples.length);
    const clean = this.filter.process(samples, this.clean);
    const n = Math.min(clean.length, TUNER_WINDOW);
    this.window.copyWithin(0, n);
    this.window.set(clean.subarray(clean.length - n), TUNER_WINDOW - n);
    this.filled = Math.min(TUNER_WINDOW, this.filled + n);
    this.since += n;
    if (this.filled < TUNER_WINDOW || this.since < TUNER_STEP) return null;
    this.since = 0;
    const [hz, clarity] = this.detector.findPitch(this.window, this.sampleRate);
    let sum = 0;
    for (let i = TUNER_WINDOW - TUNER_STEP; i < TUNER_WINDOW; i += 1)
      sum += this.window[i]! * this.window[i]!;
    const level = Math.sqrt(sum / TUNER_STEP);
    this.room = Math.min(this.room, level);
    return { hz, clarity, level, room: this.room };
  }
}

/** A string within this many cents of its note is in tune. Two strings so close do not beat faster than once in two seconds. */
export const IN_TUNE_CENTS = 5;
/** And it has to stay there for this long, in ms. */
export const HOLD_MS = 500;
/**
 * A reading counts where one pitch stands out this clearly, and where it is loud enough. Loud is
 * not a fixed figure, because how much a microphone gives is anybody's guess: it is three times
 * the quietest stretch heard so far, which is the room. Hiss has no pitch and fails the first
 * test by itself; the second is for a hum, which has a clear pitch and is no string.
 */
const CLEAR = 0.9;
const OVER_ROOM = 3;
/** And never under this, which a string gives that arrives five hundred times under full loudness. */
const LOUD_AT_LEAST = 0.0004;

export interface TunerState {
  string: number;
  /** How far it is from its note, in cents: minus is too low. */
  cents: number;
  isInTune: boolean;
  /** True in the moment a string has stayed in tune for long enough. */
  isNew: boolean;
}

/** Follows the tuning of the six strings: which one is sounding, how far off it is, and which are done. */
export class Tuning {
  readonly done = new Set<number>();
  private recent: number[] = [];
  private last: number | null = null;
  private inTuneSince: number | null = null;

  /**
   * Takes a reading at a moment in ms. `only` is the string that the learner says is being tuned:
   * without it, the string is the one whose note is nearest. Returns null where nothing clear sounds.
   */
  take(reading: TunerReading | null, ms: number, only?: number, a4?: number): TunerState | null {
    const isHeard =
      reading !== null &&
      reading.clarity >= CLEAR &&
      reading.level >= Math.max(LOUD_AT_LEAST, OVER_ROOM * (reading.room ?? 0));
    if (!reading || !isHeard) {
      this.recent = [];
      this.inTuneSince = null;
      return null;
    }
    const string = only ?? nearestString(reading.hz, a4).string;
    if (string !== this.last) {
      this.recent = [];
      this.inTuneSince = null;
      this.last = string;
    }
    // The middle one of the last five: a single reading that jumps does not move the needle.
    this.recent.push(centsFromString(reading.hz, string, a4));
    if (this.recent.length > 5) this.recent.shift();
    const cents = [...this.recent].sort((x, y) => x - y)[Math.floor(this.recent.length / 2)]!;
    const isInTune = Math.abs(cents) <= IN_TUNE_CENTS;
    if (!isInTune) this.inTuneSince = null;
    else this.inTuneSince ??= ms;
    const isNew = isInTune && !this.done.has(string) && ms - (this.inTuneSince ?? ms) >= HOLD_MS;
    if (isNew) this.done.add(string);
    return { string, cents, isInTune, isNew };
  }

  get isAllDone(): boolean {
    return STRINGS.every((string) => this.done.has(string));
  }
}
