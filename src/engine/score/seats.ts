// Where everybody sits in an orchestra, seen from the hall, and how loud they
// are beside each other. Violins to the left, cellos and double basses to the
// right, the wind players in the middle behind them, with the horns on the left
// and the trumpets on the right: ears tell twenty parts apart far better when
// they come from twenty places.

import type { Instrument } from './players';

/** Somebody who plays a note: one player, or a whole group that plays as one. */
export interface Desk {
  /** From -1, all the way to the left, to 1. */
  pan: number;
  /** So many times as loud as the first violins would play it. */
  times: number;
  /** The second of two beside each other, who is not to sound like the first one once more. */
  isSecond?: boolean;
}

/** Who plays the notes of a part: all of them together where one note is written, and each their own where there are several. */
export interface Seat {
  together: readonly Desk[];
  each: readonly (readonly Desk[])[];
}

/** For each kind of player where the first and the last of them sit, and how loud each is, in decibels against the first violins. */
const PLACES: Readonly<Record<Instrument, readonly [from: number, to: number, level: number]>> = {
  violins: [-0.6, -0.2, 0],
  viola: [0.2, 0.3, -2.5],
  cello: [0.45, 0.55, -3],
  bass: [0.7, 0.8, -6],
  flute: [-0.2, -0.1, -5],
  recorder: [-0.2, -0.1, -5],
  oboe: [-0.1, 0.05, -5],
  clarinet: [-0.25, -0.1, -5.5],
  bassoon: [0.1, 0.2, -5.5],
  horn: [-0.5, -0.2, -8],
  trumpet: [0.25, 0.35, -6],
  trombone: [0.4, 0.5, -6],
  tuba: [0.55, 0.55, -8],
  kettledrums: [0, 0, -4],
  // Whoever is alone in front of the others: a violin that is not one of the groups, a mandolin.
  violin: [-0.15, -0.05, 3],
  guitar: [0, 0, 0],
  choir: [-0.3, 0.3, 0],
  harp: [-0.5, -0.5, -5],
  pluckedbass: [0.7, 0.8, -4],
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
/** Two who play the same note are louder than one, but not twice as loud. */
const BOTH = -2.5;
/** There is one double bass among the recordings, and a group of them in an orchestra: a second one stands behind the first. */
const BASS_BEHIND = -2;

const timesOf = (level: number) => 10 ** (level / 20);

/**
 * Seats the parts of an orchestra. `hasTwo` says of each whether it ever has two notes at once.
 * The piano (null) has no seat: it is as loud as in any piece, and stands in the middle.
 */
export function seatsOf(
  parts: readonly { who: Instrument | null; hasTwo: boolean }[],
): (Seat | null)[] {
  const isPair = parts.map(({ who, hasTwo }) => hasTwo && PAIRED.has(who));
  /** How many players of a kind there are, or sit before a part. */
  const count = (kind: Instrument, before = parts.length) =>
    parts.reduce(
      (sum, { who }, p) => sum + (who === kind && p < before ? (isPair[p] ? 2 : 1) : 0),
      0,
    );
  return parts.map(({ who }, p) => {
    if (!who) return null;
    const [from, to, level] = PLACES[who];
    const all = count(who);
    const first = count(who, p);
    const deskOf = (i: number, by = 0): Desk => ({
      pan: all > 1 ? from + ((to - from) * i) / (all - 1) : (from + to) / 2,
      times: timesOf(level + by),
      ...(i % 2 === 1 ? { isSecond: true } : {}),
    });
    if (isPair[p])
      return {
        together: [deskOf(first, BOTH), deskOf(first + 1, BOTH)],
        each: [[deskOf(first)], [deskOf(first + 1)]],
      };
    const own = deskOf(first);
    const desks =
      who === 'bass'
        ? [own, { pan: to, times: timesOf(level + BASS_BEHIND), isSecond: !own.isSecond }]
        : [own];
    return { together: desks, each: [desks] };
  });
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
    cast.map((who, lane) => ({ who, hasTwo: groups[lane]!.some((group) => group.length > 1) })),
  );
  groups.forEach((own, lane) => {
    const seat = seats[lane];
    if (!seat) return;
    for (const group of own) {
      group.sort((a, b) => notes[b]!.midi - notes[a]!.midi);
      group.forEach((i, place) => (out[i] = desksFor(seat, place, group.length)));
    }
  });
  return out;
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
