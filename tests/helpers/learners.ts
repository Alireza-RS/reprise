// Made-up learners. Each has a mind of its own: what it calls a place on the
// staff, which key it presses for a name, how often it slips. With one thing
// in that mind wrong on purpose, a whole session can be played through, and
// the app has to find out what it was.

import { attemptsOf } from '../../src/drills/attempts';
import type { DrillResult } from '../../src/drills/types';
import { LETTERS, noteName, spelledToMidi, type Clef } from '../../src/engine/music/notes';
import type { SpelledNote } from '../../src/engine/music/notes';
import { learnerDay } from '../../src/engine/schedule/scheduler';
import { gradeRun } from '../../src/engine/session/grade';
import { FAR, lookInside, type WrongKey } from '../../src/engine/session/inside';
import { planSession, type PlanItem } from '../../src/engine/session/planner';
import { Sitting, type SittingInput, type Step, type Talk } from '../../src/engine/session/sitting';
import { findingSkill, type Catalog } from '../../src/engine/skills/catalog';
import type { Learner } from '../../src/engine/skills/learner';
import type { SkillDef } from '../../src/engine/skills/types';
import type { EventRecord } from '../../src/store/db';

export interface Mind {
  /** What this learner takes a note on the staff for. */
  reads?: (note: SpelledNote, clef: Clef) => SpelledNote;
  /** The key they press for a note they have in mind. */
  finds?: (note: SpelledNote) => number;
  /** How often a finger or an eye slips, whatever is known. */
  slip?: number;
  /** How often a note goes wrong when the hand has to jump to it. */
  jumpSlip?: number;
  /** How often each other skill goes right. Default always. */
  can?: (skill: string) => number;
  /** What stands out when a passage is played in time or sung. A third of its notes then miss their moment. */
  shows?: (skill: string) => string[];
}

/** The same steps up or down the letters, without a sign. */
export const lettersOn = (note: SpelledNote, steps: number): SpelledNote => {
  const index = note.octave * 7 + LETTERS.indexOf(note.letter) + steps;
  return { letter: LETTERS[((index % 7) + 7) % 7]!, octave: Math.floor(index / 7), alter: 0 };
};

export interface Played {
  steps: (Step & { correct: boolean })[];
  talks: Talk[];
}

/** Something at random that comes out the same every time. */
export function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class MadeUp {
  /** Moves on as they practise. */
  now: number;
  private events = 0;

  constructor(
    readonly learner: Learner,
    readonly catalog: Catalog,
    public mind: Mind,
    private readonly random: () => number,
    start: number,
  ) {
    this.now = start;
  }

  private slips(): boolean {
    return this.random() < (this.mind.slip ?? 0);
  }

  /** The letter they would say. */
  private named(note: SpelledNote, clef: Clef): SpelledNote {
    const read = this.mind.reads?.(note, clef) ?? note;
    return this.slips() ? lettersOn(note, this.random() < 0.5 ? 1 : -1) : read;
  }

  /** The key they would press. */
  private pressed(note: SpelledNote, clef: Clef): number {
    const read = this.mind.reads?.(note, clef) ?? note;
    const key = this.mind.finds?.(read) ?? spelledToMidi(read);
    return this.slips() ? key + (this.random() < 0.5 ? 1 : -1) : key;
  }

  /** How they would get through a drill. */
  try(def: SkillDef, step?: Step): DrillResult {
    const base = { ms: def.seconds * 400, source: 'screen' };
    const right = { correct: true, grade: 3 as const, ...base };
    const wrong = { correct: false, grade: 1 as const, ...base };
    if (def.drill === 'why') {
      if (step?.inShort || !step) return right;
      return step.reason === 'why' ? { ...right, unmarked: true } : right;
    }
    if (def.drill === 'name-note') {
      const { clef, note } = def.params as { clef: Clef; note: SpelledNote };
      const got = this.named(note, clef);
      const names = { expected: noteName(note), got: noteName({ ...got, alter: 0 }) };
      return got.letter === note.letter ? right : { ...wrong, ...names };
    }
    if (def.drill === 'find-note') {
      const { clef, note, midi } = def.params as { clef: Clef; note: SpelledNote; midi: number };
      const got = this.pressed(note, clef);
      const names = { expected: noteName(note), got: noteName(got) };
      return got === midi ? right : { ...wrong, ...names };
    }
    if (def.params.songId && ['wait-chunk', 'play-time'].includes(def.drill)) {
      const song = this.catalog.song(def.params.songId as string)!;
      const [from, to] = step?.part ?? [def.params.fromBar as number, def.params.toBar as number];
      const notes = song.score.melody.filter((n) => n.bar >= from && n.bar <= to);
      const seen = def.drill === 'play-time' ? (this.mind.shows?.(def.id) ?? []) : [];
      const slips = notes.flatMap((n, index): WrongKey[] => {
        const before = notes[index - 1];
        const isFar = !!before && Math.abs(n.midi - before.midi) >= FAR;
        const beside = isFar && this.random() < (this.mind.jumpSlip ?? 0);
        const got = this.pressed(n.spelled, n.clef) + (beside ? 2 : 0);
        if (got !== n.midi) return [{ index, got }];
        return seen.length > 0 && index % 3 === 0 ? [{ index, got: null }] : [];
      });
      const played = notes.map((n) => ({
        midi: n.midi,
        bar: n.bar,
        skill: findingSkill(song, n),
      }));
      const missed = slips.flatMap(({ index, got }) => (got === null ? [] : [{ index, got }]));
      const [first] = missed;
      return {
        ...base,
        ...gradeRun(slips.length, notes.length),
        wrong: slips.length,
        total: notes.length,
        ...lookInside(played, slips),
        ...(def.drill === 'play-time' ? { seen } : {}),
        ...(first
          ? { expected: noteName(notes[first.index]!.spelled), got: noteName(first.got) }
          : {}),
        also: missed.map(({ index, got }) => ({
          skill: played[index]!.skill,
          correct: false,
          expected: noteName(notes[index]!.spelled),
          got: noteName(got),
        })),
      };
    }
    const goesWell = this.random() < (this.mind.can?.(def.id) ?? 1) && !this.slips();
    const seen = this.mind.shows ? { seen: this.mind.shows(def.id) } : {};
    return goesWell ? { ...right, ...seen } : { ...wrong, ...seen };
  }

  /** Tries something and lets the record know, as the app does. */
  practise(def: SkillDef, step?: Step): DrillResult {
    const result = this.try(def, step);
    this.now += def.seconds * 1000;
    if (result.unmarked) return result;
    const more = {
      ...(step?.practice ? { practice: true } : {}),
      ...(step?.part ? { part: step.part } : {}),
    };
    for (const attempt of attemptsOf(def, result, more)) {
      this.events += 1;
      this.learner.apply({
        id: `m${this.events}`,
        deviceId: 'made-up',
        t: this.now,
        type: 'attempt',
        data: { ...attempt, day: learnerDay(new Date(this.now)) } as unknown as EventRecord['data'],
      });
    }
    return result;
  }

  /** Plays a session through to its end. `onTalk` is what the learner makes of what is said. */
  play(
    input: Partial<SittingInput> & Pick<SittingInput, 'items'>,
    { look, onTalk }: { look?: string; onTalk?: (talk: Talk) => void } = {},
  ): Played {
    const began = this.now;
    const sitting = new Sitting({
      learner: () => this.learner,
      catalog: () => this.catalog,
      can: () => true,
      now: () => new Date(this.now),
      elapsed: () => (this.now - began) / 1000,
      minutes: () => 5,
      lessons: () => true,
      endOnWin: () => true,
      onGap: (gap) =>
        this.learner.apply({
          id: `g${(this.events += 1)}`,
          deviceId: 'made-up',
          t: this.now,
          type: 'gap',
          data: gap as unknown as EventRecord['data'],
        }),
      ...input,
    });
    if (look) sitting.look(look);
    const played: Played = { steps: [], talks: [] };
    for (let turn = 0; sitting.phase !== 'over'; turn += 1) {
      if (turn > 300) throw new Error('This session does not come to an end.');
      if (sitting.phase === 'talk') {
        played.talks.push(sitting.talk!);
        onTalk?.(sitting.talk!);
        this.now += 5000;
        sitting.carryOn();
        continue;
      }
      const step = sitting.item!;
      const result = this.practise(this.catalog.get(step.skill)!, step);
      played.steps.push({ ...step, correct: result.correct });
      sitting.answer(result);
    }
    return played;
  }

  /** The session the app would plan for them now. */
  planned(songId: string, can: SittingInput['can'] = () => true): PlanItem[] {
    const { learner, catalog } = this;
    return planSession({ learner, catalog, now: new Date(this.now), minutes: 5, songId, can })
      .items;
  }

  /** Practises once a day, at ten in the morning, and goes on until `until` says that it is enough. */
  daily(songId: string, days: number, until: (played: Played) => boolean = () => false): Played[] {
    const out: Played[] = [];
    for (let day = 0; day < days; day += 1) {
      const next = new Date(this.now);
      next.setDate(next.getDate() + 1);
      next.setHours(10, 0, 0, 0);
      this.now = next.getTime();
      const played = this.play({ items: this.planned(songId) });
      out.push(played);
      if (until(played)) break;
    }
    return out;
  }
}
