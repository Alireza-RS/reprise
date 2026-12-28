// The words and signs that send whoever plays elsewhere: "D.C. al Fine", and
// the sign to which "D.S." goes back. Each kind of file has them in a place of
// its own, and every part may have them once more. Here they become marks that
// stand above the tune, each of them once, and tell the page its ways.

import { cutBar } from '../score/edit';
import { barLength, type Sheet } from '../score/sheet';
import { HAIR } from '../score/ticks';
import {
  bare,
  barAt,
  isWay,
  leapsIn,
  startsOf,
  waysOf,
  type Leap,
  type SetTurn,
  type Told,
} from '../score/ways';
import type { FileSong, Mark } from './filesong';
import { meaning } from './words';

/** What some words are as a mark, where they send whoever plays elsewhere: the words, or the sign that is drawn. */
export function sending(words: string): Pick<Mark, 'says' | 'signs'> | null {
  const { sign, says, names } = meaning(words);
  if (sign === 'segno' || sign === 'coda') return { signs: `!${sign}!`, ...(says ? { says } : {}) };
  // ("f al fine" is loud to the end.)
  return says && !names && isWay(says) ? { says } : null;
}

/** Words that stand at the end of a passage, and not at the beginning of the next one. */
const BEHIND = /^(m\. ?)?(fine?\b|d\. ?[cs]\.|da ?capo|dal ?segno)/i;

/** Whether a mark goes for the notes before it: words at the end of a passage, and what stands behind the last note of a bar. */
const goesBack = ({ bar, at, says = '' }: Mark, { bars }: Sheet) =>
  at > HAIR && (BEHIND.test(says) || at >= barLength(bars[bar]!) - HAIR);

/** What is said in each bar once: where the last part has it that goes for the notes before it, and anything else where the first one has it. */
function eachOnce(marks: readonly Mark[], sheet: Sheet): Mark[] {
  const kept = new Map<string, Mark>();
  for (const mark of marks) {
    const { bar, at, chord, says = '', signs = '' } = mark;
    const name = chord ? `${bar} ${at} ${chord}` : `${bar} ${bare(says).toLowerCase()} ${signs}`;
    const there = kept.get(name);
    if (!there || (goesBack(mark, sheet) ? at > there.at : at < there.at)) kept.set(name, mark);
  }
  return [...kept.values()];
}

/** Turns that are set by hand, in the time of the page. */
function leapsAt(sheet: Sheet, turns: readonly SetTurn[]): Leap[] {
  const starts = startsOf(sheet);
  const last = sheet.bars.length;
  const timeOf = (place: number) => {
    const b = Math.min(last, Math.floor(place));
    return starts[b]! + (b < last ? Math.round((place - b) * barLength(sheet.bars[b]!)) : 0);
  };
  return turns.map(([at, again, on]) => ({
    at: timeOf(at),
    ...(again ? { again: { from: timeOf(again[0]), to: timeOf(again[1]) } } : {}),
    ...(on === undefined ? {} : { on: timeOf(on) }),
  }));
}

/** A page with its turns, and with a bar line at each of them: an upbeat is a short bar of its own then. */
function withWays(sheet: Sheet, leaps: readonly Leap[]): Sheet {
  let out = sheet;
  const moments = leaps.flatMap(({ at, again, on = 0 }) => [
    at,
    on,
    again?.from ?? 0,
    again?.to ?? 0,
  ]);
  for (const moment of moments.sort((a, b) => b - a)) {
    const starts = startsOf(out);
    const b = barAt(starts, moment);
    const time = moment - starts[b]!;
    if (time <= HAIR || time >= barLength(out.bars[b]!) - HAIR) continue;
    const { bars, ...rest } = cutBar(out, b, time);
    const behind = bars[b + 1]!;
    // (Behind the last note of all there may be rests to fill the bar. Nobody waits for them.)
    const isOver =
      b === out.bars.length - 1 &&
      !behind.drums?.length &&
      behind.voices.every((events) => events.every((e) => !e.pitches.length));
    const line = isOver ? (behind.closes ? { closes: true } : {}) : { double: true };
    out = {
      ...rest,
      bars: (isOver ? bars.slice(0, -1) : bars).map((bar, i) =>
        i === b ? { ...bar, ...line } : bar,
      ),
    };
  }
  return { ...out, ways: waysOf(out, leaps) };
}

/**
 * A song whose page knows where its words send whoever plays. For some pages that is set by hand.
 * Where they are sent off in the middle of a bar there is a bar line from now on.
 */
export function withItsWays(song: FileSong, turns?: readonly SetTurn[]): FileSong {
  const { sheet } = song;
  const marks = eachOnce(song.marks, sheet);
  const starts = startsOf(sheet);
  const told = marks.flatMap((mark): Told[] => {
    const { bar, at, says = '', signs = '' } = mark;
    const texts = [...signs.matchAll(/!(segno|coda)!/g)].map(([, name]) => name!);
    if (isWay(says)) texts.push(says);
    const isLast = at > HAIR && at >= barLength(sheet.bars[bar]!) - HAIR;
    return texts.map((text) => ({
      at: starts[bar]! + at,
      text,
      ...(isLast && { isBehind: true }),
    }));
  });
  // (A text that comes from this app says already what they mean.)
  if (sheet.ways || (told.length === 0 && !turns)) return { ...song, marks };
  const page = withWays(sheet, turns ? leapsAt(sheet, turns) : leapsIn(sheet, told));
  const now = startsOf(page);
  return {
    ...song,
    sheet: page,
    marks: marks.map((mark) => {
      const moment = starts[mark.bar]! + mark.at;
      const place = goesBack(mark, sheet) ? moment - 2 * HAIR : moment;
      const bar = barAt(now, place);
      return { ...mark, bar, at: moment - now[bar]! };
    }),
  };
}
