// Where two hands meet.
//
// Nobody keeps two rhythms in mind at once. What somebody with two hands plays
// is one rhythm, that of everything that begins, and at each of its places it
// is known who has a turn: the right hand, the left one, or both. This module
// lays a passage out like that. It is what the picture shows, what the app
// waits for, and what is judged.

import type { Clef } from '../music/notes';
import { noteName } from '../music/notes';
import type { Score } from '../score/score';
import { passageTimeline, type Onset, type Timeline } from '../time/timeline';

export type Side = 'right' | 'left';
/** Whose turn it is. */
export type Turn = Side | 'both';

export const SIDES: readonly Side[] = ['right', 'left'];

export interface HandNote {
  side: Side;
  midi: number;
  /** How long it lasts, in beats. */
  beats: number;
  name?: string;
  /** Where it stands in the tune's text. */
  startChar: number;
  /** The little notes before it. */
  little?: readonly number[];
}

/** Everything that begins at the same time. */
export interface Moment {
  /** In milliseconds from the first bar line of the passage, and in beats. */
  ms: number;
  beat: number;
  bar: number;
  turn: Turn;
  notes: HandNote[];
}

export interface Passage {
  timeline: Timeline;
  moments: Moment[];
}

/**
 * Which hand plays each voice. The first voice is the tune, and the right hand
 * has it. The left one has what is written in the bass clef, or everything else
 * where nothing is.
 */
export function handsOf(voices: readonly { clef: Clef }[]): Side[] {
  const [, ...others] = voices;
  const hasBass = others.some(({ clef }) => clef === 'bass');
  return voices.map(({ clef }, i) => (i > 0 && (clef === 'bass' || !hasBass) ? 'left' : 'right'));
}

export function turnOf(notes: readonly { side: Side }[]): Turn {
  const [right, left] = SIDES.map((side) => notes.some((note) => note.side === side));
  return right && left ? 'both' : right ? 'right' : 'left';
}

/** Puts together what begins at the same time. */
export function momentsOf(
  notes: readonly (HandNote & { ms: number; beat: number; bar: number })[],
): Moment[] {
  const moments: Moment[] = [];
  for (const { ms, beat, bar, ...note } of [...notes].sort((a, b) => a.ms - b.ms)) {
    const last = moments.at(-1);
    if (last && ms - last.ms < 1) last.notes.push(note);
    else moments.push({ ms, beat, bar, turn: note.side, notes: [note] });
  }
  for (const moment of moments) {
    moment.notes.sort((a, b) => b.midi - a.midi);
    moment.turn = turnOf(moment.notes);
  }
  return moments;
}

/** The bars `fromBar` to `toBar` of a song for two hands, laid out at a tempo. */
export function handsPassage(score: Score, fromBar: number, toBar: number, bpm: number): Passage {
  const tune = passageTimeline(score, fromBar, toBar, bpm);
  const bars = score.bars.filter(({ number }) => number >= fromBar && number <= toBar);
  const [first] = bars;
  if (!first) return { timeline: tune, moments: [] };
  const origin = first.startTick - Math.max(0, first.nominalTicks - first.lengthTicks);
  const sides = handsOf(score.voices);
  const moments = momentsOf(
    score.notes
      .filter(({ bar }) => bar >= fromBar && bar <= toBar)
      .map((note) => {
        const beat = (note.startTick - origin) / score.beatTicks;
        return {
          side: sides[note.voice]!,
          midi: Math.round(note.midi),
          beats: note.durTicks / score.beatTicks,
          name: noteName(note.spelled),
          startChar: note.startChar,
          ...(note.little ? { little: note.little } : {}),
          bar: note.bar,
          beat,
          ms: beat * tune.beatMs,
        };
      }),
  );
  return { timeline: { ...tune, onsets: onsetsOf(moments) }, moments };
}

/** The one rhythm of both hands: a timeline with one note for each moment. */
export function onsetsOf(moments: readonly Moment[]): Onset[] {
  return moments.map(({ ms, beat, bar, notes }) => {
    const [first] = notes;
    return {
      ms,
      beat,
      bar,
      beats: Math.max(...notes.map(({ beats }) => beats)),
      midi: first!.midi,
      ...(first!.name ? { name: first!.name } : {}),
      startChar: first!.startChar,
      previousBeats: 0,
    };
  });
}
