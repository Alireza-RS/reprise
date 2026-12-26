import { beforeAll, describe, expect, it } from 'vitest';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { nextNew } from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import type { SkillDef } from '../src/engine/skills/types';
import { partsOf } from '../src/engine/songs/changed';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import { judgeRun, type PlayedEvent } from '../src/engine/time/match';
import { ENOUGH_RIGHT, judgeThrough, type Through } from '../src/engine/time/through';
import { passageTimeline, type Timeline } from '../src/engine/time/timeline';
import { ThroughWords } from '../src/features/time/ThroughWords';
import type { EventRecord } from '../src/store/db';
import { wordsOf } from './helpers/words';

// The whole song without stopping: when it counts, what a stop is, and when a
// session offers it.

const catalog = new Catalog(builtInSongs());
const WALK = catalog.song('five-finger-walk')!;
/** Eight bars of four beats with a note on every beat, so that a beat and a note are the same. */
const EVEN = loadSong({
  id: 'even',
  title: 'Even',
  abc: `X:1\nT:Even\nM:4/4\nL:1/4\nQ:1/4=100\nK:C\n${'CDEF|GFED|'.repeat(4)}`,
  source: 'made for this test',
  origin: 'mine',
});
const TEMPO = 100;
const even = (bpm = TEMPO) => passageTimeline(EVEN.score, 1, 8, bpm);
/** A song of so many bars of four beats, made for one question. */
const lineOf = (notes: string, bars: number) => {
  const abc = `X:1\nT:Own\nM:4/4\nL:1/4\nQ:1/4=${TEMPO}\nK:C\n${notes}|]`;
  const song = loadSong({ id: 'own', title: 'Own', abc, source: 'made for this', origin: 'mine' });
  return passageTimeline(song.score, 1, bars, TEMPO);
};

type Way = (key: PlayedEvent, i: number) => PlayedEvent | null;
/** The song as it stands on the page, with whatever `way` makes of each note, and how it is judged. */
function through(line: Timeline, way: Way = (key) => key, more: PlayedEvent[] = []): Through {
  const played = line.onsets
    .map(({ ms, midi }, i) => way({ ms, midi: midi!, source: 'midi' }, i))
    .filter((key) => key !== null);
  const all = [...played, ...more].sort((a, b) => a.ms - b.ms);
  return judgeThrough(line, judgeRun(line, all, { stored: { midi: 0 } }), all, TEMPO);
}
const wrongKey = (key: PlayedEvent) => ({ ...key, midi: key.midi! + 1 });

describe('a song from the first note to the last', () => {
  it('counts when it is kept going, and is good at its own speed', () => {
    expect(through(even())).toEqual({
      right: 32,
      total: 32,
      needed: 23,
      stop: null,
      isThrough: true,
      grade: 3,
    });
    // Slower than it is marked it counts as well, though not as finished.
    expect(through(even(60))).toMatchObject({ isThrough: true, grade: 2 });
  });

  it('forgives wrong notes, up to three in ten', () => {
    const line = even();
    const spoil = (count: number) =>
      through(line, (key, i) => (i % 3 === 1 && i < count * 3 ? wrongKey(key) : key));
    expect(spoil(1)).toMatchObject({ right: 31, isThrough: true, grade: 3 });
    expect(spoil(4)).toMatchObject({ right: 28, isThrough: true, grade: 2 });
    expect(spoil(9)).toMatchObject({ right: 23, stop: null, isThrough: true, grade: 2 });
    expect(spoil(10)).toMatchObject({ right: 22, stop: null, isThrough: false, grade: 1 });
    expect(Math.ceil(32 * ENOUGH_RIGHT)).toBe(23);
  });

  it('is good with half the slips that a passage may have, and not with more', () => {
    const long = lineOf('CDEF|GFED|'.repeat(5).slice(0, -1), 10);
    const spoil = (count: number) =>
      through(long, (key, i) => (i % 5 === 2 && i < count * 5 ? wrongKey(key) : key));
    // 15 in a hundred there, so 3 in 40 here.
    expect(spoil(3)).toMatchObject({ right: 37, total: 40, grade: 3 });
    expect(spoil(4)).toMatchObject({ right: 36, total: 40, grade: 2 });
  });

  it('is judged the same in whatever order the keys arrive', () => {
    const line = even();
    const all = line.onsets.map(({ ms, midi }) => ({ ms, midi: midi!, source: 'midi' as const }));
    const run = judgeRun(line, all, { stored: { midi: 0 } });
    const mixed = [...all.slice(20), ...all.slice(0, 20)];
    expect(judgeThrough(line, run, mixed, TEMPO)).toEqual(judgeThrough(line, run, all, TEMPO));
    expect(judgeThrough(line, run, mixed, TEMPO).stop).toBeNull();
  });

  it('does not count when nothing of it was right, though it went on', () => {
    expect(through(even(), wrongKey)).toMatchObject({ right: 0, stop: null, isThrough: false });
  });
});

describe('a stop', () => {
  const beat = 60_000 / TEMPO;

  it('is a whole bar in which notes were due and nothing was played', () => {
    const line = even();
    const without = (from: number, count: number) =>
      through(line, (key, i) => (i >= from && i < from + count ? null : key));
    // Three notes left out: the fourth beat has a note again.
    expect(without(9, 3)).toMatchObject({ right: 29, stop: null, isThrough: true });
    expect(without(9, 4)).toMatchObject({
      right: 28,
      stop: { bar: 3, beats: 4, isEnd: false },
      isThrough: false,
      grade: 1,
    });
    expect(without(9, 7).stop).toEqual({ bar: 3, beats: 7, isEnd: false });
  });

  it('is named by the longest one', () => {
    const { stop } = through(even(), (_, i) =>
      (i >= 3 && i < 8) || (i >= 14 && i < 20) ? null : _,
    );
    expect(stop).toEqual({ bar: 4, beats: 6, isEnd: false });
    // And by the first of two that are equally long.
    const two = through(even(), (_, i) => ((i >= 3 && i < 8) || (i >= 14 && i < 19) ? null : _));
    expect(two.stop).toEqual({ bar: 1, beats: 5, isEnd: false });
  });

  it('takes two notes that were due: a single one left out is only that', () => {
    // The one note of the second bar, and after it nothing to play for a while.
    const alone = lineOf('CDEF|Gz3|z4|EFGA|c4', 5);
    expect(through(alone, (key, i) => (i === 4 ? null : key))).toMatchObject({
      right: 9,
      stop: null,
      isThrough: true,
    });
    const halves = lineOf('C2D2|E2F2|G2A2|c4', 4);
    expect(through(halves, (key, i) => (i === 2 || i === 3 ? null : key)).stop).toEqual({
      bar: 2,
      beats: 4,
      isEnd: false,
    });
  });

  it('is not one as long as anything is played, right or wrong, in time or not', () => {
    const line = even();
    // Eight notes gone, and a wrong key somewhere among them every two beats.
    const lost = Array.from({ length: 4 }, (_, i) => ({
      ms: (8.4 + 2 * i) * beat,
      midi: 40,
      source: 'midi',
    }));
    const { stop } = through(line, (key, i) => (i >= 8 && i < 16 ? null : key), lost);
    expect(stop).toBeNull();
    // Late by a good part of a beat, every note of it: not right, and not a stop.
    const late = through(line, (key, i) => (i >= 8 && i < 16 ? { ...key, ms: key.ms + 280 } : key));
    expect(late.stop).toBeNull();
  });

  it('is found in every tune of the app where one is, and nowhere else', () => {
    for (const song of catalog.allSongs()) {
      const bars = song.score.bars;
      const line = passageTimeline(song.score, bars[0]!.number, bars.at(-1)!.number, 90);
      expect(through(line), song.id).toMatchObject({ stop: null, isThrough: true });
      const { onsets, beatsPerBar, beatMs } = line;
      // Two bars out of the middle.
      const at = onsets[Math.floor(onsets.length / 2)]!.ms;
      const { stop } = through(line, (key) =>
        key.ms >= at && key.ms < at + 2 * beatsPerBar * beatMs ? null : key,
      );
      expect(stop, song.id).not.toBeNull();
      expect(stop!.beats, song.id).toBeGreaterThanOrEqual(beatsPerBar);
    }
  });
});

describe('what is said about it', () => {
  const says = (result: Through, bpm = TEMPO) =>
    wordsOf(ThroughWords({ through: result, bpm, target: TEMPO, title: 'Even' }));
  const silent = (from: number, to: number) =>
    through(even(), (key) => (key.ms >= from * 600 && key.ms < to * 600 ? null : key));

  it('names the song when it was kept going, the tempo, and how many notes were right', () => {
    expect(says(through(even()))).toBe(
      'Even, from the first note to the last, without stopping. At 100, the speed it is marked at. Every note was right and in time.',
    );
    const slowly = through(even(60), (key, i) => (i === 4 || i === 9 ? wrongKey(key) : key));
    expect(says(slowly, 60)).toBe(
      'Even, from the first note to the last, without stopping. At 60, and it is marked at 100. 30 of 32 notes were right and in time.',
    );
  });

  it('says where it stopped and for how long, or that it was not taken up again', () => {
    expect(silent(8, 13).stop).toEqual({ bar: 3, beats: 5, isEnd: false });
    expect(says(silent(8, 13))).toMatch(
      /^It stopped in bar 3: for 5 beats nothing was played\. When something goes wrong, leave it behind\./,
    );
    expect(says(silent(24, 99))).toMatch(
      /^It broke off in bar 7 and was not taken up again\. When something goes wrong/,
    );
  });

  it('praises going on also where too little of it was right, and says how much it takes', () => {
    const half = through(even(), (key, i) => (i % 2 ? wrongKey(key) : key));
    expect(half).toMatchObject({ stop: null, isThrough: false });
    expect(says(half)).toBe(
      'You kept going to the end, and that is the hard part. 16 of 32 notes were right and in time. From 23 on it counts. A slower tempo gives each of them more room.',
    );
  });
});

describe('when a session offers it', () => {
  let scheduler: Scheduler;
  beforeAll(async () => {
    scheduler = await createScheduler();
  });
  const path = catalog.path(WALK.id)!;
  const T0 = new Date(2026, 11, 1, 10).getTime();
  const DAY = 86_400_000;
  let n = 0;
  const tried = (skill: string, day: number, more: object = {}): EventRecord => {
    const t = T0 + day * DAY + (n += 1);
    const data = { skill, correct: true, grade: 3, day: learnerDay(new Date(t)), drill: 'x' };
    return { id: `e${n}`, deviceId: 'test', t, type: 'attempt', data: { ...data, ...more } };
  };
  const learnerOf = (events: EventRecord[]) =>
    new Learner(scheduler, (id) => catalog.bkt(id)).replay(events);
  const can = (def: SkillDef) => def.needs !== 'mic' && def.needs !== 'cable';
  const next = (events: EventRecord[], canRun = can) =>
    nextNew({ learner: learnerOf(events), catalog, songId: WALK.id, can: canRun });
  const notes = path.steps.flatMap((step) => [
    ...step.newNotes.flatMap(({ read, find }) => [tried(read, 0), tried(find, 0)]),
    tried(step.notes, 0),
  ]);
  const times = path.steps.map((step) => tried(step.time, 0));

  it('is once every part of the song can be played in time, and only the first time as something new', () => {
    expect(next([...notes, ...times])).toContain(path.through);
    expect(next([...notes, ...times.slice(0, -1)])).not.toContain(path.through);
    expect(next(notes)).not.toContain(path.through);
    expect(next([...notes, ...times, tried(path.through, 0)])).not.toContain(path.through);
    expect(next([...notes, ...times], () => false)).toEqual([]);
  });

  it('is lost when any note of the song is changed, and not when only its name or a chord is', () => {
    const sign = (abc: string) =>
      partsOf(loadSong({ id: 'x', title: 'X', abc, source: '', origin: 'mine' })).get('through');
    const abc = 'X:1\nT:X\nM:4/4\nL:1/4\nK:C\n"C"CDEF|"G"GABc|"C"cBAG|"F"FEDC|]';
    expect(sign(abc)).toBeTruthy();
    expect(sign(abc.replace('T:X', 'T:Another'))).toBe(sign(abc));
    expect(sign(abc.replace('"F"', '"Dm"'))).toBe(sign(abc));
    expect(sign(abc.replace('FEDC', 'FEDD'))).not.toBe(sign(abc));
    expect(sign(abc.replace('FEDC', 'F2DC'))).not.toBe(sign(abc));
  });
});
