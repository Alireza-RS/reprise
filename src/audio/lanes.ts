// Notes and strokes that are played part by part, from any moment of a piece
// on: each part has a lane of its own, which can be closed and opened, and
// turned down and up, while all of it goes on.

import type { Piece, Seats, Shift, Step } from '../engine/player/piece';
import { since, until } from '../engine/score/resume';
import { audio, playSequence, type Sequence, type SequenceEvent, type Voice } from './engine';

export interface Lanes {
  events: readonly SequenceEvent[];
  /** Which lane of the events each part has. */
  laneOf: ReadonlyMap<string, number>;
  seconds: number;
  /** Has all of it begun as soon as there is what those need who are heard. */
  whenReady: (
    isHeard: (lane: number) => boolean,
    begin: () => Sequence,
    onFail: () => void,
  ) => { stop: () => void };
  /** Somebody is switched on, and needs their recordings now. */
  wants?: (lane: number) => void;
  /** Where all of it goes, and the way to the walls of a hall alone, which hear everybody already or only who sits far back (see ./seats). */
  into: () => AudioNode;
  around?: () => AudioNode;
  isInHall?: boolean;
  /** Who sits elsewhere than in their own seat when it begins. */
  seats?: () => Seats;
  voice?: Voice;
}

/** A moment for the sound card to get ready, in seconds. */
const SOON = 0.08;

export const beginLanes =
  (its: Lanes): Piece['begin'] =>
  (from, { silent, onEnd, onFail, cue }) => {
    const { events, laneOf, seconds, whenReady, wants, into, voice = 'keys' } = its;
    const { around, isInHall = false } = its;
    // A browser lets a page sound only from a click on.
    const ctx = audio();
    /** Who is silent now: it may change before the first note has been handed over. */
    const without = new Set([...silent].flatMap((id) => laneOf.get(id) ?? []));
    const faded = new Map<number, readonly Step[]>();
    const seats = new Map<number, Shift>();
    for (const [part, shift] of its.seats?.() ?? []) {
      const lane = laneOf.get(part);
      if (lane !== undefined) seats.set(lane, shift);
    }
    let sequence: Sequence | null = null;
    /** Where it began to play, and where it ends. */
    let begun = from;
    const ends = cue ? Math.min(seconds, from + cue.long) : seconds;
    const playing = whenReady(
      (lane) => !without.has(lane),
      () => {
        const soonest = ctx.currentTime + SOON;
        const due = cue ? cue.when(soonest) : soonest;
        const late = Math.max(0, soonest - due);
        begun = from + late;
        sequence = playSequence(since(cue ? until(events, ends) : events, begun), {
          startAt: due + late,
          target: into(),
          voice,
          onEnd,
          isPiece: true,
          ...{ without, seats, isInHall },
          ...(around ? { around } : {}),
        });
        for (const [lane, steps] of faded) sequence.fade(lane, steps);
        return sequence;
      },
      onFail,
    );
    return {
      stop: () => playing.stop(),
      at: () =>
        sequence ? Math.min(ends, Math.max(from, begun + ctx.currentTime - sequence.start)) : from,
      fade: (part, steps) => {
        const lane = laneOf.get(part);
        if (lane === undefined) return;
        faded.set(lane, steps);
        sequence?.fade(lane, steps);
      },
      seat: (part, shift) => {
        const lane = laneOf.get(part);
        if (lane === undefined) return;
        if (shift) seats.set(lane, shift);
        else seats.delete(lane);
        sequence?.seat(lane, shift);
      },
      turn: (part, isOn) => {
        const lane = laneOf.get(part);
        if (lane === undefined) return;
        if (isOn) without.delete(lane);
        else without.add(lane);
        sequence?.turn(lane, isOn);
        if (isOn) wants?.(lane);
      },
    };
  };
