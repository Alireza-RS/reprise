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

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7],
  maj: [0, 4, 7],
  M: [0, 4, 7],
  m: [0, 3, 7],
  min: [0, 3, 7],
  '-': [0, 3, 7],
  dim: [0, 3, 6],
  o: [0, 3, 6],
  aug: [0, 4, 8],
  '+': [0, 4, 8],
  sus4: [0, 5, 7],
  sus: [0, 5, 7],
  sus2: [0, 2, 7],
  '5': [0, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  M7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  min7: [0, 3, 7, 10],
  '-7': [0, 3, 7, 10],
  dim7: [0, 3, 6, 9],
  o7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  ø: [0, 3, 6, 10],
  '7sus4': [0, 5, 7, 10],
  '9': [0, 4, 7, 10, 14],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  add9: [0, 4, 7, 14],
  '7b9': [0, 4, 7, 10, 13],
  '7#9': [0, 4, 7, 10, 15],
  '11': [0, 4, 7, 10, 14, 17],
  '13': [0, 4, 7, 10, 14, 21],
  mmaj7: [0, 3, 7, 11],
  aug7: [0, 4, 8, 10],
  '7#5': [0, 4, 8, 10],
  '7b5': [0, 4, 6, 10],
};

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
  const text = normalise(symbol);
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
  const intervals = QUALITIES[rest];
  if (!intervals) return null;
  return {
    symbol: text,
    root: root.pc,
    rootName: root.name,
    quality: rest,
    intervals: [...intervals],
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
