// Reads the files of MuseScore, the free notation program, as it saves them
// itself. They are its own page in XML: staff by staff, bar by bar, and in a
// bar one voice after the other. Files of version 2 mix the voices of a bar
// and say with every note which one it belongs to.

import { ACCENT, FIRM } from '../drums/kit';
import { spelledToMidi, type SpelledNote } from '../music/notes';
import { eachOnce } from '../score/asks';
import { HAIR, TICKS_PER_QUARTER, TICKS_PER_WHOLE } from '../score/score';
import {
  eventTicks,
  keyWith,
  meterTicks,
  nameAtFifth,
  type Meter,
  type Shape,
  type SheetClef,
  type SheetEvent,
  type SheetPitch,
  type Tuplet,
} from '../score/sheet';
import { spellOne } from '../score/spell';
import { FileTrouble, type FileSong, type Mark, type Placed } from './filesong';
import { lettersIn, type Loudness } from './loud';
import {
  barAt,
  beat,
  type Frame,
  hear,
  known,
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

export const isMuseScore = (root: Xml) => root.name === 'museScore';

/** C is number 14 when MuseScore counts note names in fifths. */
const C_NAME = 14;

/** Signs beside a note. Version 3 wraps the names in "artic...Above", version 2 has other ones for some. */
const SIGNS: readonly [RegExp, string][] = [
  [/^staccatissimo/i, '!wedge!'],
  [/^staccato$|staccato$|^portato$/i, '.'],
  [/^tenuto|tenuto$|^portato$/i, '!tenuto!'],
  [/^accent|^sforzato/i, '!accent!'],
  [/^marcato/i, '!marcato!'],
  [/^fermata/i, '!fermata!'],
  [/^trill$/i, '!trill!'],
  [/^(up|down)?mordent$/i, '!lowermordent!'],
  [/prall|^shorttrill$/i, '!uppermordent!'],
  [/^turn$/i, '!turn!'],
  [/^(reverseturn|turninverted)$/i, '!invertedturn!'],
  [/^upbow$/i, '!upbow!'],
  [/^downbow$/i, '!downbow!'],
];

/** One staff of the page and what it belongs to. */
interface Staff {
  part: PartReading;
  /** Which staff of its part, counted from 1. */
  number: number;
  shift: Shift;
  /** A staff of drums: its notes are strokes, and it says nothing about the key. */
  isKit?: boolean;
}

/** A place on a staff: a bar, and the ticks from its beginning. */
type Place = readonly [bar: number, at: number];
const isBefore = (a: Place, b: Place) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1] - HAIR);

/** What goes on from one bar of a staff to the next. */
interface Going {
  /** How many of its own notes this staff has in the time of what all staves count. */
  stretch: Tuplet;
  /** A bracket over the bars that are played the first time only: how many bars it has left. */
  bracket: number;
  /** Lines above or below the staff under which everything sounds one or two octaves away. */
  octaves: { from: Place; to?: Place; by: number; id: string }[];
  /** Wedges that have no end yet, by the names that an old file gives them. */
  wedges: Map<string, Loudness['wedges'][number]>;
  /** The same for curved lines. */
  slurs: Map<string, Slur>;
  /** Small notes that wait for the note they lead to, voice by voice. */
  small: Map<number, SpelledNote[]>;
}

/**
 * What version 4.80 writes in another way. A curve that holds a note stands under the note where it ends,
 * and names the one where it begins. All lines over several notes stand together behind the music.
 */
interface Behind {
  /** The names of the notes from which a curve leads on. */
  heldOn: ReadonlySet<string>;
  lines: readonly Xml[];
  /** Where each chord stands, by its name. */
  chords: Map<string, { part: PartReading; voice: string; spot: Place }>;
}

const tiesIn = (el: Xml): Xml[] => (el.name === 'Tie' ? [el] : el.children.flatMap(tiesIn));

const behind = (score: Xml, version: number): Behind => ({
  heldOn: new Set(version < 4.8 ? [] : tiesIn(score).map((tie) => textAt(tie, 'startElement'))),
  lines: child(score, 'SpannerMap')?.children ?? [],
  chords: new Map(),
});

/** `forWhat`: who plays, in the words of the library that the file is from. */
export function readMuseScore(root: Xml, forWhat = ''): FileSong {
  const score = child(root, 'Score');
  if (!score || !(Number(root.attrs.version) >= 2))
    throw new FileTrouble(
      'This file was saved by a very old MuseScore. Open it in a newer one, save it there, and try again.',
    );
  const frame = newFrame();
  const parts: PartReading[] = [];
  const staves: (Staff | null)[] = [];
  const kits: { kit: PartReading; part: PartReading }[] = [];
  childrenOf(score, 'Part').forEach((el, i) => {
    const instrument = child(el, 'Instrument');
    const name =
      textAt(el, 'trackName') || wordsIn(child(instrument, 'longName')) || `Part ${i + 1}`;
    const part = newPart(name.replace(/\s+/g, ' ').trim());
    const sound = Number(child(child(instrument, 'Channel'), 'program')?.attrs.value);
    if (Number.isInteger(sound) && sound >= 0 && sound < 128) part.program = sound;
    Object.assign(part, sungAs(textAt(instrument, 'instrumentId')));
    parts.push(part);
    const shift = {
      steps: numberAt(instrument, 'transposeDiatonic') ?? 0,
      semitones: numberAt(instrument, 'transposeChromatic') ?? 0,
    };
    childrenOf(el, 'Staff').forEach((staff, k) => {
      const group = child(staff, 'StaffType')?.attrs.group;
      const isDrums = group === 'percussion' || textAt(instrument, 'useDrumset') === '1';
      if (isDrums) part.drums = true;
      // A linked staff has the same notes once more, mostly as numbers on strings.
      const isCopy = child(staff, 'linkedTo') !== undefined && k > 0;
      // A staff of drums is read like any other, into a part that is never printed: where its
      // notes stand is all that is wanted of them, and a note's height there is the drum's number.
      const kit = isDrums && !isCopy ? newPart('') : null;
      if (kit) kits.push({ kit, part });
      staves.push(
        isCopy
          ? null
          : kit
            ? { part: kit, number: 1, shift: NO_SHIFT, isKit: true }
            : { part, number: k + 1, shift },
      );
      if (kit) return;
      if (group === 'tablature') part.tablature.add(k + 1);
      const clef = textAt(staff, 'defaultClef') || textAt(staff, 'defaultConcertClef');
      setClef(part, k + 1, 0, clefOf(clef));
    });
  });

  const music = childrenOf(score, 'Staff').map((staff) =>
    childrenOf(staff, 'Measure').filter((m) => !child(m, 'multiMeasureRest')),
  );
  const counts = readFrame(music, frame);
  const newer = behind(score, Number(root.attrs.version));
  const placeOf = (tick: number): Place => {
    const b = Math.max(
      0,
      counts.findLastIndex(({ start }) => start <= tick + HAIR),
    );
    return [b, tick - (counts[b]?.start ?? 0)];
  };
  // Staves may have keys of their own. The first one that has a key says it for all.
  const keyed = music.findIndex(
    (measures, s) =>
      staves[s] &&
      !staves[s].isKit &&
      measures.some((m) => insideOf(m).some((el) => el.name === 'KeySig')),
  );
  music.forEach((measures, s) => {
    const staff = staves[s];
    if (!staff) return;
    const going: Going = {
      stretch: { n: 1, of: 1 },
      bracket: 0,
      octaves: [],
      wedges: new Map(),
      slurs: new Map(),
      small: new Map(),
    };
    for (const line of newer.lines) {
      const from = lengthIn(child(line, 'startTick'));
      const lasts = lengthIn(child(line, 'ticks'));
      if (Math.floor((numberAt(line, 'track') ?? 0) / 4) !== s || !lasts) continue;
      const [begins, ends] = [placeOf(from ?? 0), placeOf((from ?? 0) + lasts)];
      if (line.name === 'Ottava') octaves(line, '', begins, ends, going);
      if (line.name === 'HairPin') hairpin(line, '', begins, ends, staff, going);
    }
    measures.forEach((measure, b) => {
      const sign = signOf(measure);
      if (sign) going.stretch = stretchIn(sign);
      const ratio = quotient(going.stretch, counts[b]!.stretch);
      const voices = childrenOf(measure, 'voice').map((voice) => voice.children);
      const lines = voices.length ? voices : [measure.children];
      lines.forEach((line, v) =>
        readLine(line, {
          own: voices.length ? v : null,
          b,
          staff,
          going,
          ratio,
          count: counts[b]!,
          frame,
          isFirst: s === 0,
          saysKey: s === keyed,
          newer,
        }),
      );
      if (s === 0) closeBracket(b, going, frame);
    });
    moveOctaves(staff, going);
  });
  for (const line of newer.lines.filter(({ name }) => name === 'Slur')) {
    const from = newer.chords.get(textAt(line, 'startElement'));
    const to = newer.chords.get(textAt(line, 'endElement'));
    if (from && to) from.part.slurs.push({ voice: from.voice, from: from.spot, to: to.spot });
  }
  for (const { kit, part } of kits)
    for (const { bars } of kit.voices.values())
      for (const [b, list] of bars)
        for (const { at, event } of list)
          for (const pitch of event.pitches) {
            const strokes = rollOf(at, eventTicks(event), event.shape, event.signs);
            // A note that a curve leads onto is the same stroke still, or the same roll.
            if (kit.held.has(pitch) && strokes.length < 2) continue;
            const loud = /!accent!|!marcato!/.test(event.signs ?? '') ? ACCENT : FIRM;
            for (const one of strokes)
              beat(part, b, { at: Math.round(one), key: spelledToMidi(pitch), loud });
          }
  return putTogether(parts, frame, namesIn(score), forWhat);
}

function namesIn(score: Xml): { title: string; composer: string } {
  const about = (name: string) =>
    childrenOf(score, 'metaTag')
      .find((t) => t.attrs.name === name)
      ?.text.trim() ?? '';
  const boxes = childrenOf(score, 'Staff').flatMap((staff) => childrenOf(staff, 'VBox'));
  const printed = (style: RegExp) =>
    wordsIn(
      child(
        boxes.flatMap((box) => childrenOf(box, 'Text')).find((t) => style.test(textAt(t, 'style'))),
        'text',
      ),
    );
  return {
    title: about('movementTitle') || printed(/^title$/i) || about('workTitle'),
    composer: about('composer') || printed(/^composer$/i),
  };
}

/** The bow that joins two syllables, and two signs that send whoever plays elsewhere. */
const SPOKEN = [
  [/elision/i, '\u203f'],
  [/^segno/, '\ue047'],
  [/^coda/, '\ue048'],
] as const;

/** All words inside an element, those of its children at their places. */
function wordsIn(node: Xml | undefined): string {
  if (!node) return '';
  let out = '';
  let from = 0;
  for (const inner of node.children) {
    out += node.text.slice(from, inner.at);
    // A sign by its name. Few of them mean something in words.
    const sign = SPOKEN.find(([name]) => name.test(inner.text));
    out += inner.name === 'sym' ? (sign?.[1] ?? '') : wordsIn(inner);
    from = inner.at;
  }
  return (out + node.text.slice(from)).trim();
}

// ---- what holds for all staves ---------------------------------------------------

/** "3/4" as ticks. */
function ticksOf(fraction: string): number | undefined {
  const [over, under] = fraction.trim().split('/');
  const ticks = (Number(over) / Number(under ?? 1)) * TICKS_PER_WHOLE;
  return Number.isFinite(ticks) ? Math.round(ticks) : undefined;
}

/** The length an element holds. Version 2 has it as `z="3" n="4"`. */
const lengthIn = (el: Xml | undefined): number | undefined =>
  el && ticksOf(el.attrs.z && el.attrs.n ? `${el.attrs.z}/${el.attrs.n}` : el.text);

/** The elements of a bar, whatever voice they are in. */
const insideOf = (measure: Xml): Xml[] =>
  measure.children.flatMap((el) => (el.name === 'voice' ? el.children : [el]));

/** The time signature a bar begins with. One further on only announces that of the next bar. */
function signOf(measure: Xml): Xml | undefined {
  const all = insideOf(measure);
  const end = all.findIndex((el) => /^(Chord|Rest|location)$/.test(el.name));
  return all.slice(0, end < 0 ? undefined : end).find((el) => el.name === 'TimeSig');
}

const isBracket = (el: Xml) =>
  el.name === 'Volta' || (el.name === 'Spanner' && el.attrs.type === 'Volta');

/** A staff that counts for itself, such as 12/8 beside 4/4, says how: three of its notes in the time of two. */
const stretchIn = (sign: Xml): Tuplet => ({
  n: numberAt(sign, 'stretchN') ?? 1,
  of: numberAt(sign, 'stretchD') ?? 1,
});

const quotient = (a: Tuplet, b: Tuplet): Tuplet => ({ n: a.n * b.of, of: a.of * b.n });
const times = (ticks: number, by: Tuplet) => Math.round((ticks * by.n) / by.of);

/** How the first staff counts in a bar, and where the bar begins in the ticks that all staves share. */
interface Count {
  stretch: Tuplet;
  start: number;
}

/**
 * Time signatures, lengths of bars, repeats and jumps. All of it goes by the
 * first staff, which has the tune in most songs.
 */
function readFrame(music: readonly (readonly Xml[])[], frame: Frame): Count[] {
  const count = Math.max(0, ...music.map((measures) => measures.length));
  const counts: Count[] = [];
  let start = 0;
  let meter: Meter = { num: 4, den: 4 };
  let stretch: Tuplet = { n: 1, of: 1 };
  for (let b = 0; b < count; b += 1) {
    const bar = barAt(frame, b);
    const first = music[0]![b];
    const sign = first && signOf(first);
    const num = numberAt(sign, 'sigN') ?? 0;
    const den = numberAt(sign, 'sigD') ?? 0;
    if (sign && num > 0 && den > 0) {
      meter = { num, den };
      stretch = stretchIn(sign);
      setMeter(frame, b, meter);
    }
    counts.push({ stretch, start });
    const given = first?.attrs.len && ticksOf(first.attrs.len);
    frame.lengths[b] = given ? times(given, stretch) : meterTicks(meter);
    start += given || (meterTicks(meter) * stretch.of) / stretch.n;
    if (child(first, 'startRepeat')) bar.opens = true;
    if (child(first, 'endRepeat')) bar.closes = true;
    for (const el of [...childrenOf(first, 'Marker'), ...childrenOf(first, 'Jump')]) {
      const label = textAt(el, 'label');
      const says = wordsIn(child(el, 'text'));
      const its = sending(says) ?? { ...meantBy(el, label), ...(says ? { says } : {}) };
      // (What the program calls "coda" is where one leaves for it. It is itself its "codab".)
      const isEnd = el.name === 'Jump' || label === 'fine' || label === 'coda';
      frame.marks.push({ bar: b, at: isEnd ? frame.lengths[b]! : 0, ...its });
    }
  }
  return counts;
}

/** What a sign, or an order to go elsewhere, means to the program, whatever words somebody gave it. */
function meantBy(el: Xml, label: string): Pick<Mark, 'says' | 'signs'> {
  if (el.name === 'Jump') {
    const until = { fine: ' al Fine', coda: ' al Coda' }[textAt(el, 'playUntil')] ?? '';
    return { says: `${textAt(el, 'jumpTo') === 'start' ? 'D.C.' : 'D.S.'}${until}` };
  }
  if (label === 'fine') return { says: 'Fine' };
  const [sign] = /segno|coda/i.exec(label) ?? [];
  return sign ? { signs: `!${sign.toLowerCase()}!` } : {};
}

function clefOf(name: string): SheetClef {
  if (/^F|^C[45]/.test(name)) return 'bass';
  return /^G8vb/.test(name) ? 'treble-8' : 'treble';
}

// ---- one bar of one staff ----------------------------------------------------------

/** Where a line of elements stands. */
interface Where {
  /** Its voice, or null where the voices of a bar are mixed and every element names its own. */
  own: number | null;
  b: number;
  staff: Staff;
  going: Going;
  /** How many of its notes there are in the time of the first staff's. */
  ratio: Tuplet;
  count: Count;
  frame: Frame;
  isFirst: boolean;
  /** This staff gives the key for the whole song. */
  saysKey: boolean;
  newer: Behind;
}

function readLine(elements: readonly Xml[], where: Where): void {
  const { own, b, staff, going, ratio, count, frame, isFirst, saysKey, newer } = where;
  const { part, shift } = staff;
  let at = 0;
  /** Groups of three in the time of two and the like, one inside the other. */
  const open: Tuplet[] = [];
  const named = new Map<string, Tuplet>();
  const { small } = going;
  /** Small notes that are played after their note. In the file they stand before it, the last one first. */
  let after: SpelledNote[] = [];
  const before = new Map<number, Placed>();
  /** Notes that are to take turns with the next one, by their voices. */
  const turning = new Map<number, Turning>();
  let above = '';

  const together = (ratios: readonly Tuplet[]): Tuplet | undefined => {
    const n = ratios.reduce((all, r) => all * r.n, ratio.n);
    const of = ratios.reduce((all, r) => all * r.of, ratio.of);
    return n === of ? undefined : { n, of };
  };
  const tupletOf = (el: Xml): Tuplet | undefined => {
    if (own !== null) return together(open);
    const group = named.get(textAt(el, 'Tuplet'));
    return together(group ? [group] : []);
  };

  const put = (el: Xml, isRest: boolean) => {
    const voice = own ?? (numberAt(el, 'track') ?? 0) % 4;
    const number = staff.number + (numberAt(el, 'staffMove') ?? numberAt(el, 'move') ?? 0);
    const base = SHAPES[textAt(el, 'durationType')];
    const dots = Math.min(2, numberAt(el, 'dots') ?? 0) as 0 | 1 | 2;
    const shape: Shape | undefined = base && { base, dots };
    const pitches = isRest ? [] : pitchesOf(el, part, newer);
    const little = el.children.find((c) => GRACE.test(c.name))?.name;
    if (little) {
      const notes = pitches.map(withoutTie);
      if (little.endsWith('after')) after.unshift(...notes);
      else small.set(voice, [...(small.get(voice) ?? []), ...notes]);
      return;
    }
    const tuplet = tupletOf(el);
    const length = lengthIn(child(el, 'duration'));
    const { n, of } = tuplet ?? { n: 1, of: 1 };
    const given = length && Math.round((length * of) / n);
    // Two notes that take turns are both printed as long as they last together.
    const read = shape && { shape, ...(tuplet ? { tuplet } : {}) };
    const ticks = given ?? (read ? eventTicks(read) : 0);
    const isAsPrinted = read && Math.abs(eventTicks(read) - ticks) <= HAIR;
    const shapes = isAsPrinted ? [read] : plainShapes(ticks);
    const start = at;
    at += ticks;
    const isHidden = textAt(el, 'visible') === '0';
    const isCue = textAt(el, 'small') === '1' && !pitches.length;
    if (ticks <= HAIR || isCue || (!isRest && !pitches.length)) return;
    const signs = `${above}${isRest ? '' : signsOf(el)}`;
    above = '';
    const grace = small.get(voice);
    small.delete(voice);
    if (after.length) small.set(voice, after);
    after = [];
    const whole: SheetEvent = {
      pitches,
      shape: { base: 4, dots: 0 },
      ...(isRest && isHidden ? { unseen: true } : {}),
      ...(grace && !isRest ? { grace } : {}),
      ...(isRest ? {} : wordOf(el)),
      ...(signs ? { signs } : {}),
    };
    // A voice may wander to the staff below, where others have the same number.
    const list = placesOf(part, Math.max(1, number), `${staff.number}.${voice + 1}`, b);
    place(part, list, start, whole, shapes);
    before.set(voice, list.at(-1)!);
    const id = `${Math.max(1, number)}/${staff.number}.${voice + 1}`;
    const name = textAt(el, 'eid');
    if (name) newer.chords.set(name, { part, voice: id, spot: [b, start] });
    const first = turning.get(voice);
    turning.delete(voice);
    if (first) part.turns.push({ ...first, other: { voice: id, spot: [b, start] } });
    const strokes = strokesOf(el, 'c');
    if (strokes && shape)
      turning.set(voice, { voice: id, spot: [b, start], printed: shape, strokes });
    for (const line of childrenOf(el, 'Spanner')) {
      const far = line.attrs.type === 'Slur' && child(child(line, 'next'), 'location');
      if (!far) continue;
      const to: Place = [
        b + (numberAt(far, 'measures') ?? 0),
        start + (lengthIn(child(far, 'fractions')) ?? 0),
      ];
      part.slurs.push({ voice: id, from: [b, start], to });
    }
    // Older files say at its other end that it ends there.
    for (const { attrs } of childrenOf(el, 'Slur')) {
      const name = attrs.number ?? attrs.id ?? '';
      if (attrs.type === 'start') {
        const slur: Slur = { voice: id, from: [b, start] };
        part.slurs.push(slur);
        going.slurs.set(name, slur);
      } else if (going.slurs.has(name)) going.slurs.get(name)!.to = [b, start];
    }
  };

  /** Words at a place. The first ones for the speed stand beside its number. */
  const words = (el: Xml, text: string, isFast: boolean) => {
    if (textAt(el, 'visible') === '0') return;
    if (isFast && isFirst && b === 0 && at <= HAIR && !frame.mood) {
      const { says } = meaning(text);
      if (says) frame.mood = says;
    } else hear(part, frame, staff.number, [b, at], text);
  };

  for (const el of elements) {
    switch (el.name) {
      case 'Chord':
      case 'Rest':
        put(el, el.name === 'Rest');
        break;
      case 'Tuplet': {
        const group = { n: numberAt(el, 'actualNotes') ?? 1, of: numberAt(el, 'normalNotes') ?? 1 };
        if (own !== null) open.push(group);
        else {
          const outer = named.get(textAt(el, 'Tuplet'));
          named.set(
            el.attrs.id ?? '',
            outer ? { n: outer.n * group.n, of: outer.of * group.of } : group,
          );
        }
        break;
      }
      case 'endTuplet':
        open.pop();
        break;
      case 'location':
        at += times(lengthIn(child(el, 'fractions')) ?? 0, count.stretch);
        break;
      case 'tick': {
        // Counted from the very beginning, 480 to a quarter.
        const place = Math.round((Number(el.text) / 480) * TICKS_PER_QUARTER);
        at = times(place - count.start, count.stretch);
        break;
      }
      case 'Clef':
        if (!own)
          setClef(part, staff.number, at > HAIR ? b + 1 : b, clefOf(textAt(el, 'concertClefType')));
        break;
      case 'KeySig': {
        const concert = numberAt(el, 'concertKey');
        const written = concert ?? numberAt(el, 'accidental');
        if (written === undefined || !saysKey) break;
        const mode = textAt(el, 'mode') === 'minor' ? 'minor' : 'major';
        const fifths = soundingFifths(written, concert === undefined ? shift : NO_SHIFT);
        setKey(frame, at > HAIR ? b + 1 : b, keyWith(fifths, mode));
        break;
      }
      case 'Tempo': {
        const perSecond = numberAt(el, 'tempo');
        if (perSecond) frame.speeds.push({ bar: b, at, quarters: perSecond * 60 });
        // (Behind the words stands the number, as a note and what it is worth.)
        words(el, wordsIn(child(el, 'text')).replace(/\W*=.*$/, ''), true);
        break;
      }
      case 'Fermata':
        above += '!fermata!';
        break;
      case 'Breath': {
        const last = before.get(own ?? 0);
        const kind = `${textAt(el, 'subtype')}${textAt(el, 'symbol')}`;
        if (last && textAt(el, 'visible') !== '0' && !/caesura|[23]/i.test(kind))
          last.event = { ...last.event, signs: `${last.event.signs ?? ''}!breath!` };
        break;
      }
      case 'Harmony': {
        const chord = chordIn(el, shift);
        if (chord) frame.marks.push({ bar: b, at: Math.max(0, at), chord });
        break;
      }
      case 'BarLine':
        if (isFirst && textAt(el, 'subtype') === 'double') frame.bars[b]!.double = true;
        break;
      case 'Trill':
        if (/^(trill)?$/.test(textAt(el, 'subtype'))) above += '!trill!';
        break;
      case 'Spanner':
        if (el.attrs.type === 'Trill' && child(el, 'next')) {
          if (/^(trill)?$/.test(textAt(el, 'Trill', 'subtype'))) above += '!trill!';
        } else if (/^(Ottava|HairPin)$/.test(el.attrs.type ?? '') && child(el, 'next')) {
          const far = child(child(el, 'next'), 'location');
          const bars = numberAt(far, 'measures') ?? 0;
          const ticks = lengthIn(child(far, 'fractions')) ?? 0;
          const end: Place = [b + bars, at + ticks];
          if (el.attrs.type === 'Ottava') octaves(child(el, 'Ottava'), '', [b, at], end, going);
          else hairpin(child(el, 'HairPin'), '', [b, at], end, staff, going);
        } else if (isBracket(el) && isFirst) bracket(el, b, going, frame);
        break;
      case 'Dynamic': {
        const names = lettersIn(textAt(el, 'subtype'));
        if (names.length) part.loud.letters.push({ staff: staff.number, spot: [b, at], names });
        break;
      }
      case 'HairPin':
        hairpin(el, el.attrs.id ?? '', [b, at], undefined, staff, going);
        break;
      case 'StaffText':
      case 'SystemText':
      case 'Expression': {
        const text = wordsIn(child(el, 'text'));
        words(el, text, isSpeed(text));
        break;
      }
      case 'Volta':
        if (isFirst) bracket(el, b, going, frame);
        break;
      case 'Ottava':
        octaves(el, el.attrs.id ?? '', [b, at], undefined, going);
        break;
      case 'endSpanner': {
        const line =
          going.octaves.find((o) => o.id === el.attrs.id && !o.to) ??
          going.wedges.get(el.attrs.id ?? '');
        if (line) line.to = [b, at];
        break;
      }
    }
  }
}

const GRACE = /^(acciaccatura|appoggiatura|grace(4|8|16|32)(after)?)$/;

const withoutTie = ({ letter, alter, octave }: SheetPitch): SpelledNote => ({
  letter,
  alter,
  octave,
});

const OCTAVES: Readonly<Record<string, number>> = {
  '8va': 1,
  '8vb': -1,
  '15ma': 2,
  '15mb': -2,
  '22ma': 3,
  '22mb': -3,
};

function octaves(
  el: Xml | undefined,
  id: string,
  from: Place,
  to: Place | undefined,
  going: Going,
): void {
  const by = OCTAVES[textAt(el, 'subtype')];
  if (by) going.octaves.push({ from, by, id, ...(to ? { to } : {}) });
}

/** A wedge, or a line of dashes behind "cresc.": the odd kinds get softer. */
function hairpin(
  el: Xml | undefined,
  id: string,
  from: Place,
  to: Place | undefined,
  { part, number }: Staff,
  going: Going,
): void {
  const grows = Number(textAt(el, 'subtype') || 0) % 2 === 0;
  const wedge = { staff: number, grows, from, ...(to ? { to } : {}) };
  part.loud.wedges.push(wedge);
  if (id) going.wedges.set(id, wedge);
}

/** The file has the notes as the page has them. Under a line with "8va" they sound an octave higher. */
function moveOctaves({ part, number }: Staff, going: Going): void {
  if (!going.octaves.length) return;
  for (const [id, voice] of part.voices) {
    if (!id.split('/')[1]!.startsWith(`${number}.`)) continue;
    for (const [b, places] of voice.bars)
      for (const placed of places) {
        const here: Place = [b, placed.at];
        for (const { from, to, by } of going.octaves) {
          if (isBefore(here, from) || (to && !isBefore(here, to))) continue;
          const moved = <T extends SpelledNote>(note: T): T =>
            known(part, note, { ...note, octave: note.octave + by });
          const { event } = placed;
          placed.event = {
            ...event,
            pitches: event.pitches.map(moved),
            ...(event.grace ? { grace: event.grace.map(moved) } : {}),
          };
        }
      }
  }
}

function closeBracket(b: number, going: Going, frame: Frame): void {
  if (going.bracket === 0) return;
  going.bracket -= 1;
  if (going.bracket === 0 && !frame.bars[b]!.closes) frame.bars[b]!.double = true;
}

/** A bracket over the bars of one time through. */
function bracket(el: Xml, b: number, going: Going, frame: Frame): void {
  const about = el.name === 'Volta' ? el : child(el, 'Volta');
  if (el.name === 'Spanner' && !child(el, 'next')) return;
  const numbers = textAt(about, 'endings').replace(/\s+/g, '');
  if (!/^\d+([,-]\d+)*$/.test(numbers)) return;
  frame.bars[b]!.ending = numbers;
  const far = child(child(el, 'next'), 'location');
  // It may end inside a bar: that of the last note.
  const isInside = textAt(far, 'fractions') !== '';
  going.bracket = Math.max(1, (numberAt(far, 'measures') ?? 0) + (isInside ? 1 : 0));
}

function pitchesOf(el: Xml, part: PartReading, { heldOn }: Behind): SheetPitch[] {
  const out: SheetPitch[] = [];
  for (const note of childrenOf(el, 'Note')) {
    const midi = numberAt(note, 'pitch');
    const isSmall = textAt(note, 'small') === '1' || textAt(el, 'small') === '1';
    const isCue = isSmall && textAt(note, 'play') === '0';
    if (midi === undefined || isCue) continue;
    const ties = childrenOf(note, 'Spanner').filter((s) => s.attrs.type === 'Tie');
    const tie = child(note, 'Tie');
    const isItsEnd = child(tie, 'endElement') !== undefined;
    const begins =
      (tie && !isItsEnd) || ties.some((t) => child(t, 'next')) || heldOn.has(textAt(note, 'eid'));
    const ends =
      isItsEnd || child(note, 'endSpanner') !== undefined || ties.some((t) => child(t, 'prev'));
    const pitch: SheetPitch = {
      ...spelledAs(midi, numberAt(note, 'tpc')),
      ...(begins ? { tie: true } : {}),
    };
    if (ends) part.held.add(pitch);
    if (textAt(note, 'visible') === '0') part.hidden.add(pitch);
    if (!out.some((p) => soundOf(p) === midi)) out.push(pitch);
  }
  return out.sort((x, y) => soundOf(x) - soundOf(y));
}

const IN_OCTAVE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
const soundOf = (p: SpelledNote) => 12 * (p.octave + 1) + IN_OCTAVE[p.letter] + p.alter;

/** The name the file gives to a sounding note. */
function spelledAs(midi: number, name: number | undefined): SpelledNote {
  if (name === undefined) return spellOne(midi, keyWith(0, 'major'));
  const { letter, alter } = nameAtFifth(name - C_NAME);
  const octave = (midi - alter - IN_OCTAVE[letter]) / 12 - 1;
  return Number.isInteger(octave) ? { letter, alter, octave } : spellOne(midi, keyWith(0, 'major'));
}

function wordOf(el: Xml): { word?: string; joined?: boolean } {
  const verses = childrenOf(el, 'Lyrics').filter((l) => syllable(wordsIn(child(l, 'text'))));
  const first = verses.sort((a, b) => (numberAt(a, 'no') ?? 0) - (numberAt(b, 'no') ?? 0))[0];
  if (!first) return {};
  const goesOn = ['begin', 'middle'].includes(textAt(first, 'syllabic'));
  return { word: syllable(wordsIn(child(first, 'text'))), ...(goesOn ? { joined: true } : {}) };
}

/** Strokes through a stem ("r8" is one of them, "r16" are two), or between it and the next one ("c8"). */
function strokesOf(el: Xml, kind: 'r' | 'c'): number {
  const names = ['Tremolo', 'TremoloSingleChord', 'TremoloTwoChord'];
  const said = names.map((name) => textAt(child(el, name), 'subtype')).join('');
  const [, one, many] = /^([rc])(8|16|32|64)$/.exec(said) ?? [];
  return one === kind ? Math.log2(Number(many)) - 2 : 0;
}

function signsOf(el: Xml): string {
  const out: string[] = [];
  // (Ornaments have an element of their own since version 4.)
  for (const sign of [...childrenOf(el, 'Articulation'), ...childrenOf(el, 'Ornament')]) {
    const name = textAt(sign, 'subtype')
      .replace(/^(artic|ornament|strings)/, '')
      .replace(/(Above|Below)$/, '');
    for (const [test, written] of SIGNS) if (test.test(name)) out.push(written);
  }
  if (child(el, 'Arpeggio')) out.push('!arpeggio!');
  const strokes = strokesOf(el, 'r');
  if (strokes) out.push(`!${'/'.repeat(strokes)}!`);
  for (const note of childrenOf(el, 'Note'))
    for (const finger of childrenOf(note, 'Fingering')) {
      if (/string/i.test(textAt(finger, 'style'))) continue;
      const text = wordsIn(child(finger, 'text'));
      if (/^[0-5]$/.test(text)) out.push(`!${text}!`);
    }
  return eachOnce(out).join('');
}

/** A chord letter. Newer files put what it says one level deeper. */
function chordIn(el: Xml, shift: Shift): string | null {
  const about = child(el, 'harmonyInfo') ?? el;
  const root = numberAt(about, 'root');
  if (root === undefined || textAt(el, 'visible') === '0') return null;
  const named = (name: number) => {
    const fifths = name - C_NAME + 7 * shift.semitones - 12 * shift.steps;
    const { letter, alter } = nameAtFifth(fifths);
    return `${letter}${alter > 0 ? '#'.repeat(alter) : 'b'.repeat(-alter)}`;
  };
  const bass = numberAt(about, 'base') ?? numberAt(about, 'bass');
  return `${named(root)}${textAt(about, 'name')}${bass === undefined ? '' : `/${named(bass)}`}`;
}
