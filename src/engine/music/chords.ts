// Chord symbols as printed above a lead sheet ("C", "G7", "Am", "F♯m7", "E7/G♯").

import { LETTER_SEMITONES, type Letter } from './notes';

export interface Chord {
  /** The symbol as given, with ♯ and ♭ normalised to # and b. */
  symbol: string;
  /** Root pitch class 0..11. */
  root: number;
  rootName: string;
  /** Text after the root: "", "m", "7", "maj7"... */
  quality: string;
  /** Semitones above the root, starting with 0. */
  intervals: number[];
  /** Pitch classes of the chord tones, root first. */
  pitchClasses: number[];
  /** Bass pitch class when the symbol has a slash, else the root. */
  bass: number;
}

/** Every way of writing a kind of chord, at the place where it may stand. The first that fits is taken. */
const WORDS: readonly [RegExp, (tones: Tones, found: string[]) => void][] = [
  // At the beginning only: what the third and the fifth are.
  [/^(?:major|maj|ma|M)(?=$|[^a-z])/, (t) => (t.isMajor = true)],
  [/^(?:minor|min|mi|m|-(?!5))/, (t) => t.set(3, 3)],
  [/^(?:dim|o(?!mit))/, (t) => ((t.isDim = true), t.set(3, 3), t.set(5, 6))],
  [/^(?:aug|\+)/, (t) => t.set(5, 8)],
];
const EXTRAS: readonly [RegExp, (tones: Tones, found: string[]) => void][] = [
  [/^sus2/, (t) => t.set(3, 2)],
  [/^sus4?/, (t) => t.set(3, 5)],
  [/^alt/, (t) => (t.set(5, 8), t.set(7, 10), t.set(9, 13), t.set(10, 15))],
  [/^(?:no|omit)([35])/, (t, [, degree]) => t.drop(Number(degree))],
  [/^(?:maj|ma|M)(7|9|11|13)/, (t, [, top]) => ((t.isMajor = true), t.upTo(Number(top)))],
  [/^add([b#]?)(2|4|6|9|11|13)/, (t, [, sign, degree]) => t.add(Number(degree), sign!)],
  [/^([b#+-])(5|6|9|11|13)/, (t, [, sign, degree]) => t.add(Number(degree), sign!)],
  [/^69/, (t) => (t.add(6, ''), t.add(9, ''))],
  [/^(6|7|9|11|13)/, (t, [, top]) => t.upTo(Number(top))],
  [/^\+/, (t) => t.set(5, 8)],
];

/** How many semitones each step of the scale lies above the root, where nothing is raised or lowered. */
const STEPS: Readonly<Record<number, number>> = { 2: 14, 4: 17, 5: 7, 6: 9, 9: 14, 11: 17, 13: 21 };

/** The notes of a chord while its name is being read: which step of the scale, and how far above the root. */
class Tones {
  isMajor = false;
  isDim = false;
  private readonly at = new Map<number, number>([
    [1, 0],
    [3, 4],
    [5, 7],
  ]);

  set(degree: number, semitones: number) {
    this.at.set(degree, semitones);
  }
  drop(degree: number) {
    this.at.delete(degree);
  }
  add(degree: number, sign: string) {
    const by = sign === 'b' || sign === '-' ? -1 : sign ? 1 : 0;
    // A chord may have the ninth lowered and raised at once.
    const place = degree === 9 && this.at.get(9) === 13 && by > 0 ? 10 : degree;
    this.at.set(place, STEPS[degree]! + by);
  }
  /** "9" stands for the seventh and the ninth, "13" for the thirteenth with both. */
  upTo(top: number) {
    if (top === 6) return this.add(6, '');
    this.at.set(7, this.isMajor ? 11 : this.isDim ? 9 : 10);
    for (const degree of [9, 11, 13])
      if (degree === top || (degree === 9 && top > 9)) this.at.set(degree, STEPS[degree]!);
  }
  intervals(): number[] {
    return [...this.at.values()].sort((a, b) => a - b);
  }
}

/** What stands after the root of a chord, as semitones above it. Null when it is not the name of a chord. */
function intervalsOf(quality: string): number[] | null {
  let rest = quality
    .replace(/[(),]/g, '')
    .replace(/[△Δ]7?/g, 'maj7')
    .replace(/°/g, 'o')
    .replace(/ø7?/g, 'm7b5')
    .replace(/−/g, '-');
  if (rest === '5') return [0, 7];
  if (rest === '4') rest = 'sus4';
  if (rest === '2') rest = 'add9';
  const tones = new Tones();
  const read = (words: typeof WORDS): boolean => {
    for (const [pattern, change] of words) {
      const found = pattern.exec(rest);
      if (!found) continue;
      change(tones, found);
      rest = rest.slice(found[0].length);
      return true;
    }
    return false;
  };
  read(WORDS);
  while (rest) if (!read(EXTRAS)) return null;
  return tones.intervals();
}

function normalise(symbol: string): string {
  return symbol.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, '');
}

function parseRoot(text: string): { pc: number; name: string; rest: string } | null {
  const m = /^([A-G])(#|b)?/.exec(text);
  if (!m) return null;
  const letter = m[1] as Letter;
  const alter = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return {
    pc: (((LETTER_SEMITONES[letter] + alter) % 12) + 12) % 12,
    name: `${letter}${m[2] ?? ''}`,
    rest: text.slice(m[0].length),
  };
}

/** Parses a chord symbol. Returns null for text that is not a chord (for example "N.C."). */
export function parseChord(symbol: string): Chord | null {
  // In "C6/9" the stroke belongs to the number and names no bass.
  const text = normalise(symbol).replace('6/9', '69');
  const root = parseRoot(text);
  if (!root) return null;
  let rest = root.rest;
  let bass = root.pc;
  const slash = rest.indexOf('/');
  if (slash >= 0) {
    const bassRoot = parseRoot(rest.slice(slash + 1));
    if (bassRoot && bassRoot.rest === '') bass = bassRoot.pc;
    rest = rest.slice(0, slash);
  }
  const intervals = intervalsOf(rest);
  if (!intervals) return null;
  return {
    symbol: text,
    root: root.pc,
    rootName: root.name,
    quality: rest,
    intervals,
    pitchClasses: intervals.map((i) => (root.pc + i) % 12),
    bass,
  };
}

/** Shows a chord symbol with real sharp and flat signs. */
export function prettyChord(symbol: string): string {
  return normalise(symbol)
    .replace(/#/g, '♯')
    .replace(/([A-G])b/g, '$1♭');
}

/**
 * MIDI notes for a chord in close position near a centre note. Used for
 * playback and for showing which keys make the chord.
 */
export function chordVoicing(chord: Chord, around = 54): number[] {
  let rootMidi = Math.round(around / 12) * 12 + chord.root;
  while (rootMidi > around + 3) rootMidi -= 12;
  while (rootMidi < around - 8) rootMidi += 12;
  return chord.intervals.map((i) => rootMidi + i);
}

/**
 * How well a set of sounding pitch classes fits a chord, from 0 to 1.
 * Every chord tone present scores; every stranger costs.
 */
export function chordMatchScore(soundingPcs: Iterable<number>, chord: Chord): number {
  const sounding = new Set([...soundingPcs].map((p) => ((p % 12) + 12) % 12));
  if (sounding.size === 0) return 0;
  const tones = new Set(chord.pitchClasses);
  let hit = 0;
  for (const t of tones) if (sounding.has(t)) hit++;
  let strangers = 0;
  for (const s of sounding) if (!tones.has(s)) strangers++;
  return Math.max(0, hit / tones.size - strangers / Math.max(sounding.size, tones.size));
}
