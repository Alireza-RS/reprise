import { beforeAll, describe, expect, it } from 'vitest';
import {
  besideField,
  fieldOf,
  growth,
  mountain,
  mountainRows,
  pathUp,
  skillMap,
  songsOnMap,
  type Direction,
  type Field,
  type Island,
  type Spot,
} from '../src/engine/map';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import type { SkillDef } from '../src/engine/skills/types';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';
import { dice } from './helpers/learners';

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
  it('lie as they do on the keys', () => {
    const map = mapOf([tried('keys.treble.61', 0), tried('keys.treble.76', 0)], [WALK, 'own']);
    const keys = island(map, 'keys.treble');
    const at = (midi: number) =>
      keys.fields.find((f) => f.skills.some((id) => id.startsWith(`keys.treble.${midi}`)))!;
    // To the right is higher, an octave up is a row of its own above.
    for (const [low, high] of [
      [60, 62],
      [62, 64],
      [64, 65],
      [65, 67],
    ])
      expect(at(low!).x).toBeLessThan(at(high!).x);
    expect(at(76).y).toBeLessThan(at(64).y);
    expect(at(76).x).toBe(at(64).x);
    // C sharp above and between C and D.
    expect(at(61).x).toBe((at(60).x + at(62).x) / 2);
    expect(at(61).y).toBe(at(60).y - 1);
    noOverlaps([...keys.fields, ...keys.blanks], 'keys');
    // Seven white places in each octave, whether there is something on them or not.
    const row = [...keys.fields, ...keys.blanks].filter((s) => s.y === at(60).y);
    expect(row).toHaveLength(7);
  });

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

describe('what rests on a skill', () => {
  it('is everything that names it beneath itself, and nothing else', () => {
    const inSongs = catalog.allSongs().flatMap(({ id }) => {
      const { steps, through, whole } = catalog.path(id)!;
      const parts = steps.flatMap((s) => [s.notes, s.time, s.sing, s.chords, s.hands]);
      return [...parts, through, whole].filter((part) => part !== null);
    });
    const all = [...catalog.fixedSkills().map((def) => def.id), ...inSongs];
    const under = new Set(all.flatMap((id) => catalog.get(id)?.prereqs ?? []));
    for (const id of [...under]) for (const one of catalog.get(id)!.prereqs) under.add(one);
    for (const id of [...all, ...under])
      for (const one of catalog.get(id)?.prereqs ?? [])
        expect(catalog.dependents(one), `${id} rests on ${one}`).toContain(id);
    for (const id of under)
      for (const over of catalog.dependents(id))
        expect(catalog.get(over)!.prereqs, `${over} over ${id}`).toContain(id);
    // Whoever reads a note can go on to find it. A flat keeps its name.
    expect(catalog.dependents('reading.treble.70-B')).toEqual(['keys.treble.70-B']);
    expect(catalog.dependents('reading.bass.48')).toEqual(['keys.bass.48']);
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

  it('is marked when it was found missing, until it has held', () => {
    const gap = event('gap', T0 + 3 * DAY, { skill: `song.${WALK}.notes.1-2`, root: C });
    expect(field([...learned(C), gap]).mark).toBe('gap');
    const held = [...learned(C), gap, tried(C, 4), tried(C, 5)];
    expect(field(held, C, 5).mark).toBeNull();
    // Where it went wrong shows it too, and so does every note a rule was seen on.
    const rule = event('gap', T0 + 3 * DAY, {
      skill: 'keys.treble.62',
      root: 'theory.keyboard',
      rule: 'key-right',
      on: ['keys.treble.62', 'keys.treble.64'],
    });
    const map = mapOf([...learned('keys.treble.62'), ...learned('keys.treble.64'), rule]);
    for (const id of ['keys.treble.62', 'keys.treble.64', 'theory.keyboard'])
      expect(fieldOf(map, id)!.field.mark, id).toBe('gap');
    expect(fieldOf(map, C)!.field.mark).toBeNull();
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

  it('shows the way: first note by note to the top, then in time, then all of it', () => {
    const next = (events: EventRecord[]) => {
      const { fields } = at(events);
      expect(fields.filter((f) => f.isNext)).toHaveLength(1);
      return fields.findIndex((f) => f.isNext);
    };
    expect(next([])).toBe(0);
    const byNote = steps.flatMap((s) => learned(s.notes));
    expect(next(learned(steps[0]!.notes))).toBe(1);
    expect(next(byNote)).toBe(0);
    const inTime = [...byNote, ...steps.flatMap((s) => learned(s.time))];
    expect(next(inTime)).toBe(steps.length);
    const { fields, isWon } = at([...inTime, ...learned(path.through)]);
    expect(isWon).toBe(true);
    expect(fields.some((f) => f.isNext)).toBe(false);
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

  it('is broader for a song with many parts', () => {
    const width = (count: number) => {
      const random = dice(count);
      const bar = () => Array.from('....', () => 'CDEFGABc'[Math.floor(random() * 8)]).join('');
      const bars = Array.from({ length: count }, bar).join('|');
      const abc = `X:1\nT:Long\nM:4/4\nL:1/4\nK:C\n${bars}|]`;
      const song = loadSong({ id: 'long', title: 'Long', abc, source: 'x', origin: 'mine' });
      const own = new Catalog([song]);
      const learner = new Learner(scheduler);
      const { fields } = mountain('long', {
        learner,
        catalog: own,
        now: new Date(T0),
        has: () => true,
      })!;
      noOverlaps(fields, `${count} bars`);
      return { parts: fields.length, wide: Math.max(...fields.map((f) => f.x)) / 2 + 1 };
    };
    const [short, long] = [width(24), width(120)];
    expect(short.wide).toBeLessThanOrEqual(7.5);
    expect(long.parts).toBeGreaterThan(90);
    expect(long.wide).toBeGreaterThan(10);
    expect(long.wide).toBeLessThanOrEqual(11.5);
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

  it('shows the song being learned first, then those begun, the latest first', () => {
    const learner = learnerOf([
      tried('song.small-waltz.notes.0-2', 0),
      tried('song.own.notes.1-2', 2),
      tried('song.gone.notes.1-2', 3),
      tried('keys.treble.60', 3),
    ]);
    expect(songsOnMap(learner, catalog, WALK)).toEqual([WALK, 'own', 'small-waltz']);
    expect(songsOnMap(learner, catalog, 'small-waltz')).toEqual(['small-waltz', 'own']);
    expect(songsOnMap(learner, catalog, null)).toEqual(['own', 'small-waltz']);
    expect(songsOnMap(learner, catalog, 'no-such-song')).toEqual(['own', 'small-waltz']);
    // One that is only looked at comes last, and only if it is one.
    const seen = ['', 'morning-round', 'own', 'no-such-song'];
    expect(songsOnMap(learner, catalog, WALK, seen)).toEqual([
      WALK,
      'own',
      'small-waltz',
      'morning-round',
    ]);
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

describe('going over the map with the arrow keys', () => {
  const WAYS: Direction[] = ['left', 'right', 'up', 'down'];

  it('goes where the arrow points, and to the nearest one there', () => {
    const { fields } = island(mapOf([]), `song.${WALK}`);
    for (const from of fields)
      for (const to of WAYS) {
        const next = besideField(fields, from, to);
        if (!next) continue;
        const [dx, dy] = [next.x - from.x, next.y - from.y];
        expect({ left: dx < 0, right: dx > 0, up: dy < 0, down: dy > 0 }[to]).toBe(true);
        // Straight beside it in the same row, if there is one.
        const same = fields.some(
          (f) => f.y === from.y && f.x === from.x + (to === 'left' ? -2 : 2),
        );
        if (dy === 0 || !same || to === 'up' || to === 'down') continue;
        throw new Error(`${from.short} ${to} went to ${next.short}`);
      }
  });

  it('reaches every field of every island from any other', () => {
    for (const { id, fields } of mapOf(
      [tried('keys.treble.61', 0), tried('keys.bass.36', 0)],
      [WALK, 'own'],
    )) {
      const reach = (from: Field) => {
        const seen = new Set([from]);
        for (const field of seen)
          for (const to of WAYS) {
            const next = besideField(fields, field, to);
            if (next) seen.add(next);
          }
        return seen.size;
      };
      for (const from of [fields[0]!, fields.at(-1)!]) expect(reach(from), id).toBe(fields.length);
    }
  });
});
