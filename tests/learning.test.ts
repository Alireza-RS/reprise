import { describe, expect, it, beforeAll } from 'vitest';
import { lessonById } from '../src/content/lessons';
import { nextPart } from '../src/content/lessons/parts';
import { RHYTHM_SETS, rhythmAbc } from '../src/content/rhythms';
import { BUILT_IN_TUNES } from '../src/content/tunes';
import { attemptsOf } from '../src/drills/attempts';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { parseScore } from '../src/engine/score/score';
import { gradeAnswer, gradeRun } from '../src/engine/session/grade';
import {
  currentSong,
  easyWin,
  heavyDay,
  nextForEar,
  nextNew,
  planSession,
  songLearned,
} from '../src/engine/session/planner';
import { Catalog, EAR_SKILLS } from '../src/engine/skills/catalog';
import { diagnose, readMiss } from '../src/engine/skills/diagnose';
import { Learner, weekOf } from '../src/engine/skills/learner';
import type { AttemptData, SkillDef } from '../src/engine/skills/types';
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
    // An ear game asks six questions and forgives one slip: 7 of 64 guessers get through.
    expect(catalog.bkt('ear.mode').guess).toBeCloseTo(7 / 64);
    expect(catalog.bkt('ear.interval.1').guess).toBeCloseTo(1 / 64);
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

  it('says the earliest of all next reviews, whichever skill was met first', () => {
    for (const order of [
      ['keys.treble.60', 'keys.treble.62'],
      ['keys.treble.62', 'keys.treble.60'],
    ]) {
      const l = newLearner();
      for (const skill of order) l.apply(attempt(skill, true, T0));
      // One of the two is held a second time and has longer to wait.
      l.apply(attempt('keys.treble.60', true, T0 + DAY));
      const [soon, later] = [l.dueDay('keys.treble.62')!, l.dueDay('keys.treble.60')!];
      expect(soon < later).toBe(true);
      expect(learnerDay(l.nextReviewAt(new Date(T0))!)).toBe(soon);
    }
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
    expect(d.message).toContain('You have had this right 4 times');
    expect(d.message).toContain('very next letter');
    expect(d.hint).toContain('very next letter');
  });

  it('calls two misses in a row a gap, however well it was known', () => {
    const l = newLearner();
    for (let i = 0; i < 9; i += 1) l.apply(attempt('reading.treble.64', true, T0 + i * 1000));
    const missed = () => {
      l.apply(attempt('reading.treble.64', false, T0 + 60_000, { expected: 'E4', got: 'B4' }));
      return diagnose('reading.treble.64', l, catalog)!;
    };
    expect(missed().kind).toBe('slip');
    const d = missed();
    expect(d.kind).toBe('gap');
    // With four misses the belief is where it is said to be, and nothing is made of an answer that says nothing.
    expect(d.message).toContain(`${Math.round(l.pKnow('reading.treble.64') * 100)} percent`);
    expect(d.hint).toBeNull();
  });

  it('gives a first miss on something new no name, and says only what the answer shows', () => {
    const l = newLearner();
    l.apply(attempt('reading.treble.64', false, T0, { expected: 'E4', got: 'D4' }));
    const d = diagnose('reading.treble.64', l, catalog)!;
    expect(d.kind).toBe('hint');
    expect(d.message).toBe(d.hint);
    l.apply(attempt('reading.treble.65', false, T0, { expected: 'F4', got: 'B4' }));
    expect(diagnose('reading.treble.65', l, catalog)).toBeNull();
  });

  it('reads what was answered', () => {
    const read = catalog.get('reading.treble.64')!;
    expect(readMiss(read, 'E4', 'G4')).toContain('bass clef');
    expect(readMiss(read, 'E4', 'C4')).toContain('the next line instead of this line');
    expect(readMiss(read, 'E4', 'D4')).toContain('one line-or-space out');
    expect(readMiss(read, 'E4', 'E4')).toBeNull();
    const low = catalog.get('reading.bass.52')!;
    expect(readMiss(low, 'E3', 'C3')).toContain('treble clef');
    const find = catalog.get('keys.treble.64')!;
    expect(readMiss(find, 'E4', 'E5')).toContain('an octave too high');
    expect(readMiss(find, 'E4', 'E2')).toContain('octaves too low');
    expect(readMiss(find, 'E4', 'F4')).toContain('right next to');
    expect(readMiss(find, 'E4', 'A4')).toBeNull();
    expect(readMiss(find, undefined, 'A4')).toBeNull();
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

  it('brings in what singing is made of, one thing at a time, once a note can be matched', () => {
    const l = newLearner();
    let t = T0;
    const met = (id: string, right = true) => l.apply(attempt(id, right, (t += 1000)));
    const next = (can: typeof canNoMic = canAll) =>
      nextNew({ learner: l, catalog, songId: 'stepping-stones', can }).filter((id) =>
        id.startsWith('voice.'),
      );
    expect(next()).toEqual([]);
    met('voice.match', false);
    expect(next()).toEqual([]);
    for (let i = 0; i < 3; i += 1) met('voice.match');
    expect(next()).toEqual(['voice.steady']);
    expect(next(canNoMic)).toEqual([]);
    met('voice.steady');
    expect(next()).toEqual(['voice.slide']);
    met('voice.slide');
    expect(next()).toEqual(['voice.legato']);
    met('voice.legato');
    // A jump waits until it can be told from a step by ear, and coming in on the beat until there is a beat.
    expect(next()).toEqual([]);
    met('rhythm.pulse');
    expect(next()).toEqual(['voice.onset']);
    met('voice.onset');
    // Not by a round that was lost, only by one that was got through.
    met('ear.step-jump', false);
    expect(next()).toEqual([]);
    met('ear.step-jump');
    expect(next()).toEqual(['voice.interval']);
  });

  it('is not held up by something that cannot be practised here', () => {
    const l = newLearner();
    ['voice.match', 'voice.steady', 'voice.slide', 'voice.legato'].forEach((id, i) =>
      l.apply(attempt(id, true, T0 + i)),
    );
    const next = (missing: string) =>
      nextNew({
        learner: l,
        catalog,
        songId: 'stepping-stones',
        can: (def) => !def.id.startsWith(missing),
      });
    expect(next('nothing')).not.toContain('voice.interval');
    expect(next('ear.')).toContain('voice.interval');
    expect(next('voice.interval')).not.toContain('voice.interval');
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

  it('asks again on the next days about a gap that was found, whether it is due or not', () => {
    const found = (skill: string, t: number, more: object = {}): EventRecord => ({
      ...attempt(skill, false, t),
      type: 'gap',
      data: { day: learnerDay(new Date(t)), skill, root: skill, ...more },
    });
    // Held for weeks, so that none of it is due for a long time; then one of them goes wrong.
    const keys = [60, 62, 64, 65, 67].map((midi) => `keys.treble.${midi}`);
    const weeks = keys.flatMap((id) =>
      [0, 1, 3, 7, 14, 27].map((day) => attempt(id, true, T0 + day * DAY)),
    );
    const start = T0 + 28 * DAY;
    const plan = (events: EventRecord[], t: number) => {
      const l = newLearner().replay([...weeks, ...events].sort((a, b) => a.t - b.t));
      const input = { learner: l, catalog, minutes: 5, songId: null, can: canNoMic };
      return planSession({ ...input, now: new Date(t) }).items;
    };
    const reviews = (events: EventRecord[], t: number) =>
      plan(events, t)
        .filter((i) => i.reason === 'review' || i.reason === 'warmup')
        .map((i) => i.skill);
    expect(reviews([], start + DAY)).toEqual([]);
    const rule = { rule: 'key-right', root: 'theory.keyboard', on: [keys[1]!, keys[2]!] };
    const gap = found(keys[1]!, start, rule);
    // The one that was asked longest ago, and it counts: it is no extra try.
    expect(reviews([gap], start + DAY)).toEqual([keys[1]!]);
    expect(plan([gap], start + DAY)[0]).toMatchObject({ practice: false, reason: 'review' });
    const next = attempt(keys[1]!, true, start + DAY);
    expect(reviews([gap, next], start + DAY + 3_600_000), 'once a day').toEqual([]);
    expect(reviews([gap, next], start + 2 * DAY)).toEqual([keys[2]!]);
    const third = attempt(keys[2]!, true, start + 2 * DAY);
    expect(reviews([gap, next, third], start + 3 * DAY), 'closed').toEqual([]);
    // On the day it was found it has been asked enough.
    expect(reviews([gap], start + 3_600_000)).toEqual([]);

    // Never more than two of them, the latest first.
    const many = keys.map((id, i) => found(id, start + i));
    expect(reviews(many, start + DAY)).toEqual([keys[4]!, keys[3]!]);
    // One that rests on a lesson alone is seen on the thing that went wrong.
    const lesson = found(keys[0]!, start, { root: 'theory.keyboard' });
    expect(reviews([lesson], start + DAY)).toEqual([keys[0]!]);
  });

  it('does not watch a gap here with something that cannot be practised here', () => {
    const on = ['theory.keyboard', 'keys.treble.60', 'reading.treble.62'];
    const days = [0, 1, 3, 7, 14, 27, 28];
    const l = newLearner().replay(
      days.flatMap((day) => on.map((id, i) => attempt(id, true, T0 + day * DAY + i))),
    );
    const found = attempt(on[1]!, false, T0 + 28 * DAY + 9);
    const data = { day: learnerDay(new Date(found.t)), skill: on[1], root: on[1], on };
    l.apply({ ...found, type: 'gap', data });
    const input = { learner: l, catalog, minutes: 5, songId: null, now: new Date(T0 + 29 * DAY) };
    const watched = (off: string) => {
      const can = (def: SkillDef) => canNoMic(def) && def.area !== off;
      const { items } = planSession({ ...input, can });
      return items.filter(({ reason }) => reason === 'review').map(({ skill }) => skill);
    };
    expect(watched('ear')).toEqual([on[1]]);
    expect(watched('keys')).toEqual([on[2]]);
  });

  it('brings a miss of today once more, as practice, where it can be practised', () => {
    const l = newLearner();
    for (const id of ['reading.treble.60', 'keys.treble.60', 'reading.treble.62'])
      l.apply(attempt(id, false, T0));
    const input = { learner: l, catalog, minutes: 5, songId: null, now: new Date(T0 + 3_600_000) };
    const again = (can: (def: SkillDef) => boolean) =>
      planSession({ ...input, can }).items.filter(({ skill }) => /^(reading|keys)\./.test(skill));
    const items = again(canNoMic);
    expect(items.map(({ skill }) => skill).sort()).toEqual([
      'keys.treble.60',
      'reading.treble.60',
      'reading.treble.62',
    ]);
    // It is not shown and taught as if it were new, and it moves no review.
    for (const item of items)
      expect(item).toMatchObject({ reason: 'retry', practice: true, fresh: false });
    expect(again((def) => canNoMic(def) && def.area !== 'keys')).toHaveLength(2);
  });

  it('brings back what is least likely to be remembered, and leaves out the surest where time is short', () => {
    const l = newLearner();
    // The later one of these was met, the more of it is left.
    const ids = Array.from({ length: 30 }, (_, i) => `reading.treble.${48 + i}`);
    ids.forEach((id, i) => l.apply(attempt(id, true, T0 + i * DAY)));
    const at = new Date(T0 + 40 * DAY);
    const recall = (id: string) => l.recall(id, at);
    const plan = planSession({
      learner: l,
      catalog,
      now: at,
      minutes: 2,
      songId: null,
      can: canNoMic,
    });
    const back = plan.items.filter(({ reason }) => reason === 'review').map(({ skill }) => skill);
    expect(back.length).toBeGreaterThan(5);
    expect(back).toEqual(ids.slice(0, back.length));
    expect([...back].sort((a, b) => recall(a) - recall(b))).toEqual(back);
    const warm = plan.items.filter(({ reason }) => reason === 'warmup').map(({ skill }) => skill);
    expect(warm).toEqual([ids[29], ids[28]]);
  });

  it('never takes longer than was asked for, whatever there is to do', () => {
    for (const minutes of [1, 2, 3, 5, 9, 15])
      for (const songId of ['stepping-stones', 'small-waltz', null]) {
        const l = newLearner();
        // Two sessions a day: the second one has the misses of the first in it.
        for (let turn = 0; turn < 24; turn += 1) {
          const at = T0 + Math.floor(turn / 2) * DAY + (turn % 2) * 3_600_000;
          const { items, seconds } = planSession({
            learner: l,
            catalog,
            now: new Date(at),
            minutes,
            songId,
            can: canNoMic,
            shape: { newNotes: 6, newRounds: 4 },
          });
          const sum = items.reduce((n, item) => n + (item.seconds ?? 0), 0);
          expect(seconds).toBe(sum);
          // A lesson is one argument: its part may run over by a minute.
          const rest = sum - (items.find(({ reason }) => reason === 'why')?.seconds ?? 0);
          const where = `${minutes} minutes, ${songId}, session ${turn}`;
          if (items.length > 1) expect(rest, where).toBeLessThanOrEqual(minutes * 60);
          expect(sum, where).toBeLessThanOrEqual(minutes * 60 + 60);
          items.forEach(({ skill }, i) => l.apply(attempt(skill, i % 3 !== 1, at + i * 9000)));
        }
      }
  });

  it('counts what was new earlier in the day, and gives only notes a third look', () => {
    const l = newLearner();
    const plan = (at: number, minutes = 15) =>
      planSession({
        learner: l,
        catalog,
        now: new Date(at),
        minutes,
        songId: 'small-waltz',
        can: canNoMic,
      });
    // Four notes were met today, by hand perhaps: two more make the six that one day may hold.
    for (const midi of [70, 71, 72, 73]) l.apply(attempt(`reading.treble.${midi}`, true, T0));
    const { items } = plan(T0 + 3_600_000);
    const isNote = (skill: string) => skill.startsWith('reading.');
    const fresh = items.filter((i) => i.reason === 'new' && isNote(i.skill));
    expect(fresh).toHaveLength(2);
    const times = (skill: string) => items.filter((i) => i.skill === skill).length;
    for (const { skill } of fresh) expect(times(skill), skill).toBe(3);

    // A rhythm that is new comes round once more and not twice.
    const known = newLearner();
    const path = catalog.path('stepping-stones')!;
    const learned = path.steps.flatMap((s) => [s.notes, s.time, ...s.newNotes.map((n) => n.read)]);
    for (const day of [0, 1, 2])
      for (const id of [...learned, 'rhythm.pulse', 'rhythm.one-two'])
        known.apply(attempt(id, true, T0 + day * DAY));
    const later = planSession({
      learner: known,
      catalog,
      now: new Date(T0 + 2 * DAY + 3_600_000),
      minutes: 15,
      songId: 'stepping-stones',
      can: (def) => canNoMic(def) && def.area === 'rhythm',
    });
    const others = later.newSkills.filter((id) => catalog.get(id)!.seconds <= 30);
    expect(others.length).toBeGreaterThan(0);
    for (const id of others)
      expect(later.items.filter(({ skill }) => skill === id).length, id).toBe(2);
  });

  it('a small part comes back once the larger one around it went wrong', () => {
    const parts = ['1-2', '3-4', '1-4'].map((bars) => `song.stepping-stones.notes.${bars}`);
    const back = (last: boolean) => {
      const l = newLearner();
      for (const day of [0, 1, 2])
        for (const id of parts) l.apply(attempt(id, true, T0 + day * DAY));
      l.apply(attempt(parts[2]!, last, T0 + 9 * DAY));
      const input = { learner: l, catalog, minutes: 15, songId: 'stepping-stones', can: canNoMic };
      const { items } = planSession({ ...input, now: new Date(T0 + 30 * DAY) });
      return items.map(({ skill }) => skill);
    };
    expect(back(true)).not.toContain(parts[0]);
    expect(back(false)).toContain(parts[0]);
  });

  it('knows a day that already holds more reviews than a long session can carry', () => {
    const l = newLearner();
    const heavy = (can = canNoMic) =>
      heavyDay({ learner: l, catalog, now: new Date(T0 + 5 * DAY), can });
    const seconds = catalog.get('reading.treble.60')!.seconds;
    // Fifteen minutes of reading exactly, and then one note more.
    const enough = (15 * 60) / seconds;
    expect(Number.isInteger(enough)).toBe(true);
    const all = ['treble', 'bass'].flatMap((clef) =>
      Array.from({ length: 88 }, (_, i) => `reading.${clef}.${21 + i}`),
    );
    const ids = all.filter((id) => catalog.get(id));
    for (const id of ids.slice(0, enough)) l.apply(attempt(id, true, T0));
    expect(heavy()).toBe(false);
    l.apply(attempt(ids[enough]!, true, T0));
    expect(heavy()).toBe(true);
    expect(heavy(() => false)).toBe(false);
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

describe('ear games, in the record and on their own page', () => {
  const week = (skill: string, days: number, extra: Partial<AttemptData> = {}, correct = true) =>
    attempt(skill, correct, T0 - days * DAY, { level: 1, ...extra });

  it('nobody loses a skill by failing at more than it asks for, but the day has seen the try', () => {
    const learner = newLearner();
    for (const days of [9, 8, 5]) learner.apply(week('ear.higher', days, { level: 3 }));
    const before = { ...learner.get('ear.higher')! };
    learner.apply(week('ear.higher', 1, { level: 6, beyond: true }, false));
    const after = learner.get('ear.higher')!;
    expect(after.pKnow).toBe(before.pKnow);
    expect(after.level).toBe(3);
    expect(after.missesInARow).toBe(0);
    expect(learner.known('ear.higher')).toBe(true);
    const day = learner.days.get(learnerDay(new Date(T0 - DAY)))!;
    expect([day.tries, day.right]).toEqual([1, 0]);
    // Won, it counts like any other, and the level with it.
    learner.apply(week('ear.higher', 0, { level: 4, beyond: true }));
    expect(learner.get('ear.higher')!.level).toBe(4);
    // Lost at what the skill does ask for, it is held against it.
    const { pKnow } = learner.get('ear.higher')!;
    learner.apply(attempt('ear.higher', false, T0 + 1000, { level: 3 }));
    expect(learner.get('ear.higher')!.missesInARow).toBe(1);
    expect(learner.get('ear.higher')!.pKnow).toBeLessThan(pKnow);
  });

  it('a round is written down whole, without empty words', () => {
    const def = catalog.get('ear.higher')!;
    const round = { correct: true, grade: 3, ms: 1234.4, wrong: 0, total: 6, level: 4 } as const;
    const written = {
      skill: 'ear.higher',
      correct: true,
      grade: 3,
      drill: 'ear-choice',
      ms: 1234,
      wrong: 0,
      total: 6,
      level: 4,
    };
    expect(attemptsOf(def, { ...round, mixed: [] })).toEqual([written]);
    expect(attemptsOf(def, { ...round, beyond: true })).toEqual([{ ...written, beyond: true }]);
    expect(attemptsOf(def, { ...round, mixed: [['4', '3']] }, { practice: true })).toEqual([
      { ...written, mixed: [['4', '3']], practice: true },
    ]);
  });

  it('keeps what was heard in records of one’s own, and passes over what is damaged', () => {
    const learner = newLearner();
    const own = (data: Record<string, unknown>): EventRecord => ({
      id: `own${(counter += 1)}`,
      deviceId: 'test',
      t: T0,
      type: 'own-ear',
      data,
    });
    const answer = { day: '2026-12-19', song: 'a', ask: 'mode', said: 'major', beside: 'minor' };
    learner.apply(own(answer));
    learner.apply(own({ ask: 'mode' }));
    learner.apply(own({ ...answer, beside: 7 }));
    expect(learner.ownEar).toEqual([answer]);
    expect(learner.skills.size).toBe(0);
  });

  describe('what to play next', () => {
    const next = (learner: Learner, can: (def: SkillDef) => boolean = canAll) =>
      nextForEar({ learner, catalog, now: new Date(T0), can });

    it('begins with the higher note, and goes on in the order in which sessions open them', () => {
      const learner = newLearner();
      expect(next(learner)).toBe('ear.higher');
      learner.apply(week('ear.higher', 0));
      expect(next(learner)).toBe('ear.mode');
      // Whoever loses a round gets something else in between, and then the lost one again.
      learner.apply(attempt('ear.mode', false, T0 + 1000, { level: 1 }));
      expect(next(learner)).toBe('ear.step-jump');
      learner.apply(attempt('ear.step-jump', true, T0 + 2000, { level: 1 }));
      expect(next(learner)).toBe('ear.mode');
      learner.apply(attempt('ear.mode', true, T0 + 3000, { level: 1 }));
      learner.apply(attempt('ear.mode', true, T0 + 4000, { level: 2 }));
      expect(next(learner)).toBe('ear.meter');
    });

    it('brings back first what is nearest to being forgotten, and never what was just played', () => {
      const learner = newLearner();
      for (const [skill, days] of [
        ['ear.higher', 60],
        ['ear.mode', 90],
        ['ear.step-jump', 30],
      ] as const)
        for (const more of [2, 1, 0]) learner.apply(week(skill, days + more, { level: 2 }));
      expect(next(learner)).toBe('ear.mode');
      learner.apply(week('ear.mode', 0, { level: 3 }));
      expect(next(learner)).toBe('ear.higher');
    });

    it('leaves out what cannot be done here, and has something even when all has been played', () => {
      const learner = newLearner();
      expect(next(learner, (def) => def.id !== 'ear.higher')).toBe('ear.mode');
      expect(next(learner, () => false)).toBeNull();
      const all = EAR_SKILLS.map(({ id }) => id);
      for (const more of [2, 1, 0])
        for (const [i, id] of all.entries())
          learner.apply(attempt(id, true, T0 - more * DAY - (all.length - i) * 1000, { level: 2 }));
      // Nothing is due and nothing is new: the one that has rested longest.
      expect(next(learner)).toBe(all[0]);
      const alone = newLearner();
      alone.apply(week('ear.higher', 0));
      expect(next(alone, (def) => def.id === 'ear.higher')).toBe('ear.higher');
    });

    it('knows every game there is', () => {
      const learner = newLearner();
      const seen = new Set<string>();
      for (let i = 0; i < 40; i += 1) {
        const id = next(learner)!;
        seen.add(id);
        for (const again of [0, 1, 2])
          learner.apply(attempt(id, true, T0 + i * 10_000 + again * 1000, { level: 2 }));
      }
      expect([...seen].sort()).toEqual(EAR_SKILLS.map(({ id }) => id).sort());
    });
  });
});

describe('lessons, in the record and in a session', () => {
  const now = new Date(T0);
  function event(type: string, data: Record<string, unknown>, t: number): EventRecord {
    counter += 1;
    return { id: `e${counter}`, deviceId: 'test', t, type, data };
  }
  const read = (lesson: string, step: number, t = T0) => event('lesson', { lesson, step }, t);
  const plan = (l: Learner, minutes = 5, at = now) =>
    planSession({
      learner: l,
      catalog,
      now: at,
      minutes,
      songId: 'stepping-stones',
      can: canNoMic,
    });
  const whyOf = (p: ReturnType<typeof plan>) =>
    p.items.filter((i) => i.reason === 'why').map((i) => i.skill);

  it('knows how far each lesson was read, and reading it again does not make it unread', () => {
    const l = newLearner();
    l.apply(read('staff', 1));
    l.apply(read('staff', 2, T0 + 1000));
    expect(l.stepsRead('staff')).toBe(2);
    l.apply(read('staff', 1, T0 + 2000));
    expect(l.lessons.get('staff')).toEqual({ steps: 2, at: T0 + 2000 });
    // A record from before the lessons had steps only says that one was opened.
    l.apply(event('lesson', { lesson: 'sound' }, T0));
    expect(l.stepsRead('sound')).toBe(0);
    expect(l.stepsRead('octave')).toBe(0);
    l.apply(event('lesson', {}, T0)); // damaged: ignored
    expect(l.lessons.size).toBe(2);
  });

  it('keeps the latest explanation in the learner’s own words', () => {
    const l = newLearner();
    l.apply(event('explain', { lesson: 'octave', text: 'first', points: [], of: 3 }, T0));
    l.apply(event('explain', { lesson: 'octave', text: 'second', points: [0, 2], of: 3 }, T0 + 5));
    expect(l.explained.get('octave')).toMatchObject({ text: 'second', points: [0, 2], t: T0 + 5 });
    expect(l.replay([]).explained.size).toBe(0);
    expect(l.lessons.size).toBe(0);
  });

  it('keeps count of each question of a lesson by itself', () => {
    const l = newLearner();
    l.apply(attempt('theory.octave', false, T0, { item: 0 }));
    l.apply(attempt('theory.octave', true, T0 + 1000, { item: 1 }));
    l.apply(attempt('theory.octave', true, T0 + 2000, { item: 0 }));
    const { asked } = l.get('theory.octave')!;
    expect(asked!.get(0)).toEqual({ times: 2, lastAt: T0 + 2000, lastCorrect: true });
    expect(asked!.get(1)).toEqual({ times: 1, lastAt: T0 + 1000, lastCorrect: true });
    l.apply(attempt('keys.treble.60', true, T0));
    expect(l.get('keys.treble.60')!.asked).toBeUndefined();
  });

  it('reads a lesson over several sessions and asks about it only at its end', () => {
    const l = newLearner();
    const staff = lessonById('staff')!;
    let sessions = 0;
    for (let ends = false; !ends; sessions += 1) {
      expect(sessions).toBeLessThan(6);
      const p = plan(l);
      expect(whyOf(p)).toEqual(['theory.staff']);
      const part = nextPart(staff, l.stepsRead('staff'));
      ends = part.ends;
      // It is a new skill only in the session in which its question comes up.
      expect(p.newSkills.includes('theory.staff')).toBe(ends);
      l.apply(read('staff', part.to, T0 + sessions));
    }
    expect(sessions).toBeGreaterThan(1);
    // Read to the end, but the question was never answered: it still comes up.
    expect(whyOf(plan(l))).toEqual(['theory.staff']);
    l.apply(attempt('theory.staff', true, T0 + 100, { item: 0 }));
    expect(whyOf(plan(l))).not.toContain('theory.staff');
  });

  it('finishes a lesson that was begun before it starts another', () => {
    const l = newLearner();
    l.apply(read('swing', 1, T0));
    l.apply(read('strum', 2, T0 + 10));
    expect(whyOf(plan(l))).toEqual(['theory.strum']); // the one read last
    l.apply(read('strum', lessonById('strum')!.steps.length, T0 + 20));
    l.apply(attempt('theory.strum', true, T0 + 30, { item: 0 }));
    expect(whyOf(plan(l))).toEqual(['theory.swing']);
  });

  it('goes one layer deeper once what was practised has been explained', () => {
    const l = newLearner();
    // Everything the first song's drills rest on directly has been read and answered.
    const done = (id: string) => {
      l.apply(read(id, lessonById(id)!.steps.length));
      l.apply(attempt(`theory.${id}`, true, T0, { item: 0 }));
    };
    const first = plan(l);
    const direct = new Set(first.items.map((i) => catalog.get(i.skill)!.why));
    direct.forEach(done);
    const next = whyOf(plan(l));
    expect(next).toHaveLength(1);
    const deeper = next[0]!.replace('theory.', '');
    expect(direct.has(deeper)).toBe(false);
    expect([...direct].some((id) => lessonById(id)!.builds.includes(deeper))).toBe(true);
  });

  it('sets the time for a lesson aside before the extra tries fill what is left', () => {
    for (const minutes of [2, 5, 10, 15]) {
      const p = plan(newLearner(), minutes);
      expect(p.seconds, `${minutes} minutes`).toBeLessThanOrEqual(minutes * 60 + 60);
      const part = nextPart(lessonById('staff')!, 0).seconds;
      const drills = p.items
        .filter((i) => i.reason !== 'why')
        .reduce((sum, i) => sum + catalog.get(i.skill)!.seconds, 0);
      expect(p.seconds).toBe(drills + (whyOf(p).length > 0 ? part : 0));
    }
    expect(whyOf(plan(newLearner(), 5))).toHaveLength(1);
  });

  it('never breaks into the reviews with a lesson', () => {
    const l = newLearner();
    ['60', '62', '64'].forEach((midi, i) => {
      l.apply(attempt(`reading.treble.${midi}`, true, T0 + i));
      l.apply(attempt(`keys.treble.${midi}`, true, T0 + 10 + i));
    });
    const p = plan(l, 5, new Date(T0 + 3 * DAY));
    expect(p.reviews).toBe(6);
    const at = p.items.findIndex((i) => i.reason === 'why');
    expect(at).toBeGreaterThanOrEqual(p.reviews);
  });
});
