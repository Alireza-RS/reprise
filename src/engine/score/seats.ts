// Where everybody sits in an orchestra, seen from the hall, and how loud they
// are beside each other. The first violins to the left, the second ones across
// from them to the right, cellos and violas between them, the double basses in
// the middle behind, and the wind players about them, with the horns on the left
// and the trumpets on the right: ears tell twenty parts apart far better when
// they come from twenty places.
//
// So the strings sat when nearly all of this music was written (only in the
// 1920s did all violins move to the left and the low strings to the right), and
// so the whole stays in the middle. Up to 1.22.8 they sat the later way: all
// that is high leaned to the left ear by two to four decibels, all that is low
// to the right by ten, and a learner heard it. In a hall nobody would: a long
// wave goes round a head and is as loud at one ear as at the other. In
// headphones a low string on the far side is a fault.

import { isSinger, type Instrument } from './players';

/** Somebody who plays a note: one player, or a whole group that plays as one. */
export interface Desk {
  /** From -1, all the way to the left, to 1. */
  pan: number;
  /** So many times as loud as the first violins would play it. */
  times: number;
  /** The second of two beside each other, who is not to sound like the first one once more. */
  isSecond?: boolean;
  /** Which it is of several who play the same instrument, each alone (see beside.ts), or sing with the same voice. */
  own?: number;
  /** There is no orchestra around them. */
  isAmongFew?: boolean;
}

/** Who plays the notes of a part: all of them together where one note is written, and each their own where there are several. */
export interface Seat {
  together: readonly Desk[];
  each: readonly (readonly Desk[])[];
}

/** How loud a woman and a man are who sing in front of an orchestra. */
const SUNG = { high: 1, low: -1 };

/**
 * For each kind of player where the first and the last of them sit, and how loud each is, in decibels against the first
 * violins. The recordings are not equally loud themselves. To the ear these make violas and winds 4 to 6 dB softer
 * than the first violins, cellos 3 and the double basses 5: they carry the others and do not cover them.
 */
const PLACES: Readonly<Record<Instrument, readonly [from: number, to: number, level: number]>> = {
  violins: [-0.5, 0.5, 0],
  viola: [0.2, 0.3, -4.5],
  cello: [-0.25, -0.15, -4.2],
  bass: [0, 0.1, -10.5],
  flute: [-0.2, -0.05, -4.5],
  recorder: [-0.2, -0.05, -4.5],
  oboe: [0.05, 0.2, -5.5],
  clarinet: [-0.25, -0.1, -6.5],
  bassoon: [0.1, 0.25, -7],
  horn: [-0.45, -0.2, -8],
  trumpet: [0.25, 0.4, -6],
  trombone: [0.3, 0.45, -6],
  tuba: [0.3, 0.3, -8],
  kettledrums: [0, 0, -4],
  // Whoever is alone in front of the others: a violin that is not one of the groups, a mandolin.
  violin: [-0.2, 0.2, 3],
  guitar: [0, 0, 0],
  choir: [-0.3, 0.3, -1.5],
  // (Where those stand who sing alone hangs on how many of them there are, see below.)
  soprano: [0, 0, SUNG.high],
  alto: [0, 0, SUNG.high],
  tenor: [0, 0, SUNG.low],
  baritone: [0, 0, SUNG.low],
  basso: [0, 0, SUNG.low],
  harp: [-0.5, -0.5, -5],
  pluckedbass: [0, 0.1, -4],
  harpsichord: [0, 0, -9],
  organ: [0, 0, -8],
  marimba: [-0.3, -0.3, -6],
  xylophone: [-0.3, -0.3, -6],
  glockenspiel: [-0.3, -0.3, -6],
  vibraphone: [-0.3, -0.3, -6],
};

/** Who plays two to a line: "Oboes" is one staff for both of them, and so are the horns. */
const PAIRED: ReadonlySet<Instrument | null> = new Set([
  'flute',
  'recorder',
  'oboe',
  'clarinet',
  'bassoon',
  'trumpet',
  'horn',
  'trombone',
]);
/** How far to the side somebody plays alone who sits on a side. (One ear hears them sooner, too: see audio/instruments.ts.) */
const OUT = 0.3;
/** Two who play the same note are louder than one, but not twice as loud. */
const BOTH = -2.5;
/** The first violins have the tune more often than not, and the second ones stay a little behind them. */
const SECOND_VIOLINS = -1.5;
/** The harp plays for plucked strings, of which there are no recordings. Several staves of it sit where those would. */
const PLUCKED = [-0.5, 0.5, 0.25, -0.2];
/** And a harp that has more to play than anybody is no longer behind the others, but beside whoever else plays in front. */
const HARP_IN_FRONT = 0.12;
/** There is one double bass among the recordings, and a group of them in an orchestra: a second one stands behind the first. */
const BASS_BEHIND = -2;

const timesOf = (level: number) => 10 ** (level / 20);

/**
 * Seats the parts of an orchestra. `hasTwo` says of each whether it ever has two notes at once, and `often` how often
 * it strikes. The piano (null) has no seat: it is as loud as in any piece, and stands in the middle.
 */
export function seatsOf(
  parts: readonly { who: Instrument | null; hasTwo: boolean; often: number }[],
): (Seat | null)[] {
  const isPair = parts.map(({ who, hasTwo }) => hasTwo && PAIRED.has(who));
  /** How many players of a kind there are, or sit before a part. */
  const count = (kind: Instrument, before = parts.length) =>
    parts.reduce(
      (sum, { who }, p) => sum + (who === kind && p < before ? (isPair[p] ? 2 : 1) : 0),
      0,
    );
  const singers = parts.flatMap(({ who }, p) => (isSinger(who) ? [p] : []));
  const apart = apartOf(singers.map((p) => parts[p]!.who));
  const most = (isHarp: boolean) =>
    Math.max(0, ...parts.map(({ who, often }) => ((who === 'harp') === isHarp ? often : 0)));
  const harps = count('harp') > 2 ? PLUCKED : most(true) > most(false) ? [HARP_IN_FRONT] : [];
  return parts.map(({ who }, p) => {
    if (!who) return null;
    const [from, to, level] = PLACES[who];
    if (isSinger(who)) {
      const pan = spread(singers.indexOf(p), singers.length, apart);
      const its = [{ pan, times: timesOf(level), own: count(who, p) }];
      return { together: its, each: [its] };
    }
    const all = count(who);
    const first = count(who, p);
    const deskOf = (i: number, by = 0): Desk => ({
      pan:
        (who === 'harp' ? harps[i % harps.length] : undefined) ??
        (all > 1 ? from + ((to - from) * i) / (all - 1) : (from + to) / 2),
      times: timesOf(level + by),
      ...(i % 2 === 1 ? { isSecond: true } : {}),
      ...(who === 'violin' ? { own: i } : {}),
    });
    if (isPair[p])
      return {
        together: [deskOf(first, BOTH), deskOf(first + 1, BOTH)],
        each: [[deskOf(first)], [deskOf(first + 1)]],
      };
    const own = deskOf(first, who === 'violins' && first > 0 ? SECOND_VIOLINS : 0);
    const desks =
      who === 'bass'
        ? [own, { pan: to, times: timesOf(level + BASS_BEHIND), isSecond: !own.isSecond }]
        : [own];
    return { together: desks, each: [desks] };
  });
}

/** People with different voices stand close to each other: ears tell them apart as it is. */
const CLOSE = 0.12;
/** How far to the side those stand who play or sing beside each other: further where two of them are of one kind. */
const apartOf = (all: readonly (Instrument | null)[]): number =>
  new Set(all).size < all.length ? OUT : CLOSE;
/** Where the first, second … of so many stand: from one side to the other, and alone in the middle. */
const spread = (which: number, of: number, apart: number): number =>
  of > 1 ? apart * ((2 * which) / (of - 1) - 1) : 0;

/** These are many, or fill a room from its middle: nobody stands beside them. */
const NOT_BESIDE: ReadonlySet<Instrument | null> = new Set([null, 'violins', 'choir', 'organ']);
/** Nobody stands further to the side than this. */
const FURTHEST = 0.5;

/**
 * Where those stand who play without an orchestra: in the middle, as a piano does (nothing is said of them). Only
 * several who play the same instrument, each alone, and several who sing, stand beside each other, as far apart as two
 * soloists in front of an orchestra, so that ears can tell them from each other. `much` says how much is heard of each
 * part in the whole piece: whoever has the tune stands nearer to the middle than whoever goes with it, and so both
 * ears have the same to hear.
 */
export function placesOfFew(
  cast: readonly (Instrument | null)[],
  much: readonly number[],
): (Desk | undefined)[] {
  const out: (Desk | undefined)[] = cast.map(() => undefined);
  const kindOf = (who: Instrument | null) => (isSinger(who) ? 'sings' : who);
  for (const kind of new Set(cast.map(kindOf))) {
    if (kind !== 'sings' && NOT_BESIDE.has(kind)) continue;
    const its = cast.flatMap((who, lane) => (kindOf(who) === kind ? [lane] : []));
    if (its.length < 2) continue;
    const apart = apartOf(its.map((lane) => cast[lane]!));
    const pans = its.map((_, i) => spread(i, its.length, apart));
    const all = its.reduce((sum, lane) => sum + much[lane]!, 0);
    const leans = its.reduce((sum, lane, i) => sum + pans[i]! * much[lane]!, 0) / (all || 1);
    its.forEach((lane, i) => {
      const who = cast[lane]!;
      const own = cast.slice(0, lane).filter((one) => one === who).length;
      out[lane] = {
        pan: Math.min(FURTHEST, Math.max(-FURTHEST, pans[i]! - leans)),
        ...{ times: 1, own, isAmongFew: true },
        // (Somebody with the same recordings takes others of them. The violins have two files.)
        ...(own % 2 === 1 && kind !== 'sings' && who !== 'violin' ? { isSecond: true } : {}),
      };
    });
  }
  return out;
}

/** Who plays a note of a part, of which so many begin together: this one is the `place`th of them from the top. */
export const desksFor = (seat: Seat, place: number, of: number): readonly Desk[] =>
  of < 2 ? seat.together : seat.each[Math.min(place, seat.each.length - 1)]!;

/** Notes that begin within so many seconds of each other begin together. */
const MOMENT = 0.03;

interface Placed {
  at: number;
  midi: number;
  /** In which part. */
  lane: number;
  /** One of the violins of a group plays it alone. */
  isAlone?: boolean;
}

/** Who plays each note of an orchestra. `cast` says who plays each part. */
export function desksOf(
  cast: readonly (Instrument | null)[],
  notes: readonly Placed[],
): (readonly Desk[] | undefined)[] {
  const out: (readonly Desk[] | undefined)[] = notes.map(() => undefined);
  /** The notes of each part that begin together, from the highest to the lowest. */
  const groups: number[][][] = cast.map(() => []);
  const inOrder = notes.map((_, i) => i).sort((a, b) => notes[a]!.at - notes[b]!.at);
  for (const i of inOrder) {
    const own = groups[notes[i]!.lane];
    const last = own?.at(-1);
    if (last && notes[i]!.at - notes[last[0]!]!.at < MOMENT) last.push(i);
    else own?.push([i]);
  }
  const seats = seatsOf(
    cast.map((who, lane) => ({
      ...{ who, often: groups[lane]!.length },
      hasTwo: groups[lane]!.some((group) => group.length > 1),
    })),
  );
  /** Somebody out of a group of violins who plays alone, as loud as whoever stands in front, and heard as far out. */
  const soloists = cast.filter((who) => who === 'violin').length;
  const alone = ({ pan }: Desk, lane: number): Desk => ({
    pan: OUT * Math.sign(pan),
    times: timesOf(PLACES.violin[2]),
    own: soloists + cast.slice(0, lane).filter((who) => who === 'violins').length,
  });
  groups.forEach((own, lane) => {
    const seat = seats[lane];
    if (!seat) return;
    for (const group of own) {
      group.sort((a, b) => notes[b]!.midi - notes[a]!.midi);
      group.forEach((i, place) => {
        const desks = desksFor(seat, place, group.length);
        out[i] = notes[i]!.isAlone ? [alone(desks[0]!, lane)] : desks;
      });
    }
  });
  return out;
}

/** How many play around a note is counted from so many seconds before it to so many behind it, in steps of so many. */
const AROUND = 1;
const STEP = 0.25;

/**
 * How many parts of an orchestra play around each note. All of them together are louder than one of them, but one
 * who stands alone for a while plays out. (It is no matter how many begin just then: a tune over a chord on every
 * second note would limp.)
 */
export function crowdsOf(notes: readonly (Placed & { dur: number })[]): number[] {
  const end = notes.reduce((last, { at, dur }) => Math.max(last, at + dur), 0);
  const playing = Array.from({ length: Math.ceil(end / STEP) + 1 }, () => new Set<number>());
  for (const { at, dur, lane } of notes)
    for (let s = Math.floor(at / STEP); s * STEP < at + dur; s += 1) playing[s]?.add(lane);
  /** Before each step, the sum of all counts. */
  const sums = [0];
  for (const { size } of playing) sums.push(sums.at(-1)! + size);
  const reach = AROUND / STEP;
  return notes.map(({ at }) => {
    const here = Math.floor(at / STEP);
    const [from, to] = [Math.max(0, here - reach), Math.min(playing.length, here + reach + 1)];
    return Math.max(1, (sums[to]! - sums[from]!) / (to - from));
  });
}

/** How many times the key of each note was struck in its part before. */
export function strokesOf(notes: readonly Placed[]): number[] {
  const out = notes.map(() => 0);
  const times = new Map<string, number>();
  const inOrder = notes.map((_, i) => i).sort((a, b) => notes[a]!.at - notes[b]!.at);
  for (const i of inOrder) {
    const key = `${notes[i]!.lane}:${notes[i]!.midi}`;
    out[i] = times.get(key) ?? 0;
    times.set(key, out[i] + 1);
  }
  return out;
}
