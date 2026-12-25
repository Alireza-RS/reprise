// What sessions hold where something is switched off or cannot be done: on a
// phone without keys, on a bus, in a room where others would hear it.

import { beforeAll, describe, expect, it } from 'vitest';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import {
  currentSong,
  nextNew,
  nextReview,
  planSession,
  type PlanInput,
} from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import { isSung, type Area, type SkillDef } from '../src/engine/skills/types';
import { builtInSongs } from '../src/engine/songs/library';
import { dice, MadeUp } from './helpers/learners';

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const AREAS = ['song', 'reading', 'keys', 'rhythm', 'ear', 'theory', 'voice'] as const;
const catalog = new Catalog(builtInSongs());

/** Drills that nobody has built yet. */
const unbuilt = (def: SkillDef) => def.area === 'guitar' || def.drill === 'hands-chunk';

/** Somebody whose sessions hold only some kinds of practice, and who may have chosen a song. */
function someone(on: readonly Area[], song: string | null = null) {
  const learner = new Learner(scheduler, (id) => catalog.bkt(id));
  const person = new MadeUp(learner, catalog, {}, dice(7), 0);
  const can = (def: SkillDef) =>
    !unbuilt(def) && on.includes(def.area) && (!isSung(def) || on.includes('voice'));
  const input = (): PlanInput => ({
    learner,
    catalog,
    now: new Date(person.now),
    minutes: 5,
    songId: currentSong(learner, catalog, song),
    can,
  });
  const plan = () => planSession(input());
  return {
    learner,
    person,
    can,
    input,
    plan,
    /** Ten in the morning of a day. */
    wake: (day: number) => (person.now = new Date(2026, 0, 5 + day, 10).getTime()),
    /** Plays the session that comes next, and gives back what it was made of. */
    play: () => {
      const { items } = plan();
      if (items.length > 0) person.play({ items, can });
      return items.map((item) => item.skill);
    },
  };
}

describe('sessions where something is left out', () => {
  // Singing alone is no session as long as nothing has been sung, and the settings do not offer it.
  const choices = Array.from({ length: (1 << AREAS.length) - 1 }, (_, i) =>
    AREAS.filter((_, bit) => (i + 1) & (1 << bit)),
  ).filter((on) => on.join() !== 'voice');

  it('there is always something to begin with, whatever is switched off', () => {
    expect(choices).toHaveLength(126);
    for (const on of choices) {
      const { wake, plan, can } = someone(on);
      wake(0);
      const { items } = plan();
      expect(items.length, on.join(' ')).toBeGreaterThan(0);
      for (const { skill } of items) expect(can(catalog.get(skill)!), skill).toBe(true);
    }
  });

  it('a day is only empty where everything that can be practised is known and rested', () => {
    // Alone, in pairs, and with one thing missing.
    for (const on of choices.filter((on) => ![3, 4, 5].includes(on.length))) {
      const { learner, wake, input, play } = someone(on);
      for (let day = 0; day < 21; day += 1) {
        wake(day);
        const before = input();
        const where = `${on.join(' ')}, day ${day}`;
        const isDue = learner.due(before.now).length > 0;
        const isNew = nextNew(before).length > 0;
        if (play().length > 0) continue;
        expect(isDue || isNew, where).toBe(false);
        expect(on.includes('theory'), where).toBe(false);
      }
    }
  });

  it('on a phone, reading goes on beyond the first song, with rhythms and ear games beside it', () => {
    const { learner, wake, play } = someone(['reading', 'rhythm', 'ear', 'theory']);
    const met = (kind: string) => [...learner.skills.keys()].filter((id) => id.startsWith(kind));
    wake(0);
    const first = play();
    expect(first.filter((id) => id.startsWith('reading.'))).not.toHaveLength(0);
    expect(first).toContain('rhythm.pulse');
    expect(first).toContain('ear.higher');
    const opening = new Set(met('reading.'));
    expect(opening.size).toBe(3);
    for (let day = 1; day < 10; day += 1) {
      wake(day);
      const before = met('reading.').length;
      play();
      // Never more at once than anywhere else.
      expect(met('reading.').length - before).toBeLessThanOrEqual(3);
    }
    expect(met('reading.').length).toBeGreaterThan(9);
    expect(met('rhythm.').length).toBeGreaterThan(3);
    expect(met('ear.').length).toBeGreaterThan(3);
    expect(met('keys.')).toEqual([]);
    expect(met('song.')).toEqual([]);
  });

  it('the notes of a song that cannot be played are read in the order of its passages, then those of the others', () => {
    const { learner, wake, play } = someone(['reading'], 'small-waltz');
    const read = (id: string) =>
      catalog.path(id)!.steps.flatMap(({ newNotes }) => newNotes.map((n) => n.read));
    const its = read('small-waltz');
    expect(its).toHaveLength(7);
    for (let day = 0; day < 8; day += 1) {
      wake(day);
      play();
    }
    const met = [...learner.skills.keys()];
    expect(met.slice(0, 7)).toEqual(its);
    // Pieces for the guitar and for two hands do not come by themselves.
    const others = catalog
      .allSongs()
      .filter(({ instrument, score }) => instrument !== 'guitar' && score.voices.length === 1);
    expect(others.length).toBeLessThan(catalog.allSongs().length);
    expect(new Set(met)).toEqual(new Set(others.flatMap(({ id }) => read(id))));
  });

  it('where songs are played, nothing runs ahead of them', () => {
    const { learner, wake, play } = someone(AREAS);
    wake(0);
    play();
    const song = catalog.path(currentSong(learner, catalog, null)!)!;
    const its = new Set(song.steps.flatMap(({ newNotes }) => newNotes.map((n) => n.read)));
    for (let day = 1; day < 4; day += 1) {
      wake(day);
      play();
      const read = [...learner.skills.keys()].filter((id) => id.startsWith('reading.'));
      expect(read.every((id) => its.has(id))).toBe(true);
      // The rest is let in once the song is learned.
      expect([...learner.skills.keys()].filter((id) => id.startsWith('ear.'))).toEqual([]);
    }
  });

  it('keys are found without reading, three new ones a session and six a day', () => {
    const { learner, wake, play } = someone(['keys']);
    wake(0);
    const met = () => [...learner.skills.keys()];
    const counts = [1, 2, 3].map(() => {
      play();
      return met().length;
    });
    expect(counts).toEqual([3, 6, 6]);
    expect(met().every((id) => id.startsWith('keys.'))).toBe(true);
    wake(1);
    play();
    expect(met()).toHaveLength(9);
  });

  it('a passage waits until its notes have been met, by finding them or at least by reading them', () => {
    const passage = /^song\..*\.notes\./;
    for (const on of [
      ['song', 'keys'],
      ['song', 'reading'],
      ['song', 'reading', 'keys'],
    ] as Area[][]) {
      // Its first passage has more notes than one session brings.
      const { learner, wake, plan, play } = someone(on, 'small-waltz');
      wake(0);
      expect(plan().items.filter(({ skill }) => passage.test(skill))).toEqual([]);
      for (let i = 0; i < 40; i += 1) {
        const { items } = plan();
        const fresh = items.find(({ skill, fresh }) => fresh && passage.test(skill));
        if (fresh) {
          const at = items.indexOf(fresh);
          const met = new Set([
            ...learner.skills.keys(),
            ...items.slice(0, at).map((x) => x.skill),
          ]);
          const needs = catalog.get(fresh.skill)!.prereqs.filter((id) => id.startsWith('keys.'));
          expect(needs.length).toBeGreaterThan(0);
          const kind = on.includes('keys') ? 'keys' : 'reading';
          for (const id of needs)
            expect(met.has(id.replace(/^keys/, kind)), `${on.join(' ')}: ${id}`).toBe(true);
        }
        play();
        wake(Math.floor(i / 2) + 1);
      }
      expect([...learner.skills.keys()].filter((id) => passage.test(id)).length).toBeGreaterThan(3);
    }
    // Without either of them the songs come by themselves.
    const { wake, play } = someone(['song']);
    wake(0);
    expect(play().filter((id) => passage.test(id))).not.toHaveLength(0);
  });

  it('songs are played in time also where rhythms by themselves are left out', () => {
    const { learner, wake, play } = someone(['song', 'reading', 'keys']);
    for (let day = 0; day < 8; day += 1) {
      wake(day);
      play();
    }
    const met = [...learner.skills.keys()];
    expect(met.some((id) => /^song\..*\.time\./.test(id))).toBe(true);
    expect(met.some((id) => id.startsWith('rhythm.'))).toBe(false);
  });

  it('a day with nothing else in it holds a part of a lesson, until its question has been asked', () => {
    const { learner, person, wake, plan, can } = someone(['theory']);
    const course = catalog.fixedSkills().filter(({ area }) => area === 'theory');
    wake(0);
    const parts: string[] = [];
    for (let i = 0; i < 12 && plan().items.length > 0; i += 1) {
      const { items } = plan();
      expect(items).toHaveLength(1);
      expect(items[0]!.reason).toBe('why');
      parts.push(items[0]!.skill);
      person.play({ items, can });
      // The page writes down how far it was read; a made-up learner reads all of the part.
      const lesson = items[0]!.skill.replace('theory.', '');
      const part = catalog.lessonPart(lesson, learner.stepsRead(lesson))!;
      learner.apply({
        id: `r${i}`,
        deviceId: 'made-up',
        t: person.now,
        type: 'lesson',
        data: { lesson, step: part.to },
      });
      if (!part.ends) continue;
      person.practise(catalog.get(items[0]!.skill)!);
    }
    // It begins at the beginning of the course, and one lesson is enough for a day.
    expect(new Set(parts)).toEqual(new Set([course[0]!.id]));
    expect(plan().items).toEqual([]);
    wake(1);
    expect(plan().items.map(({ skill }) => skill)).toContain(course[0]!.id);
  });

  it('beside practice, a lesson is always about what is practised', () => {
    const { learner, person, wake, plan, play } = someone(['reading', 'theory'], 'small-waltz');
    wake(0);
    play();
    // Somebody who has read everything that reading notes rests on, and nothing else.
    const under = new Set<string>();
    const dig = (lesson: string) => {
      if (under.has(lesson)) return;
      under.add(lesson);
      for (const id of catalog.get(`theory.${lesson}`)!.prereqs) dig(id.replace('theory.', ''));
    };
    dig(catalog.get('reading.treble.60')!.why);
    for (const lesson of under) {
      learner.apply({
        id: `read ${lesson}`,
        deviceId: 'made-up',
        t: person.now,
        type: 'lesson',
        data: { lesson, step: 99 },
      });
      person.practise(catalog.get(`theory.${lesson}`)!);
    }
    wake(1);
    const { items } = plan();
    expect(items.length).toBeGreaterThan(3);
    expect(items.filter(({ reason }) => reason === 'why')).toEqual([]);
  });

  it('the next review is one that sessions here would hold', () => {
    const { learner, person, wake, input } = someone(AREAS);
    wake(0);
    person.practise(catalog.get('reading.treble.60')!);
    wake(1);
    person.practise(catalog.get('ear.higher')!);
    const day = (on: readonly Area[]) => {
      const next = nextReview({ ...input(), can: (def) => on.includes(def.area) });
      return next && learnerDay(next);
    };
    const [reading, ear] = ['reading.treble.60', 'ear.higher'].map((id) => learner.dueDay(id));
    expect(day(['reading', 'ear'])).toBe([reading, ear].sort()[0]);
    expect(day(['ear'])).toBe(ear);
    expect(day(['rhythm'])).toBeNull();
    // What a larger part covers is not asked for by itself either.
    const song =
      catalog.path('stepping-stones') ?? catalog.path(currentSong(learner, catalog, null)!)!;
    const small = song.steps[0]!.notes;
    const large = catalog.dependents(small).find((id) => id.includes('.notes.'))!;
    wake(2);
    person.practise(catalog.get(small)!);
    const alone = day(['song']);
    expect(alone).toBe(learner.dueDay(small));
    for (let i = 3; i < 9; i += 1) {
      wake(i);
      person.practise(catalog.get(large)!);
    }
    expect(learner.known(large)).toBe(true);
    expect(day(['song'])).toBe(learner.dueDay(large));
  });
});
