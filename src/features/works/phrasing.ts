// The sentences of a tune for a page: the "Ode to Joy" as it is played with
// all its voices and with the tune alone, where its sentences end, on which
// note each of them ends, and what the lowest voice does under it. All of it
// is counted from the written notes of the page.

import type { Piece } from '../../engine/player/piece';
import type { Letter } from '../../engine/music/notes';
import { noteName } from '../../engine/music/notes';
import { scalePitchClasses } from '../../engine/music/scales';
import type { Instrument } from '../../engine/score/players';
import type { Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import type { SongTerms } from '../../engine/songs/library';
import type { Span } from '../../engine/works/excerpt';
import { secondOf } from '../../engine/works/lines';
import { sentencesOf, sharedFrom, soundingAt, usualWait } from '../../engine/works/sentences';
import { placeAt, writtenOf } from '../../engine/works/written';
import { prefs } from '../../app/state';
import { ODE } from '../../content/works';
import { pieceOfSheet } from '../songs/player';

/** A note at the end of a sentence. */
export interface Ending {
  /** Its piano key, and its name without the octave. */
  key: number;
  name: string;
  /** Which note of the scale it is, home being 1. Null for a note that the scale has not. */
  step: number | null;
  /** How many beats it lasts. */
  beats: number;
}

export interface Phrase {
  /** In seconds of the piece, and by its first and last bar. */
  span: Span;
  bars: readonly [number, number];
  notes: number;
  /** When its last note begins, in seconds. */
  lastAt: number;
  /** Its last note, and the lowest note that sounds under it in any voice. */
  last: Ending;
  under: Ending;
  /** How many notes from its beginning on are those of the first sentence. */
  likeFirst: number;
  /** The place of the first sentence before it that has the very same notes, or -1. */
  sameAs: number;
}

export interface Phrases {
  title: string;
  by: string;
  terms: SongTerms;
  /** All voices, and the voice that has the tune alone. They take the same time. */
  whole: Piece;
  tune: Piece;
  voices: number;
  bars: number;
  /** The home note of the page, and whether it is major or minor. */
  home: string;
  mode: string;
  /** How many beats the tune usually waits from one note to the next. */
  usual: number;
  phrases: readonly Phrase[];
  /** The lowest key of the whole tune. */
  lowest: number;
  players: readonly Instrument[];
}

/** Notes that are written at the same moment are so close, in quarter notes. */
const SAME_MOMENT = 0.01;

const LETTERS: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** The page with one of its voices and nothing else. */
function voiceAlone(sheet: Sheet, voice: number): Sheet {
  return {
    ...sheet,
    voices: sheet.voices.slice(voice, voice + 1),
    bars: sheet.bars.map((bar) => ({ ...bar, voices: [bar.voices[voice] ?? []] })),
  };
}

/** Everything about the sentences of the tune that follows from its page. */
export function phrasesOf(sheet: Sheet, about: Pick<Phrases, 'title' | 'by' | 'terms'>): Phrases {
  const voice = Number(ODE.line);
  const whole = pieceOfSheet(sheet, { name: 'works ode', title: about.title });
  // Whoever has the tune among all the voices has it alone as well: a page of
  // one voice could not know that it is one of a choir.
  const cast = playersOfSheet(sheet);
  const tune = pieceOfSheet(
    voiceAlone(sheet, voice),
    { name: 'works ode tune', title: about.title },
    { cast: [cast[voice] ?? null] },
  );
  const written = writtenOf(sheet);
  const line = written[voice] ?? [];
  const second = (quarters: number) => secondOf(whole, placeAt(sheet, quarters));
  const { tonic, mode } = sheet.key;
  const home = (((LETTERS[tonic.letter] + tonic.alter) % 12) + 12) % 12;
  const scale = mode === 'major' || mode === 'minor' ? scalePitchClasses(home, mode) : [];
  const ending = (key: number, beats: number): Ending => {
    const step = scale.indexOf(((key % 12) + 12) % 12);
    return { key, name: noteName(key, { octave: false }), step: step < 0 ? null : step + 1, beats };
  };
  const sentences = sentencesOf(line, SAME_MOMENT);
  const phrases = sentences.map((sentence, place): Phrase => {
    const last = sentence.notes.at(-1)!;
    const lowest = soundingAt(written, last.at, SAME_MOMENT)[0] ?? last;
    return {
      span: { from: second(sentence.from), to: second(sentence.to) },
      bars: [
        Math.max(1, placeAt(sheet, sentence.from).bar),
        placeAt(sheet, sentence.to - SAME_MOMENT).bar,
      ],
      notes: sentence.notes.length,
      lastAt: second(last.at),
      last: ending(last.high, last.dur),
      under: ending(lowest.high, lowest.dur),
      likeFirst: sharedFrom(sentence, sentences[0]!, SAME_MOMENT),
      sameAs: sentences.findIndex(
        (other, before) =>
          before < place &&
          other.notes.length === sentence.notes.length &&
          sharedFrom(sentence, other, SAME_MOMENT) === sentence.notes.length,
      ),
    };
  });
  const players = prefs.value.ownSounds ? cast : [];
  return {
    ...about,
    whole,
    tune,
    voices: sheet.voices.length,
    bars: whole.bars.length,
    home: noteName(60 + home, { octave: false }),
    mode,
    usual: usualWait(line, SAME_MOMENT),
    phrases,
    lowest: Math.min(...line.map(({ high }) => high)),
    players: [...new Set(players.flatMap((one) => one ?? []))],
  };
}
