// How a line of a song was given: when each syllable came against when it is
// written, where a breath was taken, how loud each word was, and whether the
// pace was kept.
//
// Being late is no mistake here. The singers who grew up with swing bands take
// liberties with the time. What tells their freedom from plain dragging is that
// it is paid back: they are late in the middle of a line, and together with the
// band again on the word that the line leads to (Ashley 2002).
// So each way of practising a line asks something else of the same numbers.

import { middle, type VoicePoint } from './line';
import { judgeSung, type Sung, type SungTarget } from './sung';
import { openingsIn, syllablesAt, type Openness } from './syllables';

/** The ways in which a line is practised, in the order in which they build on each other. */
export const WAYS = ['say', 'breath', 'band', 'alone', 'late'] as const;
export type Way = (typeof WAYS)[number];

/** A syllable as it is written: when it is due, and for how long, in ms. */
export interface Due {
  ms: number;
  lengthMs: number;
}

/** The same syllable as it was given. */
export interface Placed {
  /** When its vowel got going. Null where that was not heard. */
  ms: number | null;
  /** How long after it was due. Before is negative. */
  late: number | null;
  /** How loud it became, from 0 to 1, against the loudest of the line. */
  loud: number;
}

/** A place at which the voice stopped for long enough to breathe in. */
export interface Breath {
  ms: number;
  lengthMs: number;
  /** Before which syllable it was taken. */
  before: number;
  /** There is a rest there anyway. */
  isWritten: boolean;
}

export interface Phrase {
  syllables: Placed[];
  heard: number;
  /** How late all of it was: the middle. Null where too little was heard. */
  lag: number | null;
  /** How much slower than the beat it went, as a share: 0.05 is five per cent. Faster is negative. */
  slower: number | null;
  breaths: Breath[];
  /** The longest that was sung on one breath, in seconds. */
  onOneBreath: number;
  /** From the beginning of the last syllable to the end of the voice, as a share of what is written. */
  lastHeld: number;
  /** Its notes, for a line with a tune: each held against the note that was due when its syllable came. */
  sung: Sung | null;
  /** Those notes, where they were looked for. */
  asked: readonly SungTarget[];
}

/** What was heard of a line that has a tune: the voice, the notes, and with which of them each syllable begins. */
export interface Tuned {
  points: readonly VoicePoint[];
  notes: readonly SungTarget[];
  firsts: readonly number[];
}

/** So much of the time after its beginning a syllable has to be voice, or it was a knock. */
const VOICED = { ms: 90, share: 0.4 };
/** A voice that is silent for so long, in ms, has breathed. Consonants close the mouth for less than that. */
const BREATH = 280;
/** What is so much quieter than the loudest syllable, in decibels, is drawn as nothing. */
const QUIETEST = 24;
/** Of fewer syllables than this nothing can be said about the pace. */
const FEWEST = 4;

/** Steps in which the voice comes in, as far as it shows in the line, in ms. */
const spacingOf = (points: readonly VoicePoint[]): number =>
  points.length > 1 ? middle(points.slice(1).map((p, i) => p.ms - points[i]!.ms)) : 10;

/** So much of the line has to be heard before anything is said about it. */
const ENOUGH = 0.6;

/**
 * Carries moments over from one time into another, of which some are known in both, in their order:
 * between two of them the time stretches or shrinks evenly.
 */
export function carried(known: readonly { ms: number; to: number }[]): (ms: number) => number {
  if (known.length === 0) return (ms) => ms;
  return (ms) => {
    const next = known.findIndex((one) => one.ms > ms);
    const [a, b] = [known[next < 0 ? known.length - 1 : next - 1], known[next]];
    if (!a || !b) return ms + (a ?? b)!.to - (a ?? b)!.ms;
    return a.to + ((ms - a.ms) / (b.ms - a.ms)) * (b.to - a.to);
  };
}

/** Where a written moment went, for somebody who took liberties. */
function followed(due: readonly Due[], at: readonly (number | null)[]): (ms: number) => number {
  const known = due.flatMap(({ ms }, i) => (at[i] === null ? [] : [{ ms, to: at[i]! }]));
  return carried(known.length < ENOUGH * due.length ? [] : known);
}

/**
 * Reads a line that was said, or sung. All times count from the beginning of
 * the passage. Of a line that was sung the notes are read as well: not at
 * their written moments, for whoever comes in late on purpose sings no wrong
 * notes, but where the syllables were.
 */
export function phraseOf(
  due: readonly Due[],
  openness: readonly Openness[],
  voice?: Tuned,
): Phrase {
  const last = due.at(-1)!;
  const [first, end] = [due[0]!.ms, last.ms + last.lengthMs];
  const inside = openness.filter(({ ms }) => ms > first - 1500 && ms < end + 1500);
  const points = voice?.points ?? [];
  const spacing = spacingOf(points);
  const isVoiced = (ms: number) => {
    const count = points.filter((p) => p.ms >= ms - 20 && p.ms < ms + VOICED.ms).length;
    return count * spacing >= VOICED.share * VOICED.ms;
  };
  const openings = openingsIn(inside).filter(({ ms }) => !voice || isVoiced(ms));
  const at = syllablesAt(
    due.map(({ ms }) => ms),
    openings,
  );
  const moved = followed(due, at);
  const notes = voice?.notes.map((note) => {
    const from = moved(note.ms);
    return { ...note, ms: from, lengthMs: Math.max(60, moved(note.ms + note.lengthMs) - from) };
  });
  const sung = voice && notes ? judgeSung(points, notes) : null;
  // Where nothing closes between two vowels, the change of the note is what shows the new one.
  if (sung && notes)
    voice!.firsts.forEach((first, i) => {
      const late = sung.notes[first]!.late;
      if (at[i] !== null || late === null) return;
      const [before, after] = [
        at.slice(0, i).findLast((one) => one !== null),
        at.slice(i + 1).find((one) => one !== null),
      ];
      const its = notes[first]!.ms + late;
      // (Between its neighbours, or it is one of them.)
      if (its > (before ?? -Infinity) + 60 && its < (after ?? Infinity) - 60) at[i] = its;
    });
  const lates = at.map((ms, i) => (ms === null ? null : ms - due[i]!.ms));
  const heard = lates.filter((late) => late !== null);
  return {
    syllables: at.map((ms, i) => ({ ms, late: lates[i]!, loud: loudOf(inside, at, due, i) })),
    heard: heard.length,
    lag: heard.length >= FEWEST ? middle(heard) : null,
    slower: slowerOf(due, lates),
    ...breathsIn(points, due, at, spacing),
    sung,
    asked: notes ?? [],
  };
}

/** How loud a syllable became, between its beginning and that of the next one. */
function loudOf(
  openness: readonly Openness[],
  at: readonly (number | null)[],
  due: readonly Due[],
  i: number,
): number {
  const from = at[i];
  if (from === null || from === undefined) return 0;
  const to = at.slice(i + 1).find((ms) => ms !== null) ?? from + due[i]!.lengthMs;
  const most = Math.max(...openness.map(({ level }) => level), 1e-9);
  const its = Math.max(
    0,
    ...openness.filter(({ ms }) => ms >= from - 20 && ms < to).map(({ level }) => level),
  );
  return Math.max(0, 1 + (20 * Math.log10(Math.max(its, 1e-9) / most)) / QUIETEST);
}

/** The middle of the slopes between all pairs: one syllable in a wrong place does not tip it. */
function slowerOf(due: readonly Due[], lates: readonly (number | null)[]): number | null {
  const all = lates.flatMap((late, i) => (late === null ? [] : [{ late, ms: due[i]!.ms }]));
  if (all.length < FEWEST) return null;
  const slopes = all.flatMap((a, i) =>
    all.slice(i + 1).flatMap((b) => (b.ms > a.ms ? [(b.late - a.late) / (b.ms - a.ms)] : [])),
  );
  return slopes.length > 0 ? middle(slopes) : null;
}

function breathsIn(
  points: readonly VoicePoint[],
  due: readonly Due[],
  at: readonly (number | null)[],
  spacing: number,
): Pick<Phrase, 'breaths' | 'onOneBreath' | 'lastHeld'> {
  const last = due.at(-1)!;
  const from = (at.find((ms) => ms !== null) ?? due[0]!.ms) - 150;
  const its = points.filter(({ ms }) => ms >= from && ms <= last.ms + last.lengthMs + 1500);
  const breaths: Breath[] = [];
  let since = its[0]?.ms ?? 0;
  let onOneBreath = 0;
  its.forEach((point, k) => {
    const next = its[k + 1];
    const lengthMs = next ? next.ms - point.ms - spacing : 0;
    if (next && lengthMs < BREATH) return;
    onOneBreath = Math.max(onOneBreath, (point.ms - since) / 1000);
    if (!next) return;
    const { ms } = point;
    // The next syllable that began once the voice was back, or shortly before.
    const found = at.findIndex((one, i) => (one ?? due[i]!.ms) > next.ms - 120);
    const before = found < 0 ? due.length : found;
    const [a, b] = [due[before - 1], due[before]];
    const isWritten = !!a && !!b && b.ms - (a.ms + a.lengthMs) > 60;
    breaths.push({ ms, lengthMs, before, isWritten });
    since = next.ms;
  });
  const end = its.at(-1)?.ms ?? 0;
  const lastAt = at.at(-1) ?? last.ms;
  return { breaths, onOneBreath, lastHeld: Math.max(0, (end - lastAt) / last.lengthMs) };
}

// ---- what a try comes to ------------------------------------------------------------------

/** What is said about a try, by name. The page has the words for it. */
export type Said =
  | 'unheard'
  | 'together'
  | 'off'
  | 'dragged'
  | 'rushed'
  | 'one-breath'
  | 'breathed'
  | 'let-go'
  | 'with-band'
  | 'other-key'
  | 'pitch'
  | 'kept'
  | 'slower'
  | 'faster'
  | 'free'
  | 'not-free'
  | 'not-back';

export interface Verdict {
  correct: boolean;
  /** Right, with nothing left to wish for. */
  isClean: boolean;
  said: Said;
  /** The syllable it is about, where it is about one. */
  about?: number;
  /** How late a syllable was, in ms, that was taken to be on its moment: not nought where the delay of the device is unknown. */
  base: number;
}

export interface TryOf {
  way: Way;
  phrase: Phrase;
  due: readonly Due[];
  beatMs: number;
  /** Whether it is known how long the sound takes to the loudspeaker and back in through the microphone. */
  isTimed: boolean;
  /** Somebody else plays along in the key that was asked for: in another one it does not go together. */
  hasBand?: boolean;
}

/** How far from its moment a syllable may be and still be on it, in ms: a tenth of a second, or a little more or less by the speed of the beat. */
export const onTime = (beatMs: number): number => Math.min(120, Math.max(70, beatMs / 6));
/** So many of the notes have to be on pitch, and of the syllables on the beat: the app may have misheard one or two of them. */
const MOST = 0.75;
const MOST_SAID = 0.7;
/** A pace that is kept to within this share is kept. */
export const KEPT = 0.05;

/** Which syllable the line leads to: the last long one. */
export function homeOf(due: readonly Due[]): number {
  const longest = Math.max(...due.map(({ lengthMs }) => lengthMs));
  return Math.max(
    0,
    due.findLastIndex(({ lengthMs }) => lengthMs >= 0.6 * longest),
  );
}

/** The one that strayed furthest from its moment. */
const furthest = (offs: readonly (number | null)[]): number =>
  offs.reduce<number>(
    (worst, off, i) => (Math.abs(off ?? 0) > Math.abs(offs[worst] ?? 0) ? i : worst),
    0,
  );

export function verdictOn(tried: TryOf): Verdict {
  const { way, phrase, due, isTimed } = tried;
  const { lag, heard, syllables } = phrase;
  if (lag === null || heard < ENOUGH * due.length)
    return { correct: false, isClean: false, said: 'unheard', base: 0 };
  /**
   * Where the delay of the device is not known, the middle of the line is taken for its beat. For
   * somebody who is early or late on purpose it is the word on which they are back.
   */
  const base = isTimed ? 0 : ((way === 'late' ? syllables[homeOf(due)]!.late : null) ?? lag);
  return { ...judged(tried, lag, base), base };
}

function judged(
  { way, phrase, due, beatMs, isTimed, hasBand }: TryOf,
  lag: number,
  beat: number,
): Omit<Verdict, 'base'> {
  const { syllables, heard, slower, breaths, lastHeld, sung } = phrase;
  const free = onTime(beatMs);
  const offs = syllables.map(({ late }) => (late === null ? null : late - beat));
  const on = offs.filter((off) => off !== null && Math.abs(off) <= free).length;
  const isOnPitch = !sung || sung.right >= MOST * sung.total;
  const isAllOnPitch = !sung || sung.right === sung.total;
  if (hasBand && sung && sung.moved !== 0)
    return { correct: false, isClean: false, said: 'other-key' };
  /** Which word it leads to, how late that came, and how late it may be: from there on it goes together again. */
  const home = homeOf(due);
  const back = syllables[home]!.late;
  const isBack = !isTimed || (back !== null && Math.abs(back) <= Math.max(110, 0.15 * beatMs));
  switch (way) {
    case 'say': {
      const correct = on >= MOST_SAID * heard;
      if (correct)
        return {
          correct,
          isClean: on === due.length,
          said: on === heard ? 'together' : 'off',
          ...(on === heard ? {} : { about: furthest(offs) }),
        };
      if (isTimed && Math.abs(lag) > free)
        return { correct, isClean: false, said: lag > 0 ? 'dragged' : 'rushed' };
      return { correct, isClean: false, said: 'off', about: furthest(offs) };
    }
    case 'breath': {
      const taken = breaths.find((one) => !one.isWritten && one.before < due.length);
      if (taken) return { correct: false, isClean: false, said: 'breathed', about: taken.before };
      if (lastHeld < 0.5) return { correct: false, isClean: false, said: 'let-go' };
      return { correct: true, isClean: isOnPitch, said: 'one-breath' };
    }
    case 'band':
      // (The words may wander, as long as they do not lose the band.)
      if (isTimed && back !== null && Math.abs(back) > 0.6 * beatMs)
        return { correct: false, isClean: false, said: 'not-back', about: home };
      return {
        correct: isOnPitch,
        isClean: isAllOnPitch,
        said: isOnPitch ? 'with-band' : 'pitch',
      };
    case 'alone': {
      const by = slower ?? 0;
      if (Math.abs(by) > KEPT)
        return { correct: false, isClean: false, said: by > 0 ? 'slower' : 'faster' };
      return { correct: isOnPitch, isClean: isAllOnPitch, said: isOnPitch ? 'kept' : 'pitch' };
    }
    case 'late': {
      const before = offs.slice(0, home).flatMap((off) => (off === null ? [] : [Math.abs(off)]));
      const isFree = before.length > 0 && middle(before) >= Math.max(80, 0.12 * beatMs);
      if (!isFree) return { correct: false, isClean: false, said: 'not-free' };
      if (!isBack) return { correct: false, isClean: false, said: 'not-back', about: home };
      return { correct: true, isClean: isOnPitch, said: 'free', about: home };
    }
  }
}

// ---- how it could go ----------------------------------------------------------------------

/**
 * Ways to take liberties with a line, as something to hear before one's own
 * are taken. Each says how late a syllable comes, in beats, by how much of the
 * way to the word that the line leads to is over, from 0 to 1. On that word
 * all of them are back.
 */
export const LIBERTIES = [
  { name: 'back', lateAt: (over: number) => 0.6 * (1 - over ** 1.5) },
  { name: 'ahead', lateAt: (over: number) => -0.4 * Math.sin(Math.PI * over) },
  { name: 'pulled', lateAt: (over: number) => 0.55 * Math.sin(Math.PI * over) },
] as const;
export type Liberty = (typeof LIBERTIES)[number];

/** Over fewer beats than this nobody strays as far. */
const ROOM = 6;

/** Where a moment of a line goes in one of those ways, in ms. */
export function takenBy(
  { lateAt }: Pick<Liberty, 'lateAt'>,
  due: readonly Due[],
  beatMs: number,
): (ms: number) => number {
  const [from, home] = [due[0]!.ms, due[homeOf(due)]!.ms];
  const far = Math.min(1, (home - from) / beatMs / ROOM) * beatMs;
  return (ms) => {
    const over = home > from ? (ms - from) / (home - from) : 1;
    return ms + (over < 0 || over >= 1 ? 0 : lateAt(over) * far);
  };
}
