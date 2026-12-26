import { beforeAll, describe, expect, it } from 'vitest';
import {
  fieldOf,
  growth,
  mountain,
  mountainRows,
  pathUp,
  skillMap,
  type Island,
  type Spot,
} from '../src/engine/map';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import type { SkillDef } from '../src/engine/skills/types';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';

// The map of what is known. It draws no conclusions of its own, so what is
// tested here is that it shows those of the learner model, and that its
// shapes hold together: no two fields on one spot, paths without a break.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});
/** Notes in both clefs and with a flat, so that both kinds of island have something to show. */
const OWN = loadSong({
  id: 'own',
  title: 'Own',
  abc: 'X:1\nT:Own\nM:4/4\nL:1/4\nK:F\nFGAB|cBAF|GABc|F4|]',
  source: 'made for this test',
  origin: 'mine',
});
const catalog = new Catalog([...builtInSongs(), OWN]);
const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 10).getTime();

let n = 0;
const event = (type: string, t: number, data: object): EventRecord => ({
  id: `e${(n += 1)}`,
  deviceId: 'test',
  t,
  type,
  data: { day: learnerDay(new Date(t)), ...data },
});
const tried = (skill: string, day: number, correct = true) =>
  event('attempt', T0 + day * DAY, { skill, correct, grade: correct ? 3 : 1, drill: 'x' });
const learned = (skill: string) => [0, 1, 3].map((day) => tried(skill, day));
const learnerOf = (events: EventRecord[]) =>
  new Learner(scheduler, (id) => catalog.bkt(id)).replay([...events].sort((a, b) => a.t - b.t));
const mapOf = (events: EventRecord[], songs = ['five-finger-walk'], day = 3) =>
  skillMap({
    learner: learnerOf(events),
    catalog,
    now: new Date(T0 + day * DAY + 3_600_000),
    songs,
    has: () => true,
  });
const island = (map: Island[], id: string) => map.find((i) => i.id === id)!;

const WALK = 'five-finger-walk';
const path = catalog.path(WALK)!;

/** Six-sided fields touch when they are one field apart, or half a field and a row. */
const touch = (a: Spot, b: Spot) => {
  const [x, y] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
  return (x === 2 && y === 0) || (x === 1 && y === 1);
};
/** Two fields lie over each other when they are nearer than that. */
const overlap = (a: Spot, b: Spot) => {
  const [x, y] = [Math.abs(a.x - b.x), Math.abs(a.y - b.y)];
  return y < 1 - 1e-9 ? x < 2 - 1e-9 : y < 4 / 3 - 1e-9 && x < 1 - 1e-9;
};
function noOverlaps(spots: readonly Spot[], about: string) {
  const over = spots.flatMap((a, i) => spots.slice(i + 1).filter((b) => overlap(a, b)));
  expect(over, about).toEqual([]);
}

describe('the shape of a mountain', () => {
  it('holds as many fields as the song has parts, and gets narrower to the top', () => {
    for (let count = 1; count <= 200; count += 1)
      for (const widest of [7, 9, 11]) {
        const rows = mountainRows(count, widest);
        expect(rows.reduce((a, b) => a + b, 0)).toBe(count);
        expect(rows.at(-1)).toBe(1);
        expect(Math.max(...rows)).toBeLessThanOrEqual(widest);
        rows.forEach((width, i) => {
          if (i > 0) expect(width, `${count}: ${rows}`).toBeLessThanOrEqual(rows[i - 1]!);
        });
      }
    expect(mountainRows(0)).toEqual([]);
    expect(mountainRows(12)).toEqual([5, 4, 2, 1]);
  });

  it('has a path up it without a break, from the foot to the top', () => {
    for (let count = 1; count <= 200; count += 1) {
      const spots = pathUp(count);
      expect(spots).toHaveLength(count);
      for (let i = 1; i < count; i += 1)
        expect(touch(spots[i - 1]!, spots[i]!), `${count}: step ${i}`).toBe(true);
      noOverlaps(spots, `${count}`);
      expect(spots[0]!.y).toBe(Math.max(...spots.map((s) => s.y)));
      expect(spots.at(-1)!.y).toBe(0);
      expect(Math.min(...spots.map((s) => s.x))).toBe(0);
    }
  });
});

describe('what grows from the bottom up', () => {
  it('lies above everything it rests on, for every area there is', () => {
    for (const area of ['rhythm', 'ear', 'voice', 'guitar', 'theory']) {
      const defs = catalog.fixedSkills().filter((def) => def.area === area);
      const spots = growth(defs);
      expect(spots.size).toBe(defs.length);
      noOverlaps([...spots.values()], area);
      for (const { id, prereqs } of defs)
        for (const under of prereqs.filter((p) => spots.has(p)))
          expect(spots.get(id)!.y, `${id} on ${under}`).toBeLessThan(spots.get(under)!.y);
      const wide = Math.max(...[...spots.values()].map((s) => s.x));
      expect(wide, area).toBeLessThanOrEqual(13);
    }
  });

  it('comes to an end where two things name each other', () => {
    const two = ['a', 'b'].map(
      (id, i) => ({ id, prereqs: [['b'], ['a']][i] }) as unknown as SkillDef,
    );
    expect(growth(two).size).toBe(2);
  });
});

describe('notes on the map', () => {
  it('are those the songs need, and those that have been met', () => {
    const none = mapOf([]);
    expect(
      island(none, 'reading.treble')
        .fields.map((f) => f.short)
        .sort(),
    ).toEqual(['C4', 'D4', 'E4', 'F4', 'G4']);
    expect(none.some((i) => i.id === 'reading.bass')).toBe(false);
    const more = mapOf([tried('reading.bass.48', 0)]);
    expect(island(more, 'reading.bass').fields.map((f) => f.short)).toEqual(['C3']);
  });

  it('carry the name they have in the song', () => {
    const flats = island(mapOf([], ['own']), 'keys.treble');
    expect(flats.fields.map((f) => f.short)).toContain('B♭4');
    // The same key by its other name goes into the same field.
    const both = island(mapOf([tried('keys.treble.70', 0)], ['own']), 'keys.treble');
    const field = both.fields.find((f) => f.id.startsWith('keys.treble.70'))!;
    expect([...field.skills].sort()).toEqual(['keys.treble.70', 'keys.treble.70-B']);
  });
});

describe('what a field says', () => {
  const C = 'keys.treble.60';
  const field = (events: EventRecord[], id = C, day = 3) =>
    fieldOf(mapOf(events, [WALK], day), id)!.field;

  it('is empty before, fills with the belief, and is known from the same point as everywhere', () => {
    expect(field([])).toMatchObject({ share: 0, state: 'ahead', mark: null });
    const once = [tried(C, 0, false)];
    expect(field(once)).toMatchObject({ state: 'met' });
    expect(field(once).share).toBe(learnerOf(once).pKnow(C));
    expect(field(learned(C))).toMatchObject({ state: 'known', mark: null });
    expect(field(learned(C)).share).toBe(learnerOf(learned(C)).pKnow(C));
  });

  it('is marked when it is time to bring it back', () => {
    const learner = learnerOf(learned(C));
    const day = Math.round((Date.parse(learner.dueDay(C)!) - Date.parse('2026-12-01')) / DAY);
    expect(field(learned(C), C, day - 1).mark).toBeNull();
    expect(field(learned(C), C, day).mark).toBe('due');
  });

  it('is not marked as due where a longer passage keeps it fresh', () => {
    const [short, long] = ['1-2', '1-4'].map((bars) => `song.${WALK}.notes.${bars}`);
    const events = learned(short!);
    const day = Math.round(
      (Date.parse(learnerOf(events).dueDay(short!)!) - Date.parse('2026-12-01')) / DAY,
    );
    const part = `song.${WALK}.1-2`;
    expect(field(events, part, day).mark).toBe('due');
    // Whoever plays bars 1 to 4 plays bars 1 and 2.
    expect(field([...events, ...learned(long!)], part, day).mark).toBeNull();
    // Unless the longer one went wrong the last time.
    const slipped = [...events, ...learned(long!), tried(long!, 4, false)];
    expect(field(slipped, part, day).mark).toBe('due');
  });
});

describe('a song as a mountain', () => {
  const at = (events: EventRecord[], day = 3) => island(mapOf(events, [WALK], day), `song.${WALK}`);
  const steps = path.steps;

  it('has a field for every part in the order they are learned in, and the whole at the top', () => {
    const { fields, isPath, isWon } = at([]);
    expect(isPath).toBe(true);
    expect(isWon).toBe(false);
    expect(fields.map((f) => f.short)).toEqual([
      ...steps.map((s) =>
        s.chunk.fromBar === s.chunk.toBar
          ? `${s.chunk.fromBar}`
          : `${s.chunk.fromBar}–${s.chunk.toBar}`,
      ),
      'All',
    ]);
    expect(fields.at(-1)!.skills).toEqual([path.through, path.whole]);
    expect(fields.at(-1)!.y).toBe(0);
    noOverlaps(fields, 'song');
  });

  it('is won when the whole of it has been played through, and stays so', () => {
    const won = [tried(path.through, 0), tried(path.through, 1)];
    expect(at(won).isWon).toBe(true);
    expect(at([...won, tried(path.through, 2, false), tried(path.through, 3, false)]).isWon).toBe(
      true,
    );
    expect(at([tried(path.through, 0, false)]).isWon).toBe(false);
  });

  it('fills by notes and time alone: singing it is not needed to have the part', () => {
    const [first] = steps;
    const both = [...learned(first!.notes), ...learned(first!.time)];
    expect(at(both).fields[0]).toMatchObject({ state: 'known' });
    expect(at(learned(first!.notes)).fields[0]!.state).toBe('met');
    expect(at(learned(first!.notes)).fields[0]!.share).toBeLessThan(0.55);
    // It has been met once it has been sung, though.
    expect(at([tried(first!.sing!, 0)]).fields[0]).toMatchObject({ state: 'met', share: 0 });
  });

  it('is not there for a song that is not there', () => {
    const input = { learner: learnerOf([]), catalog, now: new Date(T0), has: () => true };
    expect(mountain('no-such-song', input)).toBeNull();
    expect(mountain(WALK, { ...input, has: () => false })).toBeNull();
  });

  it('has no top where the whole of it cannot be practised', () => {
    const wholes = [path.through, path.whole];
    const input = { learner: learnerOf([]), catalog, now: new Date(T0) };
    const { fields } = mountain(WALK, { ...input, has: ({ id }) => !wholes.includes(id) })!;
    expect(fields).toHaveLength(steps.length);
    expect(fields.map((f) => f.short)).not.toContain('All');
  });
});

describe('the whole map', () => {
  it('has each skill in one place, and finds it there', () => {
    const map = mapOf([], [WALK, 'own']);
    const all = map.flatMap((i) => i.fields.flatMap((f) => f.skills));
    expect(new Set(all).size).toBe(all.length);
    for (const one of map) noOverlaps([...one.fields, ...one.blanks], one.id);
    expect(fieldOf(map, path.steps[0]!.time)!.field.id).toBe(
      `song.${WALK}.${path.steps[0]!.chunk.id}`,
    );
    expect(fieldOf(map, `song.${WALK}.${path.steps[1]!.chunk.id}`)!.field).toBe(map[0]!.fields[1]);
    expect(fieldOf(map, 'no.such.skill')).toBeNull();
    expect(new Set(map.map((i) => i.id)).size).toBe(map.length);
    // A way up with a flag at its end is something that songs have, and nothing else.
    for (const one of map) expect(one, one.id).toMatchObject({ isPath: one.area === 'song' });
    expect(map.filter((one) => one.isWon)).toEqual([]);
  });

  it('leaves out what cannot be practised at all yet', () => {
    const map = skillMap({
      learner: learnerOf([]),
      catalog,
      now: new Date(T0),
      songs: [WALK],
      has: (def) => def.area === 'song' && def.drill !== 'sing-chunk',
    });
    expect(map.map((i) => i.id)).toEqual([`song.${WALK}`]);
    expect(map[0]!.fields.flatMap((f) => f.skills).some((id) => id.includes('.sing.'))).toBe(false);
  });

  it('shows a note that is looked at although nothing on the map needs it yet', () => {
    const input = { learner: learnerOf([]), catalog, now: new Date(T0), songs: [WALK] };
    const with_ = (also: string[]) => skillMap({ ...input, has: () => true, also });
    expect(fieldOf(with_([]), 'keys.treble.84')).toBeNull();
    const map = with_(['', 'keys.treble.84', 'keys.treble.none', 'song.own.notes.1-2']);
    expect(fieldOf(map, 'keys.treble.84')).toMatchObject({
      island: { id: 'keys.treble' },
      field: { state: 'ahead' },
    });
    expect(map.map((i) => i.id)).toEqual(with_([]).map((i) => i.id));
  });
});
