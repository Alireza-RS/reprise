import { describe, expect, it, beforeAll } from 'vitest';
import { LESSONS } from '../src/content/lessons';
import { RHYTHM_SETS, rhythmAbc } from '../src/content/rhythms';
import { BUILT_IN_TUNES } from '../src/content/tunes';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { parseScore } from '../src/engine/score/score';
import { gradeAnswer, gradeRun } from '../src/engine/session/grade';
import {
  currentSong,
  easyWin,
  nextNew,
  planSession,
  songLearned,
} from '../src/engine/session/planner';
import { Catalog } from '../src/engine/skills/catalog';
import { diagnose, readMiss } from '../src/engine/skills/diagnose';
import { Learner, weekOf } from '../src/engine/skills/learner';
import type { AttemptData } from '../src/engine/skills/types';
import {
  PACK_FORMAT,
  PackError,
  builtInSongs,
  readPack,
  songSlug,
  vinylKey,
} from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const songs = builtInSongs();
const catalog = new Catalog(songs);
const DAY = 86_400_000;
const T0 = new Date(2026, 11, 19, 10, 0, 0).getTime();

let counter = 0;
function attempt(
  skill: string,
  correct: boolean,
  t: number,
  extra: Partial<AttemptData> = {},
): EventRecord {
  counter += 1;
  const data: AttemptData = {
    skill,
    correct,
    grade: correct ? 3 : 1,
    day: learnerDay(new Date(t)),
    drill: catalog.get(skill)?.drill ?? 'x',
    ...extra,
  };
  return {
    id: `e${counter}`,
    deviceId: 'test',
    t,
    type: 'attempt',
    data: data as unknown as Record<string, unknown>,
  };
}
const newLearner = () => new Learner(scheduler, (id) => catalog.bkt(id));
const canAll = () => true;
const canNoMic = (def: { needs: string }) => def.needs !== 'mic' && def.needs !== 'cable';

describe('content', () => {
  it('every built-in tune parses with no warnings and full bars', () => {
    expect(songs.length).toBe(BUILT_IN_TUNES.length);
    for (const song of songs) {
      expect(song.score.warnings, song.id).toEqual([]);
      for (const bar of song.score.bars) {
        if (bar.number === 0) continue;
        const last = bar === song.score.bars[song.score.bars.length - 1];
        if (!last || song.score.pickupTicks === 0)
          expect(bar.lengthTicks, `${song.id} bar ${bar.number}`).toBe(bar.nominalTicks);
      }
      expect(song.plan.order.length).toBeGreaterThan(0);
    }
  });

  it('a pickup and its last bar add up to one full bar', () => {
    const waltz = songs.find((s) => s.id === 'small-waltz')!;
    const last = waltz.score.bars[waltz.score.bars.length - 1]!;
    expect(waltz.score.pickupTicks + last.lengthTicks).toBe(waltz.score.barTicks);
  });

  it('the guitar tunes sound an octave below where they are written', () => {
    const open = songs.find((s) => s.id === 'open-strings')!;
    expect(open.score.melody.slice(0, 6).map((n) => n.midi)).toEqual([40, 45, 50, 55, 59, 64]);
  });

  it('the song with words carries one syllable per note', () => {
    const round = songs.find((s) => s.id === 'morning-round')!;
    expect(round.score.hasLyrics).toBe(true);
    expect(round.score.melody.every((n) => typeof n.lyric === 'string' && n.lyric.length > 0)).toBe(
      true,
    );
    expect(round.score.melody[0]!.lyric).toBe('Morn');
  });

  it('every rhythm pattern fills its two bars exactly', () => {
    for (const set of RHYTHM_SETS) {
      expect(set.patterns.length).toBeGreaterThan(0);
      for (const pattern of set.patterns) {
        const score = parseScore(rhythmAbc(set.meter, pattern));
        expect(score.warnings, `${set.id}: ${pattern}`).toEqual([]);
        expect(score.bars.length, `${set.id}: ${pattern}`).toBe(2);
        for (const bar of score.bars)
          expect(bar.lengthTicks, `${set.id}: ${pattern}`).toBe(bar.nominalTicks);
      }
    }
  });

  it('every lesson has one right answer and builds only on lessons that exist', () => {
    const ids = new Set(LESSONS.map((l) => l.id));
    expect(ids.size).toBe(LESSONS.length);
    for (const lesson of LESSONS) {
      expect(lesson.paragraphs.length).toBeGreaterThan(0);
      expect(lesson.question.options.length).toBeGreaterThanOrEqual(3);
      expect(lesson.question.answer).toBeGreaterThanOrEqual(0);
      expect(lesson.question.answer).toBeLessThan(lesson.question.options.length);
      expect(new Set(lesson.question.options).size).toBe(lesson.question.options.length);
      for (const b of lesson.builds) expect(ids.has(b), `${lesson.id} builds on ${b}`).toBe(true);
    }
  });

  it('the numbers quoted in the lessons are right', () => {
    const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
    expect(hz(60)).toBeCloseTo(261.63, 1); // "middle C is about 262"
    expect(hz(72)).toBeCloseTo(523.25, 1); // "about 523"
    expect(2 ** (1 / 12)).toBeCloseTo(1.0595, 4);
    expect(2 ** (2 / 12)).toBeCloseTo(1.12, 2);
    expect(2 ** (7 / 12)).toBeCloseTo(1.5, 2); // a fifth is close to 3 to 2
    expect(60 / 116).toBeCloseTo(0.52, 2);
    expect(3.4 / 343).toBeCloseTo(0.01, 3);
    expect([40, 45, 50, 55, 59, 64].map((m, i, a) => (i ? m - a[i - 1]! : 0))).toEqual([
      0, 5, 5, 5, 4, 5,
    ]);
  });
});

describe('song library and private pack', () => {
  it('makes safe ids', () => {
    expect(songSlug('The Skye Boat Song')).toBe('the-skye-boat-song');
    expect(songSlug('  Ça va?  ')).toBe('ca-va');
    expect(songSlug('...')).toBe('song');
  });

  it('reads a pack, keeps good songs and reports bad ones', () => {
    const { pack, problems } = readPack({
      format: PACK_FORMAT,
      version: 1,
      songs: [
        {
          id: 'x',
          title: 'Good One',
          abc: 'X:1\nM:4/4\nL:1/4\nK:C\nC D E F|]\n',
          source: 'typed in',
        },
        { title: 'No notes' },
      ],
      vinyl: [
        {
          record: 3,
          side: 'B',
          track: 4,
          title: 'A Song',
          writers: 'W',
          artist: 'A',
          label: 'liked',
          dagger: 'yes',
        },
      ],
    });
    expect(pack.songs.map((s) => s.id)).toEqual(['x']);
    expect(problems.length).toBe(1);
    expect(pack.vinyl[0]!.dagger).toBe(true);
    expect(vinylKey(pack.vinyl[0]!)).toBe('3B4');
  });

  it('refuses files that are not packs', () => {
    expect(() => readPack({ format: 'reprise-backup', version: 1 })).toThrow(PackError);
    expect(() => readPack(null)).toThrow(PackError);
  });
});

describe('skill catalogue', () => {
  it('names skills by area and derives note skills', () => {
    expect(catalog.get('reading.treble.64')!.title).toBe('Read E4 on the treble staff');
    expect(catalog.get('keys.treble.64')!.prereqs).toEqual(['reading.treble.64']);
    expect(catalog.get('theory.staff')!.drill).toBe('why');
    expect(catalog.get('rhythm.tie')!.why).toBe('tie');
    expect(catalog.get('guitar.chord.Em')!.area).toBe('guitar');
    expect(catalog.get('nothing.here')).toBeNull();
    expect(catalog.get('song.no-such-song.notes.1-2')).toBeNull();
  });

  it('lays out a song as a path: new notes, then the chunk', () => {
    const path = catalog.path('stepping-stones')!;
    expect(path.steps[0]!.chunk.id).toBe('1-2');
    expect(path.steps[0]!.newNotes.map((n) => n.midi)).toEqual([60, 62, 64]);
    expect(path.steps[0]!.notes).toBe('song.stepping-stones.notes.1-2');
    // Bars 5 and 6 repeat bars 1 and 2, so they are not a separate step.
    expect(path.steps.map((s) => s.chunk.id)).not.toContain('5-6');
    const chunk = catalog.get('song.stepping-stones.notes.1-2')!;
    expect(chunk.prereqs).toEqual(['keys.treble.60', 'keys.treble.62', 'keys.treble.64']);
    const joined = catalog.get('song.stepping-stones.notes.1-4')!;
    expect(joined.prereqs).toContain('song.stepping-stones.notes.1-2');
    expect(joined.prereqs).toContain('song.stepping-stones.notes.3-4');
  });

  it('works out which rhythm skills a chunk leans on', () => {
    const time = catalog.get('song.five-finger-walk.time.9-12')!;
    expect(time.prereqs).toContain('rhythm.tie');
    expect(time.prereqs).toContain('rhythm.three-four');
    expect(catalog.get('song.small-waltz.time.0-2')!.prereqs).toContain('rhythm.waltz');
  });

  it('uses the guitar for the notes of a guitar tune', () => {
    const path = catalog.path('open-strings')!;
    expect(path.steps[0]!.newNotes[0]).toEqual({
      read: 'reading.treble.52',
      find: 'guitar.note.40',
      midi: 40,
    });
  });

  it('sets the guess rate from the number of answers', () => {
    expect(catalog.bkt('reading.treble.60').guess).toBeCloseTo(1 / 7);
    expect(catalog.bkt('ear.mode').guess).toBe(0.5);
    expect(catalog.bkt('song.stepping-stones.notes.1-2').guess).toBe(0.05);
  });
});

describe('learner model', () => {
  it("follows the plan's worked example: 95%, then 75% after one miss, then 35% or 92%", () => {
    const plain = new Learner(scheduler); // guess 0.25, slip 0.10, learn 0.10
    plain.replay([]);
    const state = { ...plain.get('x') };
    void state;
    // Bring a skill to 95% by hand, then apply misses through the public path.
    const l = new Learner(scheduler);
    l.apply(attempt('s', true, T0));
    l.get('s')!.pKnow = 0.95;
    l.apply(attempt('s', false, T0 + 1000));
    expect(l.pKnow('s')).toBeCloseTo(0.745, 2);
    const afterRight = new Learner(scheduler);
    afterRight.apply(attempt('s', true, T0));
    afterRight.get('s')!.pKnow = 0.745;
    afterRight.apply(attempt('s', true, T0 + 1000));
    expect(afterRight.pKnow('s')).toBeCloseTo(0.92, 2);
    l.apply(attempt('s', false, T0 + 2000));
    expect(l.pKnow('s')).toBeCloseTo(0.35, 2);
    expect(l.get('s')!.missesInARow).toBe(2);
  });

  it('counts only the first try of a day as the review', () => {
    const l = newLearner();
    l.apply(attempt('reading.treble.60', true, T0));
    const due1 = new Date(l.get('reading.treble.60')!.card!.dueAt).getTime();
    l.apply(attempt('reading.treble.60', true, T0 + 60_000));
    l.apply(attempt('reading.treble.60', false, T0 + 120_000));
    expect(new Date(l.get('reading.treble.60')!.card!.dueAt).getTime()).toBe(due1);
    expect(l.get('reading.treble.60')!.attempts).toBe(3);
    // After midnight but before four in the morning is still the same learner day.
    const lateNight = new Date(2026, 11, 20, 2, 0, 0).getTime();
    l.apply(attempt('reading.treble.60', true, lateNight));
    expect(new Date(l.get('reading.treble.60')!.card!.dueAt).getTime()).toBe(due1);
  });

  it('brings a skill back on days 1, 3, 7, 14, 27 and 49 for one session a day, always right', () => {
    const l = newLearner();
    const days: number[] = [];
    for (let day = 0; day <= 90; day += 1) {
      const now = new Date(T0 + day * DAY);
      if (day === 0 || l.isDue('reading.treble.62', now)) {
        l.apply(attempt('reading.treble.62', true, now.getTime()));
        // A second try the same day is practice and must not change anything.
        l.apply(attempt('reading.treble.62', true, now.getTime() + 240_000));
        days.push(day);
      }
    }
    expect(days).toEqual([0, 1, 3, 7, 14, 27, 49, 86]);
  });

  it("says the next review is tomorrow when today's is done, even if the card asks for minutes", () => {
    const l = newLearner();
    expect(l.nextReviewAt(new Date(T0))).toBeNull();
    l.apply(attempt('reading.treble.62', true, T0));
    const next = l.nextReviewAt(new Date(T0 + 60_000))!;
    expect(learnerDay(next)).toBe(learnerDay(new Date(T0 + DAY)));
  });

  it('a practice try never moves the schedule', () => {
    const l = newLearner();
    l.apply(attempt('keys.treble.60', true, T0, { practice: true }));
    expect(l.get('keys.treble.60')!.card).toBeNull();
    expect(l.get('keys.treble.60')!.attempts).toBe(1);
  });

  it('knows what is due, and not twice on one day', () => {
    const l = newLearner();
    l.apply(attempt('reading.treble.60', true, T0));
    expect(l.isDue('reading.treble.60', new Date(T0 + 3600_000))).toBe(false);
    const tomorrow = new Date(T0 + DAY + 3600_000);
    expect(l.isDue('reading.treble.60', tomorrow)).toBe(true);
    expect(l.due(tomorrow).map((s) => s.id)).toEqual(['reading.treble.60']);
    l.apply(attempt('reading.treble.60', false, tomorrow.getTime()));
    // Missed: the card is due again within the day, but today's review is done.
    expect(l.isDue('reading.treble.60', new Date(tomorrow.getTime() + 3600_000))).toBe(false);
    expect(l.missedToday(new Date(tomorrow.getTime() + 3600_000)).map((s) => s.id)).toEqual([
      'reading.treble.60',
    ]);
    expect(l.isDue('reading.treble.60', new Date(tomorrow.getTime() + DAY))).toBe(true);
  });

  it('gives the same state whatever order two devices merge in, once replayed in time order', () => {
    const a = [
      attempt('reading.treble.60', true, T0),
      attempt('reading.treble.60', false, T0 + DAY),
    ];
    const b = [
      attempt('reading.treble.62', true, T0 + 5000),
      attempt('reading.treble.60', true, T0 + 2 * DAY),
    ];
    const sort = (list: EventRecord[]) =>
      [...list].sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1));
    const one = newLearner().replay(sort([...a, ...b]));
    const two = newLearner().replay(sort([...b, ...a]));
    expect(one.get('reading.treble.60')).toEqual(two.get('reading.treble.60'));
    expect(one.pKnow('reading.treble.62')).toBe(two.pKnow('reading.treble.62'));
  });

  it("uses the learner's own usual speed, once there are five answers", () => {
    const l = newLearner();
    expect(l.medianMs('name-note')).toBeNull();
    [900, 1100, 1000, 5000, 1200].forEach((ms, i) =>
      l.apply(attempt(`reading.treble.${60 + i}`, true, T0 + i, { ms })),
    );
    expect(l.medianMs('name-note')).toBe(1100);
  });

  it('counts weeks with three sessions instead of a daily streak', () => {
    expect(weekOf('2026-12-19')).toBe('2026-12-14'); // a Saturday belongs to the week of Monday the 14th
    const l = newLearner();
    const session = (day: string, attempts = 5): EventRecord => ({
      id: `s${(counter += 1)}`,
      deviceId: 'test',
      t: T0,
      type: 'session',
      data: { id: day, day, seconds: 300, attempts, right: attempts, newSkills: 0 },
    });
    ['2026-12-14', '2026-12-16', '2026-12-19', '2026-12-21', '2026-12-22'].forEach((d) =>
      l.apply(session(d)),
    );
    l.apply(session('2026-12-23', 0)); // opened and closed with nothing done
    expect(l.weeksWithThreeSessions()).toBe(1);
    expect(l.sessionsInWeek('2026-12-21')).toBe(2);
  });
});

describe('grading', () => {
  it('marks a single answer by rightness and by speed against the usual', () => {
    expect(gradeAnswer(false, 500, 1000)).toBe(1);
    expect(gradeAnswer(true, 1500, 1000)).toBe(3);
    expect(gradeAnswer(true, 5000, 3000)).toBe(3);
    expect(gradeAnswer(true, 6500, 3000)).toBe(2);
    // Under two and a half seconds is fluent, however fast the learner usually is.
    expect(gradeAnswer(true, 2400, 800)).toBe(3);
    expect(gradeAnswer(true, 2600, 800)).toBe(2);
    expect(gradeAnswer(true, 4000, null)).toBe(3);
    expect(gradeAnswer(true, 12000, null)).toBe(2);
  });
  it('marks a run by its share of wrong notes', () => {
    expect(gradeRun(0, 14)).toEqual({ correct: true, grade: 3 });
    expect(gradeRun(2, 14)).toEqual({ correct: true, grade: 2 });
    expect(gradeRun(3, 14)).toEqual({ correct: false, grade: 1 });
  });
});

describe('slip or gap', () => {
  it('calls one miss on a well-known skill a slip', () => {
    const l = newLearner();
    for (let i = 0; i < 4; i += 1) l.apply(attempt('reading.treble.64', true, T0 + i * 1000));
    l.apply(attempt('reading.treble.64', false, T0 + 9000, { expected: 'E4', got: 'F4' }));
    const d = diagnose('reading.treble.64', l, catalog)!;
    expect(d.kind).toBe('slip');
    expect(d.probes).toEqual([]);
    expect(d.message).toContain('slip');
    expect(d.message).toContain('very next letter');
  });

  it('calls two misses in a row a gap and probes the weakest prerequisite first', () => {
    const l = newLearner();
    for (let i = 0; i < 4; i += 1)
      l.apply(attempt('song.stepping-stones.notes.1-2', true, T0 + i * 1000));
    // The learner knows C and D well, E badly.
    for (let i = 0; i < 3; i += 1) {
      l.apply(attempt('keys.treble.60', true, T0 + 100 + i));
      l.apply(attempt('keys.treble.62', true, T0 + 200 + i));
    }
    l.apply(attempt('keys.treble.64', false, T0 + 300));
    l.apply(attempt('song.stepping-stones.notes.1-2', false, T0 + 10_000));
    l.apply(attempt('song.stepping-stones.notes.1-2', false, T0 + 11_000));
    const d = diagnose('song.stepping-stones.notes.1-2', l, catalog)!;
    expect(d.kind).toBe('gap');
    expect(d.probes[0]).toBe('keys.treble.64');
    expect(d.probes).toContain('theory.staff');
  });

  it('reads what was answered', () => {
    const read = catalog.get('reading.treble.64')!;
    expect(readMiss(read, 'E4', 'G4').text).toContain('bass clef');
    expect(readMiss(read, 'E4', 'D4').probeFirst).toBe('theory.staff');
    const find = catalog.get('keys.treble.64')!;
    expect(readMiss(find, 'E4', 'E5').text).toContain('an octave too high');
    expect(readMiss(find, 'E4', 'F4').text).toContain('right next to');
    expect(readMiss(find, 'E4', 'A4').text).toBeNull();
  });

  it('says nothing after a right answer', () => {
    const l = newLearner();
    l.apply(attempt('reading.treble.64', true, T0));
    expect(diagnose('reading.treble.64', l, catalog)).toBeNull();
  });
});

describe('session planner', () => {
  const now = new Date(T0);

  it('starts a new learner on three notes, their chunk and one "why"', () => {
    const l = newLearner();
    const songId = currentSong(l, catalog, null);
    expect(songId).toBe('stepping-stones');
    const plan = planSession({ learner: l, catalog, now, minutes: 5, songId, can: canNoMic });
    const firstPass = plan.items.filter((i) => i.reason === 'new').map((i) => i.skill);
    expect(firstPass).toEqual([
      'reading.treble.60',
      'keys.treble.60',
      'reading.treble.62',
      'keys.treble.62',
      'reading.treble.64',
      'keys.treble.64',
      'song.stepping-stones.notes.1-2',
    ]);
    expect(plan.items.filter((i) => i.reason === 'why').map((i) => i.skill)).toEqual([
      'theory.staff',
    ]);
    expect(plan.items[1]!.skill).toBe('theory.staff'); // straight after the first staff drill
    expect(plan.items.every((i) => i.reason !== 'new' || i.fresh)).toBe(true);
    // The rest of the time goes to more tries at the new things, marked as practice.
    const extra = plan.items.filter((i) => i.reason === 'retry');
    expect(extra.length).toBeGreaterThan(3);
    expect(extra.every((i) => i.practice)).toBe(true);
    expect(plan.seconds).toBeLessThanOrEqual(5 * 60 + 60);
  });

  it('never brings in more than three new notes in a session', () => {
    const l = newLearner();
    const plan = planSession({
      learner: l,
      catalog,
      now,
      minutes: 15,
      songId: 'five-finger-walk',
      can: canNoMic,
    });
    const reads = plan.newSkills.filter((id) => id.startsWith('reading.'));
    expect(reads.length).toBe(3);
    // The first chunk needs five notes, so it waits for the next session.
    expect(plan.newSkills.some((id) => id.includes('.notes.'))).toBe(false);
  });

  it('puts reviews first the next day, two easy ones to warm up, then the least remembered', () => {
    const l = newLearner();
    const ids = [
      'reading.treble.60',
      'keys.treble.60',
      'reading.treble.62',
      'keys.treble.62',
      'reading.treble.64',
      'keys.treble.64',
    ];
    ids.forEach((id, i) => l.apply(attempt(id, true, T0 + i * 1000)));
    l.apply(attempt('reading.treble.64', false, T0 + 60_000, { practice: true }));
    l.apply(attempt('song.stepping-stones.notes.1-2', true, T0 + 90_000));
    // Three days later the first reviews are overdue by different amounts.
    const later = new Date(T0 + 3 * DAY);
    const plan = planSession({
      learner: l,
      catalog,
      now: later,
      minutes: 5,
      songId: 'stepping-stones',
      can: canNoMic,
    });
    expect(plan.items.slice(0, 2).every((i) => i.reason === 'warmup')).toBe(true);
    const reviewCount = plan.items.filter(
      (i) => i.reason === 'warmup' || i.reason === 'review',
    ).length;
    expect(reviewCount).toBe(7);
    expect(plan.reviews).toBe(7);
    const firstNew = plan.items.findIndex((i) => i.reason === 'new');
    const lastReview = plan.items.map((i) => i.reason).lastIndexOf('review');
    expect(firstNew).toBeGreaterThan(lastReview);
    // No two drills of one kind next to each other while another kind is waiting.
    const reviewDrills = plan.items
      .filter((i) => i.reason === 'review')
      .map((i) => catalog.get(i.skill)!.drill);
    expect(reviewDrills[0]).not.toBe(reviewDrills[1]);
    // Next along the path: bars 3 and 4 use notes already met.
    expect(plan.newSkills).toContain('song.stepping-stones.notes.3-4');
  });

  it('holds new material back when the reviews already fill the time', () => {
    const l = newLearner();
    for (let midi = 48; midi < 84; midi += 1) {
      l.apply(attempt(`reading.treble.${midi}`, true, T0 + midi));
      l.apply(attempt(`keys.treble.${midi}`, true, T0 + 100 + midi));
    }
    const later = new Date(T0 + 4 * DAY);
    const plan = planSession({
      learner: l,
      catalog,
      now: later,
      minutes: 5,
      songId: 'stepping-stones',
      can: canNoMic,
    });
    expect(plan.newSkills).toEqual([]);
    expect(plan.seconds).toBeLessThanOrEqual(5 * 60);
    expect(plan.items.length).toBeLessThan(72);
  });

  it('skips drills that need an input that is not there', () => {
    const l = newLearner();
    const plan = planSession({
      learner: l,
      catalog,
      now,
      minutes: 5,
      songId: 'stepping-stones',
      can: (d) => d.needs === 'none',
    });
    expect(plan.items.every((i) => catalog.get(i.skill)!.needs === 'none')).toBe(true);
    expect(plan.items.some((i) => i.skill.startsWith('reading.'))).toBe(true);
  });

  it('does not review a small chunk separately once the larger one is known', () => {
    const l = newLearner();
    l.apply(attempt('song.stepping-stones.notes.1-2', true, T0));
    l.apply(attempt('song.stepping-stones.notes.3-4', true, T0 + 1000));
    l.apply(attempt('song.stepping-stones.notes.1-4', true, T0 + 2000));
    const later = new Date(T0 + 2 * DAY);
    const plan = planSession({
      learner: l,
      catalog,
      now: later,
      minutes: 5,
      songId: 'stepping-stones',
      can: canNoMic,
    });
    const reviewed = plan.items
      .filter((i) => i.reason !== 'new' && i.reason !== 'why')
      .map((i) => i.skill);
    expect(reviewed).toContain('song.stepping-stones.notes.1-4');
    expect(reviewed).not.toContain('song.stepping-stones.notes.1-2');
  });

  it('opens the time and voice tracks beside a chunk once its notes are known', () => {
    const l = newLearner();
    [
      'reading.treble.60',
      'keys.treble.60',
      'reading.treble.62',
      'keys.treble.62',
      'reading.treble.64',
      'keys.treble.64',
      'song.stepping-stones.notes.1-2',
    ].forEach((id, i) => l.apply(attempt(id, true, T0 + i)));
    const withMic = nextNew({ learner: l, catalog, songId: 'stepping-stones', can: canAll });
    expect(withMic).toContain('rhythm.pulse');
    expect(withMic).toContain('voice.match');
    expect(withMic).not.toContain('song.stepping-stones.time.1-2'); // the pulse comes first
    const noMic = nextNew({ learner: l, catalog, songId: 'stepping-stones', can: canNoMic });
    expect(noMic).not.toContain('voice.match');
    l.apply(attempt('rhythm.pulse', true, T0 + 100));
    l.apply(attempt('rhythm.one-two', true, T0 + 200));
    expect(nextNew({ learner: l, catalog, songId: 'stepping-stones', can: canNoMic })).toContain(
      'song.stepping-stones.time.1-2',
    );
  });

  it('widens to other areas only after the song is learned', () => {
    const l = newLearner();
    expect(
      nextNew({ learner: l, catalog, songId: 'stepping-stones', can: canNoMic }),
    ).not.toContain('ear.higher');
    const root = catalog.song('stepping-stones')!.plan.rootId;
    l.apply(attempt(`song.stepping-stones.notes.${root}`, true, T0));
    expect(songLearned(l, catalog, 'stepping-stones')).toBe(true);
    expect(nextNew({ learner: l, catalog, songId: 'stepping-stones', can: canNoMic })).toContain(
      'ear.higher',
    );
  });

  it('finds an easy win to end on', () => {
    const l = newLearner();
    expect(easyWin({ learner: l, catalog, now, can: canNoMic })).toBeNull();
    l.apply(attempt('reading.treble.60', true, T0));
    l.apply(attempt('reading.treble.60', true, T0 + 1));
    l.apply(attempt('reading.treble.62', false, T0 + 2));
    expect(easyWin({ learner: l, catalog, now, can: canNoMic })).toBe('reading.treble.60');
    expect(easyWin({ learner: l, catalog, now, can: canNoMic }, ['reading.treble.60'])).toBeNull();
  });
});
