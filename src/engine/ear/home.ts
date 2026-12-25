// Finding the note a tune wants to end on.
//
// The tune stops one note before its end. Whoever hears where it wants to go
// has heard its key: everything else about a key is counted from that note.

import type { Mode } from '../music/scales';
import type { Sounding } from './games';
import { makePhrase, type Phrase } from './phrase';

/** With its chords under it; the tune alone; the tune alone, and in minor as well. */
export const HOMES = { levels: 3, needed: 2, tunes: 3 } as const;

export interface HomeQuestion {
  phrase: Phrase;
  withChords: boolean;
  piece: Sounding[];
}

/** The tune, with or without its chords, and an ending if there is to be one. */
export function sungOut(phrase: Phrase, withChords: boolean, ending?: number): Sounding[] {
  const piece: Sounding[] = phrase.tune.map((tone) => ({ ...tone, gain: 0.26 }));
  if (withChords)
    for (const { at, dur, midi, bass } of phrase.chords)
      piece.push(
        { at, dur, midi, gain: 0.16 },
        { at, dur, midi: bass, voice: 'pluck', gain: 0.14 },
      );
  if (ending !== undefined) piece.push({ at: phrase.end, dur: 1.3, midi: ending, gain: 0.3 });
  return piece;
}

export function makeHome(level: number, roll: () => number): HomeQuestion {
  const mode: Mode = level >= 3 && roll() < 0.5 ? 'minor' : 'major';
  const phrase = makePhrase(mode, roll);
  const withChords = level === 1;
  return { phrase, withChords, piece: sungOut(phrase, withChords) };
}

/** What a note is in a key: which note of its scale, 1 to 7, or null for one that does not belong to it. */
export function placeInKey(midi: number, { home, mode }: Pick<Phrase, 'home' | 'mode'>) {
  const above = (((Math.round(midi) - home) % 12) + 12) % 12;
  const scale = mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 11];
  const at = scale.indexOf(above);
  return at < 0 ? null : at + 1;
}

/** The key of that name nearest to a given one. */
export function nearest(pc: number, to: number): number {
  const off = (((pc - to) % 12) + 12) % 12;
  return to + (off > 6 ? off - 12 : off);
}
