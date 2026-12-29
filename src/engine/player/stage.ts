// The stage from above, for a picture in which everybody who plays in a piece
// has their seat. From left to right they sit where they are heard (see
// score/seats). How far back is as in any hall: whoever plays alone in front,
// the strings behind them, then the winds, then the loud ones and the singers
// of a choir. Whoever is given another seat there is heard from it.

import type { Instrument } from '../score/players';
import type { PiecePart, Seats, Shift } from './piece';

/** Somebody on the stage, or several who play as one. */
export interface OnStage {
  /** The parts that are theirs: both hands of a piano belong to one player. */
  parts: readonly string[];
  name: string;
  who: Instrument | 'drums' | null;
  pans: readonly number[];
  isGroup: boolean;
}

type Seated = readonly Pick<PiecePart, 'id' | 'sits'>[];
/** What somebody is called on the stage. (Which instrument is lent to them is said where they are listed.) */
const calledOn = (player: string) => player.replace(/ \([^()]*\)$/, '');

/** Everybody who has a seat in a piece. Nobody where one plays alone: there is nothing to be told apart. */
export function playersOn(parts: Seated): OnStage[] {
  const all = new Map<string, OnStage>();
  for (const { id, sits } of parts) {
    if (!sits) continue;
    const { player, who, pans, isGroup = false } = sits;
    const its = all.get(player);
    const name = calledOn(player);
    all.set(
      player,
      its ? { ...its, parts: [...its.parts, id] } : { parts: [id], name, who, pans, isGroup },
    );
  }
  return all.size > 1 ? [...all.values()] : [];
}

// ---- who sits behind whom -----------------------------------------------------------------

type Kind = Instrument | 'drums' | 'piano';
const kindOf = ({ who }: OnStage): Kind => who ?? 'piano';

const MALLETS = ['marimba', 'xylophone', 'glockenspiel', 'vibraphone'] as const;
/** From the front to the back wall. Those who are named together sit in one row, if there is room for all of them in it. */
const ORCHESTRA: readonly (readonly Kind[])[] = [
  // (Between the violins, or in front of them.)
  ['soprano', 'alto', 'tenor', 'baritone', 'basso', 'piano', 'guitar', 'violin', 'violins'],
  ['viola', 'cello', 'harpsichord', 'harp'],
  ['flute', 'recorder', 'oboe'],
  ['clarinet', 'bassoon'],
  ['horn', 'trumpet'],
  ['trombone', 'tuba', 'kettledrums', 'drums', ...MALLETS],
  ['bass', 'pluckedbass'],
  ['choir'],
  ['organ'],
];
const FEW: readonly (readonly Kind[])[] = [
  ['soprano', 'alto', 'tenor', 'baritone', 'basso'],
  ['violin', 'violins', 'flute', 'recorder', 'oboe', 'clarinet', 'guitar', 'viola'],
  ['cello', 'bassoon', 'horn'],
  ['trumpet', 'trombone', 'tuba'],
  ['harp', 'bass', 'pluckedbass', ...MALLETS, 'kettledrums', 'drums'],
  ['piano', 'harpsichord'],
  ['choir'],
  ['organ'],
];
/** A harp that has more to play than anybody sits this near to the middle (see score/seats), and there in front. */
const NEAR = 0.2;
/** The voices of a choir stand from the highest to the lowest, whatever the order of their parts. */
const VOICES = /^(upper|soprano|women|girls?|mezzo|alto|counter|boys?|tenor|men|bari|bass|lower)/i;
const HIGHEST = 'upper soprano women girl mezzo alto counter boy tenor men bari bass lower'.split(
  ' ',
);
const heightOf = (name: string): number => {
  const [voice] = VOICES.exec(name) ?? [];
  return voice ? HIGHEST.findIndex((one) => voice.toLowerCase().startsWith(one)) : HIGHEST.length;
};

/** "Horn 2" is the second of the horns. */
function countedIn(name: string): { kind: string; number: number | null } {
  const [, kind = name, number] = /^(.*?)(?: (\d+))?$/.exec(name) ?? [];
  return { kind, number: number === undefined ? null : Number(number) };
}

/** The players by their places in the list, group by group from the front to the back, and in each group as they are seated. */
function inGroups(players: readonly OnStage[]): number[][] {
  const isMany = players.some(({ who, isGroup }) => who === 'violins' && isGroup);
  const groups = isMany ? ORCHESTRA : FEW;
  const placeOf = (player: OnStage): [group: number, place: number] => {
    const kind = kindOf(player);
    if (isMany && kind === 'harp' && Math.abs(middleOf(player.pans)) < NEAR) return [0, 0];
    const group = groups.findIndex((kinds) => kinds.includes(kind));
    return [group, groups[group]!.indexOf(kind)];
  };
  return groups
    .map((_, g) =>
      players
        .map((player, i) => ({ i, player, at: placeOf(player) }))
        .filter(({ at }) => at[0] === g)
        .sort(
          (a, b) =>
            a.at[1] - b.at[1] ||
            (a.player.who === 'choir' ? heightOf(a.player.name) - heightOf(b.player.name) : 0) ||
            (countedIn(a.player.name).number ?? 0) - (countedIn(b.player.name).number ?? 0) ||
            a.i - b.i,
        )
        .map(({ i }) => i),
    )
    .filter((group) => group.length > 0);
}

// ---- the picture --------------------------------------------------------------------------

/** What there is room for, in pixels. */
export interface Room {
  width: number;
  height: number;
  /** How large the letters are. */
  letters: number;
  /** What is kept free under the stage, for whoever listens. */
  below: number;
}

export interface Place {
  x: number;
  y: number;
}
export interface Chair extends Place {
  /** Theirs who plays where only one of a group does. */
  isLead?: boolean;
}

/** Several of one kind who sit so close that there is one name under them: "Horn 1, 2, 3". */
interface Bunch {
  players: readonly number[];
  chairs: readonly (readonly Chair[])[];
}

export interface Plan {
  /** Where its middle is, its front edge, and the back wall, seen from there. */
  middle: number;
  front: number;
  back: number;
  /** Half of its width, and how much of that is one step of `pans`. */
  half: number;
  unit: number;
  /** So much nearer to the front everything is halfway out to a side: the rows are bent, and so are the steps. */
  bend: number;
  /** How large a chair is, from its middle, and the letters. */
  chair: number;
  letters: number;
  /** Where the steps are between the rows. */
  steps: readonly number[];
  /** The chairs of each player. */
  chairs: readonly (readonly Chair[])[];
  bunches: readonly Bunch[];
}

export interface Name extends Place {
  text: string;
  /** The players it stands for, by their places in the list. Each has a number of their own, unless there are too many. */
  of: readonly number[];
  numbers: readonly number[];
}

const middleOf = (all: readonly number[]) => all.reduce((sum, one) => sum + one, 0) / all.length;
const clamp = (x: number, least: number, most: number) => Math.min(most, Math.max(least, x));

/** So wide is the stage, to either side, in steps of `pans`. */
const HALF = 0.74;
/** Between the stage and the edges of its box, in pixels. */
const AIR = 8;
/** It is never wider than so many times what there is of its depth. */
const WIDEST = 1.5;
/** How wide a letter is against its size. */
const LETTER = 0.6;
/** So high is a line with a name, against the size of its letters. */
const LINE = 1.2;
/** How far the rows are bent, and how far apart they are at most, in steps of `pans`. */
const BENT = 0.07;
const APART = 0.3;
/** Before the first row there is so much of the room that is between two, and so much behind the last one. */
const BEFORE = 0.35;
const BEHIND = 0.6;
/** So deep it is at least, in the same steps. */
const DEEP = 0.62;
/** With no more than so many players the chairs are larger. */
const FEW_PLAYERS = 8;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
const isOver = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** What is written under some players. A name that is too long is cut. */
function wordsFor(players: readonly OnStage[], of: readonly number[], most: number) {
  const [first] = of;
  const { name } = players[first!]!;
  const cut = (text: string) =>
    text.length > most ? `${text.slice(0, Math.max(1, most - 1)).trimEnd()}…` : text;
  if (of.length === 1) return { text: cut(name), of, numbers: [] };
  const sorted = [...of].sort(
    (a, b) => countedIn(players[a]!.name).number! - countedIn(players[b]!.name).number!,
  );
  const numbers = sorted.map((i) => countedIn(players[i]!.name).number!);
  const { kind } = countedIn(name);
  const text = `${kind} ${numbers.join(', ')}`;
  return text.length <= most
    ? { text, of: sorted, numbers }
    : { text: cut(`${kind} ${numbers[0]} to ${numbers.at(-1)}`), of: sorted, numbers: [] };
}

/** The name under some chairs. */
function nameUnder(
  chairs: readonly Place[],
  words: Pick<Name, 'text' | 'of' | 'numbers'>,
  { chair, letters, width }: { chair: number; letters: number; width: number },
): Name {
  const half = (words.text.length * LETTER * letters) / 2;
  const x = clamp(middleOf(chairs.map((one) => one.x)), half + 2, Math.max(half, width - half) - 2);
  const over = chairs.filter((one) => Math.abs(one.x - x) < half + chair);
  const lowest = Math.max(...(over.length > 0 ? over : chairs).map(({ y }) => y));
  return { ...words, x, y: lowest + chair + letters * 1.02 };
}
const boxOf = ({ text, x, y }: Name, letters: number): Box => {
  const half = (text.length * LETTER * letters) / 2 + letters * 0.35;
  return { left: x - half, right: x + half, top: y - letters * 0.8, bottom: y + letters * 0.22 };
};

/** Lays the stage out for letters and chairs of `size` times their usual size. Says how much of its depth is left over. */
function layOut(players: readonly OnStage[], room: Room, size: number): Plan & { left: number } {
  const { width, height, below } = room;
  const depth = height - below;
  const unit = Math.min((width / 2 - AIR) / HALF, depth * WIDEST);
  const middle = width / 2;
  const isMany = players.some(({ who, isGroup }) => who === 'violins' && isGroup);
  const chair =
    size *
    (isMany || players.length > FEW_PLAYERS
      ? clamp(unit * 0.0172, 5, 8)
      : clamp(unit * 0.026, 6.5, 10));
  const letters = size * clamp(unit * 0.029, room.letters, room.letters * 1.15);
  const sizes = { chair, letters, width };
  const bend = BENT * unit;
  const bent = (pan: number) => bend * (pan / 0.5) ** 2;
  const longest = Math.floor((HALF * unit) / (LETTER * letters));
  const numberOf = (kind: Kind) => players.filter((one) => kindOf(one) === kind).length;

  /** Some who play together sit close to each other, turned to the front. */
  const block = (pan: number, across: number, deep: number, wide: number): Chair[] => {
    const turned = pan * 1.15;
    const [cos, sin] = [Math.cos(turned), Math.sin(turned)];
    return Array.from({ length: across * deep }, (_, i) => {
      const along = ((i % across) - (across - 1) / 2) * wide;
      const behind = Math.floor(i / across) * chair * 3.1;
      return {
        x: middle + pan * unit + cos * along + sin * behind,
        y: bent(pan) + sin * along - cos * behind,
        ...(i === (pan < 0 ? across - 1 : pan > 0 ? 0 : (across - 1) >> 1) ? { isLead: true } : {}),
      };
    });
  };
  /** One line of them across the stage, which bends as the rows do. */
  const arc = (pan: number, across: number, wide: number): Chair[] =>
    Array.from({ length: across }, (_, i) => {
      const along = pan + ((i - (across - 1) / 2) * wide) / unit;
      return {
        x: middle + along * unit,
        y: bent(along),
        ...(i === across >> 1 ? { isLead: true } : {}),
      };
    });
  /** The violins on both sides. Whoever leads them sits at the front, where they are heard when they play alone. */
  const violins = (pan: number): Chair[] => {
    const side = Math.sign(pan);
    const out = (all: readonly number[], row: number) =>
      all.map((far, i) => ({
        x: middle + (pan + side * (far - 0.5)) * unit,
        y: -(far - 0.3) * bend - row * chair * 3.1,
        ...(row + i === 0 ? { isLead: true } : {}),
      }));
    return [...out([0.3, 0.41, 0.52, 0.63], 0), ...out([0.35, 0.46, 0.57, 0.675], 1)];
  };
  /** The chairs of somebody, as far over the lower edge of their row as they are to be. */
  const chairsOf = (player: OnStage): Chair[] => {
    const { who, pans, isGroup } = player;
    if (!isGroup) return pans.map((pan) => ({ x: middle + pan * unit, y: bent(pan) }));
    const pan = middleOf(pans);
    const isAlone = numberOf(kindOf(player)) === 1;
    if (who === 'violins' && Math.abs(pan) > NEAR) return violins(pan);
    if (who === 'violins') return block(pan, 4, 2, chair * 3.4);
    if (who === 'bass') return block(pan, 3, 1, chair * 3.4);
    // (A choir by itself fills the stage from its middle. One behind an orchestra stands voice beside voice.)
    if (who === 'choir')
      return isMany
        ? block(pan, isAlone ? 8 : unit * 0.2 > chair * 12 ? 4 : 3, 2, chair * 2.8)
        : arc(pan, 8, Math.max(chair * 2.7, unit * 0.07));
    return block(pan, isAlone ? 2 : 1, 2, chair * 3.4);
  };

  const own = players.map(chairsOf);
  const named = (of: readonly number[], chairs: readonly (readonly Chair[])[]) =>
    nameUnder(chairs.flat(), wordsFor(players, of, longest), sizes);
  /** Everything that takes room of some players, so far over the lower edge of their row. */
  const boxesOf = ({ players: of, chairs }: Bunch): Box[] => [
    ...chairs.flat().map(({ x, y }) => {
      const round = chair + 2;
      return { left: x - round, right: x + round, top: y - round, bottom: y + round };
    }),
    boxOf(named(of, chairs), letters),
  ];
  /** Those who would sit on each other's laps sit one behind the other. */
  const staggered = (of: readonly number[]): Bunch => {
    const all = of
      .flatMap((i) => own[i]!.map((seat, c) => ({ i, c, seat })))
      .sort((a, b) => a.seat.x - b.seat.x);
    const least = Math.min(...all.slice(1).map(({ seat }, i) => seat.x - all[i]!.seat.x));
    const lines =
      of.length === 1 || players[of[0]!]!.isGroup
        ? 1
        : clamp(Math.ceil((2 * chair + 3) / Math.max(least, 0.1)), 1, 4);
    const behind = new Map(all.map(({ i, c }, n) => [`${i} ${c}`, (n % lines) * chair * 1.9]));
    return {
      players: of,
      chairs: of.map((i) =>
        own[i]!.map((seat, c) => ({ ...seat, y: seat.y - (behind.get(`${i} ${c}`) ?? 0) })),
      ),
    };
  };
  /** Those of one kind whose names would stand on each other have one name between them. */
  const bunched = (group: readonly number[]): Bunch[] => {
    const kinds = new Map<string, number[]>();
    for (const i of group) {
      const { kind, number } = countedIn(players[i]!.name);
      const key = number === null ? players[i]!.name : `${kind} ${players[i]!.who}`;
      kinds.set(key, [...(kinds.get(key) ?? []), i]);
    }
    return [...kinds.values()].flatMap((its) => {
      const inOrder = [...its].sort((a, b) => own[a]![0]!.x - own[b]![0]!.x || a - b);
      const out: number[][] = [];
      let before: Box | null = null;
      for (const i of inOrder) {
        const box = boxOf(named([i], [own[i]!]), letters);
        const isNear = before && box.left < before.right;
        // (Several who are heard from the very same place are no bunch: they sit one behind the other.)
        const isSame = out.at(-1)?.some((one) => Math.abs(own[one]![0]!.x - own[i]![0]!.x) < 1);
        if (isNear && !isSame) out.at(-1)!.push(i);
        else out.push([i]);
        before = box;
      }
      return out.map(staggered);
    });
  };

  // From the front to the back, each in the first row of their group that has room for them.
  const rows: { bunches: Bunch[]; boxes: Box[] }[] = [];
  for (const group of inGroups(players)) {
    const from = rows.length;
    let kind: Kind | null = null;
    let first = from;
    for (const bunch of bunched(group)) {
      const its = kindOf(players[bunch.players[0]!]!);
      if (its !== kind) first = from;
      kind = its;
      const boxes = boxesOf(bunch);
      const at = rows.findIndex(
        (row, r) => r >= first && !boxes.some((a) => row.boxes.some((b) => isOver(a, b))),
      );
      const row = at >= 0 ? rows[at]! : { bunches: [], boxes: [] };
      if (at < 0) rows.push(row);
      first = rows.indexOf(row);
      row.bunches.push(bunch);
      row.boxes.push(...boxes);
    }
  }

  /** How far over the front edge the lower edge of each row is at least. */
  const low = chair + LINE * letters + 3;
  const bases: number[] = [];
  const placed: Box[] = [];
  const tallOf = (r: number): number => {
    const { bunches } = rows[r]!;
    const tops = bunches.flatMap(({ chairs }) =>
      chairs.flat().map(({ x, y }) => bent((x - middle) / unit) - y),
    );
    return Math.max(0, ...tops) + 2 * chair + LINE * letters + 5;
  };
  rows.forEach(({ boxes }, r) => {
    let base =
      r === 0
        ? Math.max(low, ...boxes.map(({ bottom }) => bottom + 3))
        : bases[r - 1]! + (r === 1 && isMany ? low + 3.1 * chair + 8 : tallOf(r - 1));
    // Nobody sits on whoever is in front of them, also where the rows are bent.
    for (const box of boxes)
      for (const other of placed)
        if (box.left < other.right && other.left < box.right)
          base = Math.max(base, box.bottom - other.top);
    bases.push(base);
    placed.push(
      ...boxes.map((box) => ({ ...box, top: box.top - base, bottom: box.bottom - base })),
    );
  });
  // (The wall bends as well, and is to be behind everybody.)
  const highest = Math.max(
    ...placed.map(
      ({ left, right, top }) => bent(Math.max(middle - left, right - middle) / unit) - top,
    ),
  );
  const free = depth - AIR - highest - chair;
  // (The violins of an orchestra sit at its very edge.)
  const before = isMany ? 0 : BEFORE;
  const gaps = rows.length - 1 + before + BEHIND;
  const between = clamp(free / gaps, Math.min(0, free / rows.length), APART * unit);
  const wall = clamp(between * BEHIND, 4, 0.09 * unit);
  // A stage for two has room behind them as well, and before them. And a small one hangs in the middle of its box.
  const used = highest + between * (rows.length - 1 + before) + wall;
  const deep = Math.max(used, Math.min(depth - AIR, DEEP * unit));
  const edge = depth - Math.max(0, depth - AIR - deep) / 2;
  const front = edge - between * before - (deep - used) * BEFORE;
  const chairs: (readonly Chair[])[] = players.map(() => []);
  const bunches = rows.flatMap((row, r) =>
    row.bunches.map((bunch): Bunch => {
      const y = front - bases[r]! - between * r;
      const its = bunch.chairs.map((all) => all.map((one) => ({ ...one, y: one.y + y })));
      bunch.players.forEach((i, n) => (chairs[i] = its[n]!));
      return { players: bunch.players, chairs: its };
    }),
  );
  return {
    ...{ middle, front: edge, back: edge - deep, half: HALF * unit, unit, bend },
    ...{ chair, letters, chairs, bunches },
    steps: bases.slice(1).map((base, r) => front - base - between * (r + 1) + low + between / 2),
    left: free,
  };
}

/** Everything is made smaller by so much at a time where there is no room for all of it, and no more often than that. */
const SMALLER = 0.06;
const TIMES = 6;

/** The stage with everybody on it, as large as its box lets it be. */
export function planOf(players: readonly OnStage[], room: Room): Plan {
  let plan = layOut(players, room, 1);
  for (let n = 1; n <= TIMES && plan.left < 0; n += 1)
    plan = layOut(players, room, 1 - n * SMALLER);
  return plan;
}

/** What is written under whom. Whoever has been moved takes their own name along. */
export function namesOn(
  plan: Plan,
  players: readonly OnStage[],
  moved: readonly number[],
  width: number,
): Name[] {
  const { chair, letters, half } = plan;
  const longest = Math.floor(half / (LETTER * letters));
  const under = (of: readonly number[]) =>
    nameUnder(
      of.flatMap((i) => plan.chairs[i]!),
      wordsFor(players, of, longest),
      { chair, letters, width },
    );
  return plan.bunches.flatMap(({ players: all }) => {
    const still = all.filter((i) => !moved.includes(i));
    return [
      ...(still.length > 0 ? [under(still)] : []),
      ...all.filter((i) => moved.includes(i)).map((i) => under([i])),
    ];
  });
}

// ---- moving somebody ----------------------------------------------------------------------

/** How far back the wall is from the front edge. */
const depthOf = ({ front, back }: Plan) => front - back;

/** From a way in the picture to one on the stage, and the other way round. */
export const shiftOf = (plan: Plan, by: Place): Shift => ({
  side: by.x / plan.unit,
  back: -by.y / depthOf(plan),
});
export const wayOf = (plan: Plan, { side, back }: Shift): Place => ({
  x: side * plan.unit,
  y: -back * depthOf(plan),
});

/** The same way, or as much of it as keeps somebody on the stage. */
export function onStage(plan: Plan, player: number, by: Place): Place {
  const { middle, front, half, bend, unit, chair, letters } = plan;
  const chairs = plan.chairs[player]!;
  const xs = chairs.map(({ x }) => x);
  const round = chair + 4;
  const x = clamp(
    by.x,
    middle - half + round - Math.min(...xs),
    middle + half - round - Math.max(...xs),
  );
  const wallAt = (at: number) => plan.back + bend * ((at - middle) / unit / 0.5) ** 2;
  const least = Math.max(...chairs.map((one) => wallAt(one.x + x) + round - one.y));
  const most = Math.min(...chairs.map((one) => front - letters - chair - one.y));
  return { x, y: clamp(by.y, Math.min(least, most), most) };
}

/** Who sits elsewhere than in their own seat, as it is kept: by their names, for the parts of a piece may be counted anew. */
export type KeptSeats = Readonly<Record<string, readonly [side: number, back: number]>>;
const THOUSAND = 1000;
export const keptOf = (parts: Seated, seats: Seats): KeptSeats =>
  Object.fromEntries(
    parts.flatMap(({ id, sits }) => {
      const shift = seats.get(id);
      if (!sits || !shift) return [];
      const rounded = (x: number) => Math.round(x * THOUSAND) / THOUSAND;
      return [[calledOn(sits.player), [rounded(shift.side), rounded(shift.back)] as const]];
    }),
  );
export const seatsFrom = (parts: Seated, kept: KeptSeats): Seats =>
  new Map(
    parts.flatMap(({ id, sits }) => {
      const its: unknown = sits && kept[calledOn(sits.player)];
      const [side, back] = Array.isArray(its) ? (its as readonly number[]) : [];
      return Number.isFinite(side) && Number.isFinite(back)
        ? [[id, { side: side!, back: back! }] as const]
        : [];
    }),
  );

/** Who has another seat than their own, and which. */
export const movedAmong = (players: readonly OnStage[], seats: Seats): Map<number, Shift> =>
  new Map(
    players.flatMap(({ parts }, i) => {
      const shift = seats.get(parts[0]!);
      return shift ? [[i, shift] as const] : [];
    }),
  );

/** How far somebody has come from their own seat on the way to another one, by their places in the list. */
export type Ways = ReadonlyMap<number, Place>;
const NO_WAY: Place = { x: 0, y: 0 };

/** Whom a finger means that is put down somewhere: the nearest, by their chairs or by their name, if any of them is near enough. */
export function whoIsAt(
  plan: Plan,
  names: readonly Name[],
  ways: Ways,
  at: Place,
  near: number,
): number | null {
  let best: { player: number; far: number } | null = null;
  const look = (player: number, far: number) => {
    if (far <= near && far < (best?.far ?? Infinity)) best = { player, far };
  };
  plan.chairs.forEach((chairs, player) => {
    const way = ways.get(player) ?? NO_WAY;
    for (const { x, y } of chairs)
      look(player, Math.max(0, Math.hypot(x + way.x - at.x, y + way.y - at.y) - plan.chair));
  });
  for (const name of names) {
    // (A name that several share belongs to nobody in particular.)
    const [player, another] = name.of;
    if (another !== undefined) continue;
    const { left, right, top, bottom } = boxOf(name, plan.letters);
    const way = ways.get(player!) ?? NO_WAY;
    const [x, y] = [at.x - way.x, at.y - way.y];
    look(player!, Math.hypot(clamp(x, left, right) - x, clamp(y, top, bottom) - y));
  }
  return (best as { player: number } | null)?.player ?? null;
}

/** Where somebody sits, in words: "to the left, at the back". */
export function saidOf(plan: Plan, player: number, way: Place = NO_WAY): string {
  const chairs = plan.chairs[player]!;
  const side = (middleOf(chairs.map(({ x }) => x)) + way.x - plan.middle) / plan.unit;
  const back =
    (plan.front - middleOf(chairs.map(({ y }) => y)) - way.y + plan.bend * (side / 0.5) ** 2) /
    depthOf(plan);
  const across =
    Math.abs(side) < 0.08
      ? 'in the middle'
      : `${Math.abs(side) > 0.4 ? 'far ' : ''}to the ${side < 0 ? 'left' : 'right'}`;
  return `${across}, ${back < 0.34 ? 'in front' : back < 0.67 ? 'half way back' : 'at the back'}`;
}
