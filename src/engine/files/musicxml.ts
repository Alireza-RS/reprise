// Reads MusicXML, the file that nearly every notation program can save. It
// says for every note both what it looks like and how long it lasts, and it
// goes through a bar voice by voice, stepping back to the beginning in between.

import { ACCENT, FIRM, GHOST } from '../drums/kit';
import { LETTERS, spelledToMidi, type Letter, type SpelledNote } from '../music/notes';
import { eachOnce } from '../score/asks';
import { HAIR, TICKS_PER_QUARTER } from '../score/score';
import {
  eventTicks,
  keyWith,
  meterTicks,
  type Meter,
  type ModeName,
  type Shape,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
  type SheetPitch,
  type Tuplet,
} from '../score/sheet';
import { spellOne } from '../score/spell';
import type { FileSong, Mark } from './filesong';
import { lettersIn, type Loudness, type Spot } from './loud';
import {
  barAt,
  beat,
  type Frame,
  hear,
  meterAt,
  newFrame,
  newPart,
  NO_SHIFT,
  type PartReading,
  place,
  placesOf,
  plainShapes,
  putTogether,
  setClef,
  setKey,
  setMeter,
  SHAPES,
  type Shift,
  type Slur,
  soundingFifths,
  sungAs,
  syllable,
} from './reading';
import { rollOf, type Turning } from './tremolo';
import { sending } from './ways';
import { isSpeed, meaning } from './words';
import { child, childrenOf, numberAt, textAt, type Xml } from './xml';

/** The kinds of chords MusicXML has names for, as a musician writes them. */
const KINDS: Readonly<Record<string, string>> = {
  major: '',
  minor: 'm',
  augmented: 'aug',
  diminished: 'dim',
  dominant: '7',
  'major-seventh': 'maj7',
  'minor-seventh': 'm7',
  'diminished-seventh': 'dim7',
  'augmented-seventh': 'aug7',
  'half-diminished': 'm7b5',
  'major-minor': 'm(maj7)',
  'minor-major': 'm(maj7)',
  'major-sixth': '6',
  'minor-sixth': 'm6',
  maj69: '69',
  'dominant-ninth': '9',
  'major-ninth': 'maj9',
  'minor-ninth': 'm9',
  'augmented-ninth': 'aug9',
  'dominant-11th': '11',
  'major-11th': 'maj11',
  'minor-11th': 'm11',
  'dominant-13th': '13',
  'major-13th': 'maj13',
  'minor-13th': 'm13',
  'suspended-second': 'sus2',
  'suspended-fourth': 'sus4',
  power: '5',
};

/** Signs beside a note, by their names in MusicXML and in ABC. */
const SIGNS: Readonly<Record<string, string>> = {
  staccato: '.',
  tenuto: '!tenuto!',
  accent: '!accent!',
  'strong-accent': '!marcato!',
  staccatissimo: '!wedge!',
  'detached-legato': '!tenuto!.',
  'breath-mark': '!breath!',
  'trill-mark': '!trill!',
  mordent: '!lowermordent!',
  'inverted-mordent': '!uppermordent!',
  turn: '!turn!',
  'inverted-turn': '!invertedturn!',
  fermata: '!fermata!',
  arpeggiate: '!arpeggio!',
  'up-bow': '!upbow!',
  'down-bow': '!downbow!',
};

/** Whether the outermost element of a document is that of MusicXML. */
export const isMusicXml = (root: Xml) =>
  root.name === 'score-partwise' || root.name === 'score-timewise';

/** `forWhat`: who plays, in the words of the library that the file is from. */
export function readMusicXml(document: Xml, forWhat = ''): FileSong {
  const root = document.name === 'score-timewise' ? byParts(document) : document;
  const list = child(root, 'part-list');
  const frame = newFrame();
  const readings = childrenOf(root, 'part').map((part, i) => {
    const about = childrenOf(list, 'score-part').find((p) => p.attrs.id === part.attrs.id);
    const name = textAt(about, 'part-name') || `Part ${i + 1}`;
    // Each drum of a kit is an instrument of its own here, with its number in the shared list, counted from 1.
    const drums = new Map<string, number>();
    for (const one of childrenOf(about, 'midi-instrument')) {
      const key = numberAt(one, 'midi-unpitched');
      if (one.attrs.id && key !== undefined && Number.isInteger(key))
        drums.set(one.attrs.id, key - 1);
    }
    const reading = readPart(part, name, frame, i === 0, drums);
    // Which sound it is given. Here they are counted from 1, and channel 10 is the drums'.
    const sound = numberAt(about, 'midi-instrument', 'midi-program');
    const isDrums = numberAt(about, 'midi-instrument', 'midi-channel') === 10;
    if (sound !== undefined && Number.isInteger(sound) && sound >= 1 && sound <= 128 && !isDrums)
      reading.program = sound - 1;
    Object.assign(reading, sungAs(textAt(about, 'score-instrument', 'instrument-sound')));
    return reading;
  });
  return putTogether(readings, frame, namesIn(root), forWhat);
}

/** Turns a file that goes bar by bar through all parts into one that goes part by part through all bars. */
function byParts(root: Xml): Xml {
  const parts = new Map<string, Xml>();
  for (const measure of childrenOf(root, 'measure'))
    for (const part of childrenOf(measure, 'part')) {
      const id = part.attrs.id ?? '';
      const all = parts.get(id) ?? { ...part, children: [] };
      parts.set(id, all);
      all.children.push({ ...measure, children: part.children });
    }
  return {
    ...root,
    name: 'score-partwise',
    children: [...root.children.filter((c) => c.name !== 'measure'), ...parts.values()],
  };
}

function namesIn(root: Xml): { title: string; composer: string } {
  const makers = childrenOf(child(root, 'identification'), 'creator');
  const composer =
    makers.find((m) => m.attrs.type === 'composer') ?? makers.find((m) => !m.attrs.type);
  const credit = childrenOf(root, 'credit').find((c) => textAt(c, 'credit-type') === 'title');
  return {
    title:
      textAt(root, 'movement-title') ||
      textAt(root, 'work', 'work-title') ||
      textAt(credit, 'credit-words'),
    composer: composer?.text ?? '',
  };
}

// ---- one part -----------------------------------------------------------------

/**
 * Where the drums of a kit stand on their staff, as nearly every program prints
 * them, for a file that does not say which drum a note is: the kick in the
 * lowest space, the snare in the third, the hi-hat above the top line. Read as
 * if the staff had a treble clef.
 */
const DRUM_PLACES: Readonly<Record<string, number>> = {
  D4: 44,
  E4: 35,
  F4: 36,
  G4: 41,
  A4: 43,
  B4: 45,
  C5: 38,
  D5: 47,
  E5: 48,
  F5: 51,
  G5: 42,
  A5: 49,
  B5: 57,
};

/** Which drum a note without a pitch is: as the file says, or by where it stands. */
function drumOf(note: Xml, drums: ReadonlyMap<string, number>): number | undefined {
  const said = drums.get(child(note, 'instrument')?.attrs.id ?? '');
  if (said !== undefined) return said;
  const place = child(note, 'unpitched');
  const key = DRUM_PLACES[`${textAt(place, 'display-step')}${textAt(place, 'display-octave')}`];
  // A cross on the snare's or a tom's place is its rim, and an open circle over the hi-hat's is the open one.
  if (key === 42 && /circle/.test(textAt(note, 'notehead'))) return 46;
  return key === 38 && textAt(note, 'notehead') === 'x' ? 37 : key;
}

/** How hard a stroke is: an accent is written over a hard one, and a soft one stands in brackets. */
function strokeOf(note: Xml): number {
  if (child(note, 'notehead')?.attrs.parentheses === 'yes') return GHOST;
  const signs = childrenOf(note, 'notations').flatMap((n) => childrenOf(n, 'articulations'));
  return signs.some((group) => child(group, 'accent') || child(group, 'strong-accent'))
    ? ACCENT
    : FIRM;
}

function readPart(
  part: Xml,
  name: string,
  frame: Frame,
  isFirst: boolean,
  drums: ReadonlyMap<string, number> = new Map(),
): PartReading {
  const out = newPart(name);
  let perDivision = TICKS_PER_QUARTER;
  const shifts = new Map<number, Shift>();
  /** Small notes that wait for the note they lead to, voice by voice. */
  const small = new Map<string, SpelledNote[]>();
  let written: { fifths: number; mode: string } | undefined;
  /** Wedges and curved lines that have begun, by the numbers that the file gives them. */
  const growing = new Map<string, Loudness['wedges'][number]>();
  const curving = new Map<string, Slur>();
  /** Notes that are to take turns with the next one, by their voices. */
  const turning = new Map<string, Turning>();

  let own: Meter | undefined;

  childrenOf(part, 'measure').forEach((measure, b) => {
    const bar = barAt(frame, b);
    let at = 0;
    let end = 0;
    const shiftOf = (staff: number) => shifts.get(staff) ?? shifts.get(0) ?? NO_SHIFT;
    const ticksOf = (el: Xml, name = 'duration') => (numberAt(el, name) ?? 0) * perDivision;
    const move = (ticks: number) => {
      at += ticks;
      end = Math.max(end, at);
    };
    /** Set where a part counts for itself, such as 12/8 beside 4/4: three of its notes in the time of two. */
    let ratio: Tuplet | undefined;

    const attributes = (el: Xml) => {
      const divisions = numberAt(el, 'divisions');
      if (divisions && divisions > 0) perDivision = TICKS_PER_QUARTER / divisions;
      for (const transpose of childrenOf(el, 'transpose')) {
        const semitones = numberAt(transpose, 'chromatic') ?? 0;
        const octaves = numberAt(transpose, 'octave-change') ?? 0;
        const steps = numberAt(transpose, 'diatonic') ?? Math.round((semitones * 7) / 12);
        shifts.set(Number(transpose.attrs.number ?? 0), {
          steps: steps + 7 * octaves,
          semitones: semitones + 12 * octaves,
        });
      }
      // What is changed on the way through a bar holds from the next one on.
      const from = at > HAIR ? b + 1 : b;
      const key = child(el, 'key');
      const fifths = numberAt(key, 'fifths');
      if (fifths !== undefined) written = { fifths, mode: textAt(key, 'mode') };
      const isNew = fifths !== undefined || child(el, 'transpose');
      // The first part says the key for all. A later one only does where the first has none.
      if (written && isNew && (isFirst || frame.key === undefined))
        setKey(frame, from, keyFor(written, shiftOf(1)));
      const meter = readMeter(child(el, 'time'));
      if (meter) own = meter;
      if (meter && isFirst) setMeter(frame, from, meter);
      if (meter && !isFirst) ratio = ratioIn(measure);
      for (const clef of childrenOf(el, 'clef')) {
        const staff = Number(clef.attrs.number ?? 1);
        if (textAt(clef, 'sign') === 'TAB') out.tablature.add(staff);
        setClef(out, staff, from, readClef(clef, shiftOf(staff)));
      }
    };

    const ratioIn = (el: Xml): Tuplet | undefined => {
      if (isFirst || !own) return undefined;
      const [ours, theirs] = [own, meterAt(frame, b)].map(meterTicks) as [number, number];
      return ours !== theirs && Math.abs(lengthOf(el, ticksOf) - ours) <= HAIR
        ? { n: ours, of: theirs }
        : undefined;
    };
    ratio = ratioIn(measure);

    /** Words at a place. */
    const words = (el: Xml, kind: Xml, spot: Spot) => {
      const said = childrenOf(kind, 'words');
      const sound = child(el, 'sound');
      if (said.length === 0) return;
      // (A change of letters in the middle of a line makes several of it.)
      const text = said.map((one) => one.text).join('');
      const isFast = sound?.attrs.tempo !== undefined || isSpeed(text);
      if (isFast && isFirst && b === 0 && spot[1] <= HAIR && !frame.mood)
        frame.mood = meaning(text).says ?? '';
      else {
        hear(out, frame, numberAt(el, 'staff') ?? 1, spot, text);
        if (isFast && b === 0 && spot[1] <= HAIR) frame.moodOfOthers ??= text;
      }
    };

    /** The signs for loud and soft that stand at a place, under a note or by themselves. */
    const loudness = (el: Xml, spot: Spot) => {
      const staff = numberAt(el, 'staff') ?? 1;
      const { letters, wedges } = out.loud;
      const say = (names: readonly string[]) => {
        if (names.length > 0) letters.push({ staff, spot, names });
      };
      for (const one of [
        ...childrenOf(el, 'direction-type'),
        ...childrenOf(el, 'notations'),
      ].flatMap((kind) => kind.children)) {
        const number = one.attrs.number ?? '1';
        if (one.name === 'dynamics') for (const letter of one.children) say(lettersIn(letter.name));
        else if (one.name === 'wedge') {
          const { type } = one.attrs;
          if (type === 'stop') {
            const wedge = growing.get(number);
            if (wedge) wedge.to = spot;
            growing.delete(number);
          } else if (type === 'crescendo' || type === 'diminuendo') {
            const wedge = { staff, grows: type === 'crescendo', from: spot };
            wedges.push(wedge);
            growing.set(number, wedge);
          }
        }
      }
    };

    /** A note, with the further ones that sound together with it. */
    const chord = (els: readonly Xml[]) => {
      const el = els[0]!;
      const voice = textAt(el, 'voice') || '1';
      const staff = numberAt(el, 'staff') ?? 1;
      const id = `${staff}/${voice}`;
      const isRest = child(el, 'rest') !== undefined;
      if (els.some((e) => child(e, 'unpitched'))) out.drums = true;
      const pitches: SheetPitch[] = [];
      for (const one of els) {
        const pitch = child(one, 'pitch');
        if (!pitch || child(one, 'cue')) continue;
        const read = readPitch(pitch, shiftOf(staff));
        if (pitches.some((p) => spelledToMidi(p) === spelledToMidi(read))) continue;
        const curve = (type: string) =>
          childrenOf(one, 'tie').some((t) => t.attrs.type === type) ||
          childrenOf(child(one, 'notations'), 'tied').some((t) => t.attrs.type === type);
        const note: SheetPitch = { ...read, ...(curve('start') ? { tie: true } : {}) };
        if (curve('stop')) out.held.add(note);
        if (isUnprinted(one)) out.hidden.add(note);
        pitches.push(note);
      }
      pitches.sort((x, y) => spelledToMidi(x) - spelledToMidi(y));
      if (child(el, 'grace')) {
        const notes = pitches.filter((p) => !out.hidden.has(p)).map(({ tie: _t, ...p }) => p);
        if (notes.length) small.set(id, [...(small.get(id) ?? []), ...notes]);
        return;
      }
      const given = ticksOf(el);
      const printed = readShape(el, given);
      const read = printed && stretched(printed, ratio);
      const ticks = read ? eventTicks(read) : ratio ? (given * ratio.of) / ratio.n : given;
      const start = at;
      move(ticks);
      // A stroke on a drum. One that a curve leads onto is the same stroke still, or the same roll.
      for (const one of els) {
        if (!child(one, 'unpitched') || child(one, 'cue')) continue;
        const strokes = rollOf(start, ticks, shapeIn(el), signsOf(el).join(''));
        if (strokes.length < 2 && childrenOf(one, 'tie').some((t) => t.attrs.type === 'stop'))
          continue;
        const key = drumOf(one, drums);
        if (key === undefined) continue;
        for (const place of strokes)
          beat(out, b, { at: Math.round(place), key, loud: strokeOf(one) });
      }
      if (ticks <= HAIR || (!isRest && !pitches.length)) return;
      for (const one of els) loudness(one, [b, start]);
      const grace = small.get(id);
      small.delete(id);
      const signs = eachOnce(els.flatMap(signsOf)).join('');
      const whole: SheetEvent = {
        pitches,
        shape: { base: 4, dots: 0 },
        ...(isRest && isUnprinted(el) ? { unseen: true } : {}),
        ...(grace && !isRest ? { grace } : {}),
        ...(isRest ? {} : wordOf(els)),
        ...(signs ? { signs } : {}),
      };
      // Mostly one shape. A length no shape has becomes several that are tied.
      place(out, placesOf(out, staff, voice, b), start, whole, read ? [read] : plainShapes(ticks));
      const before = turning.get(voice);
      turning.delete(voice);
      if (before && strokesBetween(els, 'stop'))
        out.turns.push({ ...before, other: { voice: id, spot: [b, start] } });
      const strokes = strokesBetween(els, 'start');
      const shape = shapeIn(el);
      if (strokes && shape)
        turning.set(voice, { voice: id, spot: [b, start], printed: shape, strokes });
      const lines = els.flatMap((one) =>
        childrenOf(one, 'notations').flatMap((kind) => childrenOf(kind, 'slur')),
      );
      const ofType = (type: string) => lines.filter(({ attrs }) => attrs.type === type);
      for (const { attrs } of ofType('stop')) {
        const slur = curving.get(attrs.number ?? '1');
        if (slur) slur.to = [b, start];
        curving.delete(attrs.number ?? '1');
      }
      for (const { attrs } of ofType('start')) {
        const slur: Slur = { voice: id, from: [b, start] };
        out.slurs.push(slur);
        curving.set(attrs.number ?? '1', slur);
      }
    };

    for (let i = 0; i < measure.children.length; i += 1) {
      const el = measure.children[i]!;
      if (el.name === 'note') {
        const els = [el];
        for (let next = measure.children[i + 1]; next && isAdded(next);) {
          els.push(next);
          i += 1;
          next = measure.children[i + 1];
        }
        chord(els);
      } else if (el.name === 'backup' || el.name === 'forward') {
        const ticks = ratio ? (ticksOf(el) * ratio.of) / ratio.n : ticksOf(el);
        if (el.name === 'forward') move(ticks);
        else at = Math.max(0, at - ticks);
      } else if (el.name === 'attributes') attributes(el);
      else if (el.name === 'harmony') {
        const letter = readChord(el, shiftOf(numberAt(el, 'staff') ?? 1));
        if (letter)
          frame.marks.push({ bar: b, at: Math.max(0, at + ticksOf(el, 'offset')), chord: letter });
      } else if (el.name === 'direction' || el.name === 'sound') {
        direction(el, frame, b, at);
        loudness(el, [b, at]);
        for (const kind of childrenOf(el, 'direction-type')) words(el, kind, [b, at]);
      } else if (el.name === 'barline' && isFirst) barLine(el, bar);
    }
    frame.lengths[b] = Math.max(frame.lengths[b] ?? 0, Math.round(end));
  });
  return out;
}

const isAdded = (el: Xml) => el.name === 'note' && child(el, 'chord') !== undefined;

const isUnprinted = (el: Xml) =>
  el.attrs['print-object'] === 'no' || textAt(el, 'notehead') === 'none';

/** How long a bar lasts, by the lengths the file gives. */
function lengthOf(measure: Xml, ticksOf: (el: Xml) => number): number {
  let at = 0;
  let end = 0;
  for (const el of measure.children) {
    if (el.name === 'backup') at -= ticksOf(el);
    else if (el.name === 'forward' || (el.name === 'note' && !isAdded(el))) at += ticksOf(el);
    end = Math.max(end, at);
  }
  return end;
}

const MODES: readonly ModeName[] = [
  'major',
  'minor',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'locrian',
];

function keyFor(written: { fifths: number; mode: string }, shift: Shift): SheetKey {
  const mode = written.mode === 'aeolian' ? 'minor' : written.mode;
  const fifths = soundingFifths(written.fifths, shift);
  return keyWith(fifths, MODES.find((m) => m === mode) ?? 'major');
}

function readMeter(el: Xml | undefined): Meter | null {
  if (!el || child(el, 'senza-misura')) return null;
  const upper = childrenOf(el, 'beats');
  const lower = childrenOf(el, 'beat-type').map((t) => Number(t.text));
  const most = Math.max(...lower);
  // "3+2 over 8", or two time signatures side by side: added up.
  const num = upper.reduce(
    (sum, beats, i) =>
      sum + beats.text.split('+').reduce((s, n) => s + Number(n), 0) * (most / lower[i]!),
    0,
  );
  return num > 0 && most > 0 && Number.isInteger(num) ? { num, den: most } : null;
}

function readClef(el: Xml, shift: Shift): SheetClef {
  const sign = textAt(el, 'sign');
  const line = numberAt(el, 'line');
  if (sign === 'F' || (sign === 'C' && (line ?? 3) >= 4)) return 'bass';
  // The guitar's page is an octave higher than it sounds, whether the clef says so or the part.
  const lower = numberAt(el, 'clef-octave-change') === -1 || shift.semitones === -12;
  return sign === 'G' && lower ? 'treble-8' : 'treble';
}

function readPitch(el: Xml, shift: Shift): SpelledNote {
  const step = textAt(el, 'step').toUpperCase() as Letter;
  const letter = LETTERS.includes(step) ? step : 'C';
  const alter = Math.round((numberAt(el, 'alter') ?? 0) * 2) / 2;
  const octave = numberAt(el, 'octave') ?? 4;
  if (shift.semitones === 0) return { letter, alter: Math.max(-2, Math.min(2, alter)), octave };
  const midi = spelledToMidi({ letter, alter, octave }) + shift.semitones;
  const place = octave * 7 + LETTERS.indexOf(letter) + shift.steps;
  const moved: SpelledNote = {
    letter: LETTERS[((place % 7) + 7) % 7]!,
    alter: 0,
    octave: Math.floor(place / 7),
  };
  moved.alter = midi - spelledToMidi(moved);
  return Math.abs(moved.alter) <= 2 ? moved : spellOne(midi, keyWith(0, 'major'));
}

/** The shape of a note as the page has it. */
function shapeIn(el: Xml): Shape | null {
  const base = SHAPES[textAt(el, 'type')];
  const dots = Math.min(2, childrenOf(el, 'dot').length) as 0 | 1 | 2;
  return base ? { base, dots } : null;
}

/** The same, where it agrees with how long the note lasts. */
function readShape(el: Xml, ticks: number): { shape: Shape; tuplet?: Tuplet } | null {
  const shape = shapeIn(el);
  if (!shape) return null;
  const change = child(el, 'time-modification');
  const n = numberAt(change, 'actual-notes') ?? 1;
  const of = numberAt(change, 'normal-notes') ?? 1;
  const read = n === of ? { shape } : { shape, tuplet: { n, of } };
  const lasts = eventTicks(read);
  // Some programs round the length of a third: the shape is right then. Others
  // leave out a dot: then the length is.
  const slack = n === of ? 0.1 : 0.5;
  return Math.abs(lasts - ticks) <= Math.max(HAIR, Math.min(lasts, ticks) * slack) ? read : null;
}

/** The same shape, played faster or slower because its part counts for itself. */
function stretched(
  read: { shape: Shape; tuplet?: Tuplet },
  ratio: Tuplet | undefined,
): { shape: Shape; tuplet?: Tuplet } {
  if (!ratio) return read;
  const { n, of } = read.tuplet ?? { n: 1, of: 1 };
  return { shape: read.shape, tuplet: { n: n * ratio.n, of: of * ratio.of } };
}

function wordOf(els: readonly Xml[]): { word?: string; joined?: boolean } {
  const verses = els.flatMap((el) => childrenOf(el, 'lyric')).filter((l) => textAt(l, 'text'));
  const first = verses.sort((a, b) => Number(a.attrs.number ?? 1) - Number(b.attrs.number ?? 1))[0];
  if (!first) return {};
  // Two syllables on one note: "text", "elision", "text".
  const word = syllable(
    childrenOf(first, 'text')
      .map((t) => t.text)
      .join(' '),
  );
  const goesOn = ['begin', 'middle'].includes(textAt(first, 'syllabic'));
  return { word, ...(goesOn ? { joined: true } : {}) };
}

/** The strokes between two notes that take turns: they are given at the first one, and again at the second. */
function strokesBetween(els: readonly Xml[], which: 'start' | 'stop'): number {
  const found = els
    .flatMap((el) => childrenOf(el, 'notations'))
    .flatMap((el) => childrenOf(el, 'ornaments'))
    .flatMap((el) => childrenOf(el, 'tremolo'))
    .find((el) => el.attrs.type === which);
  return Number(found?.text.trim()) || 0;
}

function signsOf(el: Xml): string[] {
  const out: string[] = [];
  for (const notations of childrenOf(el, 'notations'))
    for (const group of notations.children) {
      if (SIGNS[group.name]) out.push(SIGNS[group.name]!);
      for (const sign of group.children) {
        if (SIGNS[sign.name]) out.push(SIGNS[sign.name]!);
        // (Strokes through a stem. Those between two notes are another thing: tremolo.ts.)
        if (sign.name === 'tremolo' && /^[1-4]$/.test(sign.text.trim()))
          if (!/^(start|stop)$/.test(sign.attrs.type ?? ''))
            out.push(`!${'/'.repeat(Number(sign.text))}!`);
        if (sign.name === 'fingering' && /^[0-5]$/.test(sign.text.trim()))
          out.push(`!${sign.text.trim()}!`);
      }
    }
  return out;
}

// ---- above the notes --------------------------------------------------------------

function readChord(el: Xml, shift: Shift): string | null {
  const root = child(el, 'root');
  const kind = child(el, 'kind');
  if (!root || !kind || el.attrs['print-object'] === 'no') return null;
  const named = (from: Xml | undefined, what: string) => {
    const note = readPitchClass(
      textAt(from, `${what}-step`),
      numberAt(from, `${what}-alter`),
      shift,
    );
    return `${note.letter}${note.alter > 0 ? '#' : note.alter < 0 ? 'b' : ''}`;
  };
  let quality =
    KINDS[kind.text.trim()] ?? (kind.text.trim() === 'none' ? null : (kind.attrs.text ?? ''));
  if (quality === null) return null;
  for (const degree of childrenOf(el, 'degree')) {
    const value = numberAt(degree, 'degree-value') ?? 0;
    const alter = numberAt(degree, 'degree-alter') ?? 0;
    const how = textAt(degree, 'degree-type');
    const sign = alter > 0 ? '#' : alter < 0 ? 'b' : '';
    if (how === 'subtract') quality += `no${value}`;
    else if (value === 7 && !sign) quality = quality.replace(/^(sus\d?)?/, '7$1');
    else if (sign) quality += `${sign}${value}`;
    else quality += `add${value}`;
  }
  const bass = child(el, 'bass');
  return `${named(root, 'root')}${quality}${bass ? `/${named(bass, 'bass')}` : ''}`;
}

function readPitchClass(step: string, alter = 0, shift: Shift): SpelledNote {
  const letter = (LETTERS.find((l) => l === step.toUpperCase()) ?? 'C') as Letter;
  if (!shift.semitones) return { letter, alter, octave: 4 };
  const midi = spelledToMidi({ letter, alter, octave: 4 }) + shift.semitones;
  return spellOne(midi, keyWith(0, 'major'));
}

/** What a program is told besides the words, so that it can play the page. */
const TOLD: readonly [string, Pick<Mark, 'says' | 'signs'>][] = [
  ['dacapo', { says: 'D.C.' }],
  ['dalsegno', { says: 'D.S.' }],
  ['fine', { says: 'Fine' }],
  ['tocoda', { signs: '!coda!' }],
];

/** Signs that stand above the bar and say where to go on, and how fast it goes. */
function direction(el: Xml, frame: Frame, bar: number, at: number): void {
  const sound = el.name === 'sound' ? el : child(el, 'sound');
  const kinds = childrenOf(el, 'direction-type').flatMap((kind) => kind.children);
  const mark = kinds.find((k) => k.name === 'metronome');
  const unit =
    (4 / (SHAPES[textAt(mark, 'beat-unit')] ?? NaN)) * (child(mark, 'beat-unit-dot') ? 1.5 : 1);
  const marked = parseFloat(textAt(mark, 'per-minute')) * unit;
  const kept = Number(sound?.attrs.tempo);
  // What stands on the page counts before what the file keeps to itself. (But a beat of three over a
  // bar that has none is that of another staff, which goes in six while this one goes in two.)
  const isOfOthers = unit === 1.5 && meterAt(frame, bar).den === 4 && kept > 0;
  const quarters = marked > 0 && !isOfOthers ? marked : kept;
  if (quarters > 0) {
    const words = kinds.flatMap((k) => (k.name === 'words' ? [k.text] : [])).join(' ');
    frame.speeds.push({ bar, at, quarters, isPrinted: quarters === marked, words });
  }
  for (const name of ['segno', 'coda'])
    if (kinds.some((k) => k.name === name)) frame.marks.push({ bar, at, signs: `!${name}!` });
  // (Where the page has words for it, these count.)
  if (kinds.some((k) => k.name === 'words' && sending(k.text))) return;
  for (const [name, its] of TOLD) if (sound?.attrs[name]) frame.marks.push({ bar, at, ...its });
}

function barLine(el: Xml, bar: Omit<SheetBar, 'voices'>): void {
  const repeat = child(el, 'repeat')?.attrs.direction;
  if (repeat === 'forward') bar.opens = true;
  if (repeat === 'backward') bar.closes = true;
  for (const ending of childrenOf(el, 'ending')) {
    const numbers = (ending.attrs.number ?? '').replace(/\s+/g, '');
    if (ending.attrs.type === 'start' && /^\d+([,-]\d+)*$/.test(numbers)) bar.ending = numbers;
    else if (ending.attrs.type !== 'start' && !bar.closes) bar.double = true;
  }
  if (textAt(el, 'bar-style') === 'light-light' && el.attrs.location !== 'left') bar.double = true;
}
