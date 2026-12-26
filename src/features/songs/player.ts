// Plays a page of music as somebody at a piano would, for whoever wants to hear
// what it is, or whether it is right: all that stands on it, with the tune in
// front. Under a tune that has only chord letters the left hand plays those.

import { useEffect, useRef, useState } from 'preact/hooks';
import { listed } from '../../app/format';
import { prefs } from '../../app/state';
import { DRUM_KIT, hitDrum } from '../../audio/drums';
import { audio, playSequence, type Sequence, type SequenceEvent } from '../../audio/engine';
import { withInstruments } from '../../audio/instruments';
import { BESIDE_DRUMS, stage, stageWithDrums } from '../../audio/stage';
import { partsIn } from '../../engine/score/abc';
import { accompanyScore, accompanySheet, type Touch } from '../../engine/score/accompany';
import type { Place } from '../../engine/score/edit';
import { heard } from '../../engine/score/pen';
import { played, type Key, type Part, type Way } from '../../engine/score/playing';
import {
  CALLED,
  isSung,
  playersOf,
  spanOf,
  type Instrument,
  type Span,
} from '../../engine/score/players';
import { lengthOf, since } from '../../engine/score/resume';
import {
  beatTicksFor,
  performAllNotes,
  performDrums,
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
  /** What the first events stand for on the page. The ones after them are the chords that go with it, and the drums. */
  marks: Mark[];
  /** Who plays each voice: an instrument of which there are recordings, or nobody but the piano. */
  players: (Instrument | null)[];
  /** Drums are heard in it. */
  hasDrums: boolean;
}

/** Who is silent while a piece plays: voices by their numbers, and the drums. */
export interface Resting {
  voices?: readonly number[];
  drums?: boolean;
}

/** What is asked of the sound card for a stroke on a drum: its place in time is all that it has. */
const STROKE = 0.2;

/** The strokes on the drums, as things to be played: `at` in seconds from the beginning. */
const drumEvents = (
  strokes: readonly { at: number; hit: { key: number; loud: number } }[],
): SequenceEvent[] =>
  strokes.map(({ at, hit }) => ({
    at,
    dur: STROKE,
    midi: [],
    // (They pass the same desk as everybody else, and are not the ones who step back there.)
    play: (when, into) =>
      void hitDrum(audio(), hit, when, into, prefs.value.drumVolume / BESIDE_DRUMS),
  }));

/** Where a piece is sent: one with drums leaves them room. */
const stageFor = (hasDrums: boolean): AudioNode => (hasDrums ? stageWithDrums() : stage());

const eventsOf = (keys: readonly Key[], way: Way): SequenceEvent[] =>
  played(keys, way).map(({ at, dur, midi, gain, as }) => ({
    at,
    dur,
    midi,
    how: as ? { gain, as } : { gain },
  }));

/** Whether each part is to sound as its own instrument: the learner may want everything on the piano. */
const asWritten = () => prefs.value.ownSounds;

/** Where the notes of each voice of a page lie. */
function spansOf(sheet: Sheet): Span[] {
  const keys: number[][] = sheet.voices.map(() => []);
  for (const { midi, place } of heard(sheet, 0)) keys[place.voice]?.push(...midi);
  return keys.map(spanOf);
}

/** Who plays each voice of a page, by what its file said of it and how high it lies. */
export function playersOfSheet(sheet: Sheet): (Instrument | null)[] {
  if (!sheet.voices.some(({ name, program }) => name || program !== undefined))
    return sheet.voices.map(() => null);
  return playersOf(sheet.voices, spansOf(sheet));
}

/** Which voices of a page are sung: an instrument that plays one of them stands in for a singer. */
export function sungIn(sheet: Sheet): boolean[] {
  const spans = spansOf(sheet);
  return sheet.voices.map((voice, v) => isSung(voice, spans[v]));
}

/** The instruments among them, each once. */
export const instrumentsOf = (players: readonly (Instrument | null)[]): Instrument[] => [
  ...new Set(players.filter((one) => one !== null)),
];

/** Who is heard when a piece plays, in words: "the flute, the cello, the piano and the drums". */
export function heardIn(players: readonly (Instrument | null)[], hasDrums = false): string {
  const names = instrumentsOf(players).map((one) => `the ${CALLED[one]}`);
  return listed([
    ...names,
    ...(players.includes(null) || players.length === 0 ? ['the piano'] : []),
    ...(hasDrums ? ['the drums'] : []),
  ]);
}

/**
 * Everything that sounds when a page is played from a bar on: the notes on it,
 * and chords under a tune that has nothing else but letters. `cast` says who
 * plays each voice, where the page is a part of something larger and cannot
 * know by itself.
 */
export function asPlayed(
  sheet: Sheet,
  fromBar = 0,
  isWhole = true,
  cast?: readonly (Instrument | null)[],
  resting: Resting = {},
): Performance<Place> {
  const pace = secondsPerQuarter(sheet);
  const before = sheet.bars.slice(0, fromBar).reduce((sum, bar) => sum + barLength(bar), 0);
  const under =
    sheet.voices.length > 1 ? [] : accompanySheet(sheet).filter(({ at }) => at >= before - 1);
  const isAlone = sheet.voices.length === 1 && under.length === 0;
  const players = asWritten() ? [...(cast ?? playersOfSheet(sheet))] : sheet.voices.map(() => null);
  const rests = new Set(resting.voices ?? []);
  const all = heard(sheet, fromBar).flatMap(({ midi, at, dur, place }) => {
    const top = Math.max(...midi);
    const as = players[place.voice];
    return midi.map((one) => ({
      place,
      key: {
        at: at * pace,
        dur: dur * pace * HELD,
        midi: one,
        part: partOf(place.voice, one === top, isAlone),
        ...(as ? { as } : {}),
      },
    }));
  });
  const notes = all.filter(({ place }) => !rests.has(place.voice));
  const quiet = all.filter(({ place }) => rests.has(place.voice));
  const strokes = resting.drums ? [] : strokesOfSheet(sheet, fromBar, pace);
  const struck = eventsOf(
    [...notes.map(({ key }) => key), ...keysOf(under, before, pace / TICKS_PER_QUARTER)],
    {
      hasPedal: isWhole && !isAlone,
      // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
      slowsOver: isWhole && strokes.length === 0 ? LAST_STRETCH * pace : 0,
    },
  );
  return {
    events: [
      ...struck.slice(0, notes.length),
      ...quiet.map(({ key }) => unheard(key)),
      ...struck.slice(notes.length),
      ...drumEvents(strokes),
    ],
    marks: [...notes, ...quiet].map(({ place }) => place),
    // (The chords under a tune are the piano's.)
    players: under.length > 0 ? [...players, null] : players,
    hasDrums: strokes.length > 0,
  };
}

/** A note of a part that rests: it is not heard, and the page still shows where the piece is. */
const unheard = ({ at }: { at: number }): SequenceEvent => ({ at, dur: 0.01, midi: [] });

/** The strokes on the drums of a page from a bar on, straight through, in seconds. */
function strokesOfSheet(sheet: Sheet, fromBar: number, pace: number) {
  const out: { at: number; hit: { key: number; loud: number } }[] = [];
  let clock = 0;
  for (const bar of sheet.bars.slice(fromBar)) {
    const length = barLength(bar);
    for (const hit of bar.drums ?? [])
      if (hit.at < length) out.push({ at: ((clock + hit.at) / TICKS_PER_QUARTER) * pace, hit });
    clock += length;
  }
  return out;
}

/** Whether a page has drums at all. */
export const hasDrumsIn = (sheet: Sheet): boolean => sheet.bars.some((bar) => bar.drums?.length);

/** Who plays each voice of a song of the library: its text says what its file said. A song for the guitar is plucked. */
export function playersOfSong(score: Score, isGuitar: boolean): (Instrument | null)[] {
  const said = partsIn(score.abc);
  const named =
    said.length === score.voices.length
      ? playersOf(
          said,
          score.voices.map(({ notes }) => spanOf(notes.map(({ midi }) => Math.round(midi)))),
        )
      : score.voices.map(() => null);
  return named.map((one) => one ?? (isGuitar ? 'guitar' : null));
}

/**
 * What each voice of a song is called, where somebody chooses who plays: by
 * what its file said, or else by who plays it. Two staves of one instrument are
 * told apart by where they lie.
 */
export function namesOfSong(score: Score, isGuitar: boolean): string[] {
  const said = partsIn(score.abc);
  const players = playersOfSong(score, isGuitar);
  const plain = score.voices.map((_, v) => {
    const name = said.length === score.voices.length ? said[v]!.name.trim() : '';
    const sound = players[v] ? CALLED[players[v]] : 'piano';
    return name || sound.charAt(0).toUpperCase() + sound.slice(1);
  });
  return plain.map((name, v) => {
    const same = plain.flatMap((other, at) => (other === name ? [at] : []));
    if (same.length === 1) return name;
    if (same.length > 2) return `${name} ${same.indexOf(v) + 1}`;
    const low = same.filter((at) => score.voices[at]!.clef === 'bass');
    const isLower = low.length === 1 ? low[0] === v : same[1] === v;
    return `${name}, ${isLower ? 'lower' : 'upper'} staff`;
  });
}

/** Who rests in a song, as the learner left it (see `resting` among the preferences). */
export function restingIn(songId: string): Resting & { voices: number[]; drums: boolean } {
  const kept: unknown = prefs.value.resting?.[songId];
  const list: unknown[] = Array.isArray(kept) ? kept : [];
  return {
    voices: list.filter((one) => typeof one === 'number'),
    drums: list.includes('drums'),
  };
}

/** The same for a song of the library, in the order in which its bars are played. */
export function songAsPlayed(
  score: Score,
  fromBar: number,
  isGuitar: boolean,
  resting: Resting = {},
): Performance<PerformedNote & { voice: number }> {
  const all = score.voices.flatMap((_, voice) =>
    performAllNotes(score, voice).map((one) => ({ ...one, voice })),
  );
  const beaten = resting.drums ? [] : performDrums(score);
  // It begins where the first thing is heard from that bar on: a note, or a stroke on a drum.
  const zero = Math.min(
    ...all.map(({ note, startTick }) => (note.bar >= fromBar ? startTick : Infinity)),
    ...beaten.map(({ bar, startTick }) => (bar >= fromBar ? startTick : Infinity)),
  );
  const from = Number.isFinite(zero) ? zero : 0;
  const rests = new Set(resting.voices ?? []);
  const inTime = all.filter(({ startTick }) => startTick >= from);
  const marks = inTime.filter(({ voice }) => !rests.has(voice));
  const quiet = inTime.filter(({ voice }) => rests.has(voice));
  const strokes = beaten.filter(({ startTick }) => startTick >= from);
  const under =
    score.voices.length > 1 ? [] : accompanyScore(score).filter(({ at }) => at >= from - 1);
  const isAlone = score.voices.length === 1 && under.length === 0;
  const pace = ticksToSeconds(score, 1);
  const players = asWritten() ? playersOfSong(score, isGuitar) : score.voices.map(() => null);
  const tops = new Map<string, number>();
  for (const { startTick, voice, note } of marks) {
    const name = `${voice}@${startTick}`;
    tops.set(name, Math.max(tops.get(name) ?? 0, note.midi));
  }
  const struck = eventsOf(
    [
      ...marks.map(({ startTick, voice, note }) => ({
        at: (startTick - from) * pace,
        dur: note.durTicks * pace * HELD,
        midi: Math.round(note.midi),
        part: partOf(voice, tops.get(`${voice}@${startTick}`) === note.midi, isAlone),
        ...(players[voice] ? { as: players[voice] } : {}),
      })),
      // (The chords under a tune for the guitar are the same guitar's.)
      ...keysOf(under, from, pace).map((key) =>
        isGuitar && asWritten() ? { ...key, as: 'guitar' as const } : key,
      ),
    ],
    {
      hasPedal: !isGuitar && !isAlone,
      // (A drummer keeps the time to the last stroke: with drums nothing slows down.)
      slowsOver: strokes.length === 0 ? LAST_STRETCH * TICKS_PER_QUARTER * pace : 0,
    },
  );
  return {
    events: [
      ...struck.slice(0, marks.length),
      ...quiet.map(({ startTick }) => unheard({ at: (startTick - from) * pace })),
      ...struck.slice(marks.length),
      ...drumEvents(strokes.map(({ startTick, hit }) => ({ at: (startTick - from) * pace, hit }))),
    ],
    marks: [...marks, ...quiet],
    players,
    hasDrums: strokes.length > 0,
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
  const { events, marks, players, hasDrums } = asPlayed(sheet, fromBar, isWhole);
  // A browser lets a page sound only from a click on.
  audio();
  return withInstruments(
    players,
    () =>
      playSequence(events, {
        target: stageFor(hasDrums),
        // The tune is what is followed on the page.
        onNote: (i) => {
          if (marks[i]?.voice === 0) onPlace(marks[i]!);
        },
        onEnd: () => onPlace(null),
      }),
    hasDrums ? DRUM_KIT : undefined,
  );
}

/** Plays a song of the library from a bar on. */
export function playSong(
  song: Song,
  fromBar: number,
  how: { onNote: (note: ScoreNote) => void; onEnd: () => void; resting?: Resting },
): Playing {
  const isGuitar = song.instrument === 'guitar';
  const { events, marks, players, hasDrums } = songAsPlayed(
    song.score,
    fromBar,
    isGuitar,
    how.resting,
  );
  audio();
  // (An instrument whose part rests is not fetched for it.)
  const rests = new Set(how.resting?.voices ?? []);
  return withInstruments(
    players.filter((_, voice) => !rests.has(voice)),
    () =>
      playSequence(events, {
        target: stageFor(hasDrums),
        voice: isGuitar ? 'pluck' : 'keys',
        onNote: (i) => {
          if (marks[i]?.voice === 0) how.onNote(marks[i]!.note);
        },
        onEnd: how.onEnd,
      }),
    hasDrums ? DRUM_KIT : undefined,
  );
}

/** Something that sounds, or will in a moment. */
export type Playing = Pick<Sequence, 'stop'>;

/** Something that sounds, and knows how far it has come, in seconds from the beginning of the piece. */
type Running = Playing & { at: () => number };

/** Plays a whole piece from so many seconds in, once the instruments it needs are there. */
function playFrom(
  events: readonly SequenceEvent[],
  players: readonly (Instrument | null)[],
  from: number,
  onEnd: () => void,
  hasDrums = false,
): Running {
  const seconds = lengthOf(events);
  // A browser lets a page sound only from a click on.
  const ctx = audio();
  /** On the audio clock, once the first note has really been handed over: the piano may have to be fetched first. */
  let ends: number | null = null;
  const playing = withInstruments(
    players,
    () => {
      const sequence = playSequence(since(events, from), { target: stageFor(hasDrums), onEnd });
      ends = sequence.end;
      return sequence;
    },
    hasDrums ? DRUM_KIT : undefined,
  );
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
  /** `cast` says who plays each voice, where the page is one part of a larger piece, and `resting` who is silent. */
  play: (
    name: string,
    sheet: Sheet,
    title?: string,
    cast?: readonly (Instrument | null)[],
    resting?: Resting,
  ) => void;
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
  const players = useRef<readonly (Instrument | null)[]>([]);
  const drums = useRef(false);
  const running = useRef<Running | null>(null);
  /** Where a piece that is paused will go on. */
  const held = useRef(0);
  /** Counts what was begun: the end of something that was stopped long ago must not end what plays now. */
  const turn = useRef(0);
  const begin = (from: number) => {
    const mine = (turn.current += 1);
    running.current = playFrom(
      events.current,
      players.current,
      from,
      () => {
        if (turn.current !== mine) return;
        running.current = null;
        setNow(null);
      },
      drums.current,
    );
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
    play: (name, sheet, title = sheet.title, cast, resting) => {
      stop();
      const whole = asPlayed(sheet, 0, true, cast, resting);
      events.current = whole.events;
      players.current = whole.players;
      drums.current = whole.hasDrums;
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
