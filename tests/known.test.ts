import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Field, Island } from '../src/engine/map';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import type { AttemptData, SkillDef } from '../src/engine/skills/types';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import { filled } from '../src/screens/skills/IslandMap';
import { goingOn } from '../src/screens/skills/Quest';
import { fieldSays, islandSays, percent, skillSays } from '../src/screens/skills/words';
import type { EventRecord } from '../src/store/db';

// What the page "What I know" says: in words, and by how full a field is.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});
afterEach(() => void vi.useRealTimers());

/** A song in F, with a B flat in it, and one in D, with an F sharp. */
const own = (id: string, key: string, notes: string) =>
  loadSong({
    id,
    title: id,
    abc: `X:1\nT:${id}\nM:4/4\nL:1/4\nK:${key}\n${notes}|]`,
    source: 'made for this test',
    origin: 'mine',
  });
const catalog = new Catalog([
  ...builtInSongs(),
  own('flat', 'F', 'FGAB|cBAF'),
  own('sharp', 'D', 'DEFG|FED2'),
  own('bent', 'C', 'G_AG^G|_B^AG2'),
]);
const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 10).getTime();
let n = 0;
const tried = (skill: string, day: number, correct = true, more: Partial<AttemptData> = {}) => {
  const t = T0 + day * DAY + (n += 1);
  const data = { skill, correct, grade: correct ? 3 : 1, day: learnerDay(new Date(t)), drill: 'x' };
  const event = { id: `e${n}`, deviceId: 'test', t, type: 'attempt', data: { ...data, ...more } };
  return event as EventRecord;
};
const learnerOf = (events: EventRecord[]) =>
  new Learner(scheduler, (id) => catalog.bkt(id)).replay(events);

describe('how sure the app is, in percent', () => {
  it('is never all or nothing while there is any doubt', () => {
    expect(percent(0)).toBe('0%');
    expect(percent(0.001)).toBe('1%');
    expect(percent(0.504)).toBe('50%');
    expect(percent(0.996)).toBe('99%');
    expect(percent(1)).toBe('100%');
  });
});

describe('what a field and an island say', () => {
  const field = (more: Partial<Field>): Field => ({
    id: 'x',
    skills: ['x'],
    short: 'x',
    title: 'x',
    share: 0,
    state: 'ahead',
    mark: null,
    isNext: false,
    x: 0,
    y: 0,
    ...more,
  });

  it('is its state, how sure the app is, and what is up with it', () => {
    expect(fieldSays(field({}))).toBe('not met yet');
    expect(fieldSays(field({ isNext: true }))).toBe('not met yet, you are here');
    expect(fieldSays(field({ state: 'met', share: 0.5 }))).toBe('on the way, 50%');
    expect(fieldSays(field({ state: 'met', share: 0.42, mark: 'gap' }))).toBe(
      'on the way, 42%, found to be missing',
    );
    expect(fieldSays(field({ state: 'known', share: 0.961, mark: 'due' }))).toBe(
      'known, 96%, due again',
    );
  });

  it('is how many are known', () => {
    const fields = [field({}), field({ state: 'met' }), field({ state: 'known' })];
    expect(islandSays({ fields } as unknown as Island)).toBe('1 of 3 known');
  });
});

describe('why a skill is where it is', () => {
  const D = 'keys.treble.62';
  const says = (
    id: string,
    events: EventRecord[],
    day: number,
    can: (def: SkillDef) => boolean = () => true,
  ) => {
    const now = new Date(T0 + day * DAY + 3_600_000);
    vi.useFakeTimers({ now });
    return skillSays(id, { learner: learnerOf(events), catalog, now, can });
  };

  it('tells what waits from what could be begun', () => {
    expect(says(D, [], 0)).toMatch(/^Not met yet\. In sessions it waits until/);
    expect(says('reading.treble.62', [], 0)).toBe('Not met yet. Nothing stands in its way.');
    const free = 'Not met yet. Nothing stands in its way.';
    expect(says(D, [tried('reading.treble.62', 0)], 0)).toBe(free);
    expect(says(D, [tried('reading.treble.62', 0, false)], 0)).not.toBe(free);
    // What cannot be practised here does not stand in the way of anything, in sessions neither.
    const jump = 'voice.interval';
    const matched = [tried('voice.match', 0)];
    expect(catalog.get(jump)!.prereqs).toEqual(['voice.match', 'ear.step-jump']);
    expect(says(jump, matched, 0)).not.toBe(free);
    expect(says(jump, matched, 0, (def) => def.area !== 'ear')).toBe(free);
  });

  it('says when it comes back', () => {
    const known = [tried(D, 0), tried(D, 1)];
    expect(says(D, known, 1)).toBe('Known. It comes back on Friday.');
    expect(says(D, known, 2)).toBe('Known. It comes back tomorrow.');
    expect(says(D, known, 3)).toBe('Known. It is due again now.');
    expect(says(D, known, 9)).toBe('Known. It is due again now.');
    // One slip does not undo it, but it is not kept quiet either.
    const slipped = [...known, tried(D, 3), tried(D, 4, false)];
    expect(learnerOf(slipped).known(D)).toBe(true);
    expect(says(D, slipped, 4)).toMatch(/^Known\. It went wrong the last time, but one slip/);
  });

  it('says what keeps it from being known', () => {
    const wrong = [tried(D, 0), tried(D, 0, false)];
    expect(says(D, wrong, 0)).toMatch(
      /^On the way\. It went wrong the last time\. It comes back tomorrow\.$/,
    );
    expect(says(D, [...wrong, tried(D, 0, false)], 0)).toMatch(/It went wrong the last times\./);
    const lucky = [tried(D, 0, false), tried(D, 0, false), tried(D, 0)];
    expect(learnerOf(lucky).known(D)).toBe(false);
    expect(says(D, lucky, 0)).toMatch(/It has gone right, but not often enough yet/);
  });
});

describe('where a song goes on', () => {
  const path = catalog.path('five-finger-walk')!;
  const at = (events: EventRecord[]) => {
    const on = goingOn(path, learnerOf(events));
    return on && [path.steps.indexOf(on.step), on.isInTime, on.skill];
  };
  const learned = (skill: string) => [0, 1].map((day) => tried(skill, day));
  const notes = path.steps.flatMap((step) => learned(step.notes));
  const times = path.steps.flatMap((step) => learned(step.time));

  it('is the first part that is not there yet, first note by note and then in time', () => {
    expect(at([])).toEqual([0, false, path.steps[0]!.notes]);
    expect(at(learned(path.steps[0]!.notes))).toEqual([1, false, path.steps[1]!.notes]);
    expect(at(notes)).toEqual([0, true, path.steps[0]!.time]);
    expect(at([...notes, ...times.slice(0, 6)])).toEqual([3, true, path.steps[3]!.time]);
    expect(at([...notes, ...times])).toBeNull();
  });
});

describe('how full a field is drawn', () => {
  /** The area inside a path of straight lines, and how high it reaches. */
  const measure = (body: string) => {
    const points: [number, number][] = [];
    let [x, y] = [0, 0];
    for (const [, letter, text] of body.matchAll(/([MLVZ])([^MLVZ]*)/g)) {
      const numbers = (text!.match(/-?[\d.]+/g) ?? []).map(Number);
      if (letter === 'Z') break;
      if (letter === 'V') y = numbers[0]!;
      else [x, y] = [numbers[0]!, numbers[1]!];
      points.push([x, y]);
    }
    let area = 0;
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]!;
      area += ax * by - bx * ay;
    });
    const ys = points.map((p) => p[1]);
    return { area: Math.abs(area) / 2, top: Math.min(...ys), bottom: Math.max(...ys) };
  };

  it('is as high as the belief is, from the bottom to the top', () => {
    const r = 30;
    const whole = measure(filled(1, r).body);
    // A six-sided field: three halves of the square root of three times the radius squared.
    expect(whole.area).toBeCloseTo((3 * Math.sqrt(3) * r * r) / 2, -1);
    expect([whole.top, whole.bottom]).toEqual([-r, r]);
    let before = 0;
    for (let share = 0.02; share < 1; share += 0.02) {
      const { body, level } = filled(share, r);
      expect(body, `${share}`).not.toMatch(/NaN|--/);
      const { area, top, bottom } = measure(body);
      expect(bottom).toBe(r);
      expect(top).toBeCloseTo(r - share * 2 * r, 0);
      expect(area, `${share}`).toBeGreaterThan(before);
      expect(area).toBeLessThanOrEqual(whole.area + 1);
      before = area;
      // The line is where the filling ends, from side to side.
      const [left, y, right] = level.match(/-?[\d.]+/g)!.map(Number);
      expect(left).toBe(-right!);
      expect(y).toBe(top);
    }
    expect(measure(filled(0.5, r).body).area).toBeCloseTo(whole.area / 2, -1);
  });

  it('is nothing at all before the first try, and has no line in it when it is full', () => {
    expect(filled(0)).toEqual({ body: '', level: '' });
    expect(filled(1).level).toBe('');
  });
});

describe('notes with a sharp or a flat', () => {
  const finds = (id: string) => catalog.path(id)!.steps.flatMap((s) => s.newNotes);

  it('have the name in a song that stands on its page', () => {
    const names = (id: string) => finds(id).map(({ find }) => catalog.get(find)!.short);
    expect(names('flat')).toEqual(['F4', 'G4', 'A4', 'B♭4', 'C5']);
    expect(names('sharp')).toEqual(['D4', 'E4', 'F♯4', 'G4']);
    // One key by two names, as the page has it.
    expect(names('bent')).toEqual(['G4', 'A♭4', 'G♯4', 'B♭4', 'A♯4']);
  });

  it('are read as they are written and found where they sound', () => {
    const flat = finds('flat').find(({ midi }) => midi === 70)!;
    expect(catalog.get(flat.read)).toMatchObject({
      title: 'Read B♭4 on the treble staff',
      params: { midi: 70, note: { letter: 'B', alter: -1, octave: 4 } },
    });
    expect(catalog.get(flat.find)).toMatchObject({
      title: 'Find B♭4 on the keys',
      prereqs: [flat.read],
      params: { midi: 70, note: { letter: 'B', alter: -1, octave: 4 } },
    });
    // Every part of the song rests on that very skill, and on no other for the key.
    const part = catalog.get('song.flat.notes.1-2')!;
    expect(part.prereqs).toContain(flat.find);
    expect(part.prereqs.filter((id) => id.includes('.70'))).toEqual([flat.find]);
  });

  it('keep the names they had in the record: a sharp has none added, and neither has a white key', () => {
    for (const { read, find } of [...finds('sharp'), ...finds('five-finger-walk')])
      expect(`${read} ${find}`).toMatch(/^reading\.\w+\.\d+ keys\.\w+\.\d+$/);
  });
});
