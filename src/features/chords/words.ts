// What a chord does in a key, in sentences that are worked out from the notes
// it is made of. Nothing here is a table of opinions: a chord is close to home
// when two of its notes are there already, and it leans on home when it holds
// the note a half step below.

import { listed } from '../../app/format';
import { noteName } from '../../engine/music/notes';
import {
  chordIn,
  homeOf,
  isBelow,
  jobOf,
  numeral,
  pointsTo,
  wayHome,
  type Degree,
  type SpelledName,
} from '../../engine/music/degrees';
import { inKey, type Key, type Mode } from '../../engine/music/scales';
import { prettyChord } from '../../engine/music/chords';

/** "F♯". */
export const nameOf = ({ letter, alter }: SpelledName): string =>
  noteName({ letter, alter, octave: 4 }, { octave: false });

/** "G major". */
export const nameOfKey = ({ tonic, mode }: Key): string => `${nameOf(tonic)} ${mode}`;

/** What a songbook prints for a chord of the key: "Em". */
export const symbolOf = (degree: Degree, key: Key): string =>
  prettyChord(chordIn(degree, key).symbol);

/** "I V vi IV", with a space no line is broken at. */
export const patternName = (pattern: readonly Degree[], mode: Mode): string =>
  pattern.map((degree) => numeral(degree, mode)).join('\u00a0');

const isOrAre = (names: readonly string[]) => (names.length === 1 ? 'is' : 'are');

/** What it does, in one or two sentences. */
export function jobInWords(degree: Degree, key: Key): string {
  const { mode } = key;
  const symbol = symbolOf(degree, key);
  const { notes } = chordIn(degree, key);
  switch (jobOf(degree, mode)) {
    case 'home':
      return `${symbol} is home: the chord on which everything in ${nameOfKey(key)} comes to rest.`;
    case 'near':
      return `Close to home. Two of its three notes are in the home chord as well, so it can stand in for it, and the tune hardly notices.`;
    case 'leans': {
      const leaning = notes.find((note) => wayBelowHome(note, key))!;
      return `It leans on home. It holds ${nameOf(leaning)}, the note a half step below ${nameOf(key.tonic)}, and the ear waits for that half step.`;
    }
    case 'away':
      return `Away from home, but it does not lean on it: the note a half step below ${nameOf(key.tonic)} is not in it.`;
    case 'points': {
      const target = pointsTo(degree, mode)!;
      const to = chordIn(target, key);
      return `It is borrowed to lean on another chord: its ${nameOf(notes[1])}, which is not in ${nameOfKey(key)}, lies a half step below ${nameOf(to.notes[0])}. So it does for ${prettyChord(to.symbol)} what the fifth chord does for home.`;
    }
    case 'borrowed': {
      const strange = notes.filter((note) => !inKey(note, key)).map(nameOf);
      return `It comes from outside the key: ${listed(strange)} ${isOrAre(strange)} not in ${nameOfKey(key)}. That is what makes it stand out.`;
    }
  }
}

const wayBelowHome = (note: SpelledName, key: Key) => {
  const [move] = wayHome({ at: 11, kind: 'major' }, key);
  return move!.note.letter === note.letter && move!.note.alter === note.alter;
};

/**
 * What each of its notes has to do for the chord to become home, by the
 * shortest way. Nothing for the home chord itself.
 */
export function wayHomeInWords(degree: Degree, key: Key): string {
  const moves = wayHome(degree, key);
  const still = moves.filter((move) => move.by === 0).map((move) => nameOf(move.note));
  if (still.length === 3) return '';
  const parts = moves
    .filter((move) => move.by > 0)
    .sort((a, b) => a.by - b.by)
    .map(({ note, to, by }) => {
      const step = `a ${by === 1 ? 'half' : 'whole'} step`;
      const ways = to.map(
        (other) => `${isBelow(note, other) ? 'up' : 'down'} ${step} to ${nameOf(other)}`,
      );
      return `${nameOf(note)} goes ${ways.join(' or ')}`;
    });
  if (still.length > 0) parts.unshift(`${listed(still)} can stay`);
  return `The shortest way home to ${symbolOf(homeOf(key.mode), key)}: ${listed(parts)}.`;
}
