// From sound to page. A key that was pressed has a number and a length. A
// printed note has a name, a shape, and curved lines where one shape is not
// enough. This is the step from the first to the second.

import { LETTER_SEMITONES, LETTERS, type Letter, type SpelledNote } from '../music/notes';
import { HAIR, TICKS_PER_QUARTER, TICKS_PER_WHOLE, beatTicksFor } from './score';
import {
  BASES,
  fifthsOf,
  meterTicks,
  nameAtFifth,
  shapeTicks,
  signatureOf,
  type Meter,
  type Shape,
  type SheetEvent,
  type SheetKey,
  type SheetPitch,
  type Tuplet,
} from './sheet';

// ---- lengths ----------------------------------------------------------------

/** Every shape there is, from the longest to the shortest. */
const SHAPES: readonly { shape: Shape; ticks: number }[] = BASES.flatMap((base) =>
  ([0, 1, 2] as const).map((dots) => ({
    shape: { base, dots },
    ticks: shapeTicks({ base, dots }),
  })),
).sort((a, b) => b.ticks - a.ticks);

/** The shape that lasts exactly this long, with no more than `dots` dots, or null. */
export function shapeOf(ticks: number, dots: 0 | 1 | 2 = 2): Shape | null {
  const found = SHAPES.find((s) => Math.abs(s.ticks - ticks) <= HAIR && s.shape.dots <= dots);
  return found?.shape ?? null;
}

/** A length as shapes to be tied together: as few as will do, the longest first. */
export function shapesFor(ticks: number): Shape[] {
  const out: Shape[] = [];
  let left = ticks;
  while (left > HAIR) {
    const next = SHAPES.find((s) => s.ticks <= left + HAIR);
    if (!next) break;
    out.push(next.shape);
    left -= next.ticks;
  }
  return out;
}

/**
 * How strongly a place in a bar is felt: 0 is where the bar begins, 1 the half
 * of a bar of four beats, 2 a beat, 3 half a beat, and so on. A bar of three
 * beats has no half.
 */
export function strengthAt(position: number, meter: Meter): number {
  const beat = beatTicksFor(meter);
  const on = (unit: number) => {
    const times = position / unit;
    return Math.abs(times - Math.round(times)) * unit <= HAIR;
  };
  const beats = Math.round(meterTicks(meter) / beat);
  if (on(meterTicks(meter))) return 0;
  if (beats % 2 === 0 && beats > 2 && on(meterTicks(meter) / 2)) return 1;
  if (on(beat)) return 2;
  // A beat of three, as in 6/8, falls into thirds first. They stand further below the beat than
  // halves do: nothing that begins on one is held over the next beat without a cut.
  const three = beatIsThree(meter);
  let unit = three ? beat / 3 : beat / 2;
  for (let level = three ? 4 : 3; level < 10; level += 1) {
    if (on(unit)) return level;
    unit /= 2;
  }
  return 10;
}

export function beatIsThree(meter: Meter): boolean {
  return Math.abs(beatTicksFor(meter) / (TICKS_PER_WHOLE / meter.den) - 3) < 0.01;
}

/** The places strictly inside a stretch of a bar, with how strongly each is felt. */
function placesInside(from: number, to: number, meter: Meter): { at: number; level: number }[] {
  const step = TICKS_PER_WHOLE / 64;
  const out: { at: number; level: number }[] = [];
  for (let at = (Math.floor(from / step + 0.001) + 1) * step; at < to - HAIR; at += step)
    if (at > from + HAIR) out.push({ at, level: strengthAt(at, meter) });
  return out;
}

/**
 * A length that begins at a place in a bar, as shapes to be tied. A note may
 * run over one place that is felt a step more strongly than its own beginning,
 * as in "short long short". Over a stronger one, or a second one, it is cut
 * there, so that the eye finds the beats. A rest is cut at every stronger
 * place, and has a dot only where the beats are dotted themselves.
 */
export function cutAt(from: number, ticks: number, meter: Meter, rest = false): Shape[] {
  const inside = placesInside(from, from + ticks, meter);
  const start = strengthAt(from, meter);
  const stronger = inside.filter((place) => place.level < start);
  const shape = shapeOf(ticks, rest && !beatIsThree(meter) ? 0 : 1);
  const reads =
    stronger.length === 0 || (!rest && stronger.length === 1 && stronger[0]!.level === start - 1);
  if (shape && reads) return [shape];
  if (inside.length === 0) return shapesFor(ticks);
  const cut = inside.reduce((best, place) => (place.level < best.level ? place : best));
  return [
    ...cutAt(from, cut.at - from, meter, rest),
    ...cutAt(cut.at, from + ticks - cut.at, meter, rest),
  ];
}

/**
 * Where in a full bar one begins that is shorter or longer than its time says. The notes before a
 * full bar are counted from its end. Any other bar, such as the last one of a repeated part, is
 * counted from its beginning, unless that puts fewer notes on beats: `starts` are the places in it
 * where something begins.
 */
export function countedFrom(
  length: number,
  meter: Meter,
  isPickup: boolean,
  starts: readonly number[],
): number {
  const full = meterTicks(meter);
  const fromEnd = Math.ceil((length - HAIR) / full) * full - length;
  if (length <= HAIR || fromEnd <= HAIR) return 0;
  if (isPickup) return fromEnd;
  const beat = beatTicksFor(meter);
  const onBeats = (place: number) =>
    starts.filter((at) => {
      const times = (place + at) / beat;
      return Math.abs(times - Math.round(times)) * beat < TICKS_PER_QUARTER / 32;
    }).length;
  return onBeats(fromEnd) > onBeats(0) ? fromEnd : 0;
}

/** Whether a bar is the notes before a full one: the first of a piece, or one that makes up for a short one before it. */
export function isPickup(length: number, meter: Meter, before: number | undefined): boolean {
  const full = meterTicks(meter);
  if (length > full - HAIR) return false;
  return before === undefined || (before < full - HAIR && Math.abs(before + length - full) <= HAIR);
}

// ---- one voice of a bar -------------------------------------------------------

/** What sounds in one voice at a time: a note, a chord, or nothing. */
export interface Stretch {
  /** In ticks from the beginning of the bar. */
  start: number;
  ticks: number;
  pitches: readonly SpelledNote[];
  /** It goes on in the next bar. */
  held?: boolean;
  chord?: string;
}

/** A part of a bar that is counted in threes, fives, sevens or nines although the beat is not. */
interface Window {
  from: number;
  to: number;
  tuplet: Tuplet;
}

const near = (a: number, b: number) => Math.abs(a - b) <= HAIR;
/** Every place that halving reaches is a multiple of this one. */
const SMALLEST = TICKS_PER_WHOLE / 128;

const GROUPS: readonly Tuplet[] = [
  { n: 3, of: 2 },
  { n: 5, of: 4 },
  { n: 7, of: 4 },
];
/** Nine are rare: it takes more than a few places to believe in them. */
const NINE: Tuplet = { n: 9, of: 8 };

/**
 * Into how many equal parts a stretch falls when things begin at these places, given as shares of
 * it. `count` says how many places there are in all, with those that halving reaches.
 */
function groupFor(shares: readonly number[], slack: number, count: number): Tuplet {
  const fits = (parts: number) =>
    shares.every((at) => Math.abs(at - Math.round(at * parts) / parts) <= slack);
  const usual = GROUPS.find(({ n }) => fits(n) || fits(2 * n) || fits(4 * n));
  return usual ?? (count >= 4 && fits(NINE.n) ? NINE : GROUPS[0]!);
}

/**
 * Where triplets and the like lie in a bar, found from the places at which
 * something begins or ends. A pickup begins later than a full bar would, by
 * `shift` (see `countedFrom`).
 */
function windowsIn(
  places: readonly number[],
  length: number,
  meter: Meter,
  shift: number,
): Window[] {
  const isThree = beatIsThree(meter);
  // Where beats fall into three anyway, their thirds may do so again.
  const beat = beatTicksFor(meter) / (isThree ? 3 : 1);
  const out: Window[] = [];
  const isOdd = (at: number) => {
    const times = at / SMALLEST;
    return Math.abs(times - Math.round(times)) * SMALLEST > HAIR;
  };
  const odd = places.filter(isOdd);
  // Two notes out of five before the first full bar: there the beginning is an odd place too.
  if (isOdd(shift)) odd.push(0);
  if (odd.length === 0) return out;
  const isPlace = (at: number) => places.some((place) => near(place, at));
  /** Where something begins at the half of a stretch, each half is a group for itself. */
  const group = (from: number, width: number) => {
    const inside = odd.filter((at) => at > from && at < from + width);
    if (inside.length === 0) return;
    if (isPlace(from + width / 2)) {
      group(from, width / 2);
      group(from + width / 2, width / 2);
      return;
    }
    const shares = inside.map((at) => (at - from) / width);
    const all = places.filter((at) => at > from + HAIR && at < from + width - HAIR);
    const tuplet = groupFor(shares, HAIR / width, new Set(all.map(Math.round)).size);
    out.push({ from, to: from + width, tuplet });
  };
  // (A pickup may begin in the middle of a beat, and with a group.)
  const first = Math.floor((shift + HAIR) / beat) * beat - shift;
  for (let from = first; from < length - HAIR; from += beat) {
    // Three long notes over two beats: every odd place is a third of the two together.
    const two = from + 2 * beat;
    const inTwo = odd.filter((at) => at > from && at < two);
    const thirds = [from + (2 * beat) / 3, from + (4 * beat) / 3];
    if (
      !isThree &&
      inTwo.length > 0 &&
      two <= length + HAIR &&
      Math.round((from + shift) / beat) % 2 === 0 &&
      inTwo.every((at) => thirds.some((third) => near(at, third))) &&
      !isPlace(from + beat)
    ) {
      out.push({ from, to: two, tuplet: { n: 3, of: 2 } });
      from += beat;
    } else group(from, beat);
  }
  return out;
}

/**
 * Puts one voice of a bar on paper: shapes, ties, rests and triplets. The
 * stretches follow one another without a gap; a stretch without a pitch is a
 * rest. Where the bar begins is counted from its end if nothing else is said
 * (`countedFrom`): the last beat of a pickup is the one before the bar line.
 */
export function layOut(
  stretches: readonly Stretch[],
  length: number,
  meter: Meter,
  shift = Math.max(0, meterTicks(meter) - length),
): SheetEvent[] {
  const places = stretches.flatMap((s) => [s.start, s.start + s.ticks]);
  const windows = windowsIn(places, length, meter, shift);
  const out: SheetEvent[] = [];
  const opened = new Set<Window>();
  for (const stretch of stretches) {
    const end = stretch.start + stretch.ticks;
    const all = stretch.pitches.length === 0 && near(stretch.ticks, length) && shapeOf(length);
    if (all) {
      // A bar with nothing in it has one rest, however many beats it has.
      out.push({ pitches: [], shape: all, ...(stretch.chord ? { chord: stretch.chord } : {}) });
      continue;
    }
    // Cut where a triplet begins or ends: a shape is wholly in one or not at all.
    const cuts = [stretch.start];
    for (const w of windows)
      for (const at of [w.from, w.to])
        if (at > stretch.start + HAIR && at < end - HAIR) cuts.push(at);
    cuts.sort((a, b) => a - b);
    const pieces: { shape: Shape; window?: Window }[] = [];
    cuts.forEach((from, i) => {
      const to = cuts[i + 1] ?? end;
      const window = windows.find((w) => from >= w.from - HAIR && to <= w.to + HAIR);
      const shapes = window
        ? shapesFor(((to - from) * window.tuplet.n) / window.tuplet.of)
        : cutAt(from + shift, to - from, meter, stretch.pitches.length === 0);
      for (const shape of shapes) pieces.push({ shape, ...(window ? { window } : {}) });
    });
    pieces.forEach(({ shape, window }, i) => {
      const last = i === pieces.length - 1;
      const tie = stretch.pitches.length > 0 && (!last || !!stretch.held);
      out.push({
        pitches: stretch.pitches.map((p): SheetPitch => (tie ? { ...p, tie: true } : { ...p })),
        shape,
        ...(window ? { tuplet: window.tuplet } : {}),
        ...(window && !opened.has(window) ? { opens: true } : {}),
        ...(i === 0 && stretch.chord ? { chord: stretch.chord } : {}),
      });
      if (window) opened.add(window);
    });
  }
  return out;
}

// ---- names ------------------------------------------------------------------

const pitchClassOf = (n: { letter: Letter; alter: number }) =>
  (((LETTER_SEMITONES[n.letter] + n.alter) % 12) + 12) % 12;

/** A key on the keyboard under a name that is given without its octave. */
export function placed(midi: number, name: { letter: Letter; alter: number }): SpelledNote {
  const octave = Math.round((midi - LETTER_SEMITONES[name.letter] - name.alter) / 12) - 1;
  return { ...name, octave };
}

/**
 * Names keys the way a page in this key would. Notes of the key have their
 * names from it. For the others there are always two: F sharp and G flat are
 * one key. A note that leads up a half step is written as the lower one
 * raised, one that leads down as the upper one lowered, and otherwise the name
 * that lies nearer to the key when names are counted in fifths.
 */
export function spellLine(midis: readonly number[], key: SheetKey): SpelledNote[] {
  return midis.map((midi, i) => spellOne(midi, key, midis[i + 1]));
}

export function spellOne(midi: number, key: SheetKey, next?: number): SpelledNote {
  const whole = Math.round(midi);
  const pc = ((whole % 12) + 12) % 12;
  const signature = signatureOf(key);
  // The seven names of the key are seven neighbours in the row of fifths.
  for (let fifths = signature - 1; fifths <= signature + 5; fifths += 1) {
    const name = nameAtFifth(fifths);
    if (pitchClassOf(name) === pc) return placed(whole, name);
  }
  const home = fifthsOf(key.tonic);
  const minor = key.mode === 'minor' || key.mode === 'dorian' || key.mode === 'phrygian';
  const names = Array.from({ length: 12 }, (_, i) => home + i - (minor ? 5 : 3));
  const usual = names.map(nameAtFifth).find((n) => pitchClassOf(n) === pc)!;
  const options = [usual, ...[-12, 12].map((far) => nameAtFifth(fifthsOf(usual) + far))].filter(
    (n) => Math.abs(n.alter) <= 1,
  );
  if (next === undefined) return placed(whole, usual);
  const step = Math.round(next) - whole;
  // One half step up or down: then the two are written on neighbouring places.
  if (Math.abs(step) === 1) {
    const target = spellOne(next, key);
    const leading = options.find((n) => {
      const here = placed(whole, n);
      const steps =
        target.octave * 7 +
        LETTERS.indexOf(target.letter) -
        (here.octave * 7 + LETTERS.indexOf(here.letter));
      return steps === step;
    });
    if (leading) return placed(whole, leading);
  }
  return placed(whole, usual);
}

/** A key that was pressed, among others that want a name as well. */
export interface Nameless {
  midi: number;
  /** In ticks. */
  start: number;
  end: number;
  key: SheetKey;
  /** What its own line goes on with. */
  next?: Nameless;
}

/** Names look this far around themselves, before and after. */
const NEAR = 2 * TICKS_PER_QUARTER;
/** Up to here the same key has the same name. */
const SAME = 4 * TICKS_PER_QUARTER;
/** What sounds together counts for three notes near by. */
const TOGETHER = 3;
/** The middle of the names in use, in fifths from the one that begins the signature, and how much it counts. */
const MIDDLE = 3.2;
const PULL = 2;
/** How many fifths a name may be further away, if with it a half step goes to the next line or space. */
const STEP = 2.5;

/**
 * Names for all notes of a piece. The ones of the key have theirs. A key
 * between them can be a sharp or a flat, and print chooses the one that is
 * closest to what sounds around it, counted in fifths: A flat among F and C,
 * G sharp among E and B. Half steps go from one letter to the next, and the
 * same key keeps its name for a while. On 784 printed pieces, of which half
 * were used to find the numbers above, this agrees with print for 98 notes in
 * a hundred, and for 86 in a hundred outside the key.
 */
export function namesFor(
  notes: readonly Nameless[],
): Map<Nameless, Pick<SpelledNote, 'letter' | 'alter'>> {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const starts = sorted.map((n) => n.start);
  const from = (at: number) => {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (starts[middle]! < at) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const around = (n: Nameless, ticks: number) =>
    sorted.slice(from(n.start - ticks - HAIR), from(n.start + ticks + HAIR));
  const classOf = (n: Nameless) => ((Math.round(n.midi) % 12) + 12) % 12;
  const pressed = (fifths: number) => (((fifths * 7) % 12) + 12) % 12;
  /** The names of the key, and what is found for the others, in fifths from C. */
  const found = new Map<Nameless, number>();
  const others: Nameless[] = [];
  for (const n of sorted) {
    const signature = signatureOf(n.key);
    const own = [-1, 0, 1, 2, 3, 4, 5].find((f) => pressed(signature + f) === classOf(n));
    if (own === undefined) others.push(n);
    else found.set(n, signature + own);
  }
  // Twice: the second time the names found the first time count as well.
  for (let round = 0; round < 2; round += 1) {
    const costs = new Map<Nameless, Map<number, number>>();
    for (const n of others) {
      const signature = signatureOf(n.key);
      let weight = PULL;
      let sum = PULL * (signature + MIDDLE);
      for (const other of around(n, NEAR)) {
        const name = found.get(other);
        if (name === undefined || classOf(other) === classOf(n)) continue;
        const isTogether = other.start < n.end - HAIR && other.end > n.start + HAIR;
        const share = isTogether
          ? TOGETHER
          : 1 - Math.abs(other.start - n.start) / (NEAR + TICKS_PER_QUARTER / 4);
        weight += share;
        sum += share * name;
      }
      const middle = sum / weight;
      const step = n.next ? Math.round(n.next.midi) - Math.round(n.midi) : 0;
      const target = n.next && Math.abs(step) === 1 ? found.get(n.next) : undefined;
      const mine = new Map<number, number>();
      for (let f = signature - 11; f <= signature + 16; f += 1) {
        if (pressed(f) !== classOf(n)) continue;
        // A half step up to the next letter is five fifths back.
        const isStep = target !== undefined && target - f === -5 * step;
        mine.set(f, Math.abs(f - middle) - (isStep ? STEP : 0));
      }
      costs.set(n, mine);
    }
    for (const n of others) {
      const all = new Map(costs.get(n)!);
      for (const other of around(n, SAME)) {
        const theirs = other === n || classOf(other) !== classOf(n) ? undefined : costs.get(other);
        if (!theirs) continue;
        const share = 1 - Math.abs(other.start - n.start) / (SAME * 1.125);
        for (const [f, cost] of all) all.set(f, cost + (share / 2) * (theirs.get(f) ?? 20));
      }
      const [best] = [...all].reduce((a, b) => (b[1] < a[1] ? b : a));
      found.set(n, best);
    }
  }
  return new Map([...found].map(([n, fifths]) => [n, nameAtFifth(fifths)]));
}
