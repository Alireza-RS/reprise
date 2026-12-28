// The openings as the lessons use them. One is fetched at the first press on
// anything that needs it. From then on it is at hand for every passage of every
// lesson. What the learner has changed about it, where it is cut or which note
// is its home, stays as it is and does not count here: a lesson speaks of the
// recording as it was found.

import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { Both } from '../../app/farsi';
import { solos } from '../../app/state';
import { shortPhrasesOf } from '../../engine/solo/phrases';
import { knownOf, type Known, type Solo } from '../../engine/solo/solo';
import { NotTaken } from '../songs/soundfiles';
import { keptAs, takeDaramad, withHome, type Daramad } from './daramad';
import { lineOf } from './keep';
import { NOT_HERE, NOT_SAVED } from './words';

/** A recording of which passages are heard. */
export interface Take {
  id: string;
  solo: Solo;
  known: Known & { home: number };
}

/** Where passages come from: an opening that may have to be fetched first, or what is there already. */
export type Source = Daramad | Take;

export interface Coming {
  /** How far it has been listened to, once it is here. Null while it is on its way. */
  share: number | null;
}
interface State {
  take?: Take;
  coming?: Coming;
  /** Why it did not work. */
  said?: string | Both;
}

const states = signal<Readonly<Record<string, State>>>({});
const asked = new Map<string, Promise<Take>>();

/** What is known of a recording, with the home note that it is counted from. */
export function takeOf(id: string, solo: Solo, known: Known): Take {
  // (Where no note is held anywhere there is still something to count from.)
  return { id, solo, known: { ...known, home: known.home ?? known.melody[0]?.midi ?? 60 } };
}

/** Whether an opening is still there as it was read. (It can be removed, and fetched again.) */
const isThere = (one: Daramad, take: Take | undefined): take is Take =>
  !!take && take.id === keptAs(one);

/** Brings an opening, however far away it is. Whoever asks for it meanwhile waits for the same one. */
export function bring(one: Daramad): Promise<Take> {
  const { from } = one;
  const have = states.peek()[from]?.take;
  const before = asked.get(from);
  if (before && (!have || isThere(one, have))) return before;
  const is = (state: State) => (states.value = { ...states.peek(), [from]: state });
  const found = (async () => {
    is({ coming: { share: null } });
    const onFar = (share: number) => is({ coming: { share } });
    await takeDaramad(one, onFar);
    const { id, solo } = solos.peek().find((it) => it.id === keptAs(one))!;
    const line = await lineOf(id, solo, onFar);
    if (!line) throw new NotTaken(NOT_HERE);
    const { home: _, ...asFound } = solo;
    const phrases = shortPhrasesOf(line, solo.seconds);
    const take = takeOf(id, solo, knownOf(line, withHome({ ...asFound, phrases })));
    is({ take });
    return take;
  })();
  asked.set(from, found);
  found.catch((error: unknown) => {
    asked.delete(from);
    is({ said: error instanceof NotTaken ? error.said : NOT_SAVED });
  });
  return found;
}

/** An opening on a page: there, on its way, or neither. What this device has already is opened without being asked for. */
export function useTake(one: Daramad): State & { isKept: boolean } {
  const id = keptAs(one);
  const state = states.value[one.from] ?? {};
  const take = isThere(one, state.take) ? state.take : undefined;
  useEffect(() => {
    if (id && !take) void bring(one).catch(() => undefined);
  }, [id]);
  const { coming, said } = state;
  return {
    ...(take ? { take } : {}),
    ...(coming ? { coming } : {}),
    ...(said ? { said } : {}),
    isKept: id !== undefined,
  };
}

/** Whether an opening is still where it comes from: nobody has asked for it here. */
export const isAway = (one: Daramad): boolean =>
  keptAs(one) === undefined && states.value[one.from] === undefined;

/** Any recording that passages come from, once it is there. */
export const broughtFrom = (source: Source): Promise<Take> =>
  'known' in source ? Promise.resolve(source) : bring(source);
