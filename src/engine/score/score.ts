// Turns a song written as ABC text into a score model the rest of the app
// can reason about: every note with its pitch, written position, length and
// place in the source text; bars, repeats, chord symbols, lyrics, key and
// tempo; and the order in which the bars are actually played.
//
// abcjs does the parsing of the text. The musical interpretation (key
// signatures, accidentals that last for a bar, ties, tuplets, repeats and
// endings) is done here, so that the model also carries what abcjs's own
// playback data drops: rests, chord symbols, lyrics, written bar numbers and
// quarter-tone accidentals. The unit tests check this interpretation against
// abcjs's playback data on a set of tunes.
//
// This module has no DOM dependency and runs in Node.

import abcjs from 'abcjs';
import { drumsIn, type DrumHit } from '../drums/kit';
import {
  LETTERS,
  spelledToMidi,
  staffStep,
  type Clef,
  type Letter,
  type SpelledNote,
} from '../music/notes';
import { type Key, type Mode } from '../music/scales';
import { parseChord, type Chord } from '../music/chords';
import { asksOf, HOLDS_FOR, HOLDS_ON, type Asks } from './asks';
import { isLoudSign, type LoudSign } from './loudness';
import { handIn, takeFor, type AtHand } from './athand';
import { isEye, mainPace, pacesHeld, pacesIn, type Eye, type Paces, type Timed } from './pace';
import { parseEndings, unrollRepeats, waysIn } from './repeats';
import type { Said } from './says';
import { beatTicksFor, HAIR, TICKS_PER_QUARTER, TICKS_PER_WHOLE } from './ticks';
import { usualTempo } from './usual';

export { beatTicksFor, HAIR, TICKS_PER_QUARTER, TICKS_PER_WHOLE };

export interface ScoreNote {
  /** Position in `Score.notes` (all voices, ordered by voice then time). */
  id: number;
  /** 0 is the melody (the first voice of the first staff). */
  voice: number;
  /** Sounding pitch as a MIDI number. Fractional for quarter tones. */
  midi: number;
  /** The note as written, after the key signature. */
  spelled: SpelledNote;
  /** Clef it is read in, and its vertical position there (0 is the bottom line). */
  clef: Clef;
  staffStep: number;
  /** Written onset in ticks from the start of the piece (repeats not unrolled). */
  startTick: number;
  /** Sounding length in ticks. Tied notes are merged into one. */
  durTicks: number;
  /** Written bar number: 1 for the first full bar, 0 for a pickup bar. */
  bar: number;
  /** Onset within its bar, in ticks. */
  tickInBar: number;
  /** Character range of this note in the ABC text. */
  startChar: number;
  endChar: number;
  /** Character ranges of the notes tied onto this one. */
  tiedChars: [number, number][];
  /** How many notes sound together at this onset in this voice (1 for a single note). */
  chordSize: number;
  /** Lyric syllable under the note, first verse. */
  lyric?: string;
  /** True when the syllable continues into the next note (a hyphen in print). */
  lyricContinues?: boolean;
  /** The little notes that are printed before it, or before its chord, as MIDI numbers. */
  little?: number[];
  /** One of these is this note, and is held into it. */
  isLittleHeld?: true;
  /** How it is played on a guitar, where the song says so. */
  atHand?: AtHand;
  /** What the signs at it ask of whoever plays it. */
  asks?: Asks;
}

export interface ScoreRest {
  voice: number;
  startTick: number;
  durTicks: number;
  bar: number;
  tickInBar: number;
}

export interface ScoreChordSymbol {
  /** As printed, for example "G7". */
  symbol: string;
  chord: Chord;
  startTick: number;
  bar: number;
  tickInBar: number;
}

export interface ScoreBar {
  /** Written bar number (0 for a pickup). */
  number: number;
  startTick: number;
  /** Actual length; shorter than nominal for pickups and split bars. */
  lengthTicks: number;
  /** Length the time signature asks for. */
  nominalTicks: number;
  startRepeat: boolean;
  endRepeat: boolean;
  /** A double line stands after it: a section ends there. */
  double: boolean;
  /** Which passes play this bar when it sits under a numbered ending, else null. */
  endings: number[] | null;
}

export interface ScoreVoice {
  index: number;
  /** The staff it is printed on, counted from the top. */
  staff: number;
  clef: Clef;
  /** Semitones the clef shifts the sound: -12 for the guitar's treble-8 clef. */
  octaveShift: number;
  /** Staves with the same number here are one instrument's: the two of a piano. */
  brace?: number;
  notes: ScoreNote[];
  rests: ScoreRest[];
  /** The signs in it that say how loud. */
  loud: LoudSign[];
  /** The words above it that are not sung. */
  says: Said[];
  /** The notes and rests in it on which everybody waits. */
  eyes: Eye[];
}

/** One sounding of a note in playing order, with repeats unrolled. */
export interface PerformedNote {
  note: ScoreNote;
  /** Onset in ticks from the first sound of the performance. */
  startTick: number;
  /** Which time through this note is being played (1, or 2 on a repeat). */
  pass: number;
}

export interface Score {
  title: string;
  composer: string;
  abc: string;
  meter: { num: number; den: number };
  /** Length of one beat in ticks: a quarter in 4/4, a dotted quarter in 6/8. */
  beatTicks: number;
  /** Length of a full bar in ticks, by the opening time signature. */
  barTicks: number;
  /** Length of the pickup bar in ticks, 0 when the tune starts on a full bar. */
  pickupTicks: number;
  /** Beats a minute with which it begins, or a default where the tune gives none. */
  tempoBpm: number;
  tempoGiven: boolean;
  key: Key;
  /** Sharps (positive) or flats (negative) in the opening key signature. */
  signature: number;
  voices: ScoreVoice[];
  /** Every note of every voice. */
  notes: ScoreNote[];
  /** The melody: voice 0, top note of any chord, in written order. */
  melody: ScoreNote[];
  chordSymbols: ScoreChordSymbol[];
  bars: ScoreBar[];
  /** Number of full bars as written. */
  barCount: number;
  totalTicks: number;
  /** Indices into `bars` in the order they are played. */
  playOrder: number[];
  hasLyrics: boolean;
  /** Things the interpreter met and could not honour. */
  warnings: string[];
  /** What the drums do in each of `bars`, where the song has drums: heard, and not printed. */
  drums?: (readonly DrumHit[] | undefined)[];
  /** Where in each of `bars` it goes on faster or slower. */
  paces?: Paces;
}

export class ScoreError extends Error {}

const ACCIDENTAL_ALTER: Record<string, number> = {
  sharp: 1,
  flat: -1,
  natural: 0,
  dblsharp: 2,
  dblflat: -2,
  quartersharp: 0.5,
  quarterflat: -0.5,
};

/** Bar lines that end a section, by abcjs's names for them. */
const DOUBLE_LINES = ['bar_thin_thin', 'bar_thin_thick', 'bar_thick_thin'];

// The few fields of abcjs's parse tree that this module reads.
/** The curved lines that begin or end somewhere. */
export interface AbcSlurs {
  startSlur?: unknown[];
  endSlur?: unknown[];
}
interface AbcPitch extends AbcSlurs {
  pitch: number;
  name?: string;
  accidental?: string;
  startTie?: unknown;
}
interface AbcElement extends AbcSlurs {
  el_type: string;
  type?: string;
  duration?: number;
  pitches?: AbcPitch[];
  rest?: { type: string; text?: number };
  gracenotes?: AbcPitch[];
  chord?: { name: string; position?: string }[];
  lyric?: { syllable: string; divider: string }[];
  startChar?: number;
  endChar?: number;
  decoration?: string[];
  startTriplet?: number;
  tripletMultiplier?: number;
  tripletR?: number;
  startEnding?: string;
  endEnding?: boolean;
  accidentals?: { acc: string; note: string }[];
  root?: string;
  acc?: string;
  mode?: string;
  value?: { num: string | number; den?: string | number }[];
}
interface AbcStaff {
  brace?: 'start' | 'continue' | 'end';
  clef?: { type: string };
  key?: {
    accidentals?: { acc: string; note: string }[];
    root?: string;
    acc?: string;
    mode?: string;
  };
  meter?: { type: string; value?: { num: string | number; den?: string | number }[] };
  voices: AbcElement[][];
}
interface AbcLine {
  staff?: AbcStaff[];
}

interface VoiceState {
  index: number;
  staff: number;
  clef: Clef;
  octaveShift: number;
  tick: number;
  barOrdinal: number;
  barStartTick: number;
  nominalBarTicks: number;
  keyAlter: Map<Letter, number>;
  barAlter: Map<number, number>;
  openTies: Map<number, ScoreNote>;
  /** The last note at each height. */
  lately: Map<number, ScoreNote>;
  tupletLeft: number;
  tupletMultiplier: number;
  brace: number | undefined;
  notes: ScoreNote[];
  rests: ScoreRest[];
  loud: LoudSign[];
  says: Said[];
  eyes: Eye[];
  /** How many curved lines are on their way. */
  slurs: number;
  /** Notes and rests carry the ordinal of their bar until numbering is known. */
  barOrdinals: Map<ScoreNote | ScoreRest | ScoreChordSymbol, number>;
}

interface RawBar {
  startTick: number;
  lengthTicks: number;
  nominalTicks: number;
  startRepeat: boolean;
  endRepeat: boolean;
  double: boolean;
  endings: number[] | null;
}

/** The note that is held into what comes next from the same place on the staff. */
function heldOver(state: VoiceState, letter: Letter, octave: number): ScoreNote | undefined {
  for (const note of state.openTies.values())
    if (note.spelled.letter === letter && note.spelled.octave === octave) return note;
  return undefined;
}

/** How many curved lines are on their way behind a note, where `before` were on their way ahead of it. */
export const slursBehind = (before: number, el: AbcSlurs & { pitches?: AbcSlurs[] }): number =>
  [el, ...(el.pitches ?? [])].reduce(
    (count, { startSlur = [], endSlur = [] }) =>
      Math.max(0, count + startSlur.length - endSlur.length),
    before,
  );

/** The words that stand above a note and are not sung. */
export const saysAt = (chord: AbcElement['chord'] = []): string =>
  chord
    .flatMap(({ name, position }) => (position === 'above' && name.trim() ? [name.trim()] : []))
    .join(', ');

function toTicks(wholeNotes: number): number {
  return Math.round(wholeNotes * TICKS_PER_WHOLE);
}

/** For each staff the number of the brace that holds it together with others, where one does. */
export function bracesOf(
  staves: readonly { brace?: 'start' | 'continue' | 'end' }[],
): (number | undefined)[] {
  let count = 0;
  return staves.map(({ brace }) => {
    if (brace === 'start') count += 1;
    return brace && count;
  });
}

function parseClef(type: string | undefined): { clef: Clef; octaveShift: number; known: boolean } {
  const text = type ?? 'treble';
  const m = /^(treble|bass|alto|tenor|perc|none)([+-]8)?$/.exec(text);
  const base = m?.[1] ?? 'treble';
  const octaveShift = m?.[2] === '+8' ? 12 : m?.[2] === '-8' ? -12 : 0;
  if (base === 'bass') return { clef: 'bass', octaveShift, known: true };
  return { clef: 'treble', octaveShift, known: base === 'treble' };
}

function keyAlterations(
  accidentals: { acc: string; note: string }[] | undefined,
): Map<Letter, number> {
  const map = new Map<Letter, number>();
  for (const a of accidentals ?? []) {
    const letter = a.note.toUpperCase() as Letter;
    const alter = ACCIDENTAL_ALTER[a.acc];
    if (LETTERS.includes(letter) && alter !== undefined && alter !== 0) map.set(letter, alter);
  }
  return map;
}

function parseKey(key: AbcStaff['key']): Key {
  const letter = ((key?.root ?? 'C').toUpperCase() as Letter) || 'C';
  const alter = key?.acc === '#' ? 1 : key?.acc === 'b' ? -1 : 0;
  const modeText = (key?.mode ?? '').toLowerCase();
  // Only major and minor are named; the church modes keep their signature
  // (which is what matters for reading) and are filed under the nearer of the two.
  const minorish =
    modeText === 'm' ||
    modeText.startsWith('min') ||
    modeText.startsWith('aeo') ||
    modeText.startsWith('dor') ||
    modeText.startsWith('phr') ||
    modeText.startsWith('loc');
  const mode: Mode = minorish ? 'minor' : 'major';
  return { tonic: { letter: LETTERS.includes(letter) ? letter : 'C', alter }, mode };
}

function meterFraction(
  meter: AbcStaff['meter'] | AbcElement | undefined,
): { num: number; den: number } | null {
  if (!meter) return null;
  const type = (meter as { type?: string }).type;
  if (type === 'common_time') return { num: 4, den: 4 };
  if (type === 'cut_time') return { num: 2, den: 2 };
  const first = meter.value?.[0];
  if (!first) return null;
  const num = String(first.num)
    .split('+')
    .reduce((sum, part) => sum + Number(part), 0);
  const den = Number(first.den ?? 4);
  if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) return null;
  return { num, den };
}

/** What a tune's text says of its speed: so many of this length of note in a minute, in parts of a whole note. */
export interface SaidTempo {
  bpm?: number;
  duration?: readonly number[];
  /** Words in front of the number: "Allegro". */
  preString?: string;
}

/**
 * How many beats a minute a tune asks for, or nothing where it does not say. (abcjs has an answer of
 * its own. It takes three quarters for one beat in 6/4, as in 6/8, and here such a bar has six.)
 */
export function tempoIn(
  said: SaidTempo | undefined,
  meter: { num: number; den: number },
): number | null {
  if (typeof said?.bpm !== 'number' || !(said.bpm > 0)) return null;
  const beat = beatTicksFor(meter) / TICKS_PER_WHOLE;
  const length = said.duration?.reduce((sum, one) => sum + one, 0) || beat;
  return (said.bpm * length) / beat;
}

/**
 * Parses ABC text into a Score. Only the first tune in the text is read.
 * Throws ScoreError when the text holds no playable notes.
 */
export function parseScore(abc: string): Score {
  const tunes = abcjs.parseOnly(abc) as unknown as {
    lines: AbcLine[];
    metaText?: { title?: string; composer?: string; tempo?: SaidTempo };
    getMeterFraction(): { num: number; den: number };
  }[];
  const tune = tunes[0];
  if (!tune) throw new ScoreError('No tune found in the text.');

  const warnings: string[] = [];
  const openingMeter = tune.getMeterFraction?.() ?? { num: 4, den: 4 };
  const meter = {
    num: Number(openingMeter.num) || 4,
    den: Number(openingMeter.den) || 4,
  };
  const barTicks = Math.round((meter.num / meter.den) * TICKS_PER_WHOLE);
  const states = new Map<string, VoiceState>();
  const chordSymbols: ScoreChordSymbol[] = [];
  const chordOrdinals = new Map<ScoreChordSymbol, number>();
  const rawBars: RawBar[] = [];
  let pendingStartRepeat = false;
  let currentEndings: number[] | null = null;
  let openingKey: Key | null = null;
  let signature = 0;

  const closeBar = (state: VoiceState, isMelody: boolean) => {
    const length = state.tick - state.barStartTick;
    if (length <= 0) return false;
    if (isMelody) {
      rawBars.push({
        startTick: state.barStartTick,
        lengthTicks: length,
        nominalTicks: state.nominalBarTicks,
        startRepeat: pendingStartRepeat,
        endRepeat: false,
        double: false,
        endings: currentEndings,
      });
      pendingStartRepeat = false;
    }
    state.barOrdinal += 1;
    state.barStartTick = state.tick;
    state.barAlter.clear();
    return true;
  };

  for (const line of tune.lines ?? []) {
    if (!line.staff) continue;
    const braces = bracesOf(line.staff);
    line.staff.forEach((staff, staffIndex) => {
      staff.voices.forEach((elements, voiceIndex) => {
        const id = `${staffIndex}/${voiceIndex}`;
        let state = states.get(id);
        const clefInfo = parseClef(staff.clef?.type);
        if (!state) {
          state = {
            index: states.size,
            staff: staffIndex,
            clef: clefInfo.clef,
            octaveShift: clefInfo.octaveShift,
            tick: 0,
            barOrdinal: 0,
            barStartTick: 0,
            nominalBarTicks: barTicks,
            keyAlter: keyAlterations(staff.key?.accidentals),
            barAlter: new Map(),
            openTies: new Map(),
            lately: new Map(),
            tupletLeft: 0,
            tupletMultiplier: 1,
            brace: braces[staffIndex],
            notes: [],
            rests: [],
            loud: [],
            says: [],
            eyes: [],
            slurs: 0,
            barOrdinals: new Map(),
          };
          states.set(id, state);
          if (!clefInfo.known) warnings.push(`Clef "${staff.clef?.type}" is read as treble.`);
          if (state.index === 0) {
            openingKey = parseKey(staff.key);
            // Counted from the signs themselves: D dorian is filed under minor and has none.
            for (const alter of state.keyAlter.values()) signature += Math.sign(alter);
          }
        } else {
          // A new line restates the clef and key in force.
          state.clef = clefInfo.clef;
          state.octaveShift = clefInfo.octaveShift;
          state.keyAlter = keyAlterations(staff.key?.accidentals);
        }
        const isMelody = state.index === 0;

        for (const el of elements) {
          switch (el.el_type) {
            case 'key':
              state.keyAlter = keyAlterations(el.accidentals);
              state.barAlter.clear();
              break;
            case 'clef': {
              const c = parseClef(el.type);
              state.clef = c.clef;
              state.octaveShift = c.octaveShift;
              break;
            }
            case 'meter': {
              const m = meterFraction(el);
              if (m) state.nominalBarTicks = Math.round((m.num / m.den) * TICKS_PER_WHOLE);
              break;
            }
            case 'bar': {
              closeBar(state, isMelody);
              if (isMelody) {
                const type = el.type ?? '';
                const previous = rawBars[rawBars.length - 1];
                if ((type === 'bar_right_repeat' || type === 'bar_dbl_repeat') && previous) {
                  previous.endRepeat = true;
                }
                if (DOUBLE_LINES.includes(type) && previous) previous.double = true;
                if (type === 'bar_left_repeat' || type === 'bar_dbl_repeat') {
                  pendingStartRepeat = true;
                  // A new repeated section ends any ending left open before it.
                  currentEndings = null;
                }
                if (el.endEnding) currentEndings = null;
                if (el.startEnding !== undefined) {
                  const numbers = parseEndings(String(el.startEnding));
                  currentEndings = numbers.length > 0 ? numbers : null;
                }
              }
              break;
            }
            case 'note': {
              let duration = el.duration ?? 0;
              const written = toTicks(duration);
              if (el.startTriplet && el.tripletMultiplier) {
                state.tupletLeft = el.tripletR ?? el.startTriplet;
                state.tupletMultiplier = el.tripletMultiplier;
              }
              if (state.tupletLeft > 0) {
                duration *= state.tupletMultiplier;
                state.tupletLeft -= 1;
              }
              const durTicks = toTicks(duration);
              const until = state.tick + durTicks;
              for (const name of el.decoration ?? []) {
                if (isLoudSign(name)) state.loud.push({ at: state.tick, until, name });
                if (isEye(name)) state.eyes.push({ from: state.tick, to: until });
              }
              const says = saysAt(el.chord);
              if (says) state.says.push({ at: state.tick, says });
              state.slurs = slursBehind(state.slurs, el);

              if (isMelody && el.chord) {
                for (const c of el.chord) {
                  if (c.position && c.position !== 'default') continue;
                  const parsed = parseChord(c.name);
                  if (!parsed) continue;
                  const symbol: ScoreChordSymbol = {
                    symbol: parsed.symbol,
                    chord: parsed,
                    startTick: state.tick,
                    bar: 0,
                    tickInBar: state.tick - state.barStartTick,
                  };
                  chordSymbols.push(symbol);
                  chordOrdinals.set(symbol, state.barOrdinal);
                }
              }

              if (el.rest || !el.pitches || el.pitches.length === 0) {
                if (el.rest?.type === 'multimeasure') {
                  const count = Math.max(1, Number(el.rest.text ?? 1));
                  const each = Math.round(durTicks / count);
                  for (let i = 0; i < count; i++) {
                    const rest: ScoreRest = {
                      voice: state.index,
                      startTick: state.tick,
                      durTicks: each,
                      bar: 0,
                      tickInBar: 0,
                    };
                    state.rests.push(rest);
                    state.barOrdinals.set(rest, state.barOrdinal);
                    state.tick += each;
                    if (i < count - 1) closeBar(state, isMelody);
                  }
                } else if (durTicks > 0 && el.rest?.type !== 'spacer') {
                  const rest: ScoreRest = {
                    voice: state.index,
                    startTick: state.tick,
                    durTicks,
                    bar: 0,
                    tickInBar: state.tick - state.barStartTick,
                  };
                  state.rests.push(rest);
                  state.barOrdinals.set(rest, state.barOrdinal);
                  state.tick += durTicks;
                }
                break;
              }

              // A sign before a small note holds for the rest of the bar like any other.
              const little = (el.gracenotes ?? []).map((small) => {
                const sign = small.accidental && ACCIDENTAL_ALTER[small.accidental];
                if (typeof sign === 'number') state.barAlter.set(small.pitch, sign);
                const letter = LETTERS[((small.pitch % 7) + 7) % 7]!;
                const alter = state.barAlter.get(small.pitch) ?? state.keyAlter.get(letter) ?? 0;
                const octave = 4 + Math.floor(small.pitch / 7);
                return spelledToMidi({ letter, alter, octave }) + state.octaveShift;
              });

              const isOver = state.slurs > 0;
              const holdsOn = el.decoration?.some((name) => `!${name}!` === HOLDS_ON) ?? false;
              const sounding: ScoreNote[] = [];
              const nextTies = new Map<number, ScoreNote>();
              const keys = el.pitches.map((p) => {
                const letterIndex = ((p.pitch % 7) + 7) % 7;
                const letter = LETTERS[letterIndex]!;
                const octave = 4 + Math.floor(p.pitch / 7);
                let alter: number;
                if (p.accidental !== undefined && ACCIDENTAL_ALTER[p.accidental] !== undefined) {
                  alter = ACCIDENTAL_ALTER[p.accidental]!;
                  state.barAlter.set(p.pitch, alter);
                } else if (heldOver(state, letter, octave)) {
                  // A note held over a bar line keeps its sign without having it written again.
                  alter = heldOver(state, letter, octave)!.spelled.alter;
                } else if (state.barAlter.has(p.pitch)) {
                  alter = state.barAlter.get(p.pitch)!;
                } else {
                  alter = state.keyAlter.get(letter) ?? 0;
                }
                const spelled: SpelledNote = { letter, alter, octave };
                return { p, spelled, midi: spelledToMidi(spelled) + state.octaveShift };
              });
              const byLittle = keys.some(({ midi }) => little.includes(midi));
              for (const { p, spelled, midi } of keys) {
                // Found here and not taken from abcjs, which loses the ties of chords at the end of
                // a line when there are several voices.
                const last = state.lately.get(midi);
                const isLittleHeld = holdsOn && little.includes(midi);
                const isLate = !last || state.tick - last.startTick > HOLDS_FOR + HAIR;
                const tied =
                  state.openTies.get(midi) ?? (holdsOn && !byLittle && !isLate ? last : undefined);
                if (tied) {
                  tied.durTicks = state.tick + durTicks - tied.startTick;
                  tied.tiedChars.push([el.startChar ?? 0, el.endChar ?? 0]);
                  if (tied.asks || isOver) tied.asks = { ...tied.asks, over: isOver };
                  if (p.startTie) nextTies.set(midi, tied);
                  continue;
                }
                const note: ScoreNote = {
                  id: 0,
                  voice: state.index,
                  midi,
                  spelled,
                  clef: state.clef,
                  staffStep: staffStep(spelled, state.clef),
                  startTick: state.tick,
                  durTicks,
                  bar: 0,
                  tickInBar: state.tick - state.barStartTick,
                  startChar: el.startChar ?? 0,
                  endChar: el.endChar ?? 0,
                  tiedChars: [],
                  chordSize: 1,
                  ...(isLittleHeld ? { isLittleHeld } : {}),
                };
                sounding.push(note);
                state.lately.set(midi, note);
                if (p.startTie) nextTies.set(midi, note);
              }
              state.openTies = nextTies;
              if (sounding.length > 0) {
                const syllable = el.lyric?.[0];
                const asks = asksOf(el.decoration ?? [], {
                  note: sounding.reduce((a, b) => (b.midi > a.midi ? b : a)).spelled,
                  alterOf: ({ letter, octave }) =>
                    state.barAlter.get(7 * (octave - 4) + LETTERS.indexOf(letter)) ??
                    state.keyAlter.get(letter) ??
                    0,
                  written,
                  ticks: durTicks,
                });
                for (const note of sounding) {
                  note.chordSize = sounding.length;
                  if (isOver || Object.keys(asks).length > 0) note.asks = { ...asks, over: isOver };
                  if (little.length > 0) note.little = little;
                  if (syllable && syllable.syllable.trim() !== '') {
                    note.lyric = syllable.syllable.trim();
                    note.lyricContinues = syllable.divider === '-';
                  }
                  state.notes.push(note);
                  state.barOrdinals.set(note, state.barOrdinal);
                }
              }
              state.tick += durTicks;
              break;
            }
            default:
              break;
          }
        }
      });
    });
  }

  const voiceStates = [...states.values()].sort((a, b) => a.index - b.index);
  const melodyState = voiceStates[0];
  if (!melodyState || voiceStates.every((s) => s.notes.length === 0)) {
    throw new ScoreError('The text holds no notes.');
  }
  // A last bar with no closing barline still counts.
  for (const state of voiceStates) closeBar(state, state.index === 0);

  // Bar numbering: a short first bar is the pickup, numbered 0.
  const first = rawBars[0];
  const hasPickup = !!first && rawBars.length > 1 && first.lengthTicks < first.nominalTicks - HAIR;
  const numberOf = (ordinal: number) => (hasPickup ? ordinal : ordinal + 1);
  const bars: ScoreBar[] = rawBars.map((b, i) => ({ number: numberOf(i), ...b }));
  // The drums stand in a line of their own that the notation does not read: bar by bar, as written.
  const drums = drumsIn(abc).slice(0, bars.length);
  const paces = pacesIn(abc).slice(0, bars.length);

  const voices: ScoreVoice[] = voiceStates.map((state) => {
    for (const note of state.notes) note.bar = numberOf(state.barOrdinals.get(note) ?? 0);
    for (const rest of state.rests) rest.bar = numberOf(state.barOrdinals.get(rest) ?? 0);
    return {
      index: state.index,
      staff: state.staff,
      clef: state.clef,
      octaveShift: state.octaveShift,
      ...(state.brace === undefined ? {} : { brace: state.brace }),
      notes: state.notes,
      rests: state.rests,
      loud: state.loud,
      says: state.says,
      eyes: state.eyes,
    };
  });
  for (const symbol of chordSymbols) symbol.bar = numberOf(chordOrdinals.get(symbol) ?? 0);
  // The clef recorded for a voice is the one it starts in.
  voices.forEach((voice) => {
    if (voice.notes[0]) voice.clef = voice.notes[0].clef;
  });

  const notes = voices.flatMap((v) => v.notes);
  const taken = handIn(abc);
  notes.forEach((n, i) => {
    n.id = i;
    const atHand = takeFor(taken[hasPickup ? n.bar : n.bar - 1], n.tickInBar, n.midi);
    if (atHand) n.atHand = atHand;
  });

  // The melody keeps the top note where the first voice has chords.
  const melody: ScoreNote[] = [];
  for (const note of voices[0]!.notes) {
    const last = melody[melody.length - 1];
    if (last && last.startTick === note.startTick) {
      if (note.midi > last.midi) melody[melody.length - 1] = note;
    } else {
      melody.push(note);
    }
  }

  const totalTicks = Math.max(...voiceStates.map((s) => s.tick));
  const key = openingKey ?? { tonic: { letter: 'C' as Letter, alter: 0 }, mode: 'major' as Mode };
  const tempo = tempoIn(tune.metaText?.tempo, meter);

  return {
    title: tune.metaText?.title?.trim() ?? '',
    composer: tune.metaText?.composer?.trim() ?? '',
    abc,
    meter,
    beatTicks: beatTicksFor(meter),
    barTicks,
    pickupTicks: hasPickup ? first!.lengthTicks : 0,
    tempoBpm: tempo ?? usualTempo(meter),
    tempoGiven: tempo !== null,
    key,
    signature,
    voices,
    notes,
    melody,
    chordSymbols,
    bars,
    barCount: bars.filter((b) => b.number > 0).length,
    totalTicks,
    playOrder: unrollRepeats(bars, waysIn(abc)),
    hasLyrics: notes.some((n) => n.lyric !== undefined),
    warnings,
    ...(drums.some((bar) => bar?.length) ? { drums } : {}),
    ...(paces.some(Boolean) ? { paces } : {}),
  };
}

/** The notes of one voice in the order they are played, with repeats unrolled. */
export function performVoice(score: Score, voiceIndex = 0): PerformedNote[] {
  const voice = score.voices[voiceIndex];
  if (!voice) return [];
  const source = voiceIndex === 0 ? score.melody : voice.notes;
  return performNotes(score, source);
}

/** Every note of a voice (chords included) in playing order. */
export function performAllNotes(score: Score, voiceIndex: number): PerformedNote[] {
  const voice = score.voices[voiceIndex];
  return voice ? performNotes(score, voice.notes) : [];
}

/** Some of the notes of a score in playing order. */
export function performNotes(score: Score, source: readonly ScoreNote[]): PerformedNote[] {
  const byBar = new Map<number, ScoreNote[]>();
  for (const note of source) {
    const barIndex = barIndexAt(score, note.startTick);
    const list = byBar.get(barIndex);
    if (list) list.push(note);
    else byBar.set(barIndex, [note]);
  }
  const out: PerformedNote[] = [];
  const seen = new Map<number, number>();
  let clock = 0;
  for (const barIndex of score.playOrder) {
    const bar = score.bars[barIndex]!;
    const pass = (seen.get(barIndex) ?? 0) + 1;
    seen.set(barIndex, pass);
    for (const note of byBar.get(barIndex) ?? []) {
      out.push({ note, startTick: clock + (note.startTick - bar.startTick), pass });
    }
    clock += bar.lengthTicks;
  }
  return out;
}

/** The places on which everybody waits, in playing order. */
export function performEyes({ voices, bars, playOrder }: Score): Eye[] {
  const all = voices.flatMap(({ eyes }) => eyes);
  let clock = 0;
  return playOrder.flatMap((b) => {
    const { startTick, lengthTicks } = bars[b]!;
    const later = clock - startTick;
    clock += lengthTicks;
    return all
      .filter(({ from }) => from >= startTick && from < startTick + lengthTicks)
      .map(({ from, to }) => ({ from: from + later, to: to + later }));
  });
}

/** A stroke on a drum where it falls as the song is played. */
export interface PerformedHit {
  hit: DrumHit;
  startTick: number;
  /** The written number of its bar. */
  bar: number;
}

/** The strokes on the drums in playing order: a bar that is played twice is drummed twice. */
export function performDrums(score: Score): PerformedHit[] {
  if (!score.drums) return [];
  const out: PerformedHit[] = [];
  let clock = 0;
  for (const barIndex of score.playOrder) {
    const bar = score.bars[barIndex]!;
    for (const hit of score.drums[barIndex] ?? [])
      if (hit.at < bar.lengthTicks) out.push({ hit, startTick: clock + hit.at, bar: bar.number });
    clock += bar.lengthTicks;
  }
  return out;
}

/** Index into `score.bars` of the bar that contains a written tick. */
export function barIndexAt(score: Score, tick: number): number {
  const bars = score.bars;
  let lo = 0;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid]!.startTick <= tick) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function ticksToSeconds(score: Score, ticks: number, bpm = score.tempoBpm): number {
  return (ticks / score.beatTicks) * (60 / bpm);
}

/** The bars of a score as far as time goes. */
export const barsInTime = ({ bars, paces }: Score): Timed[] =>
  bars.map(({ lengthTicks }, b) => ({ length: lengthTicks, paces: paces?.[b] }));

/**
 * How fast a passage is to be played, in beats a minute: of the speeds between two bars, which are
 * told by their numbers, the one that holds for the longest time.
 */
export function tempoOf(score: Score, fromBar = -Infinity, toBar = Infinity): number {
  const { bars, paces, tempoBpm } = score;
  if (!paces) return tempoBpm;
  const from = Math.max(
    0,
    bars.findIndex(({ number }) => number >= fromBar),
  );
  const its = barsInTime(score).slice(
    from,
    1 + bars.findLastIndex(({ number }) => number <= toBar),
  );
  return tempoBpm * mainPace(its, pacesHeld(paces, from + 1)[from]);
}

/** The chord symbol in force at a written tick, if any. */
export function chordAt(score: Score, tick: number): ScoreChordSymbol | null {
  let current: ScoreChordSymbol | null = null;
  for (const c of score.chordSymbols) {
    if (c.startTick <= tick) current = c;
    else break;
  }
  return current;
}

/** Lowest and highest MIDI notes of the melody. */
export function melodyRange(score: Score): { low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  for (const n of score.melody) {
    if (n.midi < low) low = n.midi;
    if (n.midi > high) high = n.midi;
  }
  return { low, high };
}
