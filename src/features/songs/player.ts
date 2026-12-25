// Plays a page of music as somebody at a piano would, for whoever wants to hear
// what it is, or whether it is right: all that stands on it, with the tune in
// front. Under a tune that has only chord letters the left hand plays those.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, playSequence, type Sequence, type SequenceEvent } from '../../audio/engine';
import { withPiano } from '../../audio/piano';
import { stage } from '../../audio/stage';
import { accompanyScore, accompanySheet, type Touch } from '../../engine/score/accompany';
import type { Place } from '../../engine/score/edit';
import { heard } from '../../engine/score/pen';
import { played, type Key, type Part, type Way } from '../../engine/score/playing';
import { lengthOf, since } from '../../engine/score/resume';
import {
  beatTicksFor,
  performAllNotes,
  TICKS_PER_QUARTER,
  ticksToSeconds,
  type PerformedNote,
  type Score,
  type ScoreNote,
} from '../../engine/score/score';
import { barLength, type Sheet } from '../../engine/score/sheet';
import type { Song } from '../../engine/songs/library';

/** Beats a minute for a page that does not say. */
const USUAL_TEMPO = 96;

/** Seconds that a quarter note takes. */
export function secondsPerQuarter(sheet: Sheet): number {
  const beat = beatTicksFor(sheet.meter) / TICKS_PER_QUARTER;
  return 60 / (sheet.tempo ?? USUAL_TEMPO) / beat;
}

/** How long a piece takes to come to its end, in quarter notes. */
const LAST_STRETCH = 5;

export interface Performance<Mark> {
  events: SequenceEvent[];
  /** What the first events stand for on the page. The ones after them are the chords that go with it. */
  marks: Mark[];
}

const eventsOf = (keys: readonly Key[], way: Way): SequenceEvent[] =>
  played(keys, way).map(({ at, dur, midi, gain }) => ({ at, dur, midi, how: { gain } }));

/** Everything that sounds when a page is played from a bar on: the notes on it, and chords under a tune that has nothing else but letters. */
export function asPlayed(sheet: Sheet, fromBar = 0, isWhole = true): Performance<Place> {
  const pace = secondsPerQuarter(sheet);
  const before = sheet.bars.slice(0, fromBar).reduce((sum, bar) => sum + barLength(bar), 0);
  const under =
    sheet.voices.length > 1 ? [] : accompanySheet(sheet).filter(({ at }) => at >= before - 1);
  const isAlone = sheet.voices.length === 1 && under.length === 0;
  const notes = heard(sheet, fromBar).flatMap(({ midi, at, dur, place }) => {
    const top = Math.max(...midi);
    return midi.map((one) => ({
      place,
      key: {
        at: at * pace,
        dur: dur * pace * HELD,
        midi: one,
        part: partOf(place.voice, one === top, isAlone),
      },
    }));
  });
  return {
    events: eventsOf(
      [...notes.map(({ key }) => key), ...keysOf(under, before, pace / TICKS_PER_QUARTER)],
      { hasPedal: isWhole && !isAlone, slowsOver: isWhole ? LAST_STRETCH * pace : 0 },
    ),
    marks: notes.map(({ place }) => place),
  };
}

/** The same for a song of the library, in the order in which its bars are played. */
export function songAsPlayed(
  score: Score,
  fromBar: number,
  isGuitar: boolean,
): Performance<PerformedNote & { voice: number }> {
  const all = score.voices.flatMap((_, voice) =>
    performAllNotes(score, voice).map((one) => ({ ...one, voice })),
  );
  const zero = all.reduce(
    (least, { note, startTick }) => (note.bar >= fromBar ? Math.min(least, startTick) : least),
    Infinity,
  );
  const from = Number.isFinite(zero) ? zero : 0;
  const marks = all.filter(({ startTick }) => startTick >= from);
  const under =
    score.voices.length > 1 ? [] : accompanyScore(score).filter(({ at }) => at >= from - 1);
  const isAlone = score.voices.length === 1 && under.length === 0;
  const pace = ticksToSeconds(score, 1);
  const tops = new Map<string, number>();
  for (const { startTick, voice, note } of marks) {
    const name = `${voice}@${startTick}`;
    tops.set(name, Math.max(tops.get(name) ?? 0, note.midi));
  }
  return {
    events: eventsOf(
      [
        ...marks.map(({ startTick, voice, note }) => ({
          at: (startTick - from) * pace,
          dur: note.durTicks * pace * HELD,
          midi: Math.round(note.midi),
          part: partOf(voice, tops.get(`${voice}@${startTick}`) === note.midi, isAlone),
        })),
        ...keysOf(under, from, pace),
      ],
      {
        hasPedal: !isGuitar && !isAlone,
        slowsOver: LAST_STRETCH * TICKS_PER_QUARTER * pace,
      },
    ),
    marks,
  };
}

/** Fingers let go a little before the next note. */
const HELD = 0.94;

/** Of several notes that are struck together in the voice of the tune the highest is the tune. */
const partOf = (voice: number, isTop: boolean, isAlone: boolean): Part =>
  voice > 0 || !isTop ? 'other' : isAlone ? 'alone' : 'tune';

const keysOf = (touches: readonly Touch[], before: number, pace: number): Key[] =>
  touches.flatMap(({ at, dur, midi, isLow }) =>
    midi.map((one) => ({
      at: (at - before) * pace,
      dur: dur * pace,
      midi: one,
      part: isLow ? ('low' as const) : ('chord' as const),
    })),
  );

/** Plays a page from a bar on, just as it stands there, for whoever wants to know whether it is right. Says which note is sounding as it goes. */
export function playPage(
  sheet: Sheet,
  fromBar: number,
  onPlace: (at: Place | null) => void,
  isWhole = false,
): Playing {
  const { events, marks } = asPlayed(sheet, fromBar, isWhole);
  // A browser lets a page sound only from a click on.
  audio();
  return withPiano(() =>
    playSequence(events, {
      target: stage(),
      // The tune is what is followed on the page.
      onNote: (i) => {
        if (marks[i]?.voice === 0) onPlace(marks[i]!);
      },
      onEnd: () => onPlace(null),
    }),
  );
}

/** Plays a song of the library from a bar on. */
export function playSong(
  song: Song,
  fromBar: number,
  how: { onNote: (note: ScoreNote) => void; onEnd: () => void },
): Playing {
  const isGuitar = song.instrument === 'guitar';
  const { events, marks } = songAsPlayed(song.score, fromBar, isGuitar);
  audio();
  return withPiano(() =>
    playSequence(events, {
      target: stage(),
      voice: isGuitar ? 'pluck' : 'keys',
      onNote: (i) => {
        if (marks[i]?.voice === 0) how.onNote(marks[i]!.note);
      },
      onEnd: how.onEnd,
    }),
  );
}

/** Something that sounds, or will in a moment. */
export type Playing = Pick<Sequence, 'stop'>;

/** Something that sounds, and knows how far it has come, in seconds from the beginning of the piece. */
type Running = Playing & { at: () => number };

/** Plays a whole piece from so many seconds in. */
function playFrom(events: readonly SequenceEvent[], from: number, onEnd: () => void): Running {
  const seconds = lengthOf(events);
  // A browser lets a page sound only from a click on.
  const ctx = audio();
  /** On the audio clock, once the first note has really been handed over: the piano may have to be fetched first. */
  let ends: number | null = null;
  const playing = withPiano(() => {
    const sequence = playSequence(since(events, from), { target: stage(), onEnd });
    ends = sequence.end;
    return sequence;
  });
  return {
    stop: () => playing.stop(),
    at: () =>
      ends === null ? from : Math.min(seconds, Math.max(from, seconds - (ends - ctx.currentTime))),
  };
}

export interface Player {
  /** The name of what is playing or waits to go on, or null. */
  playing: string | null;
  /** What it is, in words for whoever listens. */
  title: string;
  isPaused: boolean;
  play: (name: string, sheet: Sheet, title?: string) => void;
  pause: () => void;
  goOn: () => void;
  /** Goes on from another place, in seconds from the beginning. */
  jump: (to: number) => void;
  stop: () => void;
  /** How far it has come and how long the piece takes, in seconds. */
  where: () => { at: number; of: number };
}

/** One thing plays at a time. Whatever is started stops what was playing, and so does leaving the page. */
export function usePlayer(): Player {
  const [now, setNow] = useState<{ name: string; title: string; isPaused: boolean } | null>(null);
  const events = useRef<readonly SequenceEvent[]>([]);
  const running = useRef<Running | null>(null);
  /** Where a piece that is paused will go on. */
  const held = useRef(0);
  /** Counts what was begun: the end of something that was stopped long ago must not end what plays now. */
  const turn = useRef(0);
  const begin = (from: number) => {
    const mine = (turn.current += 1);
    running.current = playFrom(events.current, from, () => {
      if (turn.current !== mine) return;
      running.current = null;
      setNow(null);
    });
  };
  const stop = () => {
    turn.current += 1;
    running.current?.stop();
    running.current = null;
    setNow(null);
  };
  useEffect(
    () => () => {
      turn.current += 1;
      running.current?.stop();
    },
    [],
  );
  const where = () => ({
    at: running.current?.at() ?? held.current,
    of: lengthOf(events.current),
  });
  return {
    playing: now?.name ?? null,
    title: now?.title ?? '',
    isPaused: now?.isPaused ?? false,
    stop,
    where,
    play: (name, sheet, title = sheet.title) => {
      stop();
      events.current = asPlayed(sheet, 0, true).events;
      begin(0);
      setNow({ name, title, isPaused: false });
    },
    pause: () => {
      if (!now || now.isPaused || !running.current) return;
      held.current = running.current.at();
      turn.current += 1;
      running.current.stop();
      running.current = null;
      setNow({ ...now, isPaused: true });
    },
    goOn: () => {
      if (!now?.isPaused) return;
      begin(held.current);
      setNow({ ...now, isPaused: false });
    },
    jump: (to) => {
      if (!now) return;
      const place = Math.min(Math.max(0, to), Math.max(0, where().of - 0.5));
      held.current = place;
      if (now.isPaused) return;
      turn.current += 1;
      running.current?.stop();
      begin(place);
    },
  };
}
