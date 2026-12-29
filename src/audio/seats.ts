// The seats of those who play a piece (see engine/score/seats): they are heard from there, and
// can be moved while they play, to the side and further back (see engine/player/stage). Nothing
// is done to the sound of anybody who has not been moved.

import type { Shift } from '../engine/player/piece';
import { ownOf, type Own } from '../engine/score/beside';
import type { Instrument } from '../engine/score/players';
import type { Desk } from '../engine/score/seats';

/** From what it is just now, without a crack: whatever was to come is called off. */
export function holdAt(param: AudioParam, at: number): void {
  param.cancelScheduledValues(at);
  param.setValueAtTime(param.value, at);
}

/** Leads something to another value, in so many seconds. */
function glide(param: AudioParam, to: number, ctx: BaseAudioContext, over: number): void {
  if (over > 0) {
    holdAt(param, ctx.currentTime);
    param.linearRampToValueAtTime(to, ctx.currentTime + over);
  } else param.value = to;
}

interface Seat {
  into: AudioNode;
  /** So far to the right of where it was made, or to the left, in so many seconds. */
  move: (side: number, over: number) => void;
}

/** The seats on the way to somewhere, and how far all of them have been moved. */
interface Seating {
  seats: Map<string, Seat>;
  side: number;
}
const seatings = new WeakMap<AudioNode, Seating>();
function seatingOf(target: AudioNode): Seating {
  const its = seatings.get(target) ?? { seats: new Map<string, Seat>(), side: 0 };
  seatings.set(target, its);
  return its;
}

function seatFor(target: AudioNode, id: string, make: () => Seat): AudioNode {
  const { seats, side } = seatingOf(target);
  let seat = seats.get(id);
  if (!seat) {
    seat = make();
    if (side !== 0) seat.move(side, 0);
    seats.set(id, seat);
  }
  return seat.into;
}

/** Where somebody plays from: their notes go there. */
export const seatIn = (target: AudioNode, name: Instrument, { pan, own }: Desk): AudioNode =>
  seatFor(target, `${name} ${pan} ${own}`, () =>
    own === undefined
      ? inRow(target, pan, name)
      : standIn(target, pan, name === 'violin' ? ownOf(own).wood : []),
  );

/** The piano takes the notes of somebody whose recordings are not there: from the middle, until they are moved. */
export const pianoIn = (target: AudioNode): AudioNode =>
  seatFor(target, 'piano', () => inRow(target));

const placeAt = (pan: number, side: number) => Math.min(1, Math.max(-1, pan + side));

/** How much alike the left and the right side of a recording are, where it is not the same sound on both: a group fills a room. */
const ALIKE: Partial<Record<Instrument, number>> = {
  violins: 0.05,
  viola: 0.6,
  cello: 0.5,
  choir: 0.15,
};
/** How much louder a sound is on one side than in the middle, where the ear there is given both of its sides, as power. */
const louderAt = (pan: number, alike: number) =>
  1 + alike * Math.sin((Math.abs(pan) * Math.PI) / 2);

/** A place in a row from the left to the right. In the middle of it nothing is done to a sound at all. */
function inRow(target: AudioNode, pan = 0, name?: Instrument): Seat {
  const ctx = target.context;
  const [row, even] = [ctx.createStereoPanner(), ctx.createGain()];
  // (A sound of one channel would be softer in the middle than one of two.)
  row.channelCount = 2;
  row.channelCountMode = 'explicit';
  row.pan.value = pan;
  row.connect(even).connect(target);
  const alike = (name && ALIKE[name]) ?? 1;
  return {
    into: row,
    move(side, over) {
      const to = placeAt(pan, side);
      glide(row.pan, to, ctx, over);
      // Whoever goes to another place is as loud there as before.
      glide(even.gain, Math.sqrt(louderAt(pan, alike) / louderAt(to, alike)), ctx, over);
    },
  };
}

/** What comes from the very side reaches the far ear so many seconds after the near one. */
const ROUND_A_HEAD = 0.0016;

/** How loud an ear hears what comes from a place, and how much later than the other one. */
function heardFrom(pan: number, ear: 'left' | 'right') {
  const turned = ((pan + 1) * Math.PI) / 4;
  const isLeft = ear === 'left';
  return {
    // (In the middle both ears have all of it, as from any other seat.)
    times: (isLeft ? Math.cos(turned) : Math.sin(turned)) * Math.SQRT2,
    late: Math.max(0, isLeft ? pan : -pan) * ROUND_A_HEAD,
  };
}

/**
 * The place of somebody who plays alone. By its strength alone a sound is put on one side at the cost of the other
 * ear. A pair of microphones, or of ears, hears it on the near side a moment sooner as well, and that moment tells
 * more than the strength does: so three can be far from each other, and both ears have enough to hear.
 */
function standIn(target: AudioNode, pan: number, wood: Own['wood']): Seat {
  const ctx = target.context;
  const into = ctx.createGain();
  into.channelCount = 1;
  into.channelCountMode = 'explicit';
  let last: AudioNode = into;
  for (const [hz, decibels, narrow] of wood) {
    const hill = ctx.createBiquadFilter();
    hill.type = 'peaking';
    hill.frequency.value = hz;
    hill.gain.value = decibels;
    hill.Q.value = narrow;
    last.connect(hill);
    last = hill;
  }
  const both = ctx.createChannelMerger(2);
  const ears = (['left', 'right'] as const).map((ear, channel) => {
    const [level, way] = [ctx.createGain(), ctx.createDelay(0.01)];
    const { times, late } = heardFrom(pan, ear);
    level.gain.value = times;
    way.delayTime.value = late;
    last.connect(way).connect(level).connect(both, 0, channel);
    return { ear, level, way };
  });
  both.connect(target);
  return {
    into,
    move(side, over) {
      for (const { ear, level, way } of ears) {
        const { times, late } = heardFrom(placeAt(pan, side), ear);
        glide(level.gain, times, ctx, over);
        glide(way.delayTime, late, ctx, over);
      }
    },
  };
}

/**
 * Somebody at the back of a stage is so many decibels softer than at its front, and so many what the walls of a hall
 * give back of them. By that ears tell what is far away: there is more of the hall in it.
 */
const DEPTH = 12;
const DEPTH_OF_WALLS = 3;
const softer = (decibels: number) => 10 ** (-decibels / 20);
/** So many seconds it takes to go all the way across a stage, and as many at least to go anywhere. */
const ACROSS = 0.4;
const ANYWHERE = 0.05;
const HOME: Shift = { side: 0, back: 0 };

/** Where a part is on a stage: all that is played of it goes through there. */
export interface Place {
  into: AudioNode;
  /** With null back to where it was made. */
  move: (shift: Shift | null, isAtOnce?: boolean) => void;
}

/**
 * Makes such a place, in the middle. Those who play from seats of their own into `seated` are moved with them instead.
 * `around` is the way to the walls of a hall alone, and `isInHall` says that they hear everybody. Where they do not
 * they hear those who go back, and the more so the further they go.
 */
export function placeInto(
  target: AudioNode,
  { around, isInHall, name }: { around: () => AudioNode; isInHall: boolean; name?: Instrument },
  seated: () => AudioNode | null,
): Place {
  const ctx = target.context;
  const [here, far] = [ctx.createGain(), ctx.createGain()];
  const middle = inRow(here, 0, name);
  here.connect(far).connect(target);
  let walls: GainNode | null = null;
  let last = HOME;
  return {
    into: middle.into,
    move(shift, isAtOnce = false) {
      const { side, back } = shift ?? HOME;
      const way = Math.max(Math.abs(side - last.side), Math.abs(back - last.back));
      const over = isAtOnce ? 0 : Math.max(ANYWHERE, ACROSS * way);
      last = { side, back };
      const own = seated();
      if (own) {
        const its = seatingOf(own);
        its.side = side;
        for (const seat of its.seats.values()) seat.move(side, over);
      } else middle.move(side, over);
      const level = softer(DEPTH * back);
      glide(far.gain, level, ctx, over);
      // (The walls that hear everybody hear this as well. They lack only what is left of it.)
      const lacks = softer(DEPTH_OF_WALLS * back) - level;
      const rest = isInHall ? lacks : Math.max(0, lacks);
      if (!walls && rest !== 0) {
        walls = ctx.createGain();
        walls.gain.value = 0;
        here.connect(walls).connect(around());
      }
      if (walls) glide(walls.gain, rest, ctx, over);
    },
  };
}
