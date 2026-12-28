// What sessions hold where something is switched off or cannot be done: on a
// phone without keys, on a bus, in a room where others would hear it.

import { beforeAll, describe, expect, it } from 'vitest';
import { CHAPTERS } from '../src/content/lessons';
import { createScheduler, type Scheduler } from '../src/engine/schedule/scheduler';
import { currentSong, planSession, type PlanInput } from '../src/engine/session/planner';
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

  it('beside practice, a lesson is about what is practised or about the app itself', () => {
    const { learner, person, wake, plan, play } = someone(['reading', 'theory'], 'small-waltz');
    wake(0);
    play();
    // Somebody who has read how the app works and everything that reading notes rests on, and nothing else.
    const under = new Set(CHAPTERS[0]!.lessons.map(({ id }) => id));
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
});
