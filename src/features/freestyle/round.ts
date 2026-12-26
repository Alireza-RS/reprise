// What plays while somebody plays along: some bars of a piece, the bars that
// are theirs, and a few more, round and round, or all of it from the beginning
// to the end. The piece is played by whoever plays it anywhere else, leg by
// leg, and each leg is begun a little ahead, so that nothing is heard of the
// cuts. What is played along is written down on the same clock, round by round.

import { signal, type Signal } from '@preact/signals';
import { prefs } from '../../app/state';
import { DRUM_KIT, hitDrum } from '../../audio/drums';
import {
  audio,
  audioTimeOf,
  playSequence,
  type Sequence,
  type SequenceEvent,
} from '../../audio/engine';
import { rangeOf, reachOf } from '../../audio/instruments';
import { isHeardIn, partsIn, type Leg, type Plan, type PlanBar } from '../../engine/freestyle/plan';
import {
  barsAt,
  keysFor,
  levelOf,
  timed,
  written,
  type Manner,
  type Played,
} from '../../engine/freestyle/takes';
import type { Piece, Running, Step } from '../../engine/player/piece';
import { since } from '../../engine/score/resume';
import type { Playable } from '../instruments/families';
import { soundOf, type Begun } from '../instruments/live';

/** The part of whoever played along, where a take is heard. */
export const YOU = 'you';

/** Some notes that are heard with the piece, and who plays them. */
export interface Heard {
  notes: readonly Played[];
  as: Playable;
  manner: Manner;
}

/** How far the piece steps back in the learner's bars, from 0 to 1, and which of its parts do not. */
export interface Stand {
  back: number;
  stay: ReadonlySet<string>;
}

/** A note that is being played, in seconds of its round. */
interface Sounding {
  from: number;
  to: number | null;
  key: number;
  force: number;
  isJoined: boolean;
}

export interface Round {
  piece: Piece;
  plan: Plan;
  /** Lets the piece step back by another amount from now on. */
  stand: (how: Stand) => void;
  /** Somebody plays a note. Gives back who is told when it ends. */
  press: (note: Begun) => (at: number) => void;
  /** What has been played in the round that is going on. A note that is held has no length yet. */
  playing: Signal<readonly (Omit<Played, 'long'> & { long: number | null })[]>;
  /** Whether it sounds. Its recordings may have to be fetched first. */
  isUnderWay: Signal<boolean>;
}

/** So long before it is due a leg is begun, in seconds, and so often it is looked whether one is, in ms. */
const AHEAD = 2.5;
const LOOK_EVERY = 200;
/** A note this short before the end of a round was meant for the beginning of the next one, in seconds. */
const EARLY = 0.12;

/** The lanes of what is played besides the piece. */
const [COUNTS, DRUMMER, TAKE] = [0, 1, 2];

/** A bar that is counted. */
function countsIn({ at, long, beats }: PlanBar): SequenceEvent[] {
  const many = Math.max(1, Math.round(beats));
  return Array.from({ length: many }, (_, beat) => ({
    at: at + (beat * long) / many,
    dur: 0.05,
    midi: [],
    lane: COUNTS,
    click: beat === 0 ? 'first' : 'other',
  }));
}

const [KICK, SNARE, HAT] = [36, 38, 42];
/** The plainest beat there is, for a piece without drums: kick and snare by turns, and a hi-hat between them. */
function drumsIn({ at, long, beats, isThrees }: PlanBar): SequenceEvent[] {
  const many = Math.max(1, Math.round(beats));
  const each = isThrees ? 3 : 2;
  const stroke = (beat: number, key: number, loud: number): SequenceEvent => ({
    at: at + (beat * long) / many,
    dur: 0.2,
    midi: [],
    lane: DRUMMER,
    play: (when, into) => void hitDrum(audio(), { key, loud }, when, into, prefs.value.drumVolume),
  });
  return Array.from({ length: many }, (_, beat) => {
    const isSnare = beat % 2 === 1 || (beat > 0 && beat === many - 1);
    return [
      isSnare ? stroke(beat, SNARE, 96) : stroke(beat, KICK, 104),
      ...Array.from({ length: each }, (_, i) => stroke(beat + i / each, HAT, i === 0 ? 84 : 60)),
    ];
  }).flat();
}

/** The notes of a take as they are played again. */
function notesOf(plan: Plan, { notes, as, manner }: Heard): SequenceEvent[] {
  const its = timed(plan, notes);
  const keys =
    as === 'piano'
      ? its.map(({ key }) => key)
      : keysFor(
          its.map(({ key }) => key),
          rangeOf(as),
          reachOf(as),
        );
  return its.map(({ from, to, force, isJoined }, i) => ({
    at: from,
    dur: Math.max(0.05, to - from),
    midi: keys[i]!,
    lane: TAKE,
    how: {
      ...soundOf(as, force, manner),
      ...(as === 'piano' ? {} : { as }),
      ...(isJoined ? { isJoined } : {}),
    },
  }));
}

export function roundOfPiece(
  base: Piece,
  plan: Plan,
  how: Pick<Piece, 'name' | 'title' | 'home'> & {
    stand: Stand;
    /** A take that is heard with it. */
    take?: Heard | null;
    /** Is told what was played in a round when that is over. `isCut` says that it was stopped before its end. */
    onTake?: (notes: Played[], isCut: boolean) => void;
    /** What was played before it was stopped, where it goes on from this second. */
    goesOn?: (from: number) => readonly Played[];
  },
): Round {
  const { take, onTake } = how;
  let { stand } = how;
  const { legs, open, isRound, seconds: long } = plan;
  const extras: SequenceEvent[] = [
    ...plan.bars.flatMap((bar) =>
      bar.empty === 'counted' ? countsIn(bar) : bar.empty === 'drummed' ? drumsIn(bar) : [],
    ),
    ...(take ? notesOf(plan, take) : []),
  ].sort((a, b) => a.at - b.at);
  const parts = partsIn(base, plan);
  const playing: Round['playing'] = signal([]);

  /** When on the sound card's clock the first round has begun, as if all of it had been played. Null while nothing plays. */
  let clock: number | null = null;
  const isUnderWay = signal(false);
  /** The place at which it was begun. */
  let begun = 0;
  /** What was played in each round that is not over yet. */
  let rounds = new Map<number, Sounding[]>();
  /** Which round is seen. */
  let seen = 0;

  // ---- what is played along ----

  /** Which second of which round a moment of the sound card's clock is. */
  const placeOf = (at: number): { round: number; second: number } | null => {
    if (clock === null) return null;
    const gone = at - clock;
    if (gone < begun - EARLY) return null;
    const round = isRound ? Math.max(0, Math.floor((gone + EARLY) / long)) : 0;
    return { round, second: gone - round * long };
  };
  const heardNow = () => placeOf(audioTimeOf(performance.now()));
  /** Notes in bars from the beginning of the learner's bars. */
  const inBars = ({ from, to, key, force, isJoined }: Sounding) => {
    const at = barsAt(plan, from);
    return {
      at,
      long: to === null ? null : Math.max(0.01, barsAt(plan, to) - at),
      key,
      force,
      ...(isJoined ? { isJoined } : {}),
    };
  };
  const show = () => void (playing.value = (rounds.get(seen) ?? []).map(inBars));
  /** A round is over at some second of it: whatever is still held in it ends there. */
  const close = (round: number, second: number, isCut: boolean) => {
    const notes = rounds.get(round);
    rounds.delete(round);
    if (!notes?.length) return;
    for (const note of notes) note.to ??= Math.max(note.from + 0.05, second);
    onTake?.(
      written(notes.map((note) => ({ ...inBars(note), long: inBars(note).long ?? 0 }))),
      isCut,
    );
  };

  // ---- what plays ----

  const begin: Piece['begin'] = (from, { silent, onEnd, onFail }): Running => {
    const ctx = audio();
    begun = from;
    const quiet = new Set(silent);
    let living: { leg: Leg; origin: number; running: Running }[] = [];
    let beside: { until: number; sequence: Sequence }[] = [];
    let isOver = false;
    rounds = new Map();
    seen = 0;
    const before = how.goesOn?.(from) ?? [];
    if (before.length > 0)
      rounds.set(
        0,
        before.map((note) => again(plan, note)),
      );
    show();

    /** How loud a part is in a leg, from its beginning to its end. */
    const stepsFor = (part: string, { at, long: lasts }: Leg, origin: number): Step[] => {
      const low = stand.stay.has(part) ? 1 : levelOf(stand.back);
      const isIn = (second: number) => second >= open.from - 1e-6 && second < open.to - 1e-6;
      return [at, open.from, open.to]
        .filter((second, i) => i === 0 || (second > at && second < at + lasts))
        .map((second) => ({ at: origin + second, level: isIn(second) ? low : 1 }));
    };
    const settle = (one: (typeof living)[number]) => {
      for (const { id } of base.parts) one.running.fade(id, stepsFor(id, one.leg, one.origin));
    };
    const tell = () => {
      for (const one of living) settle(one);
    };

    /** The next leg that is to be begun: which round, and which of its legs. */
    let next = { round: 0, leg: legs.findIndex((leg) => leg.at + leg.long > from + 0.02) };
    if (next.leg < 0) next = { round: isRound && legs.length > 0 ? 1 : Infinity, leg: 0 };
    /** And the next round for what is played besides. */
    let nextRound = 0;

    const originOf = (round: number) => clock! + round * long;
    const beginLeg = ({ round, leg: k }: typeof next) => {
      const leg = legs[k]!;
      // (Only the very first one may begin in its middle.)
      const into = round === 0 && from > leg.at ? from - leg.at : 0;
      const isOut = base.parts.filter((part) => !isHeardIn(leg, part)).map(({ id }) => id);
      const one = { leg, origin: 0, running: null as Running | null };
      const ready = () => {
        if (isOver || !one.running) return;
        one.origin = originOf(round);
        settle({ ...one, running: one.running });
      };
      one.running = base.begin(leg.from + into, {
        silent: new Set([...quiet, ...isOut]),
        onEnd: () => undefined,
        onFail: () => {
          if (!isOver) onFail();
        },
        cue: {
          long: leg.long - into,
          when: (soonest) => {
            clock ??= soonest - from;
            isUnderWay.value = true;
            queueMicrotask(ready);
            return originOf(round) + leg.at + into;
          },
        },
      });
      living.push(one as (typeof living)[number]);
    };
    const beginBeside = (round: number) => {
      const first = round === 0 ? from : 0;
      const its = since(extras, first);
      if (its.length === 0) return;
      const startAt = originOf(round) + first;
      const sequence = playSequence(its, {
        startAt,
        isPiece: true,
        without: new Set(quiet.has(YOU) ? [TAKE] : []),
      });
      beside.push({ until: sequence.end + 3, sequence });
    };

    const look = () => {
      const { currentTime } = ctx;
      if (isOver || clock === null) return;
      while (originOf(next.round) + (legs[next.leg]?.at ?? Infinity) < currentTime + AHEAD) {
        beginLeg(next);
        const isLast = next.leg === legs.length - 1;
        next = isLast
          ? { round: isRound ? next.round + 1 : Infinity, leg: 0 }
          : { ...next, leg: next.leg + 1 };
      }
      while (originOf(nextRound) < currentTime + AHEAD && (isRound || nextRound === 0)) {
        beginBeside(nextRound);
        nextRound += 1;
      }
      // What is over is forgotten.
      living = living.filter(({ leg, origin, running }) => {
        const isGone = origin > 0 && origin + leg.at + leg.long + 3 < currentTime;
        if (isGone) running.stop();
        return !isGone;
      });
      beside = beside.filter(({ until }) => until > currentTime);
      const heard = heardNow();
      if (heard && heard.round > seen) {
        for (let round = seen; round < heard.round; round += 1) close(round, long, false);
        seen = heard.round;
        show();
      }
      if (!isRound && currentTime > clock + long + 0.05) onEnd();
    };
    const timer = window.setInterval(look, LOOK_EVERY);

    if (extras.some(({ lane }) => lane === DRUMMER)) void DRUM_KIT.fetch().catch(() => undefined);
    if (next.round === 0) {
      // The first leg says when all of it begins: as soon as its sounds are there.
      beginLeg(next);
      next =
        next.leg === legs.length - 1
          ? { round: isRound ? 1 : Infinity, leg: 0 }
          : { round: 0, leg: next.leg + 1 };
    } else {
      clock = ctx.currentTime + 0.1 - from;
      isUnderWay.value = true;
    }
    look();

    changed = tell;
    return {
      stop() {
        if (isOver) return;
        isOver = true;
        changed = () => undefined;
        window.clearInterval(timer);
        const heard = heardNow();
        for (const round of [...rounds.keys()].sort((a, b) => a - b))
          close(round, heard && heard.round === round ? heard.second : long, isCutAt(heard, round));
        for (const { running } of living) running.stop();
        for (const { sequence } of beside) sequence.stop();
        clock = null;
        isUnderWay.value = false;
        show();
      },
      at: () => {
        const gone = clock === null ? from : ctx.currentTime - clock;
        if (gone <= from) return from;
        return isRound ? gone % long : Math.min(gone, long);
      },
      fade: () => undefined,
      turn(part, isOn) {
        if (isOn) quiet.delete(part);
        else quiet.add(part);
        if (part === YOU) for (const { sequence } of beside) sequence.turn(TAKE, isOn);
        const its = base.parts.find(({ id }) => id === part);
        for (const { leg, running } of living)
          if (its && isHeardIn(leg, its)) running.turn(part, isOn);
      },
    };
  };
  let changed: () => void = () => undefined;
  const isCutAt = (heard: ReturnType<typeof placeOf>, round: number) =>
    heard !== null && heard.round === round && heard.second < long - EARLY;

  return {
    piece: {
      name: how.name,
      title: how.title,
      ...(how.home ? { home: how.home } : {}),
      parts: take
        ? [
            ...parts,
            {
              id: YOU,
              name: 'You',
              spots: timed(plan, take.notes)
                .map(({ from, to, key }) => ({ at: from, dur: to - from, high: key }))
                .sort((a, b) => a.at - b.at),
            },
          ]
        : parts,
      bars: plan.bars,
      seconds: long,
      isRound,
      isAlong: true,
      ...(base.isRecorded ? { isRecorded: true } : {}),
      silent: () => base.silent?.() ?? [],
      onSwitch: (silent) => base.onSwitch?.(silent.filter((id) => id !== YOU)),
      begin,
    },
    plan,
    stand(next) {
      stand = next;
      changed();
    },
    press({ key, force, isJoined, at }) {
      const place = placeOf(at);
      if (!place) return () => undefined;
      const note: Sounding = { from: place.second, to: null, key, force, isJoined };
      const its = rounds.get(place.round) ?? [];
      rounds.set(place.round, [...its, note]);
      show();
      return (end) => {
        // (The round may be over since, and the note with it.)
        if (note.to !== null || clock === null) return;
        note.to = Math.max(note.from + 0.02, end - clock - place.round * long);
        show();
      };
    },
    playing,
    isUnderWay,
  };
}

/** A note of a take that goes on: as it was played. */
function again(plan: Plan, note: Played): Sounding {
  const [its] = timed(plan, [note]);
  return {
    from: its?.from ?? 0,
    to: its?.to ?? 0.1,
    key: note.key,
    force: note.force,
    isJoined: note.isJoined === true,
  };
}
