// What the readers of files have in common. Each goes through its own kind of
// file and puts every note where it belongs: into a voice of a part, into a
// bar, at a place. How that becomes a sheet is the same for all of them.

import { keptDrums, type DrumHit } from '../drums/kit';
import { spelledToMidi, type SpelledNote } from '../music/notes';
import { speedsOf } from '../score/pace';
import { beatTicksFor, HAIR, TICKS_PER_QUARTER } from '../score/score';
import {
  eventTicks,
  keyWith,
  sameKey,
  sameMeter,
  type Base,
  type Meter,
  type Shape,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
  type SheetPitch,
  type SheetVoice,
  type Tuplet,
} from '../score/sheet';
import { shapeOf } from '../score/spell';
import {
  dropSilent,
  FileTrouble,
  gap,
  groupTuplets,
  inOrder,
  likelyTune,
  withBraces,
  type FileSong,
  type Mark,
  type Part,
  type Placed,
} from './filesong';
import { standLoud, type Loudness, type Spot } from './loud';
import { withSingers } from './singers';
import { speedsMeant, type FiledSpeed } from './speeds';
import { closeCurves, holdBroken, joinVoices } from './ties';
import { takeTurns, type Turns } from './tremolo';
import { tameTuplets } from './tuplets';
import { sending } from './ways';
import { meaning, standWords, type Worded } from './words';

/** The names that notation programs give to the shapes of notes. */
export const SHAPES: Readonly<Record<string, Base>> = {
  breve: 0.5,
  whole: 1,
  half: 2,
  quarter: 4,
  eighth: 8,
  '16th': 16,
  '32nd': 32,
  '64th': 64,
};

/** From the note on the page to the one that sounds, for instruments that are written in another key. */
export interface Shift {
  steps: number;
  semitones: number;
}
export const NO_SHIFT: Shift = { steps: 0, semitones: 0 };

/** The sharps of a page less those that are only there because the instrument is written higher or lower. */
export function soundingFifths(written: number, shift: Shift): number {
  // Writing a part a step higher adds two sharps to its page: they are taken off again here.
  let fifths = written + 7 * shift.semitones - 12 * shift.steps;
  while (fifths > 7) fifths -= 12;
  while (fifths < -7) fifths += 12;
  return fifths;
}

/** One voice of one part, while it is read. */
export interface Reading {
  staff: number;
  bars: Map<number, Placed[]>;
}

export interface PartReading {
  name: string;
  /** The sound it is given, as a number in General MIDI's list counted from 0. */
  program?: number;
  /** By staff and voice, such as "2/1". Staves are counted from 1. */
  voices: Map<string, Reading>;
  /** The notes on which a curve from the note before ends. */
  held: Set<SheetPitch>;
  /** The notes whose heads are not printed. */
  hidden: Set<SheetPitch>;
  /** For each staff, the clef from a bar on. */
  clefs: Map<number, Map<number, SheetClef>>;
  tablature: Set<number>;
  drums: boolean;
  /** The strokes of its drums, by bar. */
  beaten: Map<number, DrumHit[]>;
  /** Its signs for loud and soft. */
  loud: Loudness;
  /** Its words that are not sung. */
  words: Worded[];
  /** Its curved lines, each over notes of the voice in which it begins. */
  slurs: Slur[];
  /** Its notes that take turns two by two. */
  turns: Turns[];
}

/** A curved line that joins notes to one bow, or one breath: from a note to another one. */
export interface Slur {
  voice: string;
  from: Spot;
  to?: Spot;
}

/** The number of a choir in the shared list of sounds: whoever has it sings, be it one or many (singers.ts). */
const SINGING = 52;

/**
 * The sound of a part that its file calls a voice ("voice.vocals", "voice.soprano"). Files give their
 * singers an oboe's or a flute's number, for the voices of old sound cards were not nice to hear.
 */
export const sungAs = (sound: string): { program: number } | null =>
  sound.startsWith('voice.') ? { program: SINGING } : null;

export const newPart = (name: string): PartReading => ({
  name,
  voices: new Map(),
  held: new Set(),
  hidden: new Set(),
  clefs: new Map(),
  tablature: new Set(),
  drums: false,
  beaten: new Map(),
  loud: { letters: [], wedges: [] },
  words: [],
  slurs: [],
  turns: [],
});

/** Takes in some words of a part: what they stand for, or the words themselves. What sends whoever plays elsewhere goes for all parts. */
export function hear(
  part: PartReading,
  { marks }: Pick<Frame, 'marks'>,
  staff: number,
  spot: Spot,
  words: string,
): void {
  const sent = sending(words);
  if (sent) {
    marks.push({ bar: spot[0], at: spot[1], ...sent });
    return;
  }
  const { names, grows, says } = meaning(words);
  if (names?.length) part.loud.letters.push({ staff, spot, names });
  if (grows !== undefined) part.loud.wedges.push({ staff, grows, from: spot });
  if (says) part.words.push({ staff, spot, text: says });
}

/** Every note under a curved line leads on to the next one, but for the last. */
function joinSlurs({ slurs, voices }: PartReading): void {
  const isBefore = (a: Spot, b: Spot) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1] - HAIR);
  for (const { voice, from, to } of slurs) {
    if (!to) continue;
    for (let b = from[0]; b <= to[0]; b += 1)
      for (const placed of voices.get(voice)?.bars.get(b) ?? []) {
        const spot: Spot = [b, placed.at];
        if (placed.event.pitches.length > 0 && !isBefore(spot, from) && isBefore(spot, to))
          placed.event = { ...placed.event, over: true };
      }
  }
}

/** Notes a stroke on a drum, at its place in a bar. */
export function beat(part: PartReading, b: number, hit: DrumHit): void {
  part.drums = true;
  const list = part.beaten.get(b) ?? [];
  part.beaten.set(b, list);
  list.push(hit);
}

/** What is said once for all parts. */
export interface Frame {
  bars: Omit<SheetBar, 'voices'>[];
  lengths: number[];
  key?: SheetKey;
  meter?: Meter;
  /** All that is said of how fast it goes, in the order in which it is read. */
  speeds: FiledSpeed[];
  marks: Mark[];
  /** The name of the speed with which it begins: "Langsam, zart". */
  mood?: string;
  /** The same, where it stands at the staff of another part than the first. */
  moodOfOthers?: string;
}

export const newFrame = (): Frame => ({
  bars: [],
  lengths: [],
  speeds: [],
  marks: [],
});

export const barAt = (frame: Frame, b: number) => (frame.bars[b] ??= { id: b });

/** What a voice does in a bar, as a list to add to. */
export function placesOf(part: PartReading, staff: number, voice: string, b: number): Placed[] {
  const id = `${staff}/${voice}`;
  const reading = part.voices.get(id) ?? { staff, bars: new Map<number, Placed[]>() };
  part.voices.set(id, reading);
  const list = reading.bars.get(b) ?? [];
  reading.bars.set(b, list);
  return list;
}

/** What is known about a note holds for its copy too. */
export function known<T extends SpelledNote>(part: PartReading, note: T, copy: T, held = false): T {
  if (held || part.held.has(note)) part.held.add(copy);
  if (part.hidden.has(note)) part.hidden.add(copy);
  return copy;
}

/** Puts a note at its place, with as many shapes as its length needs. The shapes are held together. */
export function place(
  part: PartReading,
  list: Placed[],
  start: number,
  whole: SheetEvent,
  shapes: readonly { shape: Shape; tuplet?: Tuplet }[],
): void {
  const { grace: _g, word: _w, joined: _j, signs: _s, says: _t, ...bare } = whole;
  let at = start;
  shapes.forEach((one, i) => {
    const goesOn = i < shapes.length - 1 ? { tie: true } : {};
    const pitches = whole.pitches.map((p) => known(part, p, { ...p, ...goesOn }, i > 0));
    list.push({ at, event: { ...(i === 0 ? whole : bare), ...one, pitches } });
    at += eventTicks(one);
  });
}

/** Shapes for a length, one if there is one. */
export function plainShapes(ticks: number): { shape: Shape; tuplet?: Tuplet }[] {
  const one = shapeOf(ticks);
  return one
    ? [{ shape: one }]
    : gap(ticks).map(({ shape, tuplet }) => (tuplet ? { shape, tuplet } : { shape }));
}

export function setKey(frame: Frame, from: number, key: SheetKey): void {
  if (from === 0) frame.key ??= key;
  else {
    let before = frame.key;
    for (let b = 1; b < from; b += 1) before = frame.bars[b]?.key ?? before;
    const bar = barAt(frame, from);
    if (!bar.key && !(before && sameKey(before, key))) bar.key = key;
  }
}

export function setMeter(frame: Frame, from: number, meter: Meter): void {
  if (from === 0) frame.meter ??= meter;
  else {
    let before = frame.meter;
    for (let b = 1; b < from; b += 1) before = frame.bars[b]?.meter ?? before;
    if (!before || !sameMeter(before, meter)) barAt(frame, from).meter = meter;
  }
}

/** The time signature that holds in a bar. */
export function meterAt(frame: Frame, b: number): Meter {
  let meter = frame.meter;
  for (let i = 1; i <= b; i += 1) meter = frame.bars[i]?.meter ?? meter;
  return meter ?? { num: 4, den: 4 };
}

export function setClef(part: PartReading, staff: number, from: number, clef: SheetClef): void {
  const known = part.clefs.get(staff) ?? new Map<number, SheetClef>();
  part.clefs.set(staff, known);
  if (clef !== clefAt(known, from) || !known.size) known.set(from, clef);
}

export function clefAt(clefs: ReadonlyMap<number, SheetClef>, bar: number): SheetClef {
  for (let b = bar; b >= 0; b -= 1) if (clefs.has(b)) return clefs.get(b)!;
  return 'treble';
}

/**
 * Two voices that meet on one note are often printed with one head for both,
 * and the file hides the other. Such a note stays. Any other hidden note is
 * not on the page, and so not in the song.
 */
function uncover(part: PartReading): void {
  if (part.hidden.size === 0) return;
  const isSeen = new Set<string>();
  const each = (work: (placed: Placed, where: string) => void) => {
    for (const { bars } of part.voices.values())
      for (const [b, list] of bars)
        for (const placed of list) work(placed, `${b} ${Math.round(placed.at / (4 * HAIR))}`);
  };
  each(({ event }, where) => {
    for (const p of event.pitches)
      if (!part.hidden.has(p)) isSeen.add(`${where} ${spelledToMidi(p)}`);
  });
  each((placed, where) => {
    const { event } = placed;
    if (!event.pitches.some((p) => part.hidden.has(p))) return;
    const pitches = event.pitches.filter(
      (p) => !part.hidden.has(p) || isSeen.has(`${where} ${spelledToMidi(p)}`),
    );
    const { shape, tuplet, opens } = event;
    placed.event = pitches.length
      ? { ...event, pitches }
      : {
          pitches,
          shape,
          unseen: true,
          ...(tuplet ? { tuplet } : {}),
          ...(opens ? { opens } : {}),
        };
  });
}

/** The guitar's clef is read an octave higher than it sounds. */
function octaveUp(event: SheetEvent): SheetEvent {
  const up = <T extends SpelledNote>(note: T): T => ({ ...note, octave: note.octave + 1 });
  return {
    ...event,
    pitches: event.pitches.map(up),
    ...(event.grace ? { grace: event.grace.map(up) } : {}),
  };
}

function placedAgain(events: readonly SheetEvent[]): Placed[] {
  let at = 0;
  return events.map((event) => {
    const placed = { at, event };
    at += eventTicks(event);
    return placed;
  });
}

/**
 * What is sung on a note. Two syllables on one note have a bow between them,
 * which is a letter of its own, or one of those that music fonts made up.
 */
export const syllable = (text: string) =>
  text
    .replace(/[\u203f\ue550-\ue552]/g, ' ')
    .replace(/[\ue000-\uf8ff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** What programs write where nobody has filled in a name. */
const NOBODY =
  /^(untitled( score)?|title|new score|composer( \/ arranger)?|arranger|unknown|music21( fragment)?)$/i;

/** The name of a piece as the file gives it, or nothing where a program filled it in. */
export const titleOf = (text: string) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return NOBODY.test(line) ? '' : line;
};

/** Makes one song out of all parts. */
export function putTogether(
  readings: readonly PartReading[],
  frame: Frame,
  names: { title: string; composer: string },
  forWhat = '',
): FileSong {
  if (frame.bars.length === 0) throw new FileTrouble('There are no bars in this file.');
  const remarks: string[] = [];
  const beaten = frame.bars.map((_, b) => readings.flatMap((r) => r.beaten.get(b) ?? []));
  const drums = keptDrums(beaten, frame.lengths);
  const hasDrums = drums.bars.some(Boolean);
  if (readings.some((r) => r.drums) && !hasDrums)
    remarks.push(
      'The drums are left out: the file does not say which drum each of their notes is.',
    );
  if (drums.left)
    remarks.push(
      `${drums.left} ${drums.left === 1 ? 'stroke is' : 'strokes are'} of noises that the drum kit has not, and left out.`,
    );

  const starts: number[] = [0];
  for (const length of frame.lengths) starts.push(starts.at(-1)! + (length ?? 0));
  const voices: SheetVoice[] = [];
  const sources: { reading: Reading; clefs: ReadonlyMap<number, SheetClef> }[] = [];
  const parts: Part[] = [];
  let staves = 0;
  for (const part of readings) {
    joinSlurs(part);
    takeTurns(part);
    uncover(part);
    joinVoices(part, frame.lengths);
    holdBroken(part, starts);
    for (const voice of part.voices.values()) closeCurves(voice, part.held);
    // The same notes as numbers on strings: not needed where they are there as notes.
    const isOnlyTablature = part.tablature.size === part.clefs.size;
    const own = [...part.voices.values()]
      .filter((v) => isOnlyTablature || !part.tablature.has(v.staff))
      .sort((a, b) => a.staff - b.staff);
    standLoud(part.loud, own, starts);
    standWords(part.words, own, starts);
    parts.push({ name: part.name, voices: own.map((_, i) => voices.length + i) });
    for (const reading of own) {
      const clefs = part.clefs.get(reading.staff) ?? new Map<number, SheetClef>();
      voices.push({
        staff: staves + reading.staff - 1,
        clef: clefAt(clefs, 0),
        name: part.name,
        ...(part.program === undefined ? {} : { program: part.program }),
      });
      sources.push({ reading, clefs });
    }
    staves += Math.max(1, ...own.map((v) => v.staff));
  }

  // (Every part of a file may say the same of it again.)
  const words = frame.mood ?? frame.moodOfOthers;
  const said = speedsMeant(frame.speeds, words, (b) => meterAt(frame, b), forWhat !== '');
  const { quarters, paces } = speedsOf(said, frame.bars.length);
  const meter = frame.meter ?? { num: 4, den: 4 };
  const odd = new Set<number>();
  const bars = frame.bars.map((bar, b): SheetBar => {
    // Printed music has a double line where the key changes. The line after the last bar is the end.
    const { double, ...plain } = bar;
    const isNew = frame.bars[b + 1]?.key !== undefined && !bar.closes;
    const hasDouble = b + 1 < frame.bars.length && (double || isNew);
    const changed = sources.map(({ clefs }) => (b > 0 ? clefs.get(b) : undefined));
    return {
      ...plain,
      ...(hasDouble ? { double: true } : {}),
      voices: sources.map(({ reading, clefs }) => {
        const tamed = tameTuplets(groupTuplets(inOrder(reading.bars.get(b) ?? [])));
        if (tamed.changed) odd.add(b);
        const events = inOrder(placedAgain(tamed.events));
        const missing = frame.lengths[b]! - events.reduce((sum, e) => sum + eventTicks(e), 0);
        const all = missing > HAIR ? [...events, ...gap(missing)] : events;
        return clefAt(clefs, b) === 'treble-8' ? all.map(octaveUp) : all;
      }),
      ...(changed.some(Boolean) ? { clefs: changed } : {}),
      ...(drums.bars[b] ? { drums: drums.bars[b] } : {}),
      ...(paces[b] ? { paces: paces[b] } : {}),
    };
  });
  if (odd.size)
    remarks.push(
      `Runs with an unusual number of notes are written as two smaller ones (bar ${[...odd].map((b) => b + 1).join(', ')}).`,
    );

  const { sheet, kept } = dropSilent({
    title: titleOf(names.title),
    composer: titleOf(names.composer),
    meter,
    key: frame.key ?? keyWith(0, 'major'),
    ...(quarters ? { tempo: (quarters * TICKS_PER_QUARTER) / beatTicksFor(meter) } : {}),
    ...(frame.mood ? { mood: frame.mood } : {}),
    voices,
    bars,
  });
  if (sheet.voices.length === 0)
    throw new FileTrouble(
      hasDrums ? 'There are only drums in this file.' : 'There are no notes in this file.',
    );
  const shown = parts
    .map((p) => ({ ...p, voices: p.voices.map((v) => kept.indexOf(v)).filter((v) => v >= 0) }))
    .filter((p) => p.voices.length > 0);
  const hasChords = frame.marks.some(({ chord }) => chord);
  const cast = withSingers({ sheet, parts: shown }, forWhat, hasChords);
  return {
    sheet: { ...cast.sheet, voices: withBraces(cast.sheet.voices, cast.parts) },
    parts: cast.parts,
    marks: frame.marks,
    tune: likelyTune(cast.sheet, cast.parts),
    remarks,
  };
}
