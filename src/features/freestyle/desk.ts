// What is chosen on the page on which somebody plays into a song: which bars,
// how far the song steps back, how fast it goes, and all that was played so
// far. It is kept while the app is open, so that whoever looks at another page
// finds it as it was.

import { batch, computed, signal, type ReadonlySignal, type Signal } from '@preact/signals';
import { isOn, now, play, position, stop } from '../../app/player';
import { now as today, prefs, putDoc, savePrefs } from '../../app/state';
import { harmonyOf } from '../../engine/freestyle/fitting';
import {
  barIn,
  placed,
  roundOf,
  stripOf,
  wholeOf,
  withBars,
  type Place,
  type PlanBar,
  type Under,
} from '../../engine/freestyle/plan';
import {
  secondsAt,
  written,
  type Freestyle,
  type Manner,
  type Played,
} from '../../engine/freestyle/takes';
import type { Harmony, Piece } from '../../engine/player/piece';
import { PLAYABLE, type Playable } from '../instruments/families';
import { mannerOf } from '../instruments/live';
import type { Into } from './into';
import { roundOfPiece, type Round } from './round';
import { pageOf } from './way';

/** What takes that are kept are called in the record. */
export const KIND = 'freestyle';

/** What was played in one round, with what was chosen then. */
export interface Take extends Omit<Freestyle, 'as' | 'manner'> {
  id: string;
  /** Which one it was since the app was opened. Those out of the record have none. */
  number?: number;
  as: Playable;
  manner: Manner;
}

/** A take that is heard with the song: in its bars, or in all of it. */
export interface Hearing {
  take: Take;
  isWhole: boolean;
}

export interface Desk {
  /** What is played into. */
  into: Signal<Into>;
  /** The piece at the speed that is chosen, and its key and its chords. */
  base: ReadonlySignal<Piece>;
  harmony: ReadonlySignal<Harmony>;
  /** The bars that are the learner's. Null for all of it. */
  place: Signal<Place | null>;
  /** How far the song steps back in them, from 0 to 1, and who does not. */
  back: Signal<number>;
  stay: Signal<ReadonlySet<string>>;
  /** Percent of the speed of the song. */
  pace: Signal<number>;
  /** Those that are not kept in the record, the last one first. */
  takes: Signal<readonly Take[]>;
  hearing: Signal<Hearing | null>;
  round: ReadonlySignal<Round>;
  /** Every bar of the song as it is drawn. */
  strip: ReadonlySignal<PlanBar[]>;
}

/** The instrument that is played into songs. */
export const chosenAs = (): Playable => {
  const { as } = prefs.value.freestyle;
  return PLAYABLE.find((one) => one === as) ?? 'piano';
};

export const saveChoice = (some: Partial<(typeof prefs.value)['freestyle']>): void =>
  void savePrefs({ freestyle: { ...prefs.value.freestyle, ...some } });

/** So many takes are held that nobody has kept. */
const MOST = 30;
/** So far the song steps back, as long as nobody has said how far. */
const BACK = 0.3;

function makeDesk(first: Into): Desk {
  const into = signal(first);
  const place = signal<Place | null>(null);
  const back = signal(BACK);
  const stay = signal<ReadonlySet<string>>(new Set());
  const pace = signal(100);
  const takes = signal<readonly Take[]>([]);
  const hearing = signal<Hearing | null>(null);
  const usual = computed(() => withBars(into.value.piece(1)));
  const base = computed(() =>
    pace.value === 100 ? usual.value : withBars(into.value.piece(pace.value / 100)),
  );
  /** (It is the same music at every speed, and is listened to once.) */
  const told = computed(() => harmonyOf(usual.value));
  const harmony = computed(() => {
    const { key, chords } = told.value;
    const by = 100 / pace.value;
    return { key, chords: chords.map((chord) => ({ ...chord, at: chord.at * by })) };
  });
  let count = 0;
  /** What was being played when the piece was stopped. If it goes on from there, it is still the same take. */
  let cut: Take | null = null;
  const round = computed((): Round => {
    const heard = hearing.value;
    const piece = base.value;
    const its = heard ? heard.take.place : place.value;
    const where = its && placed(its, piece.bars.length);
    const plan = heard?.isWhole ? wholeOf(piece, where) : roundOf(piece, where);
    const { title, home } = into.value;
    return roundOfPiece(piece, plan, {
      name: pageOf(home),
      title,
      home: pageOf(home),
      stand: { back: back.peek(), stay: stay.peek() },
      take: heard && { notes: heard.take.notes, as: heard.take.as, manner: heard.take.manner },
      onTake: (notes, isCut) => {
        const as = chosenAs();
        const made = today().getTime();
        count += 1;
        const take: Take = {
          id: `${made.toString(36)}-${count}`,
          number: count,
          into: home,
          title,
          place: where,
          back: back.peek(),
          ...(stay.peek().size > 0 ? { stay: [...stay.peek()] } : {}),
          as,
          manner: mannerOf(as),
          notes,
          made,
        };
        cut = isCut ? take : null;
        takes.value = [take, ...takes.peek()].slice(0, MOST);
      },
      goesOn: (from): readonly Played[] => {
        const before = cut;
        cut = null;
        const last = before?.notes.at(-1);
        if (!before || !last || secondsAt(plan, last.at) > from + 0.05) return [];
        if (!takes.peek().includes(before)) return [];
        count -= 1;
        takes.value = takes.peek().filter((one) => one !== before);
        return before.notes;
      },
    });
  });
  const strip = computed(() => {
    const { bars } = base.value;
    const its = hearing.value ? hearing.value.take.place : place.value;
    return stripOf(base.value, its && placed(its, bars.length));
  });
  return { into, base, harmony, place, back, stay, pace, takes, hearing, round, strip };
}

/** The desks that were opened last. */
let desks: Desk[] = [];
const HELD = 3;

/** The desk of something: as it was left, or a new one. */
export function deskOf(into: Into): Desk {
  const old = desks.find((desk) => desk.into.peek().home === into.home);
  const desk = old ?? makeDesk(into);
  // (What plays goes on being the same, also when its page has been left and is opened again.)
  if (desk.into.peek().print !== into.print) {
    if (now.peek()?.piece.name === pageOf(into.home)) stop();
    desk.into.value = into;
  }
  desks = [desk, ...desks.filter((one) => one !== desk)].slice(0, HELD);
  return desk;
}

export const nameOn = (desk: Desk): string => pageOf(desk.into.peek().home);
export const isPlayingOn = (desk: Desk): boolean => isOn(nameOn(desk));

/** Changes what is chosen. What plays goes on with it at once: from the beginning of the new round, or from where it is. */
export function change(desk: Desk, how: () => void, staysThere = false): void {
  const plays = now.peek();
  const isMine = plays?.piece.name === nameOn(desk);
  const before = desk.round.peek();
  const { bar, share } = barIn(before.plan, position.peek());
  batch(how);
  const after = desk.round.peek();
  if (!isMine || after === before) return;
  if (plays!.isPaused) return stop();
  const its = after.plan.bars[bar];
  play(after.piece, staysThere && its ? its.at + share * its.long : 0);
}

/** Begins to play: at the beginning of the round, or at a second of the song where all of it is played. */
export function begin(desk: Desk, from?: number): void {
  const isAllOfIt = !desk.place.peek() && !desk.hearing.peek();
  const { piece } = desk.round.peek();
  play(piece, isAllOfIt ? (desk.pace.peek() === 100 ? from : undefined) : 0);
}

/** How the song stands behind whoever plays: heard at once. */
export function stand(desk: Desk, how: { back?: number; stay?: ReadonlySet<string> }): void {
  if (how.back !== undefined) desk.back.value = how.back;
  if (how.stay) desk.stay.value = how.stay;
  desk.round.peek().stand({ back: desk.back.peek(), stay: desk.stay.peek() });
}

/** What is heard in a gap as long as nobody has said: the drums of the song, or where it has none its last bars again. */
export const usualUnder = ({ parts }: Piece): Under =>
  parts.some(({ role }) => role === 'drums') ? 'drums' : 'band';

/** Writes a take into the record. */
export async function keep(desk: Desk, { id, number: _number, ...take }: Take): Promise<void> {
  await putDoc<Freestyle>(KIND, id, { ...take, notes: written(take.notes) });
  desk.takes.value = desk.takes.peek().filter((one) => one.id !== id);
}
