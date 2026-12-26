// What a song file holds, before it becomes a song. A file may have one voice
// or a whole orchestra. All of it is read into one sheet; then somebody says
// which voice is the tune and what else comes along.

import { hasHands } from '../score/players';
import { HAIR, TICKS_PER_WHOLE } from '../score/score';
import {
  barLength,
  eventTicks,
  inForce,
  meterTicks,
  onlyVoices,
  sameMeter,
  type Meter,
  type Sheet,
  type SheetEvent,
  type SheetVoice,
  type Tuplet,
} from '../score/sheet';
import { cutAt, shapeOf, shapesFor } from '../score/spell';

/** One instrument or singer of the file. */
export interface Part {
  name: string;
  /** Its voices, as places in `sheet.voices`. */
  voices: number[];
}

/** Something that stands above the notes and belongs to no voice: a chord letter, or a sign such as "fine". */
export interface Mark {
  /** The bar, as its place in the sheet. */
  bar: number;
  /** In ticks from the beginning of the bar. */
  at: number;
  chord?: string;
  signs?: string;
}

export interface FileSong {
  /** Everything that is in the file, voice by voice. */
  sheet: Sheet;
  parts: Part[];
  marks: Mark[];
  /** The voice that is most likely the tune. */
  tune: number;
  /** What the learner should know about it, in whole sentences. */
  remarks: string[];
  /**
   * For a file in which bar lines are only worked out: how many quarter notes
   * stand before the first full bar, and by how many the lines can be moved.
   */
  lines?: { before: number; step: number; full: number };
}

/** A file that cannot be read, with the reason in words for the learner. */
export class FileTrouble extends Error {
  override readonly name = 'FileTrouble';
}

/** What each voice is called for the learner: "Piano, left hand". No two have the same name. */
export function namesOf({ sheet, parts }: FileSong): string[] {
  const out: string[] = sheet.voices.map(() => '');
  for (const { name, voices } of parts) {
    const staves = [...new Set(voices.map((v) => sheet.voices[v]!.staff))].sort((a, b) => a - b);
    const program = sheet.voices[voices[0]!]?.program;
    // A part on two staves is played on a keyboard, unless it is known to be another instrument's.
    const sides = hasHands({ name, ...(program === undefined ? {} : { program }) })
      ? ['right hand', 'left hand']
      : ['upper staff', 'lower staff'];
    for (const v of voices) {
      const { staff } = sheet.voices[v]!;
      const which = staves.indexOf(staff);
      const there = voices.filter((other) => sheet.voices[other]!.staff === staff);
      out[v] = [
        name,
        staves.length === 2 ? sides[which] : '',
        staves.length > 2 ? `staff ${which + 1}` : '',
        there.length > 1 ? (['first line', 'second line'][there.indexOf(v)] ?? 'another line') : '',
      ]
        .filter(Boolean)
        .join(', ');
    }
  }
  const met = new Map<string, number>();
  return out.map((name) => {
    const plain = name ? name.charAt(0).toUpperCase() + name.slice(1) : 'The notes';
    const times = (met.get(plain) ?? 0) + 1;
    met.set(plain, times);
    return times > 1 ? `${plain} (${times})` : plain;
  });
}

// ---- voices -----------------------------------------------------------------

/** Something a voice does at a certain place of a bar. */
export interface Placed {
  /** In ticks from the beginning of the bar. */
  at: number;
  event: SheetEvent;
}

const PLAIN: Tuplet = { n: 1, of: 1 };
const RATIOS: readonly Tuplet[] = [
  PLAIN,
  { n: 3, of: 2 },
  { n: 5, of: 4 },
  { n: 7, of: 4 },
  { n: 9, of: 8 },
];

/** Rests nobody sees, for a time in which a voice is silent and its page says nothing. */
export function gap(ticks: number): SheetEvent[] {
  for (const tuplet of RATIOS) {
    const shapes = shapesFor((ticks * tuplet.n) / tuplet.of);
    const events = shapes.map((shape, i): SheetEvent => ({
      pitches: [],
      shape,
      unseen: true,
      ...(tuplet === PLAIN ? {} : { tuplet, ...(i === 0 ? { opens: true } : {}) }),
    }));
    const sum = events.reduce((all, event) => all + eventTicks(event), 0);
    if (Math.abs(sum - ticks) <= HAIR) return events;
  }
  return shapesFor(ticks).map((shape) => ({ pitches: [], shape, unseen: true }));
}

/** One voice of a bar, from what it does at which place. Where it says nothing it rests. */
export function inOrder(placed: readonly Placed[]): SheetEvent[] {
  const out: SheetEvent[] = [];
  let at = 0;
  /** A triplet that was begun goes on only while nothing comes between its notes. */
  let open = false;
  for (const next of [...placed].sort((a, b) => a.at - b.at)) {
    // Two things at once in one voice cannot be written. The first one stays.
    if (next.at < at - HAIR) continue;
    if (next.at > at + HAIR) {
      out.push(...gap(next.at - at));
      open = false;
    }
    const { event } = next;
    out.push(event.tuplet && !open && !event.opens ? { ...event, opens: true } : event);
    open = event.tuplet !== undefined;
    at = Math.max(at, next.at) + eventTicks(event);
  }
  return out;
}

/** Marks the first note of every group of a tuplet, where the file does not say where groups begin. */
export function groupTuplets(events: readonly SheetEvent[]): SheetEvent[] {
  let sum = 0;
  let shortest = 0;
  let last: Tuplet | undefined;
  return events.map((event) => {
    const { tuplet } = event;
    const { opens: _, ...plain } = event;
    if (!tuplet) {
      last = undefined;
      return plain;
    }
    const alone = eventTicks({ shape: event.shape });
    const isNew = !last || last.n !== tuplet.n || last.of !== tuplet.of;
    if (isNew) [sum, shortest] = [0, alone];
    shortest = Math.min(shortest, alone);
    sum += alone;
    // A group is full when it holds as many of its shortest notes as the number above it says.
    const groups = sum / (shortest * tuplet.n);
    last = Math.abs(groups - Math.round(groups)) < 0.01 ? undefined : tuplet;
    return isNew ? { ...plain, opens: true } : plain;
  });
}

// ---- which voice is the tune ------------------------------------------------

const TUNE =
  /melod|vocal|voice|voix|stimme|gesang|canto|sing|soprano|tenor|alto|lead|solo|tune|air|chant/i;
const NOT_TUNE = /bass(?!oon)|drum|perc|pad\b|string|chord|rhythm|accomp|organ|left/i;

/** How much a voice looks like a tune: sung, high, one note at a time, and there most of the time. */
export function tuneScore(sheet: Sheet, v: number, name = sheet.voices[v]!.name): number {
  let notes = 0;
  let chords = 0;
  let words = 0;
  let height = 0;
  let bars = 0;
  for (const bar of sheet.bars) {
    const sounds = (bar.voices[v] ?? []).filter((e) => e.pitches.length > 0);
    if (sounds.length) bars += 1;
    for (const event of sounds) {
      notes += 1;
      if (event.pitches.length > 1) chords += 1;
      if (event.word) words += 1;
      height += event.pitches.at(-1)!.octave * 7 + 'CDEFGAB'.indexOf(event.pitches.at(-1)!.letter);
    }
  }
  if (notes < 4) return -100;
  const named = TUNE.test(name) ? 2 : NOT_TUNE.test(name) ? -2 : 0;
  return (
    named +
    (words > notes / 4 ? 4 : 0) +
    2 * (bars / Math.max(1, sheet.bars.length)) -
    2 * (chords / notes) +
    // An octave higher counts as much as half of the other signs.
    Math.min(2, Math.max(-2, (height / notes - 30) / 7)) -
    // Of two that are alike the upper one.
    v / 100
  );
}

export function likelyTune(sheet: Sheet, parts: readonly Part[]): number {
  let best = 0;
  let most = -Infinity;
  for (const part of parts)
    for (const v of part.voices) {
      const score = tuneScore(sheet, v, `${part.name} ${sheet.voices[v]!.name}`);
      if (score > most) [best, most] = [v, score];
    }
  return best;
}

// ---- from a file to a song ----------------------------------------------------

/** Cuts a note or a rest in two at a place inside it, tied where it sounds. Null where a triplet forbids it. */
function cutEvent(event: SheetEvent, start: number, at: number, meter: Meter): SheetEvent[] | null {
  if (event.tuplet) return null;
  const isRest = event.pitches.length === 0;
  const first = cutAt(start, at - start, meter, isRest);
  const second = cutAt(at, start + eventTicks(event) - at, meter, isRest);
  const { chord: _c, word: _w, joined: _j, grace: _g, signs: _s, ...bare } = event;
  const all = [...first, ...second];
  return all.map((shape, i) => ({
    ...(i === 0 ? event : bare),
    shape,
    pitches: event.pitches.map((p) => (i < all.length - 1 ? { ...p, tie: true } : p)),
  }));
}

/** Puts chord letters and signs above the notes of the first voice. A note under which the chord changes is cut there. */
export function withMarks(sheet: Sheet, marks: readonly Mark[]): Sheet {
  if (marks.length === 0) return sheet;
  const holds = inForce(sheet);
  const byBar = new Map<number, Mark[]>();
  for (const mark of marks) byBar.set(mark.bar, [...(byBar.get(mark.bar) ?? []), mark]);
  return {
    ...sheet,
    bars: sheet.bars.map((bar, b) => {
      const here = byBar
        .get(b)
        ?.map((mark) => ({ ...mark }))
        .sort((x, y) => x.at - y.at);
      if (!here) return bar;
      const length = barLength(bar);
      let events = [...bar.voices[0]!];
      const missing = length - events.reduce((sum, e) => sum + eventTicks(e), 0);
      // A chord may stand where the tune is silent and its page says nothing.
      if (missing > HAIR) events.push(...gap(missing));
      for (const mark of here) {
        let at = 0;
        const next: SheetEvent[] = [];
        let done = false;
        for (const event of events) {
          const end = at + eventTicks(event);
          const isLast = end >= length - HAIR;
          const put = (e: SheetEvent): SheetEvent => ({
            ...e,
            ...(mark.chord && !e.chord ? { chord: mark.chord } : {}),
            ...(mark.signs ? { signs: `${e.signs ?? ''}${mark.signs}` } : {}),
          });
          if (done || mark.at >= end - HAIR) {
            // Behind the last note there is nothing to stand on: then it is said over that note.
            if (!done && isLast && mark.signs) next.push(put(event));
            else next.push(event);
          } else if (mark.at <= at + HAIR) {
            next.push(put(event));
            done = true;
          } else if (!mark.chord) {
            next.push(put(event));
            done = true;
          } else {
            const pieces = cutEvent(event, at, mark.at, holds[b]!.meter);
            if (pieces) {
              let from = at;
              for (const piece of pieces) {
                next.push(Math.abs(from - mark.at) <= HAIR ? put(piece) : piece);
                from += eventTicks(piece);
              }
              done = true;
            } else if (mark.at - at < end - mark.at || isLast) {
              next.push(put(event));
              done = true;
            } else {
              // In the second half of a note of a triplet: said over the next one.
              next.push(event);
              mark.at = end;
            }
          }
          at = end;
        }
        events = next;
      }
      return { ...bar, voices: [events, ...bar.voices.slice(1)] };
    }),
  };
}

/**
 * Rests that a page leaves out because another voice on the same staff says
 * enough. A voice that now has its staff for itself needs them.
 */
function withRests(sheet: Sheet): Sheet {
  const isAlone = (v: number) =>
    sheet.voices.filter((other) => other.staff === sheet.voices[v]!.staff).length === 1;
  const holds = inForce(sheet);
  return {
    ...sheet,
    bars: sheet.bars.map((bar, b) => ({
      ...bar,
      voices: bar.voices.map((events, v) =>
        isAlone(v) && (events.length === 0 || events.some((e) => e.unseen))
          ? seen(events, barLength(bar), holds[b]!.meter, b === 0)
          : events,
      ),
    })),
  };
}

function seen(
  events: readonly SheetEvent[],
  length: number,
  meter: Meter,
  isFirst: boolean,
): SheetEvent[] {
  const all = events.some((e) => e.pitches.length > 0) ? null : shapeOf(length);
  if (all) return [{ pitches: [], shape: all }];
  // The notes before the first full bar are counted from the bar line they lead up to.
  const shift = isFirst ? Math.max(0, meterTicks(meter) - length) : 0;
  const out: SheetEvent[] = [];
  let at = 0;
  let silent = 0;
  const say = () => {
    if (silent > 0)
      for (const shape of cutAt(at - silent + shift, silent, meter, true))
        out.push({ pitches: [], shape });
    silent = 0;
  };
  for (const event of events) {
    const { unseen, ...plain } = event;
    if (unseen && !event.tuplet && !event.chord && !event.signs) silent += eventTicks(event);
    else {
      say();
      out.push(plain);
    }
    at += eventTicks(event);
  }
  // A voice may leave its page before the bar is over.
  if (length > at + HAIR) {
    silent += length - at;
    at = length;
  }
  say();
  return out;
}

/** The time signature of a bar that is so long, in the notes the given one counts or in shorter ones. */
function meterOf(ticks: number, like: Meter): Meter | null {
  for (let den = like.den; den <= 16; den *= 2) {
    const times = (ticks * den) / TICKS_PER_WHOLE;
    let num = Math.round(times);
    if (num < 1 || Math.abs(times - num) > 0.01) continue;
    // Four eighths are two quarters. Six eighths are not three.
    while (den > 4 && num % 2 === 0 && num % 3 !== 0) [num, den] = [num / 2, den / 2];
    return num === 1 && den < 4 ? { num: 2, den: den * 2 } : { num, den };
  }
  return null;
}

/**
 * Some files have a time signature their bars do not keep to: a song in three
 * whose file says four. Where nearly all bars between two time signatures have
 * one and the same other length, the signature is the mistake.
 */
export function fitMeters(sheet: Sheet): { sheet: Sheet; remarks: string[] } {
  const holds = inForce(sheet);
  const remarks: string[] = [];
  const fitted = new Map<number, Meter>();
  const starts = sheet.bars.flatMap((bar, b) => (b === 0 || bar.meter ? [b] : []));
  starts.forEach((from, s) => {
    const to = starts[s + 1] ?? sheet.bars.length;
    const { meter } = holds[from]!;
    // The first and the last bar of a piece may be short.
    const lengths = sheet.bars.slice(from, to).map(barLength);
    const inner = lengths.slice(from === 0 ? 1 : 0, to === sheet.bars.length ? -1 : undefined);
    const usual = [...inner].sort((a, b) => a - b)[inner.length >> 1];
    if (inner.length < 3 || !usual || Math.abs(usual - meterTicks(meter)) <= HAIR) return;
    if (inner.filter((l) => Math.abs(l - usual) <= HAIR).length < inner.length * 0.75) return;
    const better = meterOf(usual, meter);
    if (!better || sameMeter(better, meter)) return;
    fitted.set(from, better);
    remarks.push(
      `The file says ${meter.num}/${meter.den}, but its bars are ${better.num}/${better.den}, so that is what the page says.`,
    );
  });
  if (fitted.size === 0) return { sheet, remarks };
  return {
    remarks,
    sheet: {
      ...sheet,
      meter: fitted.get(0) ?? sheet.meter,
      bars: sheet.bars.map((bar, b) => {
        const meter = fitted.get(b);
        return b > 0 && meter ? { ...bar, meter } : bar;
      }),
    },
  };
}

/**
 * The song itself: the voice that is the tune, first, with the chord letters
 * above it, and whatever else is to come along.
 */
export function songOf(file: FileSong, tune = file.tune, others: readonly number[] = []): Sheet {
  const wanted = [tune, ...others.filter((v) => v !== tune)];
  return withRests(withMarks(onlyVoices(file.sheet, wanted), file.marks));
}

/** The voices that belong together with one: those of the same part. */
export function partnersOf(file: FileSong, tune = file.tune): number[] {
  const part = file.parts.find((p) => p.voices.includes(tune));
  return part?.voices.filter((v) => v !== tune) ?? [];
}

/** Says which staves belong together: those of a part that has more than one. */
export const withBraces = (voices: readonly SheetVoice[], parts: readonly Part[]): SheetVoice[] =>
  voices.map((voice, v) => {
    const p = parts.findIndex((part) => part.voices.includes(v));
    const isWide = parts[p]?.voices.some((other) => voices[other]!.staff !== voice.staff);
    return isWide ? { ...voice, brace: p } : voice;
  });

/** Voices with a note in them, with their staves counted anew. Returns the sheet and the old place of each. */
export function dropSilent(sheet: Sheet): { sheet: Sheet; kept: number[] } {
  const kept = sheet.voices
    .map((_, v) => v)
    .filter((v) => sheet.bars.some((bar) => bar.voices[v]?.some((e) => e.pitches.length > 0)));
  const staves = [...new Set(kept.map((v) => sheet.voices[v]!.staff))].sort((a, b) => a - b);
  const voices = kept.map((v): SheetVoice => ({
    ...sheet.voices[v]!,
    staff: staves.indexOf(sheet.voices[v]!.staff),
  }));
  return {
    kept,
    sheet: {
      ...sheet,
      voices,
      bars: sheet.bars.map((bar) => ({
        ...bar,
        voices: kept.map((v) => bar.voices[v] ?? []),
        ...(bar.clefs ? { clefs: kept.map((v) => bar.clefs![v]) } : {}),
      })),
    },
  };
}
