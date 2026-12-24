// Note names, spelling and positions on the staff.

export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
/** Semitones above C for each letter: the white keys. */
export const LETTER_SEMITONES: Readonly<Record<Letter, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/**
 * A note as written: a letter, an alteration and an octave. `alter` is in
 * semitones: 1 is a sharp, -1 a flat, 0.5 a quarter-tone sharp (sori),
 * -0.5 a quarter-tone flat (koron). Octave 4 starts at middle C.
 */
export interface SpelledNote {
  letter: Letter;
  alter: number;
  octave: number;
}

export type Clef = 'treble' | 'bass';

const SHARP_SPELLING: readonly [Letter, number][] = [
  ['C', 0],
  ['C', 1],
  ['D', 0],
  ['D', 1],
  ['E', 0],
  ['F', 0],
  ['F', 1],
  ['G', 0],
  ['G', 1],
  ['A', 0],
  ['A', 1],
  ['B', 0],
];
const FLAT_SPELLING: readonly [Letter, number][] = [
  ['C', 0],
  ['D', -1],
  ['D', 0],
  ['E', -1],
  ['E', 0],
  ['F', 0],
  ['G', -1],
  ['G', 0],
  ['A', -1],
  ['A', 0],
  ['B', -1],
  ['B', 0],
];

/** MIDI number of a spelled note. May be fractional when `alter` is. */
export function spelledToMidi(note: SpelledNote): number {
  return 12 * (note.octave + 1) + LETTER_SEMITONES[note.letter] + note.alter;
}

/** Spells a MIDI note with sharps (default) or flats. Black keys only; white keys are unambiguous. */
export function midiToSpelled(midi: number, prefer: 'sharp' | 'flat' = 'sharp'): SpelledNote {
  const rounded = Math.round(midi);
  const pc = ((rounded % 12) + 12) % 12;
  const octave = Math.floor(rounded / 12) - 1;
  const [letter, alter] = (prefer === 'flat' ? FLAT_SPELLING : SHARP_SPELLING)[pc]!;
  return { letter, alter, octave };
}

/** True for the white keys. */
export function isNatural(midi: number): boolean {
  return SHARP_SPELLING[((Math.round(midi) % 12) + 12) % 12]![1] === 0;
}

const ACCIDENTAL_TEXT: Record<string, string> = {
  '2': '𝄪',
  '1': '♯',
  '0.5': '𝄲',
  '0': '',
  '-0.5': '𝄳',
  '-1': '♭',
  '-2': '𝄫',
};
const ACCIDENTAL_ASCII: Record<string, string> = {
  '2': '##',
  '1': '#',
  '0.5': '+',
  '0': '',
  '-0.5': 'd',
  '-1': 'b',
  '-2': 'bb',
};

export interface NameOptions {
  /** Include the octave number ("C4"). Default true. */
  octave?: boolean;
  /** Use plain ASCII accidentals (# and b) instead of ♯ and ♭. Default false. */
  ascii?: boolean;
  /** Spell black keys with flats when naming a MIDI number. Default false. */
  flats?: boolean;
}

/** Human-readable name of a note: "C4", "F♯3", "B♭". */
export function noteName(note: SpelledNote | number, options: NameOptions = {}): string {
  const spelled =
    typeof note === 'number' ? midiToSpelled(note, options.flats ? 'flat' : 'sharp') : note;
  const table = options.ascii ? ACCIDENTAL_ASCII : ACCIDENTAL_TEXT;
  const acc = table[String(spelled.alter)] ?? '';
  return `${spelled.letter}${acc}${options.octave === false ? '' : spelled.octave}`;
}

/**
 * Names keys the way a song in this key signature writes them: with flats
 * where the signature has flats, and with sharps in every other.
 */
export const namesIn =
  (signature: number) =>
  (midi: number, options: Omit<NameOptions, 'flats'> = {}): string =>
    noteName(midi, { ...options, flats: signature < 0 });

/** The pitch-class name of a MIDI note without its octave: "C", "F♯". */
export function pitchClassName(midi: number, options: Omit<NameOptions, 'octave'> = {}): string {
  return noteName(midi, { ...options, octave: false });
}

/**
 * Parses names such as "C4", "f#3", "Bb", "E♭5". Without an octave the
 * result is placed in octave 4. Returns null when the text is not a note.
 */
export function parseNoteName(text: string): SpelledNote | null {
  const m = /^\s*([A-Ga-g])\s*(##|#|x|♯|𝄪|bb|b|♭|𝄫)?\s*(-?\d+)?\s*$/.exec(text);
  if (!m) return null;
  const letter = m[1]!.toUpperCase() as Letter;
  const acc = m[2] ?? '';
  const alter =
    acc === '##' || acc === 'x' || acc === '𝄪'
      ? 2
      : acc === '#' || acc === '♯'
        ? 1
        : acc === 'bb' || acc === '𝄫'
          ? -2
          : acc === 'b' || acc === '♭'
            ? -1
            : 0;
  return { letter, alter, octave: m[3] === undefined ? 4 : Number(m[3]) };
}

/** Counts letters from C0: C4 is 28, D4 is 29. Alterations do not change it. */
export function diatonicIndex(note: SpelledNote): number {
  return note.octave * 7 + LETTERS.indexOf(note.letter);
}

/** The spelled natural note for a diatonic index. */
export function fromDiatonicIndex(index: number): SpelledNote {
  const octave = Math.floor(index / 7);
  const letter = LETTERS[((index % 7) + 7) % 7]!;
  return { letter, alter: 0, octave };
}

/** Diatonic index of the bottom staff line: E4 in treble clef, G2 in bass clef. */
const BOTTOM_LINE: Record<Clef, number> = {
  treble: 4 * 7 + 2,
  bass: 2 * 7 + 4,
};

/**
 * Vertical position on the five-line staff, counted in steps from the bottom
 * line. 0, 2, 4, 6 and 8 are the lines; odd numbers are the spaces. Middle C
 * in treble clef is -2 (one ledger line below), and +10 in bass clef (one
 * ledger line above).
 */
export function staffStep(note: SpelledNote, clef: Clef): number {
  return diatonicIndex(note) - BOTTOM_LINE[clef];
}

/** The natural note at a staff position. */
export function noteAtStaffStep(step: number, clef: Clef): SpelledNote {
  return fromDiatonicIndex(step + BOTTOM_LINE[clef]);
}

/** Describes a staff position in words: "bottom line", "second space", "one ledger line below". */
export function describeStaffStep(step: number): string {
  const ordinals = ['bottom', 'second', 'middle', 'fourth', 'top'];
  const spaceOrdinals = ['bottom', 'second', 'third', 'top'];
  if (step >= 0 && step <= 8) {
    if (step % 2 === 0) return `the ${ordinals[step / 2]} line`;
    return `the ${spaceOrdinals[(step - 1) / 2]} space`;
  }
  if (step === -1) return 'the space just below the staff';
  if (step === 9) return 'the space just above the staff';
  const below = step < 0;
  const distance = below ? -step : step - 8;
  const ledgers = Math.floor(distance / 2);
  const onLine = distance % 2 === 0;
  const count = ledgers === 1 ? 'one ledger line' : `${ledgers} ledger lines`;
  if (onLine) return `on ${count} ${below ? 'below' : 'above'} the staff`;
  return `in the space ${below ? 'below' : 'above'} ${count} ${below ? 'below' : 'above'} the staff`;
}

/** "on the bottom line", "in the second space", "on one ledger line below the staff". */
export function staffPlace(step: number): string {
  const text = describeStaffStep(step);
  if (step >= 0 && step <= 8) return `${step % 2 === 0 ? 'on' : 'in'} ${text}`;
  if (step === -1 || step === 9) return `in ${text}`;
  return text;
}

/** The clef a note is most naturally read in: middle C and above in treble. */
export function naturalClef(midi: number): Clef {
  return midi >= 60 ? 'treble' : 'bass';
}
