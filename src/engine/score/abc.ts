// ABC notation, written and read. ABC is the plain text every song is kept in:
// `C D E F | G2 G2 |` is two bars. A Sheet goes out through writeSheet and
// comes back through readAbc, and says the same afterwards.
//
// The text is written for people too: four bars to a line, notes that share a
// beat joined together, words under their notes.

import abcjs from 'abcjs';
import { drumsIn, drumsLine } from '../drums/kit';
import { LETTERS, spelledToMidi, type Letter, type SpelledNote } from '../music/notes';
import type { Place } from './edit';
import { handIn, handLine } from './athand';
import { pacesIn, pacesLine } from './pace';
import { waysIn, waysLine } from './repeats';
import {
  type AbcSlurs,
  beatTicksFor,
  bracesOf,
  HAIR,
  type SaidTempo,
  saysAt,
  ScoreError,
  slursBehind,
  tempoIn,
  TICKS_PER_WHOLE,
} from './score';
import {
  barLength,
  eventTicks,
  inForce,
  isHidden,
  keyWith,
  meterTicks,
  restsInParts,
  sameKey,
  sameMeter,
  signatureOf,
  signed,
  takenIn,
  voiceTicks,
  withTaken,
  type Meter,
  type ModeName,
  type Sheet,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
  type SheetPitch,
  type SheetVoice,
  type Tuplet,
} from './sheet';
import { countedFrom, isPickup, shapesFor } from './spell';

const ACCIDENTAL: Readonly<Record<string, string>> = {
  '0': '=',
  '1': '^',
  '-1': '_',
  '2': '^^',
  '-2': '__',
  '0.5': '^/',
  '-0.5': '_/',
};

function letterWithOctave(letter: Letter, octave: number): string {
  if (octave >= 5) return letter.toLowerCase() + "'".repeat(octave - 5);
  return letter + ','.repeat(4 - octave);
}

/** A note as an ABC pitch without a length: C4 is "C", C5 is "c", C3 is "C,", F sharp 4 is "^F". */
export function pitchToAbc(note: SpelledNote): string {
  const sign = note.alter === 0 ? '' : (ACCIDENTAL[String(note.alter)] ?? '');
  return sign + letterWithOctave(note.letter, note.octave);
}

const MODE_TEXT: Readonly<Record<ModeName, string>> = {
  major: '',
  minor: 'm',
  dorian: 'dor',
  phrygian: 'phr',
  lydian: 'lyd',
  mixolydian: 'mix',
  locrian: 'loc',
};

export function keyToAbc(key: SheetKey): string {
  const sign = key.tonic.alter > 0 ? '#' : key.tonic.alter < 0 ? 'b' : '';
  return `${key.tonic.letter}${sign}${MODE_TEXT[key.mode]}`;
}

/** A length as ABC writes it, counted in eighths: a quarter is "2", a sixteenth "/2", a dotted eighth "3/2". */
function lengthToAbc(event: Pick<SheetEvent, 'shape'>): string {
  const { base, dots } = event.shape;
  let num = 8 * (2 ** (dots + 1) - 1);
  let den = base * 2 ** dots;
  while (num % 2 === 0 && den % 2 === 0) {
    num /= 2;
    den /= 2;
  }
  if (den < 1) {
    num /= den;
    den = 1;
  }
  return `${num === 1 ? '' : num}${den === 1 ? '' : `/${den}`}`;
}

/** Keeps a line of plain text from being taken for notation. */
const plain = (text: string) => text.replace(/[\r\n%\\]+/g, ' ').trim();
/** The same between two quotation marks. */
const quoted = (text: string) => plain(text.replace(/"/g, "'").replace(/;/g, ','));

// ---- writing --------------------------------------------------------------------

export interface Written {
  abc: string;
  /** Where the note, chord or rest of an event stands in the text: places[voice][bar][event]. */
  places: number[][][];
}

/** How the notes of an event are put down, so that every curved line finds the note it leads to. */
interface Setting {
  /** The order in which its pitches are written, by their places in the event. */
  order: readonly number[];
  brackets: boolean;
  /** Which of its pitches the next note takes over. A curve that would lead to nothing is not written. */
  held: readonly boolean[];
  /** One curve for all of them, after the bracket. */
  whole: boolean;
}

/**
 * The drawing library joins two chords by the place a note has in its bracket:
 * the second note of one with the second of the next. So a note that is held
 * keeps its place, and a single note that takes one over from a chord is
 * written as a chord of one.
 */
function settingsOf(
  bars: readonly { events: readonly SheetEvent[]; isShort: boolean }[],
): Setting[] {
  const out: Setting[] = [];
  const events = bars.flatMap((bar) => bar.events);
  /** Behind these comes a silence, because their voice leaves its bar early. Nothing is held across it. */
  const last = new Set<SheetEvent>(
    bars.flatMap((bar) => (bar.isShort ? bar.events.slice(-1) : [])),
  );
  /** The places in the next bracket that are taken already, by the pitch that is held into them. */
  let taken = new Map<number, number>();
  events.forEach((event, i) => {
    const next = last.has(event) ? [] : (events[i + 1]?.pitches ?? []);
    const midis = event.pitches.map((p) => spelledToMidi(p));
    const later = new Set(next.map((p) => spelledToMidi(p)));
    const isHeld = event.pitches.map((p, n) => p.tie === true && later.has(midis[n]!));
    const held = isHeld.filter(Boolean).length;
    const single = midis.length === 1 && next.length === 1;
    const whole = held > 0 && held === midis.length && held === next.length;
    const slots: (number | undefined)[] = midis.map(() => undefined);
    const rest: number[] = [];
    midis.forEach((midi, n) => {
      const slot = taken.get(midi);
      if (slot !== undefined && slot < slots.length && slots[slot] === undefined) slots[slot] = n;
      else rest.push(n);
    });
    // Those that are held on come first: the next chord may be smaller.
    rest.sort((a, b) => Number(isHeld[b]) - Number(isHeld[a]));
    const order = slots.map((n) => n ?? rest.shift()!);
    const joined = taken.size > 0;
    taken = new Map();
    if (held > 0 && !single && !whole)
      order.forEach((n, slot) => {
        if (isHeld[n]) taken.set(midis[n]!, slot);
      });
    out.push({
      order,
      held: isHeld,
      brackets: midis.length > 1 || joined || taken.size > 0,
      whole: whole || (single && held > 0),
    });
  });
  return out;
}

/** Whether a curved line that joins notes to one bow, or one breath, begins at an event or ends there. */
type Slur = 'begins' | 'ends' | null;

function slursOf(events: readonly SheetEvent[]): Slur[] {
  const last = events.findLastIndex((event) => !isRest(event));
  let isOpen = false;
  return events.map((event, i) => {
    if (isRest(event) || isOpen === (!!event.over && i < last)) return null;
    isOpen = !isOpen;
    return isOpen ? 'begins' : 'ends';
  });
}

/** The signs an event needs, for its small notes and for its own. */
interface Signs {
  grace: string[];
  notes: string[];
}
type SignTable = Signs[][][];

/** The notes that are held into a bar from the one before. */
const heldInto = (sheet: Sheet, bar: number, voice: number): SheetPitch[] =>
  sheet.bars[bar - 1]?.voices[voice]!.at(-1)?.pitches.filter((p) => p.tie) ?? [];

/**
 * Gives every note its sign: signs[bar][voice][event]. The voices of a bar are gone through together, in
 * the order of time, because a sign in one voice changes what the eye reads in
 * another on the same staff.
 */
export function signTable(sheet: Sheet, holds: readonly { key: SheetKey }[]): SignTable {
  return sheet.bars.map((bar, b) => {
    const inKey = signed(holds[b]!.key);
    const own = sheet.voices.map(() => new Map<string, number>());
    /** By staff and place on it: the last sign, and the voice that wrote it. */
    const onStaff = new Map<string, { alter: number; voice: number }>();
    const table = bar.voices.map((events) => events.map((): Signs => ({ grace: [], notes: [] })));
    const inTime = bar.voices.flatMap((events, voice) => {
      let at = 0;
      return events.map((event, e) => {
        const here = { at, voice, e, event };
        at += eventTicks(event);
        return here;
      });
    });
    inTime.sort((a, z) => a.at - z.at || a.voice - z.voice);
    for (const { event, voice, e } of inTime) {
      const signOf = (note: SpelledNote): string => {
        const slot = `${note.letter}${note.octave}`;
        const says = own[voice]!.get(slot) ?? inKey.get(note.letter) ?? 0;
        const place = `${sheet.voices[voice]!.staff}/${slot}`;
        const last = onStaff.get(place);
        // Another voice on the same staff has changed this note: the eye would take that over.
        const misread = last && last.voice !== voice && last.alter !== note.alter;
        if (says === note.alter && !misread) return '';
        own[voice]!.set(slot, note.alter);
        onStaff.set(place, { alter: note.alter, voice });
        return ACCIDENTAL[String(note.alter)] ?? '';
      };
      /**
       * Two notes of a chord on one line, F and F sharp, both say what they are, and so does the
       * next note there. So does one that begins a bar where another is held over on its line.
       */
      const ofChord = (note: SpelledNote): string => {
        const isOther = (p: SpelledNote) =>
          p.letter === note.letter && p.octave === note.octave && p.alter !== note.alter;
        const isPair = event.pitches.some(isOther);
        if (!isPair && !(e === 0 && heldInto(sheet, b, voice).some(isOther))) return signOf(note);
        const slot = `${note.letter}${note.octave}`;
        const alter = isPair ? NaN : note.alter;
        own[voice]!.set(slot, alter);
        onStaff.set(`${sheet.voices[voice]!.staff}/${slot}`, { alter, voice });
        return ACCIDENTAL[String(note.alter)] ?? '';
      };
      // The small notes come first, and a sign before one of them holds on like any other.
      const grace = (event.grace ?? []).map(signOf);
      table[voice]![e] = { grace, notes: event.pitches.map(ofChord) };
    }
    return table;
  });
}

const isRest = (event: SheetEvent) => event.pitches.length === 0;

/**
 * What stands between two bars, or after the last. The signs with which a new line begins stand on that line.
 * Where the bars are only some of a piece that `goesOn`, no final line stands after them.
 */
function lineAfter(
  bar: SheetBar,
  next: SheetBar | undefined,
  { sameLine, goesOn }: { sameLine: boolean; goesOn: boolean },
): string {
  const opens = sameLine && next?.opens;
  const ending = sameLine && next?.ending ? `[${next.ending}` : '';
  if (bar.closes) return `${opens ? '::' : ':|'}${ending}`;
  if (!next && !goesOn) return '|]';
  if (opens) return `|:${ending}`;
  if (bar.double) return `||${ending}`;
  return `|${ending}`;
}

/** Whether two neighbouring notes hang from one beam: both have flags, and they share a beat or a triplet. */
function beamed(
  event: SheetEvent,
  next: SheetEvent | undefined,
  inGroup: boolean,
  sameBeat: boolean,
): boolean {
  if (!next || ![event, next].every((e) => e.shape.base >= 8 && !isRest(e))) return false;
  return inGroup || (!event.tuplet && !next.tuplet && sameBeat);
}

/** One event as text, up to its length: the marks that stand before a note, and the note. */
function eventText(event: SheetEvent, setting: Setting, signs: readonly string[]): string {
  if (isRest(event)) return (isHidden(event) ? 'x' : 'z') + lengthToAbc(event);
  const notes = setting.order.map((n) => {
    const p = event.pitches[n]!;
    const name = letterWithOctave(p.letter, p.octave);
    return `${signs[n] ?? ''}${name}${setting.held[n] && !setting.whole ? '-' : ''}`;
  });
  const text = setting.brackets ? `[${notes.join('')}]` : notes[0]!;
  return text + lengthToAbc(event) + (setting.whole ? '-' : '');
}

function graceText(grace: readonly SpelledNote[], signs: readonly string[]): string {
  return `{${grace.map((g, i) => (signs[i] ?? '') + letterWithOctave(g.letter, g.octave)).join('')}}`;
}

/** Whether each line has to say whose it is: with several voices, and where a voice changes its clef on the way. */
const isNamed = (sheet: Sheet) => sheet.voices.length > 1 || sheet.bars.some((bar) => bar.clefs);

/**
 * Who plays each voice, as a line that every reader of this notation passes
 * over. A name in a voice's own line would be drawn at the left of the staff
 * and take its room on a narrow screen, and its sound has no place there.
 */
const PARTS = /^% reprise-parts (\[.*\])[ \t]*$/m;

/** What a text says of a voice: what its file called it, the sound it gave it, and what the app calls it. */
export type PartSaid = Pick<SheetVoice, 'name' | 'program' | 'called'>;

/** What a text says of its voices, in their order: nothing for a text that does not say. */
export function partsIn(abc: string): PartSaid[] {
  const found = PARTS.exec(abc);
  if (!found) return [];
  try {
    const list: unknown = JSON.parse(found[1]!);
    if (!Array.isArray(list)) return [];
    return list.map((one: unknown) => {
      const [name, program, called] = Array.isArray(one) ? (one as unknown[]) : [];
      const isSound = typeof program === 'number' && Number.isInteger(program);
      return {
        name: typeof name === 'string' ? name : '',
        ...(isSound && program >= 0 && program < 128 ? { program } : {}),
        ...(typeof called === 'string' && called ? { called } : {}),
      };
    });
  } catch {
    return [];
  }
}

const partsLine = (voices: readonly SheetVoice[]): string[] =>
  voices.some(({ name, program }) => name || program !== undefined)
    ? [
        `% reprise-parts ${JSON.stringify(
          voices.map(({ name, program, called }) =>
            called
              ? [name, program ?? null, called]
              : program === undefined
                ? [name]
                : [name, program],
          ),
        )}`,
      ]
    : [];

/** Some bars of a piece say so in a line of the same kind: what stands after their last one is not the end. */
const GOES_ON = '% reprise-goes-on';
/** Whether a text holds only some bars of a piece that goes on behind them. */
export const isPartOfMore = (abc: string): boolean => abc.split('\n').includes(GOES_ON);

/** The lines above the notes: title, time signature, key, and one line for each voice. */
function header(sheet: Sheet, { bare: isBare = false, goesOn }: WriteOptions): string {
  const many = isNamed(sheet);
  let beats = beatTicksFor(sheet.meter) / TICKS_PER_WHOLE;
  let den = 1;
  while (beats !== Math.round(beats) && den < 64) {
    beats *= 2;
    den *= 2;
  }
  const clef = sheet.voices[0]!.clef;
  return [
    'X:1',
    ...(isBare ? [] : [`T:${plain(sheet.title) || 'Untitled'}`]),
    ...(plain(sheet.composer) && !isBare ? [`C:${plain(sheet.composer)}`] : []),
    ...(isBare ? [] : partsLine(sheet.voices)),
    ...(isBare
      ? []
      : [
          drumsLine(sheet.bars.map(({ drums }) => drums)),
          pacesLine(sheet.bars.map(({ paces }) => paces)),
          handLine(takenIn(sheet)),
          waysLine(sheet),
        ].filter((line) => line !== null)),
    ...(goesOn ? [GOES_ON] : []),
    `M:${sheet.meter.num}/${sheet.meter.den}`,
    'L:1/8',
    ...(sheet.tempo || sheet.mood
      ? [
          `Q:${[
            ...(sheet.mood ? [`"${quoted(sheet.mood)}"`] : []),
            ...(sheet.tempo ? [`${beats}/${den}=${Math.round(sheet.tempo)}`] : []),
          ].join(' ')}`,
        ]
      : []),
    ...(many ? [`%%score ${staffPlan(sheet.voices)}`] : []),
    `K:${keyToAbc(sheet.key)}${!many && clef !== 'treble' ? ` clef=${clef}` : ''}`,
    ...(many ? sheet.voices.map((v, i) => `V:${i + 1} clef=${v.clef}`) : []),
    '',
  ].join('\n');
}

/** What the first bar changes holds from the beginning, and is said at the head of the tune. */
function headed(sheet: Sheet): Sheet {
  const [first, ...rest] = sheet.bars;
  if (!first || !(first.key || first.meter || first.clefs)) return sheet;
  const { key, meter, clefs, ...bar } = first;
  return {
    ...sheet,
    key: key ?? sheet.key,
    meter: meter ?? sheet.meter,
    voices: sheet.voices.map((v, i) => ({ ...v, clef: clefs?.[i] ?? v.clef })),
    bars: [bar, ...rest],
  };
}

export interface WriteOptions {
  /** How many bars stand on a line of text. Four, when nothing is said. */
  perLine?: number;
  /** For a text that is only drawn: the bars that begin a line, by their places in the sheet. */
  starts?: readonly number[];
  /** Leaves out the title and who wrote it. */
  bare?: boolean;
  /** The last bar is still being written: the line that closes it is not printed, but has its room. */
  open?: boolean;
  /** These are some bars of a piece that goes on behind them, and the line after the last is not the final one. */
  goesOn?: boolean;
}

/** Writes a sheet as ABC text. */
export function writeSheet(given: Sheet, options: WriteOptions = {}): Written {
  const sheet = headed(given);
  const perLine = options.perLine ?? 4;
  const many = isNamed(sheet);
  const holds = inForce(sheet);
  const signs = signTable(sheet, holds);
  /** What was found out for all events of a voice, bar by bar. */
  const byBar = <T>(all: readonly T[], v: number): T[][] => {
    let from = 0;
    return sheet.bars.map((bar) => all.slice(from, (from += bar.voices[v]!.length)));
  };
  const settings = sheet.voices.map((_, v) =>
    byBar(
      settingsOf(
        sheet.bars.map((bar) => {
          const events = bar.voices[v]!;
          return { events, isShort: barLength(bar) - voiceTicks(events) > HAIR };
        }),
      ),
      v,
    ),
  );
  const slurs = sheet.voices.map((_, v) =>
    byBar(slursOf(sheet.bars.flatMap((bar) => bar.voices[v]!)), v),
  );
  const places: number[][][] = sheet.voices.map(() => []);
  const inParts = restsInParts(sheet);
  const moves = sheet.voices.map((_, v) => sheet.bars.some((bar) => bar.clefs?.[v]));
  const { goesOn = false } = options;
  let text = header(sheet, options);

  /** From where the beats of each bar are counted: only one that is not full may begin elsewhere. */
  const lengths = sheet.bars.map(barLength);
  const begins = sheet.bars.map(({ voices }, b) => {
    const { meter } = holds[b]!;
    if (Math.abs(lengths[b]! - meterTicks(meter)) <= HAIR) return 0;
    const starts = voices.flatMap((events) => {
      let at = 0;
      return events.flatMap((event) => {
        const start = at;
        at += eventTicks(event);
        return isRest(event) ? [] : [start];
      });
    });
    const isEarly = isPickup(lengths[b]!, meter, lengths[b - 1]);
    return countedFrom(lengths[b]!, meter, isEarly, starts);
  });

  /** One voice of one bar. */
  const writeBar = (b: number, v: number) => {
    const bar = sheet.bars[b]!;
    const events = filled(bar, v, many);
    const beat = beatTicksFor(holds[b]!.meter);
    let position = begins[b]!;
    let left = 0;
    places[v]![b] = events.map((event, e) => {
      if (event.tuplet && (event.opens || left <= 0)) {
        const group = events
          .slice(e, e + groupSize(events, e))
          .map((x) => inParts(x, b).length || 1);
        // The drawing library reads one figure: a longer group is written as two of the same kind.
        let count = 0;
        left = 0;
        while (left < group.length && count + group[left]! <= 9) count += group[left++]!;
        text += `(${event.tuplet.n}:${event.tuplet.of}:${count}`;
      }
      left -= 1;
      // (Before the signs: a dot in front of it would make a dotted line of it.)
      const slur = slurs[v]![b]![e];
      if (slur === 'begins') text += '(';
      if (event.chord) text += `"${event.chord.replace(/["\n]/g, '')}"`;
      if (event.says) text += `"^${quoted(event.says)}"`;
      const parts = inParts(event, b);
      const above = event.signs ?? '';
      // (On a rest that is written as several everybody waits at its end.)
      const eye = (parts.length > 1 && /!(inverted)?fermata!/.exec(above)?.[0]) || '';
      text += eye ? above.replace(eye, '') : above;
      const { grace: small, notes } = signs[b]![v]![e] ?? NO_SIGNS;
      if (event.grace?.length) text += graceText(event.grace, small);
      const place = text.length;
      text += parts.length
        ? parts.map((n, i) => `${i === parts.length - 1 ? eye : ''}z${n}`).join(' ')
        : eventText(event, settings[v]![b]![e] ?? NO_SETTING, notes);
      if (slur === 'ends') text += ')';
      const from = Math.floor((position + HAIR) / beat);
      position += eventTicks(event);
      const next = events[e + 1];
      const sameBeat = from === Math.floor((position + HAIR) / beat);
      if (next && !beamed(event, next, left > 0, sameBeat)) text += ' ';
      return place;
    });
  };

  for (let from = 0, to = 0; from < sheet.bars.length; from = to) {
    to = options.starts
      ? (options.starts.find((start) => start > from) ?? sheet.bars.length)
      : lineEnd(sheet, from, perLine);
    sheet.voices.forEach((_, v) => {
      if (many) {
        // The drawing library forgets a changed clef at the end of a line, and goes back to what
        // the last line of this voice began with. So a voice that ever changes it says it each time.
        const says = moves[v] ? ` clef=${holds[from]!.clefs[v]!}` : '';
        text += `[V:${v + 1}${says}] `;
      }
      const first = sheet.bars[from]!;
      if (first.opens) text += '|:';
      if (first.ending) text += `[${first.ending}`;
      if (first.opens || first.ending) text += ' ';
      const words: string[] = [];
      for (let b = from; b < to; b += 1) {
        writeBar(b, v);
        words.push(wordsUnder(sheet.bars[b]!.voices[v]!, (event) => inParts(event, b)));
        const next = sheet.bars[b + 1];
        const sameLine = b + 1 < to;
        text +=
          next || !options.open
            ? ` ${lineAfter(sheet.bars[b]!, next, { sameLine, goesOn })}`
            : ' [|]';
        if (sameLine) text += ` ${changes(next!, v)}`;
        // A new key or time is announced at the end of the line before, as in print.
        else if (next?.key || next?.meter) text += ` ${changes(next, many ? -1 : v)}`;
      }
      text += '\n';
      if (words.some(Boolean)) {
        // A line of words goes on to the next bar at each stroke, and counts a sign at its head as one.
        const skip = (first.opens || first.ending) && !words[0] ? '| ' : '';
        text += `w: ${skip}${words
          .join(' | ')
          .trim()
          .replace(/[\s|]+$/, '')}\n`;
      }
    });
  }
  return { abc: text, places };
}

/** Finds where in a text that was written from a sheet a note, chord or rest of it stands. */
export const charIn =
  ({ places }: Pick<Written, 'places'>) =>
  ({ voice, bar, event }: Place): number | null =>
    places[voice]?.[bar]?.[event] ?? null;

/**
 * Where a line of text that begins with a bar ends. With several voices the
 * drawing library loses the curves of a chord that is held from one line into
 * the next, so a line goes on for a few more bars until nothing is.
 */
function lineEnd(sheet: Sheet, from: number, perLine: number): number {
  const wanted = Math.min(sheet.bars.length, from + perLine);
  if (sheet.voices.length === 1) return wanted;
  const holdsChord = (bar: SheetBar, next: SheetBar) =>
    bar.voices.some((events, v) => {
      const [last, first] = [events.at(-1), next.voices[v]![0]];
      return (
        last?.pitches.some((p) => p.tie) &&
        Math.max(last.pitches.length, first?.pitches.length ?? 0) > 1
      );
    });
  for (let to = wanted; to < Math.min(sheet.bars.length, wanted + 2 * perLine); to += 1)
    if (!holdsChord(sheet.bars[to - 1]!, sheet.bars[to]!)) return to;
  return wanted;
}

/** For the rests that make a short voice as long as its bar. */
const NO_SETTING: Setting = { order: [], brackets: false, held: [], whole: false };
const NO_SIGNS: Signs = { grace: [], notes: [] };

function groupSize(events: readonly SheetEvent[], from: number): number {
  let size = 1;
  while (events[from + size]?.tuplet && !events[from + size]!.opens) size += 1;
  return size;
}

/** The events of one voice in a bar, made up with unprinted rests to the length of the bar. */
function filled(bar: SheetBar, voice: number, many: boolean): readonly SheetEvent[] {
  const events = bar.voices[voice]!;
  if (!many) return events;
  const missing = barLength(bar) - voiceTicks(events);
  if (missing <= HAIR) return events;
  return [...events, ...shapesFor(missing).map((shape) => ({ pitches: [], shape, unseen: true }))];
}

/** Changes of key, time signature and, for one of the voices, clef that a bar begins with. */
function changes(bar: SheetBar, voice: number): string {
  const clef = bar.clefs?.[voice];
  const inKey = [bar.key ? keyToAbc(bar.key) : '', clef ? `clef=${clef}` : ''].filter(Boolean);
  return (
    (bar.meter ? `[M:${bar.meter.num}/${bar.meter.den}]` : '') +
    (inKey.length ? `[K:${inKey.join(' ')}]` : '')
  );
}

/**
 * The words under one bar. A star stands for a note without one. The drawing
 * library lets a rest use up a star too, but never a word, so a note without a
 * word gets one more star for every rest before it.
 */
function wordsUnder(
  events: readonly SheetEvent[],
  inParts: (event: SheetEvent) => number[],
): string {
  let text = '';
  /** Stars for the notes passed over, needed only if another word follows. */
  let stars = '';
  let rests = 0;
  for (const event of events) {
    if (isRest(event)) {
      rests += inParts(event).length || 1;
      continue;
    }
    const word = cleanWord(event.word ?? '');
    if (word) {
      text += `${stars}${word}${event.joined ? '- ' : ' '}`;
      stars = '';
    } else stars += '* '.repeat(rests + 1);
    rests = 0;
  }
  return text.trim();
}

function cleanWord(word: string): string {
  return word
    .replace(/[*|_%\\\n\r]/g, '')
    .trim()
    .replace(/-/g, '\\-')
    .replace(/\s+/g, '~');
}

/** Which voices share a staff, and which staves are one instrument's. */
function staffPlan(voices: readonly SheetVoice[]): string {
  const staves: { brace: number | undefined; voices: number[] }[] = [];
  voices.forEach(({ staff, brace }, i) => {
    (staves[staff] ??= { brace, voices: [] }).voices.push(i + 1);
  });
  const text = (staff: { voices: number[] }) =>
    staff.voices.length > 1 ? `(${staff.voices.join(' ')})` : String(staff.voices[0]);
  const out: string[] = [];
  for (let i = 0; i < staves.length;) {
    const { brace } = staves[i]!;
    let last = i;
    while (brace !== undefined && staves[last + 1]?.brace === brace) last += 1;
    const group = staves
      .slice(i, last + 1)
      .map(text)
      .join(' | ');
    out.push(last > i ? `{${group}}` : group);
    i = last + 1;
  }
  return out.join(' | ');
}

// ---- reading --------------------------------------------------------------------

interface AbcPitch extends AbcSlurs {
  pitch: number;
  accidental?: string;
  startTie?: unknown;
}
interface AbcKey {
  root?: string;
  acc?: string;
  mode?: string;
  accidentals?: { acc: string; note: string }[];
}
interface AbcElement extends AbcKey, AbcSlurs {
  el_type: string;
  startChar?: number;
  type?: string;
  duration?: number;
  pitches?: AbcPitch[];
  rest?: { type: string; text?: number };
  chord?: { name: string; position?: string }[];
  lyric?: { syllable: string; divider: string }[];
  decoration?: string[];
  gracenotes?: AbcPitch[];
  startTriplet?: number;
  tripletMultiplier?: number;
  tripletR?: number;
  startEnding?: string;
  endEnding?: boolean;
  value?: { num: string | number; den?: string | number }[];
}
interface AbcStaff {
  clef?: { type: string };
  key?: AbcKey;
  /** What its voices are called. */
  title?: string[];
  brace?: 'start' | 'continue' | 'end';
  voices: AbcElement[][];
}
interface AbcTune {
  /** What the library could not read. */
  warnings?: string[];
  lines?: { staff?: AbcStaff[] }[];
  metaText?: { title?: string; composer?: string; tempo?: SaidTempo };
  getMeterFraction?(): { num: number; den: number };
}

const ALTER: Readonly<Record<string, number>> = {
  sharp: 1,
  flat: -1,
  natural: 0,
  dblsharp: 2,
  dblflat: -2,
  quartersharp: 0.5,
  quarterflat: -0.5,
};

function readKey(key: AbcKey | undefined): SheetKey {
  const letter = (key?.root ?? 'C').toUpperCase() as Letter;
  const text = (key?.mode ?? '').toLowerCase();
  const mode: ModeName = text.startsWith('dor')
    ? 'dorian'
    : text.startsWith('phr')
      ? 'phrygian'
      : text.startsWith('lyd')
        ? 'lydian'
        : text.startsWith('mix')
          ? 'mixolydian'
          : text.startsWith('loc')
            ? 'locrian'
            : text === 'm' || text.startsWith('min') || text.startsWith('aeo')
              ? 'minor'
              : 'major';
  const alter = key?.acc === '#' ? 1 : key?.acc === 'b' ? -1 : 0;
  const named: SheetKey = {
    tonic: { letter: LETTERS.includes(letter) ? letter : 'C', alter },
    mode,
  };
  // The signs on the staff count for more than the name: some keys are written with signs of their own.
  const signs = (key?.accidentals ?? []).filter((a) => ALTER[a.acc]);
  const signature = signs.reduce((sum, a) => sum + Math.sign(ALTER[a.acc]!), 0);
  return signature === signatureOf(named) ? named : keyWith(signature, mode);
}

function readClef(type: string | undefined): SheetClef {
  if (type?.startsWith('bass')) return 'bass';
  return type === 'treble-8' ? 'treble-8' : 'treble';
}

function readMeter(el: AbcElement): Meter | null {
  if (el.type === 'common_time') return { num: 4, den: 4 };
  if (el.type === 'cut_time') return { num: 2, den: 2 };
  const first = el.value?.[0];
  const num = String(first?.num ?? '')
    .split('+')
    .reduce((sum, part) => sum + Number(part), 0);
  const den = Number(first?.den ?? 4);
  return num > 0 && den > 0 ? { num, den } : null;
}

/** What the voices of each staff are called, and which staves a brace holds together: they have one name. */
function readStaves(staves: readonly AbcStaff[]): { names: string[]; brace?: number }[] {
  const braces = bracesOf(staves);
  const all = staves.map(({ title = [] }, s) => {
    const names = title.map((name) => name.trim());
    const brace = braces[s];
    return brace === undefined ? { names } : { names, brace };
  });
  return all.map((one) => {
    if (one.brace === undefined) return one;
    const same = all.filter((other) => other.brace === one.brace);
    const name = same.flatMap((other) => other.names).find(Boolean) ?? '';
    return { ...one, names: staves.map(() => name) };
  });
}

/** One voice while it is being read. */
interface Reading {
  staff: number;
  name: string;
  brace?: number;
  clef: SheetClef;
  key: SheetKey;
  meter: Meter;
  bars: ReadBar[];
  now: ReadBar;
  altered: Map<number, number>;
  /** The notes that are held over into what comes next, by their place on the staff. */
  held: Map<number, number>;
  signs: Map<Letter, number>;
  /** How many notes of the triplet that was begun are still to come. */
  left: number;
  tuplet: Tuplet | null;
  /** How many curved lines have begun and not ended. */
  slurs: number;
}
interface ReadBar {
  events: SheetEvent[];
  /** Where each event stands in the text. */
  places: number[];
  key?: SheetKey;
  meter?: Meter;
  clef?: SheetClef;
  opens?: boolean;
  closes?: boolean;
  ending?: string;
  double?: boolean;
}

/** The separate tunes of a text: a file may hold a whole book of them. */
export function tunesIn(abc: string): string[] {
  const text = abc.replace(/\r\n?/g, '\n');
  const starts = [...text.matchAll(/^X:/gm)].map((m) => m.index);
  if (starts.length < 2) return [text];
  const head = text.slice(0, starts[0]);
  return starts.map((start, i) => head + text.slice(start, starts[i + 1]));
}

const parse = (abc: string): AbcTune | undefined =>
  (abcjs.parseOnly(abc.replace(/\r\n?/g, '\n')) as unknown as AbcTune[])[0];

/** Something in a text that the library could not read. Lines and columns are counted from 1. */
export interface Warning {
  line: number;
  column: number;
  /** The character it stopped at. */
  sign: string;
  /** What the library calls it. */
  fault: string;
}

export function warningsIn(abc: string): Warning[] {
  return (parse(abc)?.warnings ?? []).flatMap((text) => {
    // "Music Line:5:17: Unknown character ignored:  C D <span …>?</span> E"
    const found = /^Music Line:(\d+):(\d+): (.*?): {2}.*?<span[^>]*>(.*?)<\/span>/s.exec(text);
    if (!found) return [];
    const [, line, column, fault, sign] = found as unknown as string[];
    return [
      {
        line: Number(line),
        column: Number(column),
        fault: fault!,
        sign: sign === 'SPACE' ? ' ' : sign!,
      },
    ];
  });
}

/** Reads the first tune of an ABC text. Throws ScoreError when it holds no notes. */
export function readAbc(abc: string): Sheet {
  return readPlaced(abc).sheet;
}

/** The same, and where in the text each event stands, as the drawing library counts: places[voice][bar][event]. */
export function readPlaced(abc: string): { sheet: Sheet; places: number[][][] } {
  const tune = parse(abc);
  if (!tune) throw new ScoreError('No tune found in the text.');
  const opening = tune.getMeterFraction?.();
  const meter = { num: Number(opening?.num) || 4, den: Number(opening?.den) || 4 };
  const voices = new Map<string, Reading>();
  const staves = readStaves(tune.lines?.find((line) => line.staff)?.staff ?? []);

  for (const line of tune.lines ?? []) {
    line.staff?.forEach((staff, s) => {
      staff.voices.forEach((elements, v) => {
        const id = `${s}/${v}`;
        const key = readKey(staff.key);
        const clef = readClef(staff.clef?.type);
        let voice = voices.get(id);
        if (!voice) {
          const { names, brace } = staves[s] ?? { names: [] };
          voice = {
            staff: s,
            name: names[v] ?? '',
            ...(brace === undefined ? {} : { brace }),
            clef,
            key,
            meter,
            bars: [],
            now: { events: [], places: [] },
            altered: new Map(),
            held: new Map(),
            signs: signed(key),
            left: 0,
            slurs: 0,
            tuplet: null,
          };
          voices.set(id, voice);
        } else if (voice.now.events.length === 0) {
          // A new line names the key and clef again. What differs has changed in between.
          setKey(voice, key);
          if (clef !== clefNow(voice)) voice.now.clef = clef;
        }
        for (const el of elements) readElement(voice, el);
      });
    });
  }
  const read = [...voices.values()];
  // What the text itself says of its voices counts where it names them all.
  const said = partsIn(abc);
  const own = said.length === read.length ? said : [];
  for (const voice of read) {
    if (voice.now.events.length > 0) endBar(voice);
    // Whatever stands after the last bar, it is the end, unless the text says that the piece goes on.
    if (!isPartOfMore(abc)) delete voice.bars.at(-1)?.double;
  }
  if (!read.some((voice) => voice.bars.some((bar) => bar.events.some((e) => e.pitches.length))))
    throw new ScoreError('The text holds no notes.');

  const lead = read[0]!;
  const count = Math.max(...read.map((voice) => voice.bars.length));
  // What a tune opens with is said once, at its head, and not again as a change in the first bar.
  const { key: firstKey = lead.key, meter: firstMeter = meter } = lead.bars[0] ?? NO_BAR;
  const drums = drumsIn(abc);
  const paces = pacesIn(abc);
  const bars: SheetBar[] = Array.from({ length: count }, (_, b) => {
    const {
      events: _events,
      places: _places,
      clef: _clef,
      key,
      meter: beat,
      ...frame
    } = lead.bars[b] ?? NO_BAR;
    const clefs = read.map((voice) => voice.bars[b]?.clef);
    return {
      id: b,
      voices: read.map((voice) => voice.bars[b]?.events ?? []),
      ...frame,
      ...(b > 0 && key ? { key } : {}),
      ...(b > 0 && beat ? { meter: beat } : {}),
      ...(clefs.some(Boolean) ? { clefs } : {}),
      ...(drums[b]?.length ? { drums: drums[b] } : {}),
      ...(paces[b] ? { paces: paces[b] } : {}),
    };
  });
  const tempo = tempoIn(tune.metaText?.tempo, firstMeter);
  const mood = tune.metaText?.tempo?.preString?.trim();
  const ways = waysIn(abc);
  const sheet: Sheet = {
    title: tune.metaText?.title?.trim() ?? '',
    composer: tune.metaText?.composer?.trim() ?? '',
    meter: firstMeter,
    key: firstKey,
    ...(tempo ? { tempo } : {}),
    ...(mood ? { mood } : {}),
    voices: read.map(({ staff, clef, name, brace }, v) => ({
      staff,
      clef,
      ...own[v],
      name: name || (own[v]?.name ?? ''),
      ...(brace === undefined ? {} : { brace }),
    })),
    bars,
    ...(ways ? { ways } : {}),
  };
  return {
    sheet: withTaken(sheet, handIn(abc)),
    places: read.map((voice) => bars.map((_, b) => voice.bars[b]?.places ?? [])),
  };
}

const NO_BAR: ReadBar = { events: [], places: [] };

function clefNow(voice: Reading): SheetClef {
  for (let i = voice.bars.length - 1; i >= 0; i -= 1)
    if (voice.bars[i]!.clef) return voice.bars[i]!.clef!;
  return voice.clef;
}

function keyNow(voice: Reading): SheetKey {
  for (let i = voice.bars.length - 1; i >= 0; i -= 1)
    if (voice.bars[i]!.key) return voice.bars[i]!.key!;
  return voice.key;
}

function setKey(voice: Reading, key: SheetKey): void {
  voice.signs = signed(key);
  voice.altered.clear();
  if (sameKey(key, keyNow(voice))) delete voice.now.key;
  else voice.now.key = key;
}

function endBar(voice: Reading): void {
  voice.bars.push(voice.now);
  voice.now = { events: [], places: [] };
  voice.altered.clear();
}

function readElement(voice: Reading, el: AbcElement): void {
  if (el.el_type === 'key') setKey(voice, readKey(el));
  else if (el.el_type === 'clef') voice.now.clef = readClef(el.type);
  else if (el.el_type === 'meter') {
    const meter = readMeter(el);
    if (meter && !sameMeter(meter, voice.meter)) voice.now.meter = voice.meter = meter;
  } else if (el.el_type === 'bar') readBarLine(voice, el);
  else if (el.el_type === 'note') readNote(voice, el);
}

function readBarLine(voice: Reading, el: AbcElement): void {
  const type = el.type ?? '';
  const ended = voice.now.events.length > 0;
  if (ended) endBar(voice);
  const before = voice.bars.at(-1);
  if (before) {
    // (Some typists put "Fine" or "D.C." at the line behind the last note.)
    const last = ended ? before.events.pop() : undefined;
    if (last) before.events.push(withSigns(last, el));
    if (type === 'bar_right_repeat' || type === 'bar_dbl_repeat') before.closes = true;
    const bracketEnds = el.endEnding && el.startEnding === undefined && type !== 'bar_left_repeat';
    if ((ended && type === 'bar_thin_thin') || (bracketEnds && !before.closes))
      before.double = true;
  }
  if (type === 'bar_left_repeat' || type === 'bar_dbl_repeat') voice.now.opens = true;
  if (el.startEnding !== undefined) voice.now.ending = String(el.startEnding);
}

/** A note with what stands at the bar line behind it and sends whoever plays elsewhere. */
function withSigns(event: SheetEvent, { decoration = [], chord }: AbcElement): SheetEvent {
  const signs = decoration.filter((name) => /^(fine|D\.[CS]\.|dacapo|dacoda)/.test(name));
  const says = saysAt(chord);
  return {
    ...event,
    ...(signs.length ? { signs: `${event.signs ?? ''}${signs.map(signText).join('')}` } : {}),
    ...(says ? { says: event.says ? `${event.says}, ${says}` : says } : {}),
  };
}

/** Where a note stands, counted in white keys from middle C, as the drawing library counts. */
const placeOf = (p: SpelledNote) => (p.octave - 4) * 7 + LETTERS.indexOf(p.letter);

function readPitch(voice: Reading, p: AbcPitch, isSmall = false): SheetPitch {
  const letter = LETTERS[((p.pitch % 7) + 7) % 7]!;
  const octave = 4 + Math.floor(p.pitch / 7);
  const sign = p.accidental === undefined ? undefined : ALTER[p.accidental];
  if (sign !== undefined) voice.altered.set(p.pitch, sign);
  // A note held over a bar line keeps its sign without having it written again.
  const kept = sign === undefined && !isSmall ? voice.held.get(p.pitch) : undefined;
  const alter = kept ?? voice.altered.get(p.pitch) ?? voice.signs.get(letter) ?? 0;
  return { letter, alter, octave, ...(p.startTie ? { tie: true } : {}) };
}

/** A sign as it is typed. The dot of a short note is the only one here without a name between two strokes. */
const signText = (name: string) => (name === 'staccato' ? '.' : `!${name}!`);

/** A chord letter as it is typed. The drawing library puts printed signs into it. */
const typed = (chord: string) => chord.replace(/♯/g, '#').replace(/♭/g, 'b').trim();

function readNote(voice: Reading, el: AbcElement): void {
  if (el.rest?.type === 'spacer') return;
  if (el.rest?.type === 'multimeasure') {
    const count = Math.max(1, Number(el.rest.text ?? 1));
    for (let i = 0; i < count; i += 1) {
      for (const shape of shapesFor(meterTicks(voice.meter)))
        put(voice, { pitches: [], shape }, el);
      if (i < count - 1) endBar(voice);
    }
    return;
  }
  let opens = false;
  if (el.startTriplet && el.tripletMultiplier) {
    voice.left = el.tripletR ?? el.startTriplet;
    voice.tuplet = {
      n: el.startTriplet,
      of: Math.round(el.startTriplet * el.tripletMultiplier),
    };
    opens = true;
  }
  const tuplet = voice.left > 0 ? voice.tuplet : null;
  voice.left = Math.max(0, voice.left - 1);
  // The small notes come first, and a sign before one of them holds on like any other.
  const grace = el.gracenotes?.map((g) => readPitch(voice, g, true));
  const pitches = el.rest
    ? []
    : (el.pitches ?? [])
        .map((p) => readPitch(voice, p))
        .sort((a, b) => spelledToMidi(a) - spelledToMidi(b));
  voice.held = new Map(pitches.flatMap((p) => (p.tie ? [[placeOf(p), p.alter]] : [])));
  const chord = el.chord?.find((c) => !c.position || c.position === 'default')?.name;
  const says = saysAt(el.chord);
  voice.slurs = slursBehind(voice.slurs, el);
  const isOver = pitches.length > 0 && voice.slurs > 0;
  const lyric = el.lyric?.[0];
  const word = lyric?.syllable.trim();
  const shapes = shapesFor(Math.round((el.duration ?? 0) * TICKS_PER_WHOLE));
  shapes.forEach((shape, i) => {
    const last = i === shapes.length - 1;
    const event: SheetEvent = {
      pitches: last ? pitches : pitches.map((p) => ({ ...p, tie: true })),
      shape,
      ...(tuplet ? { tuplet: { ...tuplet } } : {}),
      ...(tuplet && opens && i === 0 ? { opens: true } : {}),
      ...(i === 0 && chord ? { chord: typed(chord) } : {}),
      ...(i === 0 && word ? { word, ...(lyric!.divider === '-' ? { joined: true } : {}) } : {}),
      ...(i === 0 && grace ? { grace } : {}),
      ...(i === 0 && el.decoration?.length ? { signs: el.decoration.map(signText).join('') } : {}),
      ...(isOver ? { over: true } : {}),
      ...(i === 0 && says ? { says } : {}),
      ...(el.rest?.type === 'invisible' ? { unseen: true } : {}),
    };
    put(voice, event, el);
  });
}

function put(voice: Reading, event: SheetEvent, el: AbcElement): void {
  voice.now.events.push(event);
  voice.now.places.push(el.startChar ?? 0);
}
