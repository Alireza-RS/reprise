import { beforeAll, describe, expect, it } from 'vitest';
import {
  isNatural,
  LETTERS,
  midiToSpelled,
  noteAtStaffStep,
  noteName,
  spelledToMidi,
  staffStep,
  type SpelledNote,
} from '../src/engine/music/notes';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import type { PlanItem } from '../src/engine/session/planner';
import { Sitting, type Found, type SittingInput, type Talk } from '../src/engine/session/sitting';
import { Catalog } from '../src/engine/skills/catalog';
import { GAP_DAYS, Learner } from '../src/engine/skills/learner';
import { patternBehind } from '../src/engine/skills/patterns';
import type { AttemptData, GapData, SkillDef } from '../src/engine/skills/types';
import { builtInSongs, loadSong } from '../src/engine/songs/library';
import { dice, lettersOn, MadeUp, type Mind, type Played } from './helpers/learners';

// One session from drill to drill. The learners here are made up. Something
// is wrong in their minds on purpose, and the app has to find out what it is
// by asking, as it would with a real one.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

/** Two octaves in the bass clef, so that there is something to read there. */
const LOW = loadSong({
  id: 'low-walk',
  title: 'Low walk',
  abc: 'X:1\nT:Low walk\nM:4/4\nL:1/4\nK:C clef=bass\nC,D,E,F,|G,A,B,C|D,,E,,F,,G,,|A,,B,,C,D,|]',
  source: 'made for this test',
  origin: 'mine',
});
/** The same in a key with two flats. */
const FLATS = loadSong({
  id: 'two-flats',
  title: 'Two flats',
  abc: 'X:1\nT:Two flats\nM:4/4\nL:1/4\nK:Bb\nBcde|dcBF|GABc|BeBF|]',
  source: 'made for this test',
  origin: 'mine',
});
/** Steps with one wide jump in every bar. */
const JUMPS = loadSong({
  id: 'jumps',
  title: 'Jumps',
  abc: 'X:1\nT:Jumps\nM:4/4\nL:1/4\nK:C\nCDEc|cBAC|CDEc|BAGC|]',
  source: 'made for this test',
  origin: 'mine',
});
const catalog = new Catalog([...builtInSongs(), LOW, FLATS, JUMPS]);

const T0 = new Date(2026, 9, 1, 10).getTime();
const begin = (seed: number, mind: Mind = {}) =>
  new MadeUp(new Learner(scheduler, (id) => catalog.bkt(id)), catalog, mind, dice(seed), T0);

const D4 = 'keys.treble.62';
const WALK = 'five-finger-walk';
const part = (song: string, chunk: string, kind = 'notes') => `song.${song}.${kind}.${chunk}`;
const review = (skill: string, more: Partial<PlanItem> = {}): PlanItem => ({
  skill,
  reason: 'review',
  practice: false,
  fresh: false,
  ...more,
});

/** Somebody who has got everything named right, on three days. */
function knowing(skills: string[], mind: Mind = {}, seed = 1): MadeUp {
  const who = begin(seed);
  for (let day = 0; day < 3; day += 1) {
    for (const id of skills) who.practise(catalog.get(id)!);
    who.now += 86_400_000;
  }
  who.mind = mind;
  return who;
}
const WHITE = [60, 62, 64, 65, 67].flatMap((m) => [`reading.treble.${m}`, `keys.treble.${m}`]);

/** Presses the wrong key for one key, and always the same. */
const takes = (right: number, wrong: number): Mind => ({
  finds: (note) => (spelledToMidi(note) === right ? wrong : spelledToMidi(note)),
});
const story = ({ steps }: Played) =>
  steps.map(
    ({ skill, reason, correct, part: bars }) =>
      `${reason} ${skill}${bars ? ` bar ${bars[0]}` : ''}${correct ? '' : ' wrong'}`,
  );
const kinds = ({ talks }: Played) => talks.map((talk) => talk.kind);
const foundIn = ({ talks }: Played): Found[] =>
  talks.flatMap((talk) => (talk.kind === 'found' ? [talk.found] : []));

/** How one try goes: right or wrong, or more than that, as the record has it. */
type ByHand = boolean | (Partial<AttemptData> & { correct: boolean });

/** A session answered by hand. `answers` says for each skill how it goes, one after the other; the rest goes right. */
function byHand(
  who: MadeUp,
  items: PlanItem[],
  answers: Record<string, ByHand[]> = {},
  more: Partial<SittingInput> = {},
) {
  let seconds = 0;
  const gaps: GapData[] = [];
  const sitting = new Sitting({
    items,
    learner: () => who.learner,
    catalog: () => catalog,
    can: () => true,
    now: () => new Date(who.now),
    elapsed: () => seconds,
    minutes: () => 5,
    lessons: () => true,
    endOnWin: () => true,
    onGap: (gap) => gaps.push(gap),
    ...more,
  });
  const left = new Map(Object.entries(answers).map(([id, list]) => [id, [...list]]));
  let isRight = true;
  const answer = () => {
    const { skill, practice } = sitting.item!;
    const given = left.get(skill)?.shift() ?? true;
    const { correct, ...detail }: Exclude<ByHand, boolean> =
      typeof given === 'boolean' ? { correct: given } : given;
    isRight = correct;
    who.now += 1000;
    who.learner.apply({
      id: `h${who.now}`,
      deviceId: 'hand',
      t: who.now,
      type: 'attempt',
      data: {
        skill,
        correct,
        practice,
        day: learnerDay(new Date(who.now)),
        drill: catalog.get(skill)!.drill,
        ...detail,
      },
    });
    sitting.answer({ correct, wrong: detail.wrong ?? 0 });
    return skill;
  };
  /** Goes through to the end. */
  const rest = (): Played => {
    const played: Played = { steps: [], talks: [] };
    for (let turn = 0; sitting.phase !== 'over'; turn += 1) {
      if (turn > 100) throw new Error('This session does not come to an end.');
      if (sitting.phase === 'talk') {
        played.talks.push(sitting.talk!);
        sitting.carryOn();
        continue;
      }
      const step = sitting.item!;
      answer();
      played.steps.push({ ...step, correct: isRight });
    }
    return played;
  };
  return { sitting, gaps, answer, rest, after: (n: number) => (seconds = n) };
}

describe('a session that goes well', () => {
  it('is what was planned, one thing after the other, with nothing said in between', () => {
    const who = knowing(WHITE);
    const played = who.play({ items: WHITE.slice(0, 4).map((id) => review(id)) });
    expect(story(played)).toEqual(WHITE.slice(0, 4).map((id) => `review ${id}`));
    expect(played.talks).toEqual([]);
  });

  it('is over at once when there is nothing in it', () => {
    const { sitting } = byHand(begin(1), []);
    expect([sitting.phase, sitting.item, sitting.isBusy]).toEqual(['over', null, false]);
    sitting.answer({ correct: true });
    expect(sitting.phase).toBe('over');
  });

  it('does not count a part of a lesson that is only read', () => {
    const { sitting } = byHand(begin(1), [review('theory.staff', { reason: 'why' }), review(D4)]);
    sitting.answer({ correct: false, unmarked: true });
    expect([sitting.phase, sitting.talk, sitting.item!.skill]).toEqual(['drill', null, D4]);
  });
});

describe('a slip', () => {
  it('is called one, and gets another go a little later that does not move the schedule', () => {
    const who = knowing(WHITE);
    const { sitting, gaps, answer } = byHand(
      who,
      WHITE.map((id) => review(id)),
      { [D4]: [false] },
    );
    while (sitting.item!.skill !== D4) answer();
    answer();
    expect(sitting.phase).toBe('talk');
    expect(sitting.talk!.kind).toBe('slip');
    expect(sitting.isBusy).toBe(false);
    sitting.carryOn();
    expect(sitting.phase).toBe('drill');
    const ahead = sitting.queue.slice(sitting.position);
    expect(ahead.findIndex((i) => i.skill === D4)).toBe(2);
    expect(ahead[2]).toMatchObject({ reason: 'retry', practice: true });
    expect(gaps).toEqual([]);
    // What comes again soon anyway is not put in a second time.
    const twice = byHand(knowing(WHITE), [review(D4), review(WHITE[0]!), review(D4)], {
      [D4]: [false],
    });
    twice.answer();
    twice.sitting.carryOn();
    expect(twice.sitting.queue).toHaveLength(3);
  });

  it('gets no other go where it comes round again soon by itself', () => {
    const others = WHITE.filter((id) => id !== D4);
    const goes = (between: number) => {
      const items = [D4, ...others.slice(0, between), D4, ...others.slice(between)];
      const { steps } = byHand(
        knowing(WHITE),
        items.map((id) => review(id)),
        { [D4]: [false] },
      ).rest();
      return steps.filter((s) => s.skill === D4).length;
    };
    expect(goes(3)).toBe(2);
    expect(goes(4)).toBe(3);
  });

  it('says what the wrong answer shows, also when the note is new', () => {
    const who = begin(1, takes(62, 64));
    const played = who.play({ items: [review(D4, { reason: 'new', fresh: true })] });
    expect(played.talks[0]).toMatchObject({ kind: 'hint' });
  });
});

describe('Ali’s test: one note wrong on purpose', () => {
  it('finds it after the second time, asks whether it is the reading, and says what it is', () => {
    const who = knowing(WHITE, takes(62, 64));
    const played = who.play(
      { items: [review(D4), review('keys.treble.60'), review('keys.treble.67')] },
      { onTalk: (talk) => talk.kind === 'found' && (who.mind = {}) },
    );
    expect(story(played)).toEqual([
      `review ${D4} wrong`,
      'review keys.treble.60',
      'review keys.treble.67',
      `retry ${D4} wrong`,
      'check reading.treble.62',
      `fresh ${D4}`,
      // E is the one that was pressed for it, and has not been asked for lately.
      'fresh keys.treble.64',
      `retry ${D4}`,
    ]);
    expect(kinds(played)).toEqual(['slip', 'again', 'found']);
    expect(foundIn(played)[0]).toMatchObject({
      skill: D4,
      root: D4,
      pattern: { rule: 'one-note', fits: 2, of: 2, example: { want: 62, got: 64 } },
      checked: [
        { skill: 'reading.treble.62', is: 'beneath', asked: 1, right: 1, verdict: 'holds' },
      ],
      isWide: false,
      isFine: false,
      before: null,
    });
  });

  it('finds it in a song as well, where the note went wrong inside a passage', () => {
    const who = begin(3, { slip: 0.01 });
    who.daily(WALK, 8);
    who.mind = takes(62, 64);
    const played = who.play({
      items: [review(part(WALK, '1-4')), review(part(WALK, '9-10')), review(part(WALK, '1-4'))],
    });
    const [first] = foundIn(played);
    expect(first!.root).toBe(D4);
    expect(first!.pattern!.rule).toBe('one-note');
    // It is not said that the passage is the trouble.
    expect(first!.bar).toBeNull();
  });

  it('looks for the cause in the reading, and finds it there when it is there', () => {
    // D is taken for E on the staff already, and the key for it is then the right one for an E.
    const reads = (note: SpelledNote) =>
      note.letter === 'D' && note.octave === 4 ? lettersOn(note, 1) : note;
    const who = knowing(WHITE, { reads });
    const played = who.play(
      { items: [review(D4), review('keys.treble.67')] },
      { onTalk: (talk) => talk.kind === 'found' && (who.mind = {}) },
    );
    expect(foundIn(played)[0]).toMatchObject({ skill: D4, root: 'reading.treble.62' });
    const after = story(played).slice(
      story(played).lastIndexOf('check reading.treble.62 wrong') + 1,
    );
    expect(after).toEqual([
      'fresh reading.treble.62',
      'fresh reading.treble.60',
      'fresh reading.treble.62',
      `retry ${D4}`,
    ]);
  });
});

describe('a mistake that follows a rule', () => {
  const bass = [48, 50, 52, 53, 55, 57].flatMap((m) => [`reading.bass.${m}`]);
  /** Calls every place in the bass clef by its name in the treble. */
  const asTreble: Mind = {
    reads: (note, clef) =>
      clef === 'bass' ? noteAtStaffStep(staffStep(note, 'bass'), 'treble') : note,
  };

  it('is named as soon as it shows on the third answer, without any further question', () => {
    const who = knowing(bass, asTreble);
    const played = who.play(
      { items: bass.slice(0, 4).map((id) => review(id)) },
      { onTalk: (talk) => talk.kind === 'found' && (who.mind = {}) },
    );
    const [found] = foundIn(played);
    expect(found).toMatchObject({
      root: 'theory.staff',
      pattern: { rule: 'bass-as-treble', clef: 'bass', fits: 3, of: 3 },
      checked: [],
    });
    expect(kinds(played)).toEqual(['slip', 'slip', 'found']);
    // Then notes it has not shown on yet, and at last the one where it was found.
    const steps = played.steps.slice(3, 7);
    expect(steps.map((s) => s.reason)).toEqual(['fresh', 'fresh', 'fresh', 'retry']);
    for (const { skill } of steps.slice(0, 3)) expect(found!.pattern!.on).not.toContain(skill);
    expect(steps[3]!.skill).toBe(found!.skill);
  });

  it('shows while the search is still going on, and then ends it', () => {
    // Everything on the keys lies one too far to the right, and nothing has shown it yet.
    const beside = (note: SpelledNote) => {
      let key = spelledToMidi(note) + 1;
      while (!isNatural(key)) key += 1;
      return key;
    };
    const who = knowing(WHITE, { finds: beside });
    who.now += 20 * 86_400_000;
    who.practise(catalog.get(D4)!);
    const played = who.play({ items: [], endOnWin: () => false }, { look: D4 });
    const [found] = foundIn(played);
    // First whether D is read rightly, then another key, and with that the rule is plain.
    expect(story(played).slice(0, 3)).toEqual([
      'check reading.treble.62',
      'check keys.treble.60 wrong',
      'check keys.treble.60 wrong',
    ]);
    expect(found).toMatchObject({ skill: D4, pattern: { rule: 'key-right', fits: 3, of: 3 } });
    expect(found!.isWide).toBe(false);
  });

  it('on the keys, the reading is ruled out first unless the letter was right', () => {
    const octave = knowing(WHITE, { finds: (note) => spelledToMidi(note) + 12 });
    const three = ['keys.treble.60', D4, 'keys.treble.64'].map((id) => review(id));
    const high = octave.play({ items: three });
    expect(foundIn(high)[0]).toMatchObject({
      pattern: { rule: 'octave-above' },
      root: 'theory.octave',
      checked: [],
    });
    const right = knowing(WHITE, {
      finds: (note) => ({ 60: 62, 62: 64, 64: 65, 65: 67, 67: 69 })[spelledToMidi(note)]!,
    });
    const beside = right.play({ items: three });
    expect(kinds(beside)).toContain('again');
    expect(foundIn(beside)[0]).toMatchObject({
      pattern: { rule: 'key-right' },
      root: 'theory.keyboard',
    });
    expect(foundIn(beside)[0]!.checked[0]).toMatchObject({ verdict: 'holds' });
    expect(foundIn(beside)[0]!.checked[0]!.skill).toMatch(/^reading\./);
  });

  it('is spoken of once in a session: after that there is a reminder, and then it is enough', () => {
    const who = knowing(bass, asTreble);
    const played = who.play({ items: bass.map((id) => review(id)) });
    expect(kinds(played)).toEqual([
      'slip',
      'slip',
      'found',
      'hint',
      'hint',
      'hint',
      'reminder',
      'enough',
    ]);
    const last = played.talks.slice(-2) as Extract<Talk, { kind: 'reminder' | 'enough' }>[];
    for (const talk of last) expect(talk.found).toBe(foundIn(played)[0]);
    // The rest of the session had more of the same, and all of that is left for another day.
    const after = played.steps.slice(played.steps.findLastIndex((step) => !step.correct) + 1);
    expect(after.every((step) => !step.skill.startsWith('reading.bass.'))).toBe(true);
  });

  it('is seen again on a note that had nothing to do with it so far, and other slips are not', () => {
    const wrong = (midi: number, got: number): ByHand => ({
      correct: false,
      expected: noteName(midiToSpelled(midi)),
      got: noteName(midiToSpelled(got)),
    });
    const [C, D, E, B] = [60, 62, 64, 71].map((m) => `keys.treble.${m}`) as string[];
    // B comes last. One key to the right of it is C: that is what was explained.
    const last = (got: number) => {
      const who = knowing([C!, D!, E!, B!, 'reading.treble.64']);
      const { sitting, answer } = byHand(
        who,
        [C!, D!, E!].map((id) => review(id)),
        { [C!]: [wrong(60, 62)], [D!]: [wrong(62, 64)], [E!]: [wrong(64, 65)] },
      );
      while (sitting.talk?.kind !== 'found')
        if (sitting.phase === 'talk') sitting.carryOn();
        else answer();
      sitting.carryOn();
      while (sitting.phase !== 'over')
        if (sitting.phase === 'talk') sitting.carryOn();
        else answer();
      // Now something of the same kind that was not in it, in the same session.
      sitting.queue.push(review(B!));
      sitting.phase = 'drill';
      who.now += 1000;
      who.learner.apply({
        id: 'last',
        deviceId: 'hand',
        t: who.now,
        type: 'attempt',
        data: {
          skill: B,
          day: learnerDay(new Date(who.now)),
          drill: 'find-note',
          ...(wrong(71, got) as object),
        },
      });
      sitting.answer({ correct: false });
      return sitting.talk;
    };
    expect(last(72)).toMatchObject({ kind: 'reminder', found: { pattern: { rule: 'key-right' } } });
    expect(last(83)!.kind).toBe('slip');
  });

  it('is not explained again over one slip in a passage that went well otherwise', () => {
    // One key to the right, whatever is said about it. Then bars 1 and 2 go right but for one key.
    const off = (midi: number): ByHand => ({
      correct: false,
      expected: noteName(midiToSpelled(midi)),
      got: noteName(midiToSpelled({ 60: 62, 62: 64, 64: 65, 65: 67, 67: 69 }[midi]!)),
    });
    const passage = part(WALK, '1-2');
    const who = knowing([...WHITE, passage]);
    const [C, D, E, F, G] = [60, 62, 64, 65, 67].map((m) => `keys.treble.${m}`) as string[];
    const inside = [
      { skill: E!, of: 2, missed: 1, got: [65] },
      { skill: G!, of: 1, missed: 0 },
    ];
    const { rest, gaps } = byHand(who, [review(C!), review(D!), review(E!), review(passage)], {
      [C!]: [off(60), off(60)],
      [D!]: [off(62), off(62)],
      [E!]: [off(64), true],
      [F!]: [off(65)],
      [G!]: [off(67)],
      [passage]: [{ correct: true, wrong: 1, inside }],
    });
    const played = rest();
    // The slip in the passage is one more of the same kind, and the app has seen it.
    expect(patternBehind(passage, who.learner, new Date(who.now))!.rule).toBe('key-right');
    expect(played.steps.find((s) => s.skill === passage)).toMatchObject({ correct: true });
    expect(foundIn(played).map((found) => found.pattern!.rule)).toEqual(['key-right']);
    expect(gaps).toHaveLength(1);
  });

  it('that shows in how a passage goes leads to what lies beneath it', () => {
    const timed = part(WALK, '1-2', 'time');
    const who = knowing([...WHITE, 'rhythm.pulse', 'rhythm.one-two', part(WALK, '1-2'), timed]);
    who.mind = { shows: (skill) => (skill.includes('.time.') ? ['ahead'] : []) };
    // Twice on the days before, and now once more.
    for (let day = 0; day < 2; day += 1) {
      who.practise(catalog.get(timed)!);
      who.now += 86_400_000;
    }
    const played = who.play(
      { items: [timed, WHITE[0]!, WHITE[1]!].map((id) => review(id)) },
      { onTalk: () => (who.mind = {}) },
    );
    expect(kinds(played)).toEqual(['found']);
    expect(foundIn(played)[0]).toMatchObject({
      pattern: { rule: 'ahead', fits: 3 },
      root: 'rhythm.pulse',
    });
    expect(story(played).slice(1, 3)).toEqual(['fresh rhythm.pulse', `retry ${timed}`]);
  });
});

describe('a gap without a rule', () => {
  it('is looked for underneath: what a rhythm rests on, down to where it is', () => {
    const set = 'rhythm.eighths';
    const under = catalog.get(set)!.prereqs.find((id) => id.startsWith('rhythm.'))!;
    const who = knowing([set, under, ...catalog.get(under)!.prereqs]);
    who.mind = { can: (skill) => (skill === set || skill === under ? 0 : 1) };
    const played = who.play(
      { items: [review(set), review(WHITE[0]!), review(WHITE[1]!)] },
      { onTalk: (talk) => talk.kind === 'found' && (who.mind = {}) },
    );
    expect(kinds(played)).toEqual(['slip', 'gap', 'found']);
    const [found] = foundIn(played);
    expect(found).toMatchObject({ skill: set, root: under, pattern: null });
    // Two wrong answers before it is believed, and then what lies beneath that as well.
    const checks = story(played).filter((s) => s.startsWith('check'));
    expect(checks.slice(0, 2)).toEqual([`check ${under} wrong`, `check ${under} wrong`]);
    expect(checks.length).toBeGreaterThan(2);
    // The reason in short, then it by itself, then the one it began with.
    const { why } = catalog.get(under)!;
    expect(story(played).slice(-3)).toEqual([
      `why theory.${why}`,
      `fresh ${under}`,
      `retry ${set}`,
    ]);
    expect(played.steps.at(-3)!.inShort).toBe(true);
  });

  it('is not explained by a lesson where lessons are not wanted, nor by one read just now', () => {
    const set = 'rhythm.eighths';
    const who = () => {
      const one = knowing([set, ...catalog.get(set)!.prereqs]);
      one.mind = { can: (skill) => (skill === set ? 0 : 1) };
      return one;
    };
    const items = [review(set), review(WHITE[0]!), review(WHITE[1]!)];
    const lesson = `why theory.${catalog.get(set)!.why}`;
    const shown = who().play({ items });
    expect(story(shown)).toContain(lesson);
    // In short, and as something to read, not as a lesson met for the first time.
    expect(shown.steps.find((s) => s.reason === 'why')).toMatchObject({
      inShort: true,
      fresh: false,
      practice: false,
    });
    expect(story(who().play({ items, lessons: () => false }))).not.toContain(lesson);
    // Met for the first time earlier in the same session.
    const [skill] = lesson.split(' ').slice(1);
    const read: PlanItem = { ...review(skill!), reason: 'new', fresh: true };
    const after = who().play({ items: [read, ...items] });
    expect(foundIn(after)).toHaveLength(1);
    expect(story(after)).not.toContain(lesson);
  });

  it('is the passage itself when everything beneath it holds, and that is no gap to be kept', () => {
    const passage = part(WALK, '1-4');
    const who = knowing([...WHITE, part(WALK, '1-2'), part(WALK, '3-4'), passage]);
    const { sitting, gaps, answer } = byHand(who, [review(passage), review(WHITE[0]!)], {
      [passage]: [false, false],
    });
    while (sitting.phase !== 'over' && sitting.talk?.kind !== 'found')
      if (sitting.phase === 'talk') sitting.carryOn();
      else answer();
    expect((sitting.talk as { found: Found }).found).toMatchObject({
      skill: passage,
      root: passage,
      pattern: null,
      bar: null,
    });
    expect(gaps).toEqual([]);
    sitting.carryOn();
    expect(sitting.item).toMatchObject({ skill: passage, reason: 'retry' });
  });

  it('is one bar of a passage when most of the slips fall into it, and that is tried alone', () => {
    const passage = part(WALK, '1-4');
    const who = begin(2, { slip: 0.01 });
    who.daily(WALK, 6);
    // Bar 3 falls apart, whatever is in it. The wrong keys are no two alike.
    let n = 0;
    const song = catalog.song(WALK)!;
    const bar3 = new Set(song.score.melody.filter((note) => note.bar === 3));
    const play = who.try.bind(who);
    who.try = (def, step) => {
      const result = play(def, step);
      if (def.id !== passage || step?.part) return result;
      n += 1;
      const missed = [...bar3].slice(0, 3);
      return {
        ...result,
        correct: false,
        grade: 1,
        wrong: missed.length,
        bars: missed.map(() => 3),
        inside: missed.map((note, i) => ({
          skill: `keys.treble.${note.midi}`,
          of: 1,
          missed: 1,
          got: [note.midi + 6 + ((i + n) % 3)],
        })),
      };
    };
    const played = who.play({ items: [review(passage), review(passage)] });
    const [found] = foundIn(played);
    expect(found).toMatchObject({ root: passage, bar: 3 });
    const at = played.steps.findIndex((s) => s.part);
    expect(played.steps[at]).toMatchObject({ skill: passage, part: [3, 3], reason: 'fresh' });
    expect(played.steps[at + 1]).toMatchObject({ skill: passage, reason: 'retry' });
    expect(played.steps[at + 1]!.part).toBeUndefined();
  });

  it('is no one bar where the slips lie all over the passage, or are too few to say so', () => {
    const passage = part(WALK, '1-4');
    const barOf = (id: string, ...tries: number[][]) => {
      const who = knowing([...WHITE, part(WALK, '1-2'), part(WALK, '3-4'), id]);
      const { rest } = byHand(who, [review(id), review(id)], {
        [id]: tries.map((bars) => ({ correct: false, wrong: bars.length, inside: [], bars })),
      });
      return foundIn(rest())[0]!.bar;
    };
    expect(barOf(passage, [3, 3], [3, 1])).toBe(3);
    // Three are enough, and three out of five are most of them.
    expect(barOf(passage, [3], [3, 3])).toBe(3);
    expect(barOf(passage, [3, 3], [1, 2, 3])).toBe(3);
    expect(barOf(passage, [1, 2], [3, 4])).toBeNull();
    expect(barOf(passage, [3, 3], [1, 4])).toBeNull();
    expect(barOf(passage, [3], [3])).toBeNull();
    // One bar by itself has no hard bar in it.
    const one = catalog.path('small-waltz')!.steps.find((s) => s.chunk.fromBar === s.chunk.toBar);
    if (one) expect(barOf(one.notes, [0, 0], [0, 0])).toBeNull();
  });

  it('is a bar in time where the whole song was played without stopping', () => {
    const { through } = catalog.path(WALK)!;
    const [inTime] = catalog.get(through)!.prereqs;
    const who = knowing([...WHITE, inTime!, through]);
    const wrong = { correct: false, wrong: 3, inside: [], seen: [], bars: [5, 5, 5] };
    const played = byHand(who, [review(through), review(through)], {
      [through]: [wrong, wrong],
    }).rest();
    expect(foundIn(played)[0]).toMatchObject({ root: through, bar: 5 });
    // Bar 5 is tried by itself, and not all of the song up to it.
    expect(catalog.get(inTime!)!.drill).toBe('play-time');
    expect(played.steps.at(-2)).toMatchObject({ skill: inTime, part: [5, 5], reason: 'fresh' });
    expect(played.steps.at(-1)).toMatchObject({ skill: through, reason: 'retry' });
  });

  it('is asked about once: what was coming later anyway is brought forward', () => {
    const who = knowing(WHITE, takes(62, 64));
    const played = who.play({
      items: [review(D4), review(D4), review('reading.treble.62'), review('reading.treble.65')],
    });
    const reading = played.steps.filter((s) => s.skill === 'reading.treble.62');
    expect(reading.map((s) => s.reason)).toEqual(['check']);
  });

  it('is told apart from all of its kind by asking about one or two others', () => {
    // Nothing on the keys can be found any more, and no two wrong keys are alike.
    let n = 0;
    const lost = (note: SpelledNote) => {
      n += 1;
      return spelledToMidi(note) + [3, 6, 8, 10][n % 4]!;
    };
    const who = knowing(WHITE);
    // Long enough ago for the last days not to say that the others are known.
    who.now += 20 * 86_400_000;
    who.mind = { finds: lost };
    const played = who.play({ items: [review(D4), review(D4)] });
    const [found] = foundIn(played);
    expect(found).toMatchObject({ isWide: true, root: 'theory.keyboard', pattern: null });
    expect(found!.checked.at(-1)).toMatchObject({ is: 'beside', verdict: 'missing' });
  });

  it('asks first about another one on which the same mistake would show', () => {
    // B natural for B flat, twice. E flat would show whether it is about flats; the white keys were longer ago.
    const flat = (midi: number, name: string) => `keys.treble.${midi}-${name}`;
    const [B, E] = [flat(70, 'B'), flat(75, 'E')];
    const who = knowing([...WHITE, B, E]);
    who.now += 20 * 86_400_000;
    const natural = { correct: false, expected: 'B♭4', got: 'B4' };
    const played = byHand(who, [review(B), review(B)], { [B]: [natural, natural] }).rest();
    const [found] = foundIn(played);
    expect(found!.pattern).toMatchObject({ rule: 'one-note', on: [B] });
    // The letter was right, so it was read rightly, and that is not asked.
    expect(found!.checked.map((c) => [c.skill, c.is])).toEqual([
      [E, 'beside'],
      [expect.stringMatching(/^keys\.treble\.6\d$/), 'beside'],
    ]);
  });

  it('asks a second time only as an extra try, which does not move the schedule', () => {
    const who = knowing(WHITE);
    const played = byHand(who, [review(D4), review(D4)], {
      [D4]: [false, false],
      'reading.treble.62': [false, true],
    }).rest();
    const checks = played.steps.filter((s) => s.skill === 'reading.treble.62');
    // It is asked straight away, and not taught first.
    expect(checks.map((s) => [s.reason, s.practice, s.fresh])).toEqual([
      ['check', false, false],
      ['check', true, false],
    ]);
  });

  it('is not looked for in others of its kind when two of them were right in the last days', () => {
    const besides = (...known: number[]) => {
      const who = knowing([D4, 'reading.treble.62', ...known.map((m) => `keys.treble.${m}`)]);
      const played = byHand(who, [review(D4), review(D4)], { [D4]: [false, false] }).rest();
      return foundIn(played)[0]!.checked.filter((c) => c.is === 'beside').length;
    };
    expect(besides(60, 64)).toBe(0);
    expect(besides(60)).toBe(1);
  });

  it('is not tried twice running where there is no other note to come in between', () => {
    const who = knowing([D4, 'reading.treble.62'], takes(62, 64));
    const played = who.play({ items: [review(D4), review(D4)], endOnWin: () => false });
    expect(foundIn(played)[0]!.root).toBe(D4);
    expect(story(played).slice(-2)).toEqual(['check reading.treble.62', `fresh ${D4} wrong`]);
  });
});

describe('where it ends', () => {
  it('leaves a third thing for another day, though it has nothing to do with the first two', () => {
    const ear = catalog.fixedSkills().find((def) => def.area === 'ear')!.id;
    const three = ['rhythm.eighths', D4, ear];
    const never = Array.from({ length: 9 }, () => false);
    const played = byHand(
      knowing([...WHITE, ear, 'rhythm.eighths']),
      three.flatMap((id) => [review(id), review(id)]),
      Object.fromEntries(three.map((id) => [id, never])),
    ).rest();
    expect(foundIn(played).map((found) => found.skill)).toEqual(['rhythm.eighths', D4]);
    expect(played.talks.at(-1)).toEqual({ kind: 'enough', found: null });
    // What rests on it is left as well, though it is not known what is missing. The rest is asked.
    const [low, high] = ['ear.higher', 'ear.step-jump'];
    const more = byHand(
      knowing([...WHITE, 'rhythm.eighths', low!, high!]),
      [
        ...['rhythm.eighths', D4, low!].flatMap((id) => [review(id), review(id)]),
        ...[high!, 'reading.treble.67'].map((id) => review(id)),
      ],
      { 'rhythm.eighths': never, [D4]: never, [low!]: never },
      { endOnWin: () => false },
    ).rest();
    expect(more.talks.at(-1)).toEqual({ kind: 'enough', found: null });
    expect(more.steps.map((s) => s.skill)).not.toContain(high);
    expect(more.steps.at(-1)!.skill).toBe('reading.treble.67');
    expect(played.steps.filter((s) => s.skill === ear)).toHaveLength(2);
  });

  it('does not look underneath more than twice in a session', () => {
    const who = knowing([...WHITE, 'rhythm.eighths', 'rhythm.rest', 'rhythm.dotted']);
    who.mind = { can: (skill) => (/^rhythm\.(eighths|rest|dotted)$/.test(skill) ? 0 : 1) };
    const sets = ['rhythm.eighths', 'rhythm.rest', 'rhythm.dotted'];
    const played = who.play({ items: sets.flatMap((id) => [review(id), review(id)]) });
    const said = kinds(played);
    expect(said.filter((kind) => kind === 'found').length).toBeLessThanOrEqual(2);
    expect(said).toContain('enough');
  });

  it('leaves out what rests on something that is left for another day', () => {
    const who = knowing([...WHITE, part(WALK, '1-2'), part(WALK, '3-4')], takes(62, 64));
    // Bars 9 to 10 have no D in them.
    const free = 'keys.treble.65';
    const played = who.play({
      items: [review(D4), review(D4), review(D4), review(part(WALK, '1-2')), review(free)],
    });
    const at = played.steps.length - 1;
    expect(kinds(played).at(-1)).toBe('enough');
    expect(catalog.get(part(WALK, '1-2'))!.prereqs).toContain(D4);
    expect(played.steps.map((s) => s.skill)).not.toContain(part(WALK, '1-2'));
    expect(played.steps[at]!.skill).toBe(free);
  });

  it('leaves out what rests on what was missing, and not on the thing it began with', () => {
    // Eighths go wrong because beats that last do. Rests and ties need those too, but no eighths.
    const [top, root] = ['rhythm.eighths', 'rhythm.one-two'];
    const never = Array.from({ length: 9 }, () => false);
    const who = knowing([...WHITE, top!, root!, 'rhythm.pulse', 'rhythm.rest', 'rhythm.tie']);
    const played = byHand(
      who,
      [
        ...[top!, top!, 'rhythm.rest', 'rhythm.tie', WHITE[0]!].map((id) => review(id)),
        review(WHITE[1]!),
      ],
      { [top!]: never, [root!]: never, 'rhythm.rest': [false], 'rhythm.tie': never },
      { endOnWin: () => false },
    ).rest();
    expect(foundIn(played)[0]).toMatchObject({ skill: top, root });
    expect(played.talks.at(-1)).toMatchObject({ kind: 'enough', found: { root } });
    const last = played.talks.length;
    expect(last).toBeGreaterThan(2);
    // The rest went wrong for the same reason. That is enough, and the tie is not even asked.
    expect(played.steps.map((s) => s.skill)).not.toContain('rhythm.tie');
    expect(played.steps.at(-1)!.skill).toBe(WHITE[1]);
  });

  it('leaves out new notes as well on which the same mistake would show', () => {
    // C, D and E have been met, and every key is pressed one to the right.
    const [C, D, E, F] = [60, 62, 64, 65].map((midi) => `keys.treble.${midi}`) as string[];
    const right = (note: SpelledNote) => ({ 60: 62, 62: 64, 64: 65, 65: 67 })[spelledToMidi(note)]!;
    const met = [60, 62, 64].flatMap((m) => [`reading.treble.${m}`, `keys.treble.${m}`]);
    const who = knowing(met, { finds: right });
    const fresh = (skill: string): PlanItem => ({ ...review(skill), reason: 'new', fresh: true });
    const played = who.play({
      items: [C!, D!, E!, C!, D!]
        .map((id) => review(id))
        .concat(fresh('reading.treble.65'), fresh(F!)),
    });
    expect(foundIn(played)[0]).toMatchObject({ pattern: { rule: 'key-right' } });
    expect(kinds(played).filter((kind) => kind === 'enough')).toHaveLength(1);
    const asked = played.steps.map((step) => step.skill);
    expect(asked).toContain('reading.treble.65');
    expect(asked).not.toContain(F!);
  });

  it('never asks the same card twice running where something between them has been taken out', () => {
    const again = (skill: string) => review(skill, { reason: 'retry', practice: true });
    const [A, B] = ['reading.treble.60', 'reading.treble.67'] as const;
    const who = knowing(WHITE, takes(62, 64));
    const played = who.play({
      items: [
        review(D4),
        review(D4),
        review(D4),
        review(A),
        again(D4),
        again(A),
        again(D4),
        again(A),
        again(B),
      ],
    });
    expect(kinds(played).at(-1)).toBe('enough');
    expect(played.steps.slice(-2).map((step) => step.skill)).toEqual([A, B]);

    // The same where singing is left out, for what is on now and for what comes later.
    const { sitting, answer } = byHand(knowing(WHITE), [
      review(A),
      review('voice.match'),
      again(A),
      again(B),
      again('voice.match'),
      again(B),
      again(A),
    ]);
    answer();
    sitting.leaveOut(
      ({ skill }) => !skill.startsWith('voice.'),
      () => [],
    );
    expect(sitting.queue.slice(sitting.position).map((step) => step.skill)).toEqual([B, A]);
    expect(sitting.phase).toBe('drill');
    // What is due counts, even so: it is the first try of its day.
    const due = byHand(knowing(WHITE), [again(A), review('voice.match'), review(A)]);
    due.answer();
    due.sitting.leaveOut(
      ({ skill }) => !skill.startsWith('voice.'),
      () => [],
    );
    expect(due.sitting.item).toMatchObject({ skill: A, practice: false });
  });

  it('adds nothing once the time is up, but goes through with what follows an explanation', () => {
    const who = knowing(WHITE);
    const { sitting, after, answer } = byHand(
      who,
      [review(D4), review('keys.treble.60'), review('keys.treble.67'), review('keys.treble.65')],
      { [D4]: [false, false] },
    );
    answer();
    sitting.carryOn();
    expect(sitting.queue.some((i) => i.reason === 'retry')).toBe(true);
    // Six minutes and a second of the five that were planned.
    after(361);
    answer();
    expect(sitting.queue.some((i) => i.reason === 'retry')).toBe(false);
    // What was planned is still done.
    expect(sitting.queue.slice(sitting.position).map((i) => i.skill)).toEqual([
      'keys.treble.67',
      'keys.treble.65',
    ]);
    // After a quarter of an hour everything ends, whatever is left.
    after(901);
    answer();
    expect(sitting.phase).toBe('over');
  });

  it('keeps what is owed after an explanation when the time runs out in the middle of it', () => {
    const who = knowing(WHITE, takes(62, 64));
    let seconds = 0;
    const played = who.play(
      { items: [review(D4), review(D4)], elapsed: () => seconds },
      {
        onTalk: (talk) => {
          if (talk.kind !== 'found') return;
          who.mind = {};
          seconds = 400;
        },
      },
    );
    expect(story(played).slice(-3)).toEqual([`fresh ${D4}`, 'fresh keys.treble.60', `retry ${D4}`]);
  });

  it('does not begin to look for anything when the time is up', () => {
    const who = knowing(WHITE, takes(62, 64));
    const played = who.play({ items: [review(D4), review(D4)], elapsed: () => 400 });
    expect(kinds(played)).toEqual(['slip', 'enough']);
    expect(played.talks.at(-1)).toMatchObject({ kind: 'enough', found: null });
  });

  it('ends on something that goes well, once, unless that is not wanted', () => {
    const ends = (more: Partial<SittingInput>) => {
      const who = knowing(WHITE);
      const never = Array.from({ length: 20 }, () => false);
      const items = [review(WHITE[0]!), review(D4)];
      const { sitting, answer } = byHand(who, items, { [D4]: never }, more);
      const asked: string[] = [];
      while (sitting.phase !== 'over')
        if (sitting.phase === 'talk') sitting.carryOn();
        else asked.push(answer());
      return asked;
    };
    const withWin = ends({});
    const without = ends({ endOnWin: () => false });
    expect(withWin.length).toBe(without.length + 1);
    expect(withWin.at(-1)).not.toBe(D4);
    expect(without.at(-1)).toBe(D4);
    // If that goes wrong as well, no matter how often, nothing else is brought in after it.
    const others = ['reading.bass.48', 'reading.treble.77', 'keys.bass.52'];
    const nothing = Object.fromEntries(
      [D4, ...others].map((id) => [id, Array.from({ length: 20 }, () => false)]),
    );
    const { steps } = byHand(knowing([D4, ...others]), [review(D4)], nothing).rest();
    const wins = new Set(steps.map((s) => s.skill).filter((id) => others.includes(id)));
    expect(wins.size).toBe(1);
  });

  it('is busy while it looks for something and while that is being tried, and at no other time', () => {
    const who = knowing(WHITE);
    const { sitting, answer } = byHand(who, [review(D4), review(D4), review(WHITE[0]!)], {
      [D4]: [false, false],
    });
    const seen: [string, boolean][] = [];
    while (sitting.phase !== 'over') {
      if (sitting.phase === 'talk') {
        sitting.carryOn();
        continue;
      }
      seen.push([sitting.item!.reason, sitting.isBusy]);
      answer();
    }
    for (const [reason, isBusy] of seen)
      expect(isBusy, reason).toBe(['check', 'fresh'].includes(reason) || reason === 'retry');
    expect(seen.filter(([, isBusy]) => isBusy).length).toBeGreaterThan(2);
  });
});

describe('looking into something of one’s own accord', () => {
  it('finds nothing missing where nothing is, and says so', () => {
    const who = knowing(WHITE);
    const played = who.play({ items: [], endOnWin: () => false }, { look: D4 });
    expect(foundIn(played)[0]).toMatchObject({ isFine: true, root: D4, bar: null });
    // Asked about once each: what it rests on. Nothing follows from it.
    expect(story(played)).toEqual(['check reading.treble.62']);
    expect(who.learner.gaps).toEqual([]);
    // Nor does it speak of a gap that was there once.
    const once = knowing(WHITE, takes(62, 64));
    once.play({ items: [review(D4), review(D4)] });
    once.mind = {};
    for (let day = 0; day < GAP_DAYS; day += 1) {
      once.now += 86_400_000;
      once.practise(catalog.get(D4)!);
    }
    expect(once.learner.gaps[0]!.closedAt).not.toBeNull();
    const [found] = foundIn(once.play({ items: [], endOnWin: () => false }, { look: D4 }));
    expect(found).toMatchObject({ isFine: true, before: null });
  });

  it('starts from what the last tries have in common', () => {
    const who = knowing(WHITE, takes(62, 64));
    who.practise(catalog.get(D4)!);
    who.practise(catalog.get(D4)!);
    const played = who.play({ items: [], endOnWin: () => false }, { look: D4 });
    expect(kinds(played).slice(0, 2)).toEqual(['again', 'found']);
    expect(foundIn(played)[0]!.pattern!.rule).toBe('one-note');
  });

  it('comes to an end for everything there is', () => {
    const all = catalog.fixedSkills().map((def) => def.id);
    const songs = catalog.path(WALK)!.steps.flatMap((s) => [s.notes, s.time, s.sing!]);
    for (const id of [...all, ...songs, catalog.path(WALK)!.through]) {
      const who = begin(5, { can: () => 0.5, slip: 0.3 });
      const played = who.play({ items: [], endOnWin: () => false }, { look: id });
      expect(foundIn(played).length, id).toBe(1);
      expect(played.steps.length, id).toBeLessThan(14);
    }
  });
});

describe('when something cannot be asked here', () => {
  it('is not asked, and takes what was looked for with it', () => {
    const who = knowing(WHITE);
    const isReading = (item: { skill: string }) => item.skill.startsWith('reading.');
    const { sitting, answer } = byHand(who, [review(D4), review(D4), review('reading.treble.60')], {
      [D4]: [false, false],
    });
    answer();
    sitting.carryOn();
    answer();
    sitting.carryOn();
    expect(sitting.item).toMatchObject({ skill: 'reading.treble.62', reason: 'check' });
    sitting.leaveOut(
      (item) => !isReading(item),
      () => [{ ...review('keys.treble.65'), reason: 'review' }],
    );
    expect(sitting.isBusy).toBe(false);
    expect(sitting.queue.slice(sitting.position).some(isReading)).toBe(false);
    expect(sitting.item).not.toBeNull();
  });

  it('is over when nothing is left and there is nothing instead', () => {
    const { sitting } = byHand(knowing(WHITE), [review(D4)]);
    sitting.leaveOut(
      () => false,
      () => [],
    );
    expect([sitting.phase, sitting.item]).toEqual(['over', null]);
  });

  it('asks about nothing for which there is no way in', () => {
    const who = knowing(WHITE, takes(62, 64));
    const can = (def: SkillDef) => def.area !== 'reading';
    const played = who.play({ items: [review(D4), review(D4)], can });
    expect(played.steps.some((s) => s.skill.startsWith('reading.'))).toBe(false);
    expect(foundIn(played)[0]!.root).toBe(D4);
  });
});

describe('what is kept in the record', () => {
  it('the gap with its day, its rule and the notes it showed on', () => {
    const who = knowing(WHITE, takes(62, 64));
    who.play({ items: [review(D4), review(D4)] });
    expect(who.learner.gaps[0]).toMatchObject({
      day: learnerDay(new Date(who.now)),
      skill: D4,
      root: D4,
      rule: 'one-note',
      held: [],
      closedAt: null,
    });
    expect(who.learner.gaps[0]!.on).toBeUndefined();
    const bass = [48, 50, 52, 53].map((m) => `reading.bass.${m}`);
    const other = knowing(bass, { reads: (note) => lettersOn(note, -2) });
    other.play({ items: bass.map((id) => review(id)) });
    expect(other.learner.gaps[0]).toMatchObject({ rule: 'bass-as-treble', root: 'theory.staff' });
    expect(other.learner.gaps[0]!.on).toHaveLength(3);
  });

  it('is asked about on the next days until it has held on two of them', () => {
    const who = begin(3, { slip: 0 });
    who.daily(WALK, 8);
    who.mind = takes(62, 64);
    who.daily(WALK, 6, () => who.learner.gaps.length > 0);
    expect(who.learner.gaps).toHaveLength(1);
    who.mind = {};
    const days = who.daily(WALK, 6, () => who.learner.gaps[0]!.closedAt !== null);
    expect(days.length).toBe(GAP_DAYS);
    // The key itself, or the passage in which it went wrong: either shows whether it holds.
    const [gap] = who.learner.gaps;
    for (const { steps } of days)
      expect(steps.some((s) => [gap!.root, gap!.skill].includes(s.skill))).toBe(true);
    expect(who.learner.gaps).toHaveLength(1);
  });

  it('and when it comes back on a later day, that is said', () => {
    const who = knowing(WHITE, takes(62, 64));
    who.play({ items: [review(D4), review(D4)] });
    const day = learnerDay(new Date(who.now));
    who.now += 86_400_000;
    const again = who.play({ items: [review(D4), review(D4)] });
    expect(foundIn(again)[0]!.before).toBe(day);
    // Once more on the same day is no coming back: the day before is still the one that is named.
    const later = who.play({ items: [review(D4), review(D4)] });
    expect(foundIn(later)[0]!.before).toBe(day);
    const other = knowing(WHITE, takes(62, 64));
    for (let session = 0; session < 2; session += 1) {
      const [found] = foundIn(other.play({ items: [review(D4), review(D4)] }));
      expect(found!.before).toBeNull();
    }
  });

  it('which means the same thing: the same rule, or the same note where there is none', () => {
    const [C4, G4] = ['keys.treble.60', 'keys.treble.67'];
    const found = (mind: Mind, items: string[]) => {
      const who = knowing(WHITE, mind);
      const gap = (day: string, data: object) =>
        who.learner.apply({
          id: `was${day}`,
          deviceId: 'made-up',
          t: who.now - 86_400_000,
          type: 'gap',
          data: { day, ...data },
        });
      gap('2026-09-28', { skill: G4, root: G4, rule: 'one-note' });
      gap('2026-09-29', { skill: C4, root: 'theory.keyboard', rule: 'key-right' });
      return foundIn(who.play({ items: items.map((id) => review(id)) }))[0]!;
    };
    expect(found(takes(62, 64), [D4, D4])).toMatchObject({ root: D4, before: null });
    expect(found(takes(67, 69), [G4!, G4!])).toMatchObject({ root: G4, before: '2026-09-28' });
    const right: Mind = {
      finds: (note) => ({ 60: 62, 62: 64, 64: 65, 65: 67, 67: 69 })[spelledToMidi(note)]!,
    };
    expect(found(right, [C4!, D4, 'keys.treble.64'])).toMatchObject({
      pattern: { rule: 'key-right' },
      before: '2026-09-29',
    });
  });
});

// ---- what the app can find, and how often it is wrong ---------------------------------------------

describe('gaps planted on purpose', () => {
  const white = (key: number, side: 1 | -1) => {
    let k = key + side;
    while (!isNatural(k)) k += side;
    return k;
  };
  const isRule = (rule: string) => (f: Found) => f.pattern?.rule === rule;
  const GAPS: Record<string, { song: string; mind: Mind; is: (found: Found) => boolean }> = {
    'reads the bass clef as if it were the treble': {
      song: 'low-walk',
      mind: { reads: (n, clef) => (clef === 'bass' ? lettersOn(n, -2) : n) },
      is: isRule('bass-as-treble'),
    },
    'counts one place too far': {
      song: WALK,
      mind: { reads: (n) => lettersOn(n, 1) },
      is: isRule('place-above'),
    },
    'presses E for D': { song: WALK, mind: takes(62, 64), is: (f) => f.root === D4 },
    'reads E as a G': {
      song: WALK,
      mind: { reads: (n) => (n.letter === 'E' ? lettersOn(n, 2) : n) },
      is: (f) => f.root === 'reading.treble.64',
    },
    'takes the two black keys for the three': {
      song: WALK,
      mind: {
        finds: (n) => {
          const key = spelledToMidi(n);
          return isNatural(key) ? key + [5, 0, 5, 0, 5, -5, 0, -5, 0, -5, 0, -7][key % 12]! : key;
        },
      },
      is: isRule('groups'),
    },
    'plays an octave too high': {
      song: WALK,
      mind: { finds: (n) => spelledToMidi(n) + 12 },
      is: isRule('octave-above'),
    },
    'lands one white key to the right': {
      song: WALK,
      mind: { finds: (n) => white(spelledToMidi(n), 1) },
      is: isRule('key-right'),
    },
    'forgets the flats': {
      song: 'two-flats',
      mind: { finds: (n) => spelledToMidi({ ...n, alter: 0 }) },
      is: isRule('no-black'),
    },
    'takes F and G for each other': {
      song: WALK,
      mind: {
        finds: (n) => ({ 65: 67, 67: 65 })[spelledToMidi(n)] ?? spelledToMidi(n),
      },
      is: (f) => isRule('swapped')(f) || ['keys.treble.65', 'keys.treble.67'].includes(f.root),
    },
    'slips where the hand has to jump': {
      song: 'jumps',
      mind: { jumpSlip: 0.7 },
      is: isRule('after-jump'),
    },
    'plays ahead of the beat': {
      song: WALK,
      mind: { shows: (skill) => (skill.includes('.time.') ? ['ahead'] : []) },
      is: isRule('ahead'),
    },
  };

  for (const [name, { song, mind, is }] of Object.entries(GAPS))
    it(`finds that somebody ${name}`, () => {
      const learners = 8;
      let found = 0;
      for (let seed = 1; seed <= learners; seed += 1) {
        const who = begin(100 * seed + 7, { slip: 0.02 });
        // Still in the middle of the song, so that its parts are asked for.
        who.daily(song, 5);
        const before = who.learner.gaps.length;
        who.mind = { ...mind, slip: 0.02 };
        const days = who.daily(song, 6, (played) => foundIn(played).some(is));
        if (days.some((played) => foundIn(played).some(is))) found += 1;
        expect(who.learner.gaps.length).toBeGreaterThan(before);
      }
      expect(found).toBe(learners);
    });

  it('names one that is not there about once in fifteen sessions, as the lesson says', () => {
    // They know everything, and one answer in twenty goes wrong by itself.
    let sessions = 0;
    let named = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const who = begin(1000 + 13 * seed, { slip: 0.05 });
      const songs = [WALK, 'small-waltz', 'low-walk'];
      for (const played of who.daily(songs[seed % 3]!, 20)) {
        sessions += 1;
        // A passage that needs more playing is no gap, and is not kept as one.
        if (foundIn(played).some((f) => !f.isFine && catalog.get(f.root)?.area !== 'song'))
          named += 1;
      }
    }
    expect(sessions).toBe(600);
    expect(sessions / named).toBeGreaterThan(10);
    expect(sessions / named).toBeLessThan(25);
  });
});
