// A song with everybody who plays in it. Its own text holds the part that is
// learned and nothing else: that is quick to read and to cut into pieces,
// however large the orchestra is. The other parts stand beside it, in a text
// with every bar of the piece, and come in when the song is played.

import { partsIn, type PartSaid } from '../score/abc';
import { paceAt, type Pace } from '../score/pace';
import type { Score, ScoreNote, ScoreVoice } from '../score/score';

/** The other parts of a song, as they are kept with it. */
export interface Others {
  abc: string;
  /** How many of their bars go before its first one, and behind its last: a singer waits there for the piano. */
  before: number;
  after: number;
}

/** What the text of a song says of its voices: one entry for each, empty where it says nothing. */
export function saidOf(score: Score): PartSaid[] {
  const said = partsIn(score.abc);
  return said.length === score.voices.length ? said : score.voices.map(() => ({ name: '' }));
}

/**
 * The place of a note in the text of the others, told from one on the song's own page by lying below
 * zero. The same turns it back.
 */
export const inOthers = (place: number): number => -1 - place;

/**
 * The song and the others as one score, with the song's own voices first and
 * its bars numbered as they are on its page. Null where they do not go together
 * any more: the song may have been given other bars since.
 */
export function together(
  own: Score,
  others: Score,
  { before, after }: Pick<Others, 'before' | 'after'>,
): Score | null {
  const isSame =
    others.bars.length === before + own.bars.length + after &&
    own.bars.every(({ lengthTicks }, b) => others.bars[before + b]!.lengthTicks === lengthTicks);
  if (!isSame) return null;
  const shift = others.bars[before]!.startTick;
  const staves = 1 + Math.max(...own.voices.map(({ staff }) => staff));
  const braces = 1 + Math.max(...own.voices.map(({ brace = 0 }) => brace));
  const voices: ScoreVoice[] = [
    ...own.voices.map((voice) => ({
      ...voice,
      notes: voice.notes.map((note) => ({ ...note, startTick: note.startTick + shift })),
      loud: voice.loud.map(({ at, until, name }) => ({
        at: at + shift,
        until: until + shift,
        name,
      })),
      says: voice.says.map(({ at, says }) => ({ at: at + shift, says })),
      eyes: voice.eyes.map(({ from, to }) => ({ from: from + shift, to: to + shift })),
    })),
    ...others.voices.map((voice) => ({
      ...voice,
      index: own.voices.length + voice.index,
      staff: staves + voice.staff,
      ...(voice.brace === undefined ? {} : { brace: braces + voice.brace }),
      notes: voice.notes.map((note): ScoreNote => ({
        ...note,
        voice: own.voices.length + note.voice,
        startChar: inOthers(note.startChar),
      })),
    })),
  ];
  const first = own.bars[0]!.number;
  // How fast it goes is counted from the song's own first bar, before which the others may have played.
  const said = others.paces ?? [];
  const begins = paceAt(said, before);
  const paces = others.bars.map((_, b): readonly Pace[] | undefined => {
    const here = said[b]?.map(({ at, times }) => ({ at, times: times / begins }));
    const isOpening = b === 0 && begins !== 1 && !here?.some(({ at }) => at === 0);
    return isOpening ? [{ at: 0, times: 1 / begins }, ...(here ?? [])] : here;
  });
  return {
    ...own,
    voices,
    bars: others.bars.map((bar, b) => ({
      ...bar,
      number: own.bars[b - before]?.number ?? first + b - before,
    })),
    playOrder: others.playOrder,
    totalTicks: others.totalTicks,
    ...(own.drums ? { drums: others.bars.map((_, b) => own.drums![b - before]) } : {}),
    ...(paces.some(Boolean) ? { paces } : {}),
  };
}
