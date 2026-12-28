// From what was heard to a page of music: where the page begins, which bars it
// has, how the key and the meter are written, and the names of the chords.
// (What the recording says about all of these is worked out in reading.ts.)

import type { FileSong, Mark } from '../files/filesong';
import { onThePage } from '../files/midi';
import type { MidiFile, MidiNote } from '../files/midifile';
import type { KeyGuess } from '../listen/keyfind';
import { chordIn } from '../music/degrees';
import { TICKS_PER_QUARTER, beatTicksFor } from '../score/score';
import { barLength, keyWith, type Meter } from '../score/sheet';
import { beatAt } from './beats';
import type { HeardChord } from './harmony';
import type { HeardNote } from './notes';
import type { Reading } from './reading';

/** Beats that fall into three are written as three eighths when they are slow, and otherwise as a swing or triplets. */
const SLOW = 90;

export function meterOf({ beats, count }: Pick<Reading, 'beats' | 'count'>): Meter {
  if (beats.parts === 'three' && beats.bpm < SLOW)
    return { num: count.beats === 3 ? 9 : 6, den: 8 };
  return { num: count.beats, den: 4 };
}

/** A key as it is written: with as few signs as it can be. */
export function written({ pc, mode }: Pick<KeyGuess, 'pc' | 'mode'>) {
  const major = mode === 'major' ? pc : (pc + 3) % 12;
  const fifths = (major * 7) % 12;
  return keyWith(fifths > 6 ? fifths - 12 : fifths, mode);
}

export type Wanted = 'tune' | 'hands';

/**
 * A string that was let go fades before the note is over on the page. So a rest
 * that is shorter than this, in beats, is not taken for one.
 */
const SHORT_REST = 1.5;
/** Notes that begin within this time are struck together, in seconds. */
const TOGETHER = 0.06;

/** What goes on the page: the tune, or that and everything else that was heard. */
const chosen = ({ notes, tune }: Reading, wanted: Wanted): readonly HeardNote[] =>
  wanted === 'tune' ? tune : [...new Set([...notes, ...tune])].sort((a, b) => a.from - b.from);

/**
 * When each note of a line ends on the page, in seconds: when the next one begins, unless there is a real
 * rest between. In a tune also where the one still sounds into the next, for a tune is sung by one voice.
 */
function endsOf(
  line: readonly HeardNote[],
  atBeat: readonly number[],
  isTune: boolean,
): Map<HeardNote, number> {
  const ends = new Map<HeardNote, number>();
  let next = 0;
  for (const note of line) {
    while (next < line.length && line[next]!.from <= note.from + TOGETHER) next += 1;
    const then = line[next]?.from ?? Infinity;
    const isNear = then < Infinity && beatAt(atBeat, then) - beatAt(atBeat, note.to) < SHORT_REST;
    ends.set(note, isNear && (isTune || then > note.to) ? then : note.to);
  }
  return ends;
}

/** How the page is laid out: which beat it begins with, and how many come before its first full bar. */
function layout(reading: Reading, wanted: Wanted) {
  const { beats, count } = reading;
  const meter = meterOf(reading);
  /** Beats in a bar as it is written. */
  const inBar = meter.den === 8 ? meter.num / 3 : meter.num;
  // The page begins with the beat in which the first note does.
  const first = chosen(reading, wanted)[0]!;
  const opening = Math.floor(beatAt(beats.at, first.from) + 0.1);
  const pickup = (((count.first - opening) % inBar) + inBar) % inBar;
  return { meter, inBar, opening, pickup };
}

/** The bar of the page that is played at a moment of the recording. An opening bar that is not full is number 0. */
export function barAt(reading: Reading, seconds: number, wanted: Wanted = 'tune'): number {
  const { inBar, opening, pickup } = layout(reading, wanted);
  const beat = beatAt(reading.beats.at, seconds) - opening - pickup;
  return Math.max(0, Math.floor(beat / inBar + 0.001) + (pickup > 0 ? 1 : 0));
}

/** Each beat, and the number of the bar where one begins: as they are counted on the page. */
export function linesOf(
  reading: Reading,
  wanted: Wanted = 'tune',
): { at: number; bar: number | null }[] {
  const { inBar, opening, pickup } = layout(reading, wanted);
  return reading.beats.at.map((at, i) => {
    const beat = i - opening - pickup;
    return { at, bar: beat % inBar === 0 ? beat / inBar + 1 : null };
  });
}

/** A page: the tune with the names of the chords above it, or everything for two hands. */
export function pageFor(reading: Reading, wanted: Wanted, title = ''): FileSong {
  const { beats, chords } = reading;
  const notes = chosen(reading, wanted);
  // The tune is one line, and whatever goes with it is another.
  const tune = new Set(reading.tune);
  const ends = new Map([
    ...endsOf(reading.tune, beats.at, true),
    ...endsOf(
      notes.filter((note) => !tune.has(note)),
      beats.at,
      false,
    ),
  ]);
  const { meter, opening, pickup } = layout(reading, wanted);
  /** Quarter notes in a beat. */
  const quarters = beatTicksFor(meter) / TICKS_PER_QUARTER;
  const place = (seconds: number) =>
    Math.max(0, (beatAt(beats.at, seconds) - opening) * quarters * TICKS_PER_QUARTER);
  const file: MidiFile = {
    perQuarter: TICKS_PER_QUARTER,
    tracks: [
      {
        name: title,
        notes: notes.map((n): MidiNote => {
          const start = place(n.from);
          const end = Math.max(place(ends.get(n)!), start + TICKS_PER_QUARTER / 16);
          return { channel: 0, midi: n.midi, start, end, isTune: tune.has(n) };
        }),
        programs: new Map(),
        words: [],
      },
    ],
    tempos: [{ at: 0, perMinute: beats.bpm * quarters }],
    meters: [{ at: 0, ...meter }],
    keys: [],
    said: [],
  };
  const key = written(reading.key);
  const song = onThePage(file, { pickup: pickup * quarters, key });
  return { ...song, marks: marksFor(song, chords, opening, quarters, reading) };
}

/** What a chord is called in this key: "Am", "E7", "B♭maj7". */
function nameOf({ root, kind }: HeardChord, { key }: Reading): string {
  const isMinor = kind.startsWith('m') && kind !== 'maj7';
  const triad = kind === 'dim' ? 'dim' : isMinor ? 'minor' : 'major';
  const { symbol } = chordIn(
    { at: (root - key.pc + 12) % 12, kind: triad },
    { tonic: written(key).tonic, mode: key.mode },
  );
  const seventh = kind === '7' || kind === 'm7' ? '7' : kind === 'maj7' ? 'maj7' : '';
  return symbol + seventh;
}

/** The chords with the seconds at which they begin. */
export function namedChords(reading: Reading): { at: number; name: string }[] {
  const { at } = reading.beats;
  return reading.chords.map((chord) => ({
    at: at[Math.max(0, Math.min(at.length - 1, chord.beat))]!,
    name: nameOf(chord, reading),
  }));
}

/** The names of the chords, each above the place where it begins. */
function marksFor(
  { sheet }: FileSong,
  chords: readonly HeardChord[],
  opening: number,
  quarters: number,
  reading: Reading,
): Mark[] {
  const marks: Mark[] = [];
  let bar = 0;
  let from = 0;
  chords.forEach((chord, i) => {
    const next = chords[i + 1]?.beat ?? Infinity;
    if (next <= opening) return;
    const at = Math.max(0, chord.beat - opening) * quarters * TICKS_PER_QUARTER;
    while (bar < sheet.bars.length && at >= from + barLength(sheet.bars[bar]!) - 1) {
      from += barLength(sheet.bars[bar]!);
      bar += 1;
    }
    if (bar >= sheet.bars.length) return;
    marks.push({ bar, at: at - from, chord: nameOf(chord, reading) });
  });
  return marks;
}
