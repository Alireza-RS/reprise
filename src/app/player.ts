// What plays now. One piece at a time, whatever page it was started on: it goes
// on while the learner looks at other pages, until it is over, or stopped, or
// something begins that needs the quiet. The bar at the bottom of the page
// holds it (ui/PlayerBar), and whatever shows the piece lights up by it.

import { batch, computed, effect, signal, type Signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { heardAfter, onOtherSound } from '../audio/engine';
import {
  alight,
  barAt,
  type Piece,
  type Running,
  type Seats,
  type Shift,
  type Spot,
  type SungSpot,
} from '../engine/player/piece';
import { backToMusic, goAlong } from './along';
import { viewWindow } from './host';
import { route } from './router';

export interface Now {
  piece: Piece;
  isPaused: boolean;
}

/** What plays, or waits to go on. */
export const now = signal<Now | null>(null);
/** The parts of it that are silent. */
export const silent = signal<ReadonlySet<string>>(new Set());
/** How far it has come, in seconds: which moment of it is heard. */
export const position = signal(0);
/** Which of its bars that is, by its place among them. */
export const barNow = computed(() => {
  const { piece } = now.value ?? {};
  return piece ? barAt(piece.bars, position.value) : 0;
});
/** Which bar of its page that is. Where a part is played twice its bars come twice. */
export const pageBarNow = computed(() => {
  const bar = now.value?.piece.bars[barNow.value];
  return bar?.page ?? barNow.value;
});
/** The moment to which somebody is moving the knob of the player just now, in seconds. The piece plays on until it is let go. */
export const sought = signal<number | null>(null);
/** The bar of its page that is looked for with the knob, and otherwise the one that is heard. */
export const barSeen = computed(() => {
  const { piece } = now.value ?? {};
  if (!piece || sought.value === null) return pageBarNow.value;
  const at = barAt(piece.bars, sought.value);
  return piece.bars[at]?.page ?? at;
});
/** How much of that bar is over, in eighths of it: a picture need not be drawn more often than that. */
export const shareNow = computed(() => {
  const { piece } = now.value ?? {};
  const bar = piece?.bars[barNow.value];
  if (!piece || !bar) return 0;
  const long = (piece.bars[barNow.value + 1]?.at ?? piece.seconds) - bar.at;
  return Math.min(7, Math.max(0, Math.floor((8 * (position.value - bar.at)) / long))) / 8;
});
/** What sounds of each of its parts at this moment, by the part. A silent one lights up nothing. */
let lights: {
  id: string;
  light: Signal<readonly Spot[]>;
  at: (seconds: number) => readonly Spot[];
}[] = [];
/** The syllable that is due. It lights up whoever is silent: somebody may want to sing it. */
export const syllable = signal<readonly SungSpot[]>([]);
const UNSUNG: readonly SungSpot[] = [];
let syllableAt: (seconds: number) => readonly SungSpot[] = () => UNSUNG;

const NOTHING = signal<readonly Spot[]>([]);
/** The light of one part of the piece that plays. */
export const lightOf = (part: string): Signal<readonly Spot[]> =>
  lights.find(({ id }) => id === part)?.light ?? NOTHING;
/** The lights of all of them. */
export const allLights = (): Signal<readonly Spot[]>[] => lights.map(({ light }) => light);

let running: Running | null = null;
/** Counts what was begun: the end of something that was stopped long ago must not end what plays now. */
let turn = 0;

/** Whether a page's own piece is the one that plays, or waits to go on. */
export const isOn = (name: string): boolean => now.value?.piece.name === name;

// ---- the light ----------------------------------------------------------------------------

/** How many things on the page light up. Without any only the clock is looked at, and that seldom. */
let watchers = 0;
/** How often each of the two is looked at, in ms: the light with every picture that a screen draws, or nearly. */
const LIGHT_EVERY = 15;
const CLOCK_EVERY = 250;
let isLooking = false;
/** Where the sound was taken up last, how far it was made when that was last looked at, and whether it has gone round since. */
let since = { from: 0, last: 0, isRoundAgain: false };

/**
 * Which moment of the piece is heard just now. What is handed to the loudspeaker is heard a little
 * later, and everything that is seen waits for it. Before the first of it is heard there is none.
 */
function heard(piece: Piece, made: number): number | null {
  if (made < since.last && piece.isRound) since.isRoundAgain = true;
  since.last = made;
  const at = made - heardAfter();
  // (While the first of it is made anew, the last of the round before is still heard.)
  if (since.isRoundAgain) return at < 0 ? Math.max(0, at + piece.seconds) : at;
  return at < since.from ? null : at;
}

function look(): void {
  const { piece, isPaused } = now.peek() ?? {};
  if (!piece || isPaused || !running) return;
  const at = heard(piece, running.at());
  batch(() => {
    position.value = at ?? since.from;
    if (watchers === 0) return;
    const quiet = silent.peek();
    for (const { id, light, at: spots } of lights) {
      const lit = at === null ? NOTHING.peek() : spots(at);
      light.value = quiet.has(id) ? NOTHING.peek() : lit;
    }
    syllable.value = at === null ? UNSUNG : syllableAt(at);
  });
}

/** Looks again and again for as long as something plays. */
function follow(): void {
  if (isLooking) return;
  isLooking = true;
  let last = -Infinity;
  const again = () => {
    const view = viewWindow();
    if (watchers > 0) view.requestAnimationFrame(step);
    else window.setTimeout(() => step(performance.now()), CLOCK_EVERY);
  };
  const step = (time: number) => {
    if (!running) return void (isLooking = false);
    if (time - last >= LIGHT_EVERY - 5) {
      last = time;
      look();
    }
    again();
  };
  again();
}

/** For whatever lights up on a page: while it is there, the lights are worked out. */
export function useLights(): void {
  useEffect(() => {
    watchers += 1;
    return () => void (watchers -= 1);
  }, []);
}

// ---- playing ------------------------------------------------------------------------------

function begin(piece: Piece, from: number): void {
  turn += 1;
  const mine = turn;
  unheard = null;
  // A note that began before this moment is not struck any more, and does not light up.
  const left = <T extends Spot>(spots: readonly T[]) =>
    alight(from > 0 && !piece.isRecorded ? spots.filter(({ at }) => at >= from) : spots);
  for (const [i, { spots }] of piece.parts.entries()) lights[i]!.at = left(spots);
  syllableAt = left(piece.words ?? []);
  since = { from, last: from, isRoundAgain: false };
  running = piece.begin(from, {
    silent: silent.peek(),
    onEnd: () => {
      if (turn === mine) stop();
    },
    // It waits then, and the button in the bar tries again.
    onFail: () => {
      if (turn === mine) pause();
    },
  });
  follow();
}

function halt(): void {
  turn += 1;
  running?.stop();
  running = null;
}

/** So much of the silence before the first note is left, in seconds. */
const LEAD = 0.05;
/** So much before its end is the last place to go on from, in seconds. */
const LAST = 0.5;

/**
 * Puts a piece into the player, at one of its moments, or where the first note of it is heard, and returns
 * which moment that is. Whatever played before is over.
 */
function put(piece: Piece, isPaused: boolean, from?: number): number {
  const quiet = new Set(piece.silent?.() ?? []);
  const heard = piece.parts.filter(({ id }) => !quiet.has(id));
  const first = Math.min(...heard.map(({ spots }) => spots[0]?.at ?? Infinity));
  const place = from ?? (Number.isFinite(first) ? Math.max(0, first - LEAD) : 0);
  batch(() => {
    halt();
    goAlong();
    silent.value = quiet;
    lights = piece.parts.map(({ id }) => ({
      id,
      light: signal<readonly Spot[]>([]),
      at: () => [],
    }));
    syllable.value = [];
    position.value = place;
    now.value = { piece, isPaused };
  });
  return place;
}

/** Plays a piece, from the first note on that is heard, or from another moment. */
export const play = (piece: Piece, from?: number): void => begin(piece, put(piece, false, from));

/** The piece that waits in the player and has not been heard yet. */
let unheard: Piece | null = null;
/** Has a piece wait in the player until somebody lets it go on. */
export function wait(piece: Piece): void {
  put(piece, true);
  unheard = piece;
}
/** Takes such a piece out again, where nobody has let it go on. */
export function forget(): void {
  if (unheard && now.peek()?.piece === unheard) stop();
}

export function stop(): void {
  if (!now.peek()) return;
  batch(() => {
    halt();
    lights = [];
    syllable.value = [];
    sought.value = null;
    now.value = null;
  });
}

export function pause(): void {
  const before = now.peek();
  if (!before || before.isPaused) return;
  batch(() => {
    // (Where it was made to, and not where it was heard: what is on its way to the loudspeaker is still heard.)
    position.value = running?.at() ?? position.peek();
    halt();
    now.value = { ...before, isPaused: true };
  });
}

export function goOn(): void {
  const before = now.peek();
  if (!before?.isPaused) return;
  now.value = { ...before, isPaused: false };
  begin(before.piece, position.peek());
}

/** How the button of a page goes on with the page's own piece, where that is paused. */
export const resumeOf = (name: string): (() => void) | undefined =>
  isOn(name) && now.value!.isPaused ? goOn : undefined;

/** Goes on from another place, in seconds from the beginning. A piece that is held is held there, and what is going to sound is seen. */
export function jump(to: number): void {
  const at = now.peek();
  if (!at) return;
  const { piece, isPaused } = at;
  const place = Math.min(Math.max(0, to), Math.max(0, piece.seconds - LAST));
  batch(() => {
    position.value = place;
    sought.value = null;
  });
  goAlong();
  if (!isPaused) {
    halt();
    return begin(piece, place);
  }
  const quiet = silent.peek();
  batch(() => {
    for (const [i, { id, light }] of lights.entries())
      light.value = quiet.has(id) ? NOTHING.peek() : alight(piece.parts[i]!.spots)(place);
    syllable.value = alight(piece.words ?? [])(place);
  });
  backToMusic();
}

/** Moves the knob of the player, for as long as it is held: whole pages of notes go along with it. */
export function seek(to: number): void {
  if (sought.peek() === null) goAlong();
  sought.value = to;
}

/** Lets some parts be silent and all others be heard. What plays goes on. */
export function setSilent(ids: Iterable<string>): void {
  const { piece } = now.peek() ?? {};
  if (!piece) return;
  const next = new Set(ids);
  const before = silent.peek();
  silent.value = next;
  for (const { id } of piece.parts)
    if (before.has(id) !== next.has(id)) running?.turn(id, !next.has(id));
  piece.onSwitch?.([...next]);
}

/** Switches one part off, or on again. */
export function toggle(part: string): void {
  const next = new Set(silent.peek());
  if (!next.delete(part)) next.add(part);
  setSilent(next);
}

/** Lets a part of a piece be heard from another seat, and with null from its own again. Nothing of that is kept. */
export function hearFrom({ name }: Piece, part: string, shift: Shift | null): void {
  if (isOn(name)) running?.seat?.(part, shift);
}

/** Keeps who sits elsewhere in a piece than in their own seat. */
export function keepSeated(piece: Piece, seats: Seats): void {
  piece.onSeats?.(seats);
  // (What plays may have been begun on another page, which knows nothing of this. After a pause it goes on as this one.)
  const before = now.peek();
  if (before && before.piece !== piece && isOn(piece.name)) now.value = { ...before, piece };
}

/** The pages where the learner plays, sings, writes or listens to something else. */
const NEEDS_QUIET: ReadonlySet<string> = new Set([
  'session',
  'look',
  'practise',
  'write',
  'draft',
  'edit',
  'drums',
  'recording',
  'voice',
  'taste',
  'time',
  'ear',
  'guitar',
  'instruments',
  'chords',
  'chart',
]);

/** Pages whose desk stands where the bar would be, and has a button of its own for what plays there. */
const HAS_ITS_OWN: ReadonlySet<string> = new Set(['write', 'draft', 'edit']);
/** Whether the bar has its place on the page that is open. */
export const isBarSeen = (): boolean => !HAS_ITS_OWN.has(route.value.name);

/** Follows where the learner goes: a piece ends where something else is to be heard. Returns how to end it. */
export function followPages(): () => void {
  onOtherSound(pause);
  return effect(() => {
    if (NEEDS_QUIET.has(route.value.name)) stop();
  });
}
