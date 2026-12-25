// A long song is learned section by section. What comes back is learned once,
// the way from one section into the next is practised too, and all of it in
// one go is offered beside the sessions, for no session has room for it.

import { beforeAll, describe, expect, it } from 'vitest';
import { milestoneOf } from '../src/engine/progress';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { readAbc, writeSheet } from '../src/engine/score/abc';
import { allOfIt, chunkPrerequisites, isLongSong, planChunks } from '../src/engine/score/chunks';
import { putInBar, takeOutBar } from '../src/engine/score/edit';
import type { Sheet } from '../src/engine/score/sheet';
import { SECTION_BARS, SECTION_NOTES } from '../src/engine/score/form';
import { parseScore } from '../src/engine/score/score';
import {
  LONGEST_IN_SESSION,
  easyWin,
  longOnes,
  nextNew,
  planSession,
  songLearned,
} from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import type { SkillDef } from '../src/engine/skills/types';
import { changeOf, cutsAfter, partsOf, sectionsAfter } from '../src/engine/songs/changed';
import { barsKnown, sectionsOf, stepsOf } from '../src/engine/songs/glance';
import { builtInSongs, inSections, loadSong, type Song } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';
import { longSong, shaped } from './helpers/long';

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 10).getTime();

const songOf = (abc: string, more: Partial<Song> = {}): Song =>
  loadSong({
    ...inSections({ abc }),
    id: 'long',
    title: 'Long',
    source: 'made up for this test',
    origin: 'mine',
    ...more,
  });
/** Verse, verse, bridge, verse, something new: forty bars, of which the verse is there three times. */
const SHAPE = 'A8 A8 B8 A8 C8';
const song = songOf(shaped(SHAPE, 5));
const catalog = new Catalog([song]);
const path = catalog.path('long')!;
const canAll = () => true;

let id = 0;
const tried = (skill: string, t: number, correct = true, more: object = {}): EventRecord => {
  id += 1;
  const day = learnerDay(new Date(t));
  const data = { skill, correct, grade: correct ? 3 : 1, day, drill: 'x', ...more };
  return { id: `e${id}`, deviceId: 'test', t, type: 'attempt', data };
};
/** Right on three days running, the last of them so many days after the first of December. */
const learned = (skills: readonly string[], last: number): EventRecord[] =>
  [last - 2, last - 1, last].flatMap((day) =>
    skills.map((skill, i) => tried(skill, T0 + day * DAY + i * 1000)),
  );
const learnerOf = (events: EventRecord[], all = catalog) =>
  new Learner(scheduler, (skill) => all.bkt(skill)).replay([...events].sort((a, b) => a.t - b.t));
const later = (days: number) => new Date(T0 + days * DAY + 3_600_000);

describe('the pieces of a long song', () => {
  const { plan } = song;
  const chunk = (name: string) => plan.chunks.find((c) => c.id === name)!;

  it('are its sections, with a seam between every two of them', () => {
    expect(song.sections).toEqual([1, 9, 17, 25, 33]);
    expect(plan.tops).toEqual(['1-8', '9-16', '17-24', '25-32', '33-40']);
    expect(plan.chunks.filter((c) => c.isSeam).map((c) => c.id)).toEqual([
      '7-10',
      '15-18',
      '23-26',
      '31-34',
    ]);
    expect(chunk('9-16').duplicateOf).toBe('1-8');
    expect(chunk('25-32').duplicateOf).toBe('1-8');
  });

  it('are taught section by section, each way across as soon as both of its sides are known', () => {
    const verse = ['1-2', '3-4', '1-4', '5-6', '7-8', '5-8', '1-8'];
    const move = (bars: number) => (name: string) =>
      name.replace(/\d+/g, (bar) => `${Number(bar) + bars}`);
    expect(plan.order).toEqual([
      ...verse,
      '7-10',
      ...verse.map(move(16)),
      '15-18',
      '23-26',
      ...verse.map(move(32)),
      '31-34',
    ]);
    expect(chunkPrerequisites(plan, '7-10')).toEqual(['7-8', '1-2']);
    expect(allOfIt(plan)).toEqual(['1-8', '7-10', '17-24', '15-18', '23-26', '33-40', '31-34']);
  });

  it('can begin with any section, and have the same names then', () => {
    const { order, tops } = songOf(song.abc, { first: 18 }).plan;
    expect(order[0]).toBe('17-18');
    expect(order.slice(0, 7)).toEqual(plan.order.slice(8, 15));
    expect([...order].sort()).toEqual([...plan.order].sort());
    expect(tops).toEqual(plan.tops);
    // The verse that comes back after the bridge is the one at the beginning, and is learned there.
    expect(order[7]).toBe('1-2');
    const none = songOf(song.abc, { first: 25 }).plan;
    expect(none.order[0]).toBe('1-2');
  });

  it('have no seam where there is time to breathe', () => {
    const rests = songOf(shaped('A8 z4 B8 z4 A8 C8', 5));
    const seams = rests.plan.chunks.filter((c) => c.isSeam);
    expect(seams.map(({ fromBar, toBar }) => `${fromBar}-${toBar}`)).toEqual(['31-34']);
  });

  it('are the same with and without rests after them', () => {
    // The verse is there with four bars of rest after it, and later without.
    const { plan: rests } = songOf(shaped('A8 z4 B8 z4 A8 C8', 5));
    expect(rests.tops).toEqual(['1-12', '13-24', '25-32', '33-40']);
    const same = (name: string) => rests.chunks.find((c) => c.id === name)!.duplicateOf;
    expect([same('1-12'), same('25-32')]).toEqual(['1-8', '1-8']);
    expect(allOfIt(rests)).toEqual(['1-8', '13-20', '33-40', '31-34']);
  });

  it('are taught whole also when they are made of twice the same', () => {
    // Four bars twice, and a rest: the whole of it is the same as its first eight bars.
    const { plan: twice } = songOf(shaped('A4 A4 z4 B8 z4 A4 A4 C8', 5));
    const byId = new Map(twice.chunks.map((c) => [c.id, c]));
    for (const top of twice.tops) {
      const taught = byId.get(top)!.duplicateOf ?? top;
      expect(twice.order, top).toContain(taught);
    }
  });

  it.each([6, 15])('are none too long, also in a song of %i minutes', (minutes) => {
    for (const cut of [{}, inSections({ abc: longSong({ minutes }) })]) {
      const score = parseScore(longSong({ minutes }));
      const long = planChunks(score, cut);
      expect(isLongSong(score)).toBe(true);
      for (const c of long.chunks) {
        expect(c.toBar - c.fromBar + 1, c.id).toBeLessThanOrEqual(SECTION_BARS);
        expect(c.noteCount, c.id).toBeLessThanOrEqual(SECTION_NOTES);
      }
      // The sections are all of it, one after the other.
      const tops = long.tops.map((name) => long.chunks.find((c) => c.id === name)!);
      expect(tops[0]!.fromBar).toBe(1);
      expect(tops.at(-1)!.toBar).toBe(score.barCount);
      tops.slice(1).forEach((top, i) => expect(top.fromBar).toBe(tops[i]!.toBar + 1));
      // Everything that is not there twice is taught, and what it rests on comes before it.
      for (const [i, name] of long.order.entries())
        for (const under of chunkPrerequisites(long, name))
          expect(long.order.indexOf(under), `${under} before ${name}`).toBeLessThan(i);
    }
  });

  it('keep the names they had in a song that was added before', () => {
    // Pieces of two, four, eight and sixteen bars, counted from the beginning.
    const { chunks, tops } = planChunks(parseScore(longSong({ minutes: 6, tempo: 60 })));
    for (const c of chunks.filter(({ isSeam }) => !isSeam)) {
      const bars = c.toBar - c.fromBar + 1;
      expect([2, 4, 8, 16], c.id).toContain(c.toBar === 90 ? 2 : bars);
      expect((c.fromBar - 1) % bars === 0 || c.toBar === 90, c.id).toBe(true);
    }
    expect(tops.length).toBeGreaterThan(5);
  });

  it('are not cut where there is nothing of the song', () => {
    const { score, sections } = song;
    const cuts = [1, 5, 9, 17, 25, 33];
    const right = planChunks(score, { sections, cuts });
    expect(planChunks(score, { sections, cuts: [-3, 0, ...cuts, 41, 400] })).toEqual(right);
  });

  it('are as before in a short song: one piece that is all of it', () => {
    for (const { plan: short, score, sections } of builtInSongs()) {
      expect(isLongSong(score)).toBe(false);
      expect(sections).toBeUndefined();
      expect(short.tops).toHaveLength(1);
      expect(short.chunks.some((c) => c.isSeam)).toBe(false);
      expect(allOfIt(short)).toEqual(short.tops);
    }
  });
});

describe('the skills of a long song', () => {
  it('are for a seam only to play it', () => {
    const seam = path.steps.find(({ chunk }) => chunk.isSeam)!;
    expect(seam).toMatchObject({ sing: null, chords: null, hands: null });
    expect(catalog.get(seam.notes)!.title).toBe('Play bars 7 to 10 of Long, note by note');
    expect(path.steps.find(({ chunk }) => chunk.id === '1-8')!.chords).toBe('song.long.chords.1-8');
  });

  it('come together in all of it, in one go and cold', () => {
    const times = path.all.map((step) => step.time);
    expect(times).toHaveLength(7);
    expect(catalog.get(path.through)!.prereqs).toEqual(times);
    expect(catalog.get(path.whole)!.prereqs).toEqual(times);
    expect(catalog.get(path.through)!.params).toMatchObject({ fromBar: 1, toBar: 40 });
  });

  it('take no more time each than a part of a session', () => {
    const six = new Catalog([songOf(longSong({ minutes: 6 }))]);
    const steps = six.path('long')!.steps;
    for (const step of steps)
      for (const skill of [step.notes, step.time])
        expect(six.get(skill)!.seconds, skill).toBeLessThanOrEqual(110);
    expect(six.get(six.path('long')!.through)!.seconds).toBeGreaterThan(LONGEST_IN_SESSION);
  });
});

describe('sessions with a long song', () => {
  // Four minutes at its own tempo: too long for a session, and still quickly learned in a test.
  const slow = songOf(shaped(SHAPE, 5).replace('Q:1/4=120', 'Q:1/4=40'));
  const all = new Catalog([slow]);
  const way = all.path('long')!;
  const notes = way.steps.map((step) => step.notes);
  const times = way.steps.map((step) => step.time);
  const input = (learner: Learner, day: number) => ({
    learner,
    catalog: all,
    now: later(day),
    can: canAll,
  });

  it('count it as learned when every section and every way across is', () => {
    const but = (name: string) => notes.filter((skill) => !skill.endsWith(`.${name}`));
    expect(songLearned(learnerOf(learned(notes, 5), all), all, 'long')).toBe(true);
    for (const name of ['1-8', '7-10', '33-40', '31-34'])
      expect(songLearned(learnerOf(learned(but(name), 5), all), all, 'long'), name).toBe(false);
    expect(songLearned(learnerOf(learned(but('19-20'), 5), all), all, 'long')).toBe(true);
  });

  it('offer all of it in one go beside them, once every part can be played in time', () => {
    expect(all.get(way.through)!.seconds).toBeGreaterThan(LONGEST_IN_SESSION);
    const almost = learnerOf(learned([...notes, ...times.slice(0, -1)], 5), all);
    expect(longOnes(input(almost, 6))).toEqual([]);
    const ready = learnerOf(learned([...notes, ...times], 5), all);
    expect(longOnes(input(ready, 6)).map((def) => def.id)).toEqual([way.through]);
    // No session begins with it, and it is not brought in as something new.
    expect(nextNew({ ...input(ready, 6), songId: 'long' })).not.toContain(way.through);
    for (const minutes of [5, 15]) {
      const { items } = planSession({ ...input(ready, 40), minutes, songId: 'long' });
      expect(items.map(({ skill }) => skill)).not.toContain(way.through);
    }
  });

  it('go on bringing back the sections when all of it has been played', () => {
    const events = [...learned([...notes, ...times], 5), ...learned([way.through], 8)];
    const learner = learnerOf(events, all);
    expect(longOnes(input(learner, 8.1))).toEqual([]);
    // Weeks later all of it is due, and beside the sessions it is offered again.
    expect(longOnes(input(learner, 60)).map((def) => def.id)).toEqual([way.through]);
    const { items } = planSession({ ...input(learner, 60), minutes: 15, songId: 'long' });
    const reviewed = items.filter(({ reason }) => reason !== 'new').map(({ skill }) => skill);
    expect(reviewed).toContain('song.long.time.1-8');
    expect(reviewed).not.toContain(way.through);
  });

  it('offer the whole song first that is most likely to have been forgotten', () => {
    const two = new Catalog([slow, { ...slow, id: 'other', title: 'Other' }]);
    const [one, other] = ['long', 'other'].map((name) => two.path(name)!.through);
    const offered = (first: string, second: string) => {
      const learner = learnerOf([...learned([first!], 5), ...learned([second!], 25)], two);
      const its = longOnes({ learner, catalog: two, now: later(90), can: canAll });
      return its.map((def) => def.id);
    };
    expect(offered(one!, other!)).toEqual([one, other]);
    expect(offered(other!, one!)).toEqual([other, one]);
  });

  it('end on something short that can be played here and now', () => {
    // What is known best takes four minutes, and what comes after it needs a microphone.
    const known = [...learned([way.through], 9), ...learned(['voice.match'], 8)];
    const learner = learnerOf([...known, ...learned(['reading.treble.60'], 5)], all);
    for (const skill of [way.through, 'voice.match'])
      expect(learner.get(skill)!.pKnow, skill).toBeGreaterThanOrEqual(
        learner.get('reading.treble.60')!.pKnow,
      );
    const can = (def: { needs: string }) => def.needs !== 'mic';
    expect(easyWin({ learner, catalog: all, now: later(10), can })).toBe('reading.treble.60');
  });

  it('take something shorter where what comes next does not fit any more', () => {
    // Everything is due. The sections take a minute or more, and single notes a few seconds.
    const small = ['reading.treble.60', 'reading.treble.62', 'reading.treble.64'];
    const tops = way.all.map((step) => step.time);
    const learner = learnerOf([...learned(small, 10), ...learned(tops, 5)], all);
    const plan = planSession({ ...input(learner, 80), minutes: 5, songId: 'long' });
    const skills = plan.items.map(({ skill }) => skill);
    expect(plan.seconds).toBeLessThanOrEqual(300);
    expect(plan.seconds).toBeGreaterThan(200);
    for (const skill of small) expect(skills).toContain(skill);
    // Something that was due has found no room, so nothing new is begun.
    expect(plan.newSkills).toEqual([]);
  });

  it('warm up with something short, and leave room for what is most urgent', () => {
    const tops = way.all.map((step) => step.time);
    const learner = learnerOf(learned([...tops, 'reading.treble.60'], 5), all);
    const { items } = planSession({ ...input(learner, 80), minutes: 5, songId: 'long' });
    const warm = items.filter(({ reason }) => reason === 'warmup');
    expect(warm.map(({ skill }) => skill)).toEqual(['reading.treble.60']);
    expect(items.filter(({ reason }) => reason === 'review').length).toBeGreaterThan(1);
  });
});

describe('a month after a long song was learned', () => {
  const notes = path.all.map((step) => step.notes);

  it('is counted from the day its last section could be played', () => {
    const [last, ...others] = [...notes].reverse();
    const learner = learnerOf([...learned(others, 5), ...learned([last!], 20)]);
    const milestone = milestoneOf(learner, catalog, 'long')!;
    expect(learnerDay(new Date(milestone.learnedAt))).toBe(
      learnerDay(new Date(learner.get(last!)!.knownAt!)),
    );
    expect(milestone.learnedAt).toBeGreaterThan(T0 + 17 * DAY);
    expect(milestoneOf(learnerOf(learned(others, 5)), catalog, 'long')).toBeNull();
  });

  it('asks for the section that comes back most often to be sung', () => {
    const learner = learnerOf(learned(notes, 5));
    expect(milestoneOf(learner, catalog, 'long')!.sing).toBe('song.long.sing.1-8');
    // Here it is the bridge.
    const other = songOf(shaped('A8 B8 C8 B8 D8 B8', 5));
    const its = new Catalog([other]);
    const known = learnerOf(
      learned(
        its.path('long')!.all.map((step) => step.notes),
        5,
      ),
      its,
    );
    expect(milestoneOf(known, its, 'long')!.sing).toBe('song.long.sing.9-16');
  });
});

describe('a long song at a glance', () => {
  const sections = sectionsOf(song.score, song.plan);

  it('shows its sections with their letters, and which of them are the same', () => {
    expect(sections.map(({ letter }) => letter)).toEqual(['A', 'A', 'B', 'A', 'C']);
    expect(sections.map(({ sameAs }) => sameAs)).toEqual([null, 0, null, 0, null]);
    expect(sections.map(({ long }) => long)).toEqual([8, 8, 8, 8, 8]);
    const [first] = sections;
    expect(first!.lines).toHaveLength(song.score.melody.filter(({ bar }) => bar <= 8).length);
    expect(first!.lines[0]).toMatchObject({ x: 0, bar: 1 });
    for (const { lines } of sections)
      for (const { x, long } of lines) expect(x + long).toBeLessThanOrEqual(8.001);
  });

  it('knows which bars can be played, wherever they come back', () => {
    const learner = learnerOf(learned(['song.long.notes.1-4', 'song.long.notes.19-20'], 5));
    const bars = [...barsKnown(learner, path, song.plan)].sort((a, b) => a - b);
    expect(bars).toEqual([1, 2, 3, 4, 9, 10, 11, 12, 19, 20, 25, 26, 27, 28]);
  });

  it('knows the parts that a section is learned in, and the way into the next', () => {
    const names = (i: number) =>
      stepsOf(path, song.plan, sections[i]!).map(({ chunk }) => chunk.id);
    expect(names(0)).toEqual(['1-2', '3-4', '1-4', '5-6', '7-8', '5-8', '1-8', '7-10']);
    // The verse again has the same parts, and its own way on.
    expect(names(1)).toEqual(['1-2', '3-4', '1-4', '5-6', '7-8', '5-8', '1-8', '15-18']);
    expect(names(4)).toEqual(['33-34', '35-36', '33-36', '37-38', '39-40', '37-40', '33-40']);
    // Together they are everything there is to learn.
    const all = new Set(sections.flatMap((_, i) => names(i)));
    expect(all.size).toBe(path.steps.length);
  });

  it('shows the sections of a short song as well', () => {
    const short = songOf(shaped('A8 B8 A8', 5));
    expect(short.plan.tops).toEqual(['1-24']);
    const its = sectionsOf(short.score, short.plan);
    expect(its.map(({ letter, fromBar, toBar }) => [letter, fromBar, toBar])).toEqual([
      ['A', 1, 8],
      ['B', 9, 16],
      ['A', 17, 24],
    ]);
    for (const { score, plan } of builtInSongs())
      expect(sectionsOf(score, plan).at(-1)!.toBar).toBe(score.bars.at(-1)!.number);
  });

  it('calls two sections the same only if they are from the very first note', () => {
    const lines = shaped('A8 A8 B8 A8 C8', 5).trimEnd().split('\n');
    const at = lines.findIndex((line) => line.startsWith('K:')) + 1;
    const bars = lines.slice(at).join(' ').split('|');
    // The first note of the second section goes, and a rest of the same length comes in its place.
    bars[8] = bars[8]!.replace(/("[^"]*")[A-Ga-g]/, '$1z');
    const other = songOf([...lines.slice(0, at), bars.join('|')].join('\n'));
    const its = sectionsOf(other.score, other.plan);
    expect(its.map(({ fromBar }) => fromBar)).toEqual([1, 9, 17, 25, 33]);
    expect(its.map(({ sameAs }) => sameAs)).toEqual([null, null, null, 0, null]);
    expect(its[1]).toMatchObject({ letter: 'A', isVaried: true });
  });

  it('draws what leads in to the first section, and still sees that it comes back', () => {
    const tune = shaped(SHAPE, 5).replace('K:C\n', 'K:C\nG2 |\n');
    const led = songOf(tune);
    expect(led.score.bars[0]!.number).toBe(0);
    const its = sectionsOf(led.score, led.plan);
    expect(its[0]).toMatchObject({ fromBar: 0, toBar: 8, letter: 'A', long: 8.25 });
    expect(its.map(({ sameAs }) => sameAs)).toEqual([null, 0, null, 0, null]);
  });
});

describe('a long song that is changed', () => {
  const sheet = readAbc(song.abc);
  const before = (bar: number) => ({ voice: 0, bar, event: 0 });
  /** Two empty bars more, before the bar with this index. */
  const longer = (at: Sheet, bar: number) =>
    putInBar(putInBar(at, before(bar)).sheet, before(bar)).sheet;

  it('has its sections begin with the same bars as before', () => {
    const more = longer(sheet, 12);
    expect([...sectionsAfter(sheet, song.sections!, more)]).toEqual([
      [1, 1],
      [9, 9],
      [17, 19],
      [25, 27],
      [33, 35],
    ]);
    let less = sheet;
    for (let i = 0; i < 8; i++) less = takeOutBar(less, before(16)).sheet;
    expect([...sectionsAfter(sheet, song.sections!, less).keys()]).toEqual([1, 9, 25, 33]);
  });

  it('keeps what was learned of the sections that were not touched', () => {
    const more = longer(sheet, 12);
    const then = songOf(writeSheet(more).abc, {
      cuts: cutsAfter(sheet, song.plan, more),
      sections: [...sectionsAfter(sheet, song.sections!, more).values()],
    });
    const log = [...partsOf(song).keys()].map((part, i) =>
      tried(`song.long.${part}`, T0 + i * 1000),
    );
    const change = changeOf(song, then)!;
    id += 1;
    log.push({ id: `e${id}`, deviceId: 'test', t: T0 + DAY, type: 'song-changed', data: change });
    const learner = learnerOf(log, new Catalog([then]));
    const has = (part: string) => learner.introduced(`song.long.${part}`);
    // The bridge has moved by two bars, and the last section too.
    for (const part of ['notes.1-8', 'time.1-8', 'notes.19-26', 'time.19-26', 'notes.35-42'])
      expect(has(part), part).toBe(true);
    // The second verse is longer now, and is another one.
    expect(then.plan.tops).toEqual(['1-8', '9-18', '19-26', '27-34', '35-42']);
    expect(has('notes.9-18')).toBe(false);
  });
});
