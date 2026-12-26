// Follows somebody who plays, by ear, along what is written. Where the app
// waits, each moment of the page has its keys, and they may come together or
// one after the other. Where the music goes on, the picture is gone through
// afterwards, and it is told which keys were struck and when.

import { SIDES, type HandNote, type Moment } from '../hands/meet';
import type { HandsWait, HandsPress } from '../hands/wait';
import {
  chooseOffset,
  median,
  robustSpread,
  type OffsetChoice,
  type ShiftEstimate,
} from '../time/match';
import { KEYS, LOWEST_KEY, type Activity } from '../transcribe/net';
import {
  beginsAt,
  CLEAR,
  isStruck,
  NEEDED,
  pointsAt,
  SHADOWS,
  strengthAt,
  USUAL,
  type Known,
} from './known';

/** A key can begin anew after so many columns: about six hundredths of a second. */
const AGAIN = 5;
/** The keys of the last moments tell how strongly this instrument sounds in this room. */
const REMEMBERED = 24;
/** So many keys above a key lie its overtones, which are easily taken for keys of their own. */
const OVERTONES = [12, 19, 24, 28, 31, 34, 36];
/**
 * A string that was struck rings on, and its sound gets weaker in ripples: for about eight tenths of
 * a second, in columns, each of them can look like a small beginning.
 */
const RIPPLES = 70;
/** Struck again it begins much as it did before. Of 100 real strikes 96 reach this share of the last one, and of 100 ripples 4. */
const LIKE_BEFORE = 0.6;
/** The first ripples, up to two tenths of a second after the strike, are the strongest. */
const AT_ONCE = { columns: 17, share: 0.85 };
/** Two tries lie at least so many columns apart: a quarter of a second. */
const NEXT_TRY = 22;
/** The picture shows a beginning about so many milliseconds after it was. */
const PEAK_MS = 10;
/** An echo is not much stronger than what it is the echo of. */
const SHARE = 0.6;

/** How strongly the keys have sounded that were heard so far. */
export class Strength {
  private readonly heard: number[] = [];

  add(strength: number): void {
    this.heard.push(strength);
    if (this.heard.length > REMEMBERED) this.heard.shift();
  }

  get value(): number {
    if (this.heard.length < 4) return USUAL;
    const sorted = [...this.heard].sort((a, b) => a - b);
    return sorted[sorted.length >> 1]!;
  }
}

/** The last strike of every key, so that a string which only rings on is not taken for one that is struck again. */
class Strikes {
  private readonly last = new Map<number, { column: number; begins: number }>();

  add({ begins }: Activity, key: number, column: number): void {
    this.last.set(key, { column, begins: begins[column * KEYS + key]! });
  }

  /** Whether a key that seems to begin at a column is only ringing on. */
  isRipple({ begins }: Activity, key: number, column: number): boolean {
    const before = this.last.get(key);
    if (before === undefined) return false;
    const after = column - before.column;
    const share = after < AT_ONCE.columns ? AT_ONCE.share : after < RIPPLES ? LIKE_BEFORE : 0;
    return begins[column * KEYS + key]! < share * before.begins;
  }

  /** The keys that were struck within so many columns before one. */
  since(column: number, columns: number): number[] {
    return [...this.last].filter(([, one]) => column - one.column < columns).map(([key]) => key);
  }

  clear(): void {
    this.last.clear();
  }
}

/**
 * Whether a key may only seem to sound at a column: something below it sounds
 * as well, whose overtone it is, or something above it that has tones in common
 * with it.
 */
export function isEcho(picture: Activity, key: number, column: number): boolean {
  const own = strengthAt(picture, key, column);
  const sounds = (other: number) =>
    other >= 0 && other < KEYS && strengthAt(picture, other, column) > SHARE * own;
  return (
    OVERTONES.some((up) => sounds(key - up)) || OVERTONES.slice(0, 3).some((up) => sounds(key + up))
  );
}

/**
 * The keys of a moment of which more is asked before they are believed: all of a hand of which
 * everything might be no more than the shadow of the other one. Else the app would go on when that
 * hand was left out.
 */
export function strictOf(notes: readonly Pick<HandNote, 'side' | 'midi'>[]): number[] {
  return SIDES.flatMap((side) => {
    const others = notes.filter((note) => note.side !== side);
    const mine = notes.filter((note) => note.side === side).map(({ midi }) => midi);
    const isIn = (midi: number) => others.some((other) => SHADOWS.includes(other.midi - midi));
    return mine.every(isIn) ? mine : [];
  });
}

/**
 * Whether the hands play the same note an octave apart somewhere. That is what the ear cannot always
 * tell: the upper one is among the overtones of the lower one, and of 100 that were left out it
 * takes about 25 for played.
 */
export const hasOctaves = (moments: readonly Pick<Moment, 'notes'>[]): boolean =>
  moments.some(({ notes }) =>
    notes.some((one) => notes.some((two) => one.side !== two.side && one.midi - two.midi === 12)),
  );

/** Gives a run in which the app waits the keys that the microphone hears. */
export class EarWait {
  /** It has been looked at up to this column. */
  private at = 0;
  private readonly strength = new Strength();
  private readonly strikes = new Strikes();
  /** Keys of this moment that seemed to come, but too faintly. When it happens again, they are believed. */
  private readonly faint = new Strikes();

  constructor(private readonly wait: HandsWait) {}

  /**
   * More has been heard. `timeOf` says when that was, in milliseconds, and `isOwn` whether it was the
   * app itself that made a sound.
   */
  look(
    picture: Activity,
    timeOf: (column: number) => number,
    isOwn: (column: number) => boolean = () => false,
  ): HandsPress[] {
    const out: HandsPress[] = [];
    const last = picture.columns - NEEDED;
    while (this.at < last && !this.wait.isDone) {
      const column = this.at;
      this.at += 1;
      if (isOwn(column)) continue;
      const notes = this.wait.moments[this.wait.index]!.notes;
      const asked = notes.map(({ midi }) => midi - LOWEST_KEY);
      const strict = strictOf(notes);
      for (const midi of this.wait.missing) {
        const key = midi - LOWEST_KEY;
        if (!beginsAt(picture, key, column) || this.strikes.isRipple(picture, key, column))
          continue;
        const known = { strength: this.strength.value, asked, isStrict: strict.includes(midi) };
        if (
          !isStruck(picture, key, column, known) &&
          !this.isSecondTry(picture, key, column, known)
        )
          continue;
        this.strength.add(strengthAt(picture, key, column));
        this.strikes.add(picture, key, column);
        const press = this.wait.press(midi, timeOf(column));
        out.push(press);
        if (press.kind !== 'right' || !press.isComplete) continue;
        // What belongs to the next moment may have begun already, while this one was not yet certain.
        this.at = column + AGAIN;
        this.faint.clear();
        break;
      }
      if (this.at !== column + 1) continue;
      const wrong = this.wrongAt(picture, column, asked);
      if (wrong !== null) {
        const t = timeOf(column);
        out.push(this.wait.press(wrong + LOWEST_KEY, t), this.wait.flush(t + 1000));
      }
    }
    return out.filter(({ kind }) => kind !== 'ignored');
  }

  /** Whether a key that comes too faintly has done so before, as when somebody plays the same once more. */
  private isSecondTry(picture: Activity, key: number, column: number, known: Known): boolean {
    if (!isStruck(picture, key, column, { ...known, isAgain: true })) return false;
    const isNew = !this.faint.since(column, NEXT_TRY).includes(key);
    const isSecond = isNew && this.faint.since(column, Infinity).includes(key);
    if (isNew && !isSecond) this.faint.add(picture, key, column);
    return isSecond && !this.faint.isRipple(picture, key, column);
  }

  /** A key that nobody asked for, where it is beyond doubt. */
  private wrongAt(picture: Activity, column: number, asked: readonly number[]): number | null {
    const known = [...asked, ...this.strikes.since(column, 100)];
    for (let key = 0; key < KEYS; key += 1) {
      if (known.includes(key) || !beginsAt(picture, key, column)) continue;
      if (pointsAt(picture, key, column, this.strength.value) < CLEAR) continue;
      if (isEcho(picture, key, column)) continue;
      return key;
    }
    return null;
  }
}

/** A key that was struck: when, in milliseconds, and which one it was. */
export interface Struck {
  ms: number;
  midi: number;
}

/** A key that ought to be struck. More may be asked before it is believed: see `strictOf`. */
export interface Written extends Struck {
  isStrict?: boolean;
}

/** A beginning in the picture. */
interface Seen extends Struck {
  key: number;
  column: number;
  points: number;
}

/** From written to heard it takes a while: through the loudspeaker, the air, the microphone and the computer. */
const EARLIEST = -100;
const LATEST = 350;
/** Keys that are equally late lie this close together, in milliseconds. */
const ALIKE = 70;

/**
 * How late the run was heard as a whole. Every beginning is compared with every
 * written note of the same key near it. Most of these pairs belong to nothing,
 * and their distances lie anywhere. Those of the right pairs lie together.
 */
function lateness(written: readonly Struck[], seen: readonly Struck[]): ShiftEstimate | null {
  const all = written
    .flatMap((note) => seen.filter(({ midi }) => midi === note.midi).map(({ ms }) => ms - note.ms))
    .filter((late) => late >= EARLIEST && late <= LATEST)
    .sort((a, b) => a - b);
  let best: number[] = [];
  for (let i = 0; i < all.length; i += 1) {
    const some = all.slice(i).filter((late) => late <= all[i]! + ALIKE);
    if (some.length > best.length) best = some;
  }
  return best.length < 3
    ? null
    : { shift: median(best), spread: robustSpread(best), n: best.length };
}

/**
 * Which keys were struck while the music went on, found afterwards in the
 * picture of all of it. What stands on the page at that place is believed
 * easily, and anything else only where it is beyond doubt. How late the
 * microphone hears is found out from the run itself, unless it was measured
 * before, and is taken off.
 */
export function struckIn(
  picture: Activity,
  written: readonly Written[],
  windowMs: number,
  /** When a column was heard, on the clock of the written notes. */
  timeOf: (column: number) => number,
  stored?: number,
): { struck: Struck[]; offset: OffsetChoice } {
  const beginnings: { key: number; column: number }[] = [];
  for (let column = 0; column < picture.columns - NEEDED; column += 1)
    for (let key = 0; key < KEYS; key += 1)
      if (beginsAt(picture, key, column)) beginnings.push({ key, column });
  const seen = (one: { key: number; column: number }, strength: number, late: number): Seen => ({
    ...one,
    ms: timeOf(one.column) - PEAK_MS - late,
    midi: one.key + LOWEST_KEY,
    points: pointsAt(picture, one.key, one.column, strength),
  });

  /** What ought to come at a time, or so much earlier or later. */
  const dueAt = (ms: number, earlier: number, later: number) =>
    written.filter((note) => note.ms >= ms - earlier && note.ms <= ms + later);
  /** Whether it is one of those, and was struck. */
  const isHeard = ({ key, column, midi }: Seen, due: readonly Written[], strength: number) => {
    const mine = due.filter((note) => note.midi === midi);
    const asked = due.map((note) => note.midi - LOWEST_KEY);
    const isStrict = mine.every((note) => note.isStrict);
    return mine.length > 0 && isStruck(picture, key, column, { strength, asked, isStrict });
  };
  const likely = beginnings
    .map((one) => seen(one, USUAL, 0))
    .filter((one) => isHeard(one, dueAt(one.ms, LATEST, -EARLIEST), USUAL));
  const offset = chooseOffset(stored, lateness(written, likely));

  const isDue = (note: Struck, one: Struck) =>
    note.midi === one.midi && Math.abs(note.ms - one.ms) <= windowMs;
  const strength = new Strength();
  const all: Seen[] = [];
  for (const beginning of beginnings) {
    const one = seen(beginning, strength.value, offset.offset);
    const due = dueAt(one.ms, windowMs, windowMs);
    const isWritten = due.some(({ midi }) => midi === one.midi);
    if (isWritten ? !isHeard(one, due, strength.value) : one.points < CLEAR) continue;
    if (isWritten) strength.add(strengthAt(picture, one.key, one.column));
    all.push(one);
  }

  // Each note on the page takes what looks most like it.
  const taken: Seen[] = [];
  const strikes = new Strikes();
  for (const note of [...written].sort((a, b) => a.ms - b.ms)) {
    const mine = all.filter(
      (one) =>
        isDue(note, one) && !taken.includes(one) && !strikes.isRipple(picture, one.key, one.column),
    );
    if (mine.length === 0) continue;
    const best = mine.reduce((a, b) => (b.points > a.points ? b : a));
    taken.push(best);
    strikes.add(picture, best.key, best.column);
  }
  // (Near a strike of its own a key that nobody asked for is never beyond doubt.)
  const others = all.filter(
    (one) =>
      one.points >= CLEAR &&
      !isEcho(picture, one.key, one.column) &&
      !taken.some(
        ({ key, column }) => key === one.key && Math.abs(column - one.column) < RIPPLES,
      ) &&
      !written.some((note) => isDue(note, one)),
  );
  const struck = [...taken, ...others]
    .map(({ ms, midi }) => ({ ms, midi }))
    .sort((a, b) => a.ms - b.ms || a.midi - b.midi);
  return { struck, offset };
}
