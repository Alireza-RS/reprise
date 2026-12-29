// Who plays while a line of a song is sung: everybody in it but the singer, in
// the key and at the speed it is sung in. And the line by itself, as an
// instrument plays it for somebody who wants to hear it first.

import { prefs } from '../../app/state';
import { DRUM_KIT } from '../../audio/drums';
import { playSequence, type SequenceEvent } from '../../audio/engine';
import { fetchInstrument } from '../../audio/instruments';
import { fetchPiano } from '../../audio/piano';
import { noteName } from '../../engine/music/notes';
import type { Piece, Running } from '../../engine/player/piece';
import { isSinger, playerOf, spanOf } from '../../engine/score/players';
import { played } from '../../engine/score/playing';
import type { Score } from '../../engine/score/score';
import { keyWith } from '../../engine/score/sheet';
import { mover } from '../../engine/score/transpose';
import type { Song } from '../../engine/songs/library';
import { singerIn, type SungLine, type TimedLine } from '../../engine/voice/lines';
import { atPace, breathe, knownOf, pieceOf, seatsIn, songAsPlayed } from '../songs/player';
import type { Bar } from './Graph';
import { writtenShift } from './key';

/** The notes of a line, moved by so many semitones, each with the syllable that is sung on it. */
export function notesOf(
  { signature, key }: Score,
  { syllables }: SungLine,
  { timeline }: TimedLine,
  shift: number,
): Bar[] {
  const moved = mover(keyWith(signature, key.mode), shift);
  const written = syllables.flatMap(({ notes, word, joined }) =>
    notes.map((note, i) => ({ note, word: i === 0 && word ? word + (joined ? '-' : '') : '' })),
  );
  return timeline.onsets.map(({ ms, beats, midi }, i) => {
    const { note, word } = written[i]!;
    return {
      ms,
      lengthMs: beats * timeline.beatMs,
      midi: midi! + shift,
      name: noteName(moved(note.spelled)),
      ...(word ? { word } : {}),
    };
  });
}

/** Who sings a line to somebody that wants to hear it first: one person who has its notes, where the app may play its other sounds. */
const singerOfLine = (keys: readonly number[]) =>
  prefs.value.ownSounds ? playerOf({ name: 'Voice' }, spanOf(keys)) : null;

/** The same notes as something to be heard. */
export function heardAs(notes: readonly Bar[], moved = (ms: number) => ms): SequenceEvent[] {
  const as = singerOfLine(notes.map(({ midi }) => midi));
  const keys = notes.map(({ ms, lengthMs, midi }) => {
    const at = moved(ms) / 1000;
    const until = moved(ms + lengthMs) / 1000;
    return {
      at,
      dur: Math.max(0.1, 0.96 * (until - at)),
      midi,
      part: 'tune' as const,
      ...(as ? { as } : {}),
    };
  });
  const events: SequenceEvent[] = played(keys, {}).map(({ at, dur, midi, gain, swell }) => ({
    at,
    dur,
    midi,
    how: { gain, ...(as ? { as } : {}), ...(swell ? { swell } : {}) },
  }));
  // (One after the other, each until the next one: so a voice goes from note to note.)
  if (isSinger(as))
    breathe(
      events,
      notes.map(({ ms, lengthMs, midi, word }, i) => {
        const at = moved(ms) / 1000;
        return {
          ...{
            i,
            at,
            dur: moved(ms + lengthMs) / 1000 - at,
            key: midi,
            loud: 0,
            voice: 0,
            lane: 0,
          },
          ...(word ? { word } : {}),
          isOver: false,
          isLittle: false,
        };
      }),
    );
  return events;
}

export interface Band {
  piece: Piece;
  /** Which of its parts the learner sings. */
  singer: string;
  /** Whether anybody plays besides. */
  hasOthers: boolean;
  /** When the bar line comes from which the line is counted, in seconds from the beginning of the piece. */
  at: number;
  /** Fetches what they play on. What cannot be had is played by the piano, or left out. */
  fetch: () => Promise<unknown>;
}

export function bandBehind(song: Song, line: TimedLine, shift: number): Band {
  const known = knownOf(song);
  const { bpm } = line.timeline;
  const all = atPace(songAsPlayed(known, true), bpm / known.score.tempoBpm);
  // Whoever sings an octave lower reads the same notes, and nobody else plays any lower for it.
  const by = writtenShift(shift);
  const { players, hasDrums, bars } = all;
  const piece = pieceOf(
    {
      ...all,
      events: all.events.map((event) => ({
        ...event,
        midi: typeof event.midi === 'number' ? event.midi + by : event.midi.map((one) => one + by),
      })),
    },
    {
      name: `line of ${song.id}`,
      title: song.title,
      voice: known.isGuitar ? 'pluck' : 'keys',
      seats: () => seatsIn(song.id, all.parts),
    },
  );
  return {
    piece,
    singer: piece.parts[all.lanes[singerIn(song.score)]!]!.id,
    hasOthers: piece.parts.length > 1,
    at: bars[line.origin]!.at,
    fetch: () =>
      Promise.allSettled([
        ...[...players, singerOfLine(line.timeline.onsets.map(({ midi }) => midi! + shift))].map(
          (one) => (one ? fetchInstrument(one) : fetchPiano()),
        ),
        ...(hasDrums ? [DRUM_KIT.fetch()] : []),
      ]),
  };
}

/**
 * Has everybody but the singer play, from so long before the line's bar line to so long after it, in
 * seconds. `origin` is when that bar line is heard, on the sound card's clock.
 */
export function playBehind(
  { piece, singer, at }: Band,
  origin: number,
  before: number,
  after: number,
): Running {
  const from = Math.max(0, at - before);
  return piece.begin(from, {
    silent: new Set([singer]),
    onEnd: () => undefined,
    onFail: () => undefined,
    cue: { long: at - from + after, when: () => origin - (at - from) },
  });
}

/** Clicks on some moments, in ms from what is heard at `origin` on the sound card's clock. */
export function playClicks(origin: number, beats: readonly { ms: number; isFirst: boolean }[]) {
  const from = Math.min(...beats.map(({ ms }) => ms)) / 1000;
  return playSequence(
    beats.map(({ ms, isFirst }) => ({
      at: ms / 1000 - from,
      dur: 0.03,
      midi: [],
      click: isFirst ? 'first' : 'other',
    })),
    { startAt: origin + from, isPiece: true },
  );
}
