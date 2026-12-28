// What comes back in the first movement of Vivaldi's "Spring": the tune it
// returns to, every place at which that tune stands, and what lies between
// those places. All of it is counted from the written notes of the page; the
// seconds are those of the movement as the app plays it.

import type { Piece } from '../../engine/player/piece';
import type { Instrument } from '../../engine/score/players';
import type { Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import type { SongTerms } from '../../engine/songs/library';
import type { Span } from '../../engine/works/excerpt';
import { beginning, secondOf, type Place } from '../../engine/works/lines';
import { returnsOf, type Return } from '../../engine/works/returns';
import { placeAt, quartersTo, writtenOf } from '../../engine/works/written';
import { prefs } from '../../app/state';
import { SPRING_FIRST_HALF, SPRING_TUNE, type Tune } from '../../content/works';
import { pieceOfSheet } from '../songs/player';

/** One time that the tune stands in the movement. */
export interface Time {
  again: Return;
  /** Where its first note stands on the page. */
  first: Place;
  /** In seconds of the movement, and by the bars in which its notes begin. */
  span: Span;
  bars: readonly [number, number];
  /** How many parts of the movement play in it. */
  playing: number;
}

/** A stretch in which the tune does not stand. */
export interface Gap {
  span: Span;
  bars: readonly [number, number];
  /** Who plays in it, and who has no note in it, by name. */
  playing: readonly string[];
  resting: readonly string[];
}

/** The tune comes back: once, or several times in a row. */
export interface Coming {
  span: Span;
  bars: readonly [number, number];
  times: readonly Time[];
}

export interface Shape {
  title: string;
  by: string;
  terms: SongTerms;
  /** The whole movement as it is played, and how many of its parts are heard. */
  piece: Piece;
  parts: number;
  /** What the line is called that has the tune, and how many notes the tune has. */
  line: string;
  notes: number;
  /** The two halves of the opening tune, each with its second time. The second half is the tune, and begins with the note that leads into it. */
  firstHalf: Span;
  secondHalf: Span;
  /** How much of the first half its second time has. */
  firstAgain: Return | null;
  /** How often the first half stands in the whole movement. */
  firstTimes: number;
  /** Every time the tune stands, in order, and the stretches before and between. */
  times: readonly Time[];
  gaps: readonly Gap[];
  /** The opening, in which it stands for the first time, and every coming back after it. */
  opening: Coming;
  comings: readonly Coming[];
  /** The instruments whose recordings the movement needs. Empty where the piano plays every part. */
  players: readonly Instrument[];
}

/** Notes that are written at the same moment are so close, in quarter notes. */
const SAME_MOMENT = 0.01;
/** A stretch between two times of the tune is one only if it is longer than this, in quarter notes. */
const A_BAR = 4;

/** A part of a piece plays a voice of its page: it is kept under that voice's number. */
const voiceOf = (id: string): number => (/^\d+$/.test(id) ? Number(id) : -1);

/** Everything about the returns of the tune that follows from the page of the movement. */
export function shapeOf(
  sheet: Sheet,
  about: Pick<Shape, 'title' | 'by' | 'terms'>,
  whole: Piece = pieceOfSheet(sheet, { name: 'works spring', title: about.title }),
): Shape {
  const written = writtenOf(sheet);
  const heard = whole.parts.filter(({ isUnheard }) => !isUnheard);
  const second = (quarters: number) => secondOf(whole, placeAt(sheet, quarters));
  const barOf = (quarters: number) => Math.max(1, placeAt(sheet, quarters).bar);
  const notesOf = ({ line, from, to }: Tune) =>
    beginning(written[voiceOf(line)] ?? [], {
      from: quartersTo(sheet, from),
      to: quartersTo(sheet, to),
    });
  /** Who has a note that begins in a stretch of the page. */
  const playingIn = (span: Span) =>
    heard.filter(({ id }) => beginning(written[voiceOf(id)] ?? [], span).length > 0);
  const line = written[voiceOf(SPRING_TUNE.line)] ?? [];
  const tune = notesOf(SPRING_TUNE);
  const last = tune.at(-1);
  const long = last && tune[0] ? last.at - tune[0].at : 0;
  const ends = (at: number) => at + long + (last?.dur ?? 0);

  const found = returnsOf(line, tune, SAME_MOMENT);
  const times = found.map((again): Time => {
    const { at } = again;
    return {
      again,
      first: placeAt(sheet, at),
      span: { from: second(at), to: second(ends(at)) },
      bars: [barOf(at), barOf(at + long)],
      playing: playingIn({ from: at, to: ends(at) }).length,
    };
  });

  // What lies before the first time and between the times, where that is more than a bar.
  const gaps: Gap[] = [];
  let before = 0;
  for (const { at } of found) {
    if (at - before > A_BAR) {
      // (The last beat before the tune leads into it: whoever plays there belongs to the tune.)
      const playing = playingIn({ from: before, to: at - 1 });
      gaps.push({
        span: { from: second(before), to: second(at) },
        bars: [barOf(before), barOf(at - SAME_MOMENT)],
        playing: playing.map(({ name }) => name),
        resting: heard.filter((part) => !playing.includes(part)).map(({ name }) => name),
      });
    }
    before = ends(at);
  }

  // Times that follow each other within a bar are one coming back.
  const comings: Coming[] = [];
  found.forEach(({ at }, i) => {
    const time = times[i]!;
    const prior = found[i - 1];
    const open = comings.at(-1);
    if (open && prior && at - ends(prior.at) <= A_BAR)
      comings[comings.length - 1] = {
        span: { from: open.span.from, to: time.span.to },
        bars: [open.bars[0], time.bars[1]],
        times: [...open.times, time],
      };
    else comings.push({ span: time.span, bars: time.bars, times: [time] });
  });
  const [opening, ...later] = comings;

  /** Half a beat before the tune: the note that leads into it. */
  const lead = found[0] ? second(found[0].at - 0.5) : 0;
  const half = notesOf(SPRING_FIRST_HALF);
  const halves = returnsOf(line, half, SAME_MOMENT);
  const players = prefs.value.ownSounds ? playersOfSheet(sheet) : [];
  return {
    ...about,
    piece: whole,
    parts: heard.length,
    line: whole.parts.find(({ id }) => id === SPRING_TUNE.line)?.name ?? '',
    notes: tune.length,
    firstHalf: { from: 0, to: lead },
    secondHalf: { from: lead, to: opening?.span.to ?? lead },
    firstAgain: halves[1] ?? null,
    firstTimes: halves.length,
    times,
    gaps,
    opening: opening ?? { span: { from: 0, to: 0 }, bars: [1, 1], times: [] },
    comings: later,
    players: [...new Set(players.flatMap((one) => one ?? []))],
  };
}
