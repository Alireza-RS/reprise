// The same tune in another key.
//
// What makes a tune is the distances between its notes. Move all of them up or
// down together and it is the same tune, higher or lower. On paper more has to
// move than the heads of the notes: the key signature, and the letters of the
// chords. Every name moves by the same number of letters and of semitones, so
// that a step stays a step on the staff, and what was outside the key before is
// outside it afterwards.

import { LETTERS, spelledToMidi, type Letter, type SpelledNote } from '../music/notes';
import { parseChord } from '../music/chords';
import {
  fifthsOf,
  keyWith,
  nameAtFifth,
  signatureOf,
  type Sheet,
  type SheetKey,
  type SheetPitch,
} from './sheet';
import { spellOne } from './spell';

/** The key signature so many semitones higher: of the two that sound alike, the one with fewer signs. */
export function signatureMoved(signature: number, semitones: number): number {
  // Seven semitones up is one fifth, and twelve fifths up is the same key by another name.
  const fifths = (((signature + 7 * semitones) % 12) + 12) % 12;
  if (fifths === 6) return signature < 0 ? -6 : 6;
  return fifths > 6 ? fifths - 12 : fifths;
}

/** How a passage in one key moves into another: so many letters, so many semitones, so many fifths. */
interface Way {
  from: SheetKey;
  to: SheetKey;
  letters: number;
  semitones: number;
  fifths: number;
}

const indexOf = (note: SpelledNote) => note.octave * 7 + LETTERS.indexOf(note.letter);

function wayFrom(key: SheetKey, semitones: number): Way {
  const signature = signatureOf(key);
  const isSame = semitones % 12 === 0;
  const to = isSame ? key : keyWith(signatureMoved(signature, semitones), key.mode);
  const home = { ...key.tonic, octave: 4 };
  const wanted = spelledToMidi(home) + semitones;
  // The octave in which the new home note sounds where it should.
  const octave = 4 + Math.round((wanted - spelledToMidi({ ...to.tonic, octave: 4 })) / 12);
  return {
    from: key,
    to,
    letters: indexOf({ ...to.tonic, octave }) - indexOf(home),
    semitones,
    fifths: fifthsOf(to.tonic) - fifthsOf(key.tonic),
  };
}

function pitchMoved(pitch: SpelledNote, way: Way): SpelledNote {
  const index = indexOf(pitch) + way.letters;
  const letter = LETTERS[((index % 7) + 7) % 7]!;
  const octave = Math.floor(index / 7);
  const midi = spelledToMidi(pitch) + way.semitones;
  const alter = midi - spelledToMidi({ letter, alter: 0, octave });
  // Three sharps in a row are nothing anybody would print.
  return Math.abs(alter) <= 2 ? { letter, alter, octave } : spellOne(midi, way.to);
}

/** How a note of a tune in this key is written when the tune is moved so many semitones. */
export function mover(key: SheetKey, semitones: number): (pitch: SpelledNote) => SpelledNote {
  const way = wayFrom(key, semitones);
  return (pitch) => pitchMoved(pitch, way);
}

const signs = (alter: number) => (alter < 0 ? 'b' : '#').repeat(Math.abs(alter));

/** A chord letter in the new key. What is not a chord, a word above the staff say, stays as it is. */
export function chordMoved(symbol: string, fifths: number): string {
  if (fifths === 0 || !parseChord(symbol)) return symbol;
  const moved = (_: string, letter: string, sign: string) => {
    const alter = [...sign].reduce((sum, s) => sum + (s === '#' || s === '♯' ? 1 : -1), 0);
    let at = fifthsOf({ letter: letter as Letter, alter }) + fifths;
    // B double flat is A: nobody looks for it under its other name.
    if (at > 8) at -= 12;
    if (at < -8) at += 12;
    const name = nameAtFifth(at);
    return name.letter + signs(name.alter);
  };
  return symbol
    .replace(/^([A-G])([#b♯♭]*)/, moved)
    .replace(
      /\/([A-G])([#b♯♭]*)/,
      (all, letter: string, sign: string) => `/${moved(all, letter, sign)}`,
    );
}

/** A whole sheet, so many semitones higher, or lower when the number is negative. */
export function transposed(sheet: Sheet, semitones: number): Sheet {
  if (semitones === 0) return sheet;
  let way = wayFrom(sheet.key, semitones);
  const key = way.to;
  const bars = sheet.bars.map((bar) => {
    if (bar.key) way = wayFrom(bar.key, semitones);
    const here = way;
    return {
      ...bar,
      ...(bar.key ? { key: here.to } : {}),
      voices: bar.voices.map((events) =>
        events.map((event) => ({
          ...event,
          pitches: event.pitches.map((pitch): SheetPitch => {
            const moved = pitchMoved(pitch, here);
            return pitch.tie ? { ...moved, tie: true } : moved;
          }),
          ...(event.grace ? { grace: event.grace.map((pitch) => pitchMoved(pitch, here)) } : {}),
          ...(event.chord ? { chord: chordMoved(event.chord, here.fifths) } : {}),
        })),
      ),
    };
  });
  return { ...sheet, key, bars };
}
