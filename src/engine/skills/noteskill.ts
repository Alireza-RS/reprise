// The two skills behind every note: reading it on the staff, and finding its
// key. Their names carry the key, and the letter where it is not the usual
// one: "reading.treble.70" is A sharp, "reading.treble.70-B" is B flat. The
// two are the same key, and stand on different places of the staff.

import {
  LETTER_SEMITONES,
  midiToSpelled,
  type Clef,
  type Letter,
  type SpelledNote,
} from '../music/notes';

export type NoteKind = 'reading' | 'keys';

export interface NoteSkill {
  kind: NoteKind;
  clef: Clef;
  /** The key it is played with. */
  midi: number;
  /** As it is written. */
  note: SpelledNote;
}

const NAME = /^(reading|keys)\.(treble|bass)\.(\d+)(?:-([A-G]))?$/;

/** A key by a letter that is not its usual one, from the octave in which that letter lies nearest to it. */
function spellAs(letter: Letter, midi: number): SpelledNote {
  const above = midi - LETTER_SEMITONES[letter];
  const octaves = Math.round(above / 12);
  return { letter, octave: octaves - 1, alter: above - 12 * octaves };
}

/** What the name of a skill about a single note says, or null for any other skill. */
export function readNoteSkill(id: string): NoteSkill | null {
  const m = NAME.exec(id);
  if (!m) return null;
  const midi = Number(m[3]);
  const note = m[4] ? spellAs(m[4] as Letter, midi) : midiToSpelled(midi);
  return { kind: m[1] as NoteKind, clef: m[2] as Clef, midi, note };
}

/** The name of the skill for a key as it is written. */
export function noteSkillId(kind: NoteKind, clef: Clef, midi: number, letter: Letter): string {
  const usual = midiToSpelled(midi).letter === letter;
  return `${kind}.${clef}.${midi}${usual ? '' : `-${letter}`}`;
}
