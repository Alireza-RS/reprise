// The written page of a tune, as something that can be built up and changed:
// bars, and in each bar what every voice has to play, one shape after another.
//
// A song is kept as ABC text (abc.ts writes and reads it) and practised as a
// Score (score.ts). A Sheet stands between the two. Whatever way a song comes
// in, from paper, from a file or from a library, it becomes a Sheet first, and
// the editor changes a Sheet. Nothing here is ever changed in place: every
// change gives a new sheet that shares all untouched bars with the old one.

import { LETTERS, spelledToMidi, type Letter, type SpelledNote } from '../music/notes';
import type { DrumHit } from '../drums/kit';
import { takeFor, type AtHand, type Taken } from './athand';
import { HOLDS_FOR, HOLDS_ON, namesOfSigns } from './asks';
import { isEye, paceAt, type Eye, type Pace, type Timed } from './pace';
import { loudIn, type LoudSign } from './loudness';
import type { Way } from './repeats';
import { beatTicksFor, HAIR, TICKS_PER_WHOLE } from './score';

/** The shape of a note as printed: 1 is a whole note, 2 a half, 4 a quarter, and so on. 0.5 is two whole notes. */
export type Base = 0.5 | 1 | 2 | 4 | 8 | 16 | 32 | 64;
export const BASES: readonly Base[] = [0.5, 1, 2, 4, 8, 16, 32, 64];

export interface Shape {
  base: Base;
  /** Each dot adds half of what stands before it. */
  dots: 0 | 1 | 2;
}

export interface SheetPitch extends SpelledNote {
  /** Held on into the next note of its voice, by a curved line. */
  tie?: boolean;
  /** How it is played on a guitar, where whoever wrote it down says so. */
  atHand?: AtHand;
}

/** `n` notes in the time of `of`: a triplet is 3 in the time of 2. */
export interface Tuplet {
  n: number;
  of: number;
}

/** What a voice does next: one note, several at once, or a rest. */
export interface SheetEvent {
  /** From low to high. None: a rest. */
  pitches: readonly SheetPitch[];
  shape: Shape;
  tuplet?: Tuplet;
  /** With a tuplet: the first of its group. */
  opens?: boolean;
  /** The chord letter printed above, such as "G7". */
  chord?: string;
  /** The syllable sung on it. */
  word?: string;
  /** The word goes on in the next note: a hyphen in print. */
  joined?: boolean;
  /** Little notes squeezed in before it. They take no time of their own. */
  grace?: readonly SpelledNote[];
  /** Signs that say how to play it, in ABC writing: "!trill!", "." and the like. */
  signs?: string;
  /** A curved line leads from it to the next note: they are played on one bow, or one breath. */
  over?: boolean;
  /** Words above it that are not sung, such as "Solo" or "dolce". */
  says?: string;
  /** A rest that is not printed, because its voice only comes in now and then. */
  unseen?: boolean;
}

export interface Meter {
  num: number;
  den: number;
}

export type ModeName =
  'major' | 'minor' | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'locrian';

export interface SheetKey {
  tonic: { letter: Letter; alter: number };
  mode: ModeName;
}

/** treble-8 is the guitar's clef: it sounds an octave lower than it is written. */
export type SheetClef = 'treble' | 'bass' | 'treble-8';

export interface SheetVoice {
  /** The staff it is printed on, counted from the top. Two voices may share one. */
  staff: number;
  clef: SheetClef;
  /** What the file calls it: "Voice", "Piano". */
  name: string;
  /** What the app calls whoever plays it, once and for all: "Violin 2", "Piano, left hand". */
  called?: string;
  /** The sound that the file gives it, where it gives one: a number in General MIDI's list, counted from 0. */
  program?: number;
  /** Staves with the same number here are one instrument's, and a brace holds them together: the two of a piano. */
  brace?: number;
}

export interface SheetBar {
  /** Which bar this is, whatever is put in or taken out before it. */
  id: number;
  /** What each voice does, in the order of `Sheet.voices`. */
  voices: readonly (readonly SheetEvent[])[];
  /** Changes that hold from this bar on. */
  key?: SheetKey;
  meter?: Meter;
  clefs?: readonly (SheetClef | undefined)[];
  /** A repeated passage begins with this bar, or ends with it. */
  opens?: boolean;
  closes?: boolean;
  /** A bracket begins here: "1" is played the first time through, "2" the second. */
  ending?: string;
  /** A double line after it: a section ends, and with it a bracket that is still open. */
  double?: boolean;
  /** What the drums do in it, where the piece has drums: they are heard, and not printed. */
  drums?: readonly DrumHit[];
  /** Where in it the piece goes on faster or slower: that is heard, and not printed either. */
  paces?: readonly Pace[];
}

export interface Sheet {
  title: string;
  composer: string;
  meter: Meter;
  key: SheetKey;
  /** Beats a minute with which it begins, counted in the beats of the time signature. Absent when nothing says. */
  tempo?: number;
  /** How it goes, in the words above its beginning: "Allegro", "Langsam, zart". */
  mood?: string;
  voices: readonly SheetVoice[];
  bars: readonly SheetBar[];
  /** Where words such as "D.C. al Fine" send whoever plays. Present where the page has some, if only to say that they change nothing. */
  ways?: readonly Way[];
}

// ---- lengths ----------------------------------------------------------------

/** How long a shape lasts, by itself. */
export function shapeTicks(shape: Shape): number {
  return Math.round((TICKS_PER_WHOLE / shape.base) * (2 - 0.5 ** shape.dots));
}

/** How long an event lasts. */
export function eventTicks(event: Pick<SheetEvent, 'shape' | 'tuplet'>): number {
  const { tuplet } = event;
  const alone = shapeTicks(event.shape);
  return tuplet ? Math.round((alone * tuplet.of) / tuplet.n) : alone;
}

export function meterTicks(meter: Meter): number {
  return Math.round((meter.num / meter.den) * TICKS_PER_WHOLE);
}

/** How long one voice of a bar lasts as written. */
export function voiceTicks(events: readonly SheetEvent[]): number {
  let sum = 0;
  for (const event of events) sum += eventTicks(event);
  return sum;
}

/** How long a bar lasts as written: as long as its longest voice. */
export function barLength(bar: SheetBar): number {
  return Math.max(0, ...bar.voices.map(voiceTicks));
}

// ---- keys -------------------------------------------------------------------

/** Where each letter stands when fifths are counted up from C: F -1, C 0, G 1, D 2 ... */
const FIFTHS: Readonly<Record<Letter, number>> = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
/** How many fifths the home note of a mode lies above that of the major key with the same signature. */
const MODE_FIFTHS: Readonly<Record<ModeName, number>> = {
  lydian: -1,
  major: 0,
  mixolydian: 1,
  dorian: 2,
  minor: 3,
  phrygian: 4,
  locrian: 5,
};

/** Where a name stands when fifths are counted up from C: G is 1, F sharp 6, B flat -2. */
export function fifthsOf(name: { letter: Letter; alter: number }): number {
  return FIFTHS[name.letter] + 7 * name.alter;
}

/** The key signature: the number of sharps, or minus the number of flats. */
export function signatureOf(key: SheetKey): number {
  return fifthsOf(key.tonic) - MODE_FIFTHS[key.mode];
}

/** The name so many fifths above C, or below it: the other way round from `fifthsOf`. */
export function nameAtFifth(fifths: number): { letter: Letter; alter: number } {
  const index = fifths + 1;
  return { letter: 'FCGDAEB'[((index % 7) + 7) % 7] as Letter, alter: Math.floor(index / 7) };
}

/** The key with a given signature and mode: one sharp and minor is E minor. */
export function keyWith(signature: number, mode: ModeName): SheetKey {
  return { tonic: nameAtFifth(signature + MODE_FIFTHS[mode]), mode };
}

/** What the signature does to each letter: 1 for a sharp, -1 for a flat. Letters it leaves alone are absent. */
export function signed(key: SheetKey): Map<Letter, number> {
  const signature = signatureOf(key);
  const order = signature > 0 ? 'FCGDAEB' : 'BEADGCF';
  const out = new Map<Letter, number>();
  // Seven are as many as there are letters; past that a key would need double sharps.
  for (const letter of order.slice(0, Math.min(7, Math.abs(signature))))
    out.set(letter as Letter, Math.sign(signature));
  return out;
}

export function sameKey(a: SheetKey, b: SheetKey): boolean {
  return a.mode === b.mode && a.tonic.letter === b.tonic.letter && a.tonic.alter === b.tonic.alter;
}

export function sameMeter(a: Meter, b: Meter): boolean {
  return a.num === b.num && a.den === b.den;
}

/** The major or minor key a mode is nearest to, for the parts of the app that know only those two. */
export function plainMode(mode: ModeName): 'major' | 'minor' {
  return mode === 'major' || mode === 'lydian' || mode === 'mixolydian' ? 'major' : 'minor';
}

// ---- what holds at a bar ------------------------------------------------------

export interface InForce {
  key: SheetKey;
  meter: Meter;
  clefs: SheetClef[];
}

/** Key, time signature and clefs as they are in every bar. */
export function inForce(sheet: Sheet): InForce[] {
  let key = sheet.key;
  let meter = sheet.meter;
  let clefs = sheet.voices.map((v) => v.clef);
  return sheet.bars.map((bar) => {
    key = bar.key ?? key;
    meter = bar.meter ?? meter;
    if (bar.clefs) clefs = clefs.map((clef, i) => bar.clefs![i] ?? clef);
    return { key, meter, clefs };
  });
}

/** Its bars as far as time goes. */
export const inTime = ({ bars }: Sheet): Timed[] =>
  bars.map((bar) => ({ length: barLength(bar), paces: bar.paces }));

/** Whether a tune begins with a short bar, the few notes before the first full one. */
export function hasPickup(sheet: Sheet): boolean {
  const first = sheet.bars[0];
  if (!first || sheet.bars.length < 2) return false;
  const length = barLength(first);
  return length > 0 && length < meterTicks(first.meter ?? sheet.meter) - HAIR;
}

/** The number a bar goes by: 1 for the first full one, 0 for the notes before it. */
export function barNumber(sheet: Sheet, index: number): number {
  return hasPickup(sheet) ? index : index + 1;
}

export type BarFault =
  /** The time signature asks for more. */
  { kind: 'short'; by: number } | { kind: 'long'; by: number };

/**
 * What does not add up in a bar, or null. A short first bar is a pickup, and
 * a short last one makes up for it. Two short bars that meet at a repeat sign
 * and are one bar together are in order too.
 */
export function barFault(sheet: Sheet, index: number, holds = inForce(sheet)): BarFault | null {
  const length = (i: number) => barLength(sheet.bars[i]!);
  const wanted = meterTicks(holds[index]!.meter);
  const is = length(index);
  if (is > wanted + HAIR) return { kind: 'long', by: is - wanted };
  if (is >= wanted - HAIR) return null;
  const last = sheet.bars.length - 1;
  if (index === 0 || index === last) return null;
  const bar = sheet.bars[index]!;
  const next = sheet.bars[index + 1]!;
  const before = sheet.bars[index - 1]!;
  const fits = (other: number) => Math.abs(is + length(other) - wanted) <= HAIR;
  const meetsNext = bar.closes || bar.double || next.opens || next.ending;
  const meetsBefore = before.closes || before.double || bar.opens || bar.ending;
  if (meetsNext && (fits(index + 1) || fits(0))) return null;
  if (meetsBefore && fits(index - 1)) return null;
  return { kind: 'short', by: wanted - is };
}

// ---- what it sounds like --------------------------------------------------------

/** One sounding note of a sheet, with the notes tied onto it. */
export interface Sounding {
  voice: number;
  midi: number;
  start: number;
  dur: number;
  /** Where the note that begins it stands on the page. */
  bar: number;
  event: number;
  /** The little notes before it, or before the chord to which it belongs. */
  little?: number[];
  /** One of these is this note, and is held into it. */
  isLittleHeld?: true;
  /** A curved line leads from it, or from the last one that is tied onto it, to the next note. */
  over?: boolean;
  /** How it is played on a guitar, where that is said. */
  atHand?: AtHand;
}

const OCTAVE_OF: Readonly<Record<SheetClef, number>> = { treble: 0, bass: 0, 'treble-8': -12 };

/** Every note of a sheet as it sounds, bar after bar as written, repeats played once. */
export function sounding(sheet: Sheet): Sounding[] {
  const out: Sounding[] = [];
  const holds = inForce(sheet);
  let barStart = 0;
  const open = sheet.voices.map(() => new Map<number, Sounding>());
  const lately = sheet.voices.map(() => new Map<number, Sounding>());
  sheet.bars.forEach((bar, b) => {
    bar.voices.forEach((events, voice) => {
      let at = barStart;
      events.forEach((event, e) => {
        const ticks = eventTicks(event);
        const held = new Map<number, Sounding>();
        const midiOf = (pitch: SpelledNote) =>
          spelledToMidi(pitch) + OCTAVE_OF[holds[b]!.clefs[voice]!];
        const little = event.grace?.length ? { little: event.grace.map(midiOf) } : {};
        const holdsOn = !!event.signs?.includes(HOLDS_ON);
        const byLittle = event.pitches.some((pitch) => little.little?.includes(midiOf(pitch)));
        for (const pitch of event.pitches) {
          const midi = midiOf(pitch);
          const tied = open[voice]!.get(midi);
          // Where a voice leaves its bar early there is a silence, and nothing is held across it.
          const isLittleHeld = holdsOn && !!little.little?.includes(midi);
          const last = holdsOn && !byLittle ? lately[voice]!.get(midi) : undefined;
          const before =
            tied && Math.abs(tied.start + tied.dur - at) <= HAIR
              ? tied
              : last && at - last.start <= HOLDS_FOR + HAIR
                ? last
                : undefined;
          const hand = pitch.atHand ? { atHand: pitch.atHand } : {};
          const note = before ?? {
            ...{ voice, midi, start: at, dur: 0, bar: b, event: e },
            ...{ ...little, ...hand, ...(isLittleHeld ? { isLittleHeld } : {}) },
          };
          if (!before) {
            out.push(note);
            lately[voice]!.set(midi, note);
          }
          note.dur = at + ticks - note.start;
          if (event.over) note.over = true;
          else delete note.over;
          if (pitch.tie) held.set(midi, note);
        }
        open[voice] = held;
        at += ticks;
      });
    });
    barStart += barLength(bar);
  });
  return out.sort((a, b) => a.voice - b.voice || a.start - b.start || a.midi - b.midi);
}

/** What is said of how its notes are played on a guitar, bar by bar. */
export function takenIn(sheet: Sheet): (Taken[] | undefined)[] {
  const isSaid = sheet.bars.map((bar) =>
    bar.voices.some((events) => events.some((e) => e.pitches.some((p) => p.atHand))),
  );
  if (!isSaid.some(Boolean)) return [];
  const starts: number[] = [];
  sheet.bars.reduce((start, bar, b) => (starts[b] = start) + barLength(bar), 0);
  const out: (Taken[] | undefined)[] = sheet.bars.map(() => undefined);
  for (const { midi, start, bar, atHand } of sounding(sheet))
    if (atHand) (out[bar] ??= []).push({ at: start - starts[bar]!, midi, ...atHand });
  return out;
}

/** The page with what a text says of how its notes are played on a guitar. */
export function withTaken(sheet: Sheet, said: readonly (readonly Taken[] | undefined)[]): Sheet {
  if (!said.some(Boolean)) return sheet;
  const holds = inForce(sheet);
  const bars = sheet.bars.map((bar, b) => {
    const own = said[b] && [...said[b]];
    if (!own) return bar;
    const voices = bar.voices.map((events, v) => {
      let next = 0;
      return events.map((event) => {
        const at = next;
        next += eventTicks(event);
        const pitches = event.pitches.map((pitch) => {
          const midi = spelledToMidi(pitch) + OCTAVE_OF[holds[b]!.clefs[v]!];
          const atHand = takeFor(own, at, midi);
          return atHand ? { ...pitch, atHand } : pitch;
        });
        return { ...event, pitches };
      });
    });
    return { ...bar, voices };
  });
  return { ...sheet, bars };
}

/** What each voice says of how loud it is to be, bar after bar as written: in ticks from the beginning. */
export function loudnessOf(sheet: Sheet): LoudSign[][] {
  const out: LoudSign[][] = sheet.voices.map(() => []);
  let barStart = 0;
  for (const bar of sheet.bars) {
    bar.voices.forEach((events, voice) => {
      let at = barStart;
      for (const event of events) {
        const until = at + eventTicks(event);
        for (const name of loudIn(event.signs)) out[voice]?.push({ at, until, name });
        at = until;
      }
    });
    barStart += barLength(bar);
  }
  return out;
}

const hasEye = ({ signs }: SheetEvent) => namesOfSigns(signs).some(isEye);

/**
 * A rest that only keeps the time. (Not one on which everybody waits: the sign needs something to stand
 * over. And the bracket of a triplet is drawn from what stands in it, so there every rest is printed.)
 */
export const isHidden = (event: SheetEvent): boolean =>
  event.pitches.length === 0 && !!event.unseen && !event.tuplet && !hasEye(event);

const EIGHTH = TICKS_PER_WHOLE / 8;

/**
 * Some rests are too much for the drawing library, and are written as several: of so many eighths each, or
 * none for one that is written as it is. Where a tune opens with bars shorter than a whole note, the library
 * takes every whole rest for a rest of one bar. And one longer than a whole note it can draw only where that
 * is the whole bar.
 */
export function restsInParts(sheet: Sheet): (event: SheetEvent, b: number) => number[] {
  const holds = inForce(sheet);
  const longest = meterTicks(sheet.meter) < TICKS_PER_WHOLE ? 4 : 8;
  return (event, b) => {
    const { base, dots } = event.shape;
    const isBar = Math.abs(eventTicks(event) - meterTicks(holds[b]!.meter)) <= HAIR;
    const isTooMuch = base < 1 ? !isBar || !!event.tuplet : base === 1 && !dots && longest < 8;
    if (event.pitches.length > 0 || isHidden(event) || !isTooMuch) return [];
    const eighths = (8 / base) * (2 - 2 ** -dots);
    const parts = Array.from({ length: Math.floor(eighths / longest) }, () => longest);
    return eighths % longest ? [...parts, eighths % longest] : parts;
  };
}

/** The notes and rests on which everybody waits, bar by bar: of a rest in several parts it is the last one. */
export function eyesOf(sheet: Sheet): Eye[][] {
  const inParts = restsInParts(sheet);
  return sheet.bars.map(({ voices }, b) =>
    voices.flatMap((events) => {
      let to = 0;
      return events.flatMap((event) => {
        const from = to;
        to += eventTicks(event);
        if (!hasEye(event)) return [];
        const part = inParts(event, b).at(-1);
        return [{ from: part ? Math.max(from, to - part * EIGHTH) : from, to }];
      });
    }),
  );
}

/** How many semitones a note sounds away from where its clef writes it. */
export function octaveOf(clef: SheetClef): number {
  return OCTAVE_OF[clef];
}

// ---- making sheets ----------------------------------------------------------------

/** A sheet with nothing on it yet: one voice and one empty bar. */
export function emptySheet(
  given: Partial<Pick<Sheet, 'title' | 'composer' | 'meter' | 'key' | 'tempo'>> & {
    clef?: SheetClef;
  } = {},
): Sheet {
  return {
    title: given.title ?? '',
    composer: given.composer ?? '',
    meter: given.meter ?? { num: 4, den: 4 },
    key: given.key ?? { tonic: { letter: 'C', alter: 0 }, mode: 'major' },
    ...(given.tempo ? { tempo: given.tempo } : {}),
    voices: [{ staff: 0, clef: given.clef ?? 'treble', name: '' }],
    bars: [{ id: 0, voices: [[]] }],
  };
}

/** A number for a new bar that no bar of the sheet has yet. */
export function freshId(sheet: Pick<Sheet, 'bars'>): number {
  return sheet.bars.reduce((most, bar) => Math.max(most, bar.id), -1) + 1;
}

/** Some voices of a page, staff by staff: the staff of the first one stands on top. */
export function staffByStaff(
  { voices }: Pick<Sheet, 'voices'>,
  given: readonly number[],
): number[] {
  const staves = [...new Set(given.map((v) => voices[v]!.staff))];
  const staffOf = (v: number) => staves.indexOf(voices[v]!.staff);
  return [...given].sort((a, b) => staffOf(a) - staffOf(b));
}

/**
 * A sheet with only some of the voices. The first of those given is the tune
 * and comes first; the others follow staff by staff, those on the tune's own
 * staff before the rest. Staves are counted anew.
 */
export function onlyVoices(sheet: Sheet, given: readonly number[]): Sheet {
  const staves = [...new Set(given.map((v) => sheet.voices[v]!.staff))];
  const staffOf = (v: number) => staves.indexOf(sheet.voices[v]!.staff);
  const chosen = staffByStaff(sheet, given);
  const bars = sheet.bars.map((bar) => ({
    ...bar,
    voices: chosen.map((v) => bar.voices[v] ?? []),
    ...(bar.clefs ? { clefs: chosen.map((v) => bar.clefs![v]) } : {}),
  }));
  return {
    ...sheet,
    voices: chosen.map((v) => ({ ...sheet.voices[v]!, staff: staffOf(v) })),
    bars,
  };
}

/** The bars from `from` up to and with `to`, as a sheet of their own with everything that holds there. */
export function someBars(sheet: Sheet, from: number, to: number): Sheet {
  const holds = inForce(sheet)[from];
  if (!holds) return { ...sheet, bars: [] };
  // They begin as fast as the piece goes there, and what changes later is counted from that.
  const begins = paceAt(
    sheet.bars.map(({ paces }) => paces),
    from,
  );
  const beats = beatTicksFor(sheet.meter) / beatTicksFor(holds.meter);
  const paced = ({ paces = [], ...bar }: SheetBar, b: number): SheetBar => {
    const own = paces.filter(({ at }) => b > 0 || at > HAIR);
    if (own.length === 0) return bar;
    return { ...bar, paces: own.map(({ at, times }) => ({ at, times: times / begins })) };
  };
  const [first, ...rest] = sheet.bars.slice(from, to + 1).map(paced);
  const { key: _key, meter: _meter, clefs: _clefs, ...opening } = first!;
  return {
    ...sheet,
    ...(sheet.tempo ? { tempo: sheet.tempo * begins * beats } : {}),
    key: holds.key,
    meter: holds.meter,
    voices: sheet.voices.map((v, i) => ({ ...v, clef: holds.clefs[i]! })),
    bars: [opening, ...rest],
  };
}

/** A pitch moved by whole steps along the lines and spaces, with whatever sign the key gives the new place. */
export function stepped(pitch: SpelledNote, steps: number, key: SheetKey): SpelledNote {
  const index = pitch.octave * 7 + LETTERS.indexOf(pitch.letter) + steps;
  const letter = LETTERS[((index % 7) + 7) % 7]!;
  return { letter, alter: signed(key).get(letter) ?? 0, octave: Math.floor(index / 7) };
}
