import { describe, expect, it } from 'vitest';
import { RHYTHM_SETS } from '../src/content/rhythms';
import {
  isNatural,
  LETTERS,
  midiToSpelled,
  noteAtStaffStep,
  spelledToMidi,
  staffStep,
  type Clef,
} from '../src/engine/music/notes';
import { Catalog } from '../src/engine/skills/catalog';
import type { NoteAnswer, Pass } from '../src/engine/skills/learner';
import { noteSkillId, readNoteSkill } from '../src/engine/skills/noteskill';
import {
  BENEATH_RULE,
  findPattern,
  NOTE_RULES,
  notesLike,
  PASS_RULES,
  patternBehind,
  rulesBehind,
  type NoteRule,
  type PassRule,
  type Pattern,
} from '../src/engine/skills/patterns';
import { builtInSongs } from '../src/engine/songs/library';
import { SKILL_BENEATH } from '../src/engine/voice/findings';
import type { TimingNote } from '../src/engine/time/match';
import type { Learner, SkillState } from '../src/engine/skills/learner';
import { dice } from './helpers/learners';

// The rules behind wrong answers. For every rule there is somebody here who
// follows it, and the app has to say which one it is.

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 24, 12);

const letter = (midi: number) => LETTERS.indexOf(midiToSpelled(midi).letter);
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(isNatural);
const TREBLE = range(60, 79);
const BASS = range(41, 60);

/** Answers in a row, the last one a minute ago. `got` is null for a right one. */
function inOrder(list: [skill: string, got: number | null, times?: number][], ageDays = 0) {
  return list.map(([skill, got, times = 1], i): NoteAnswer => {
    const { kind, midi } = readNoteSkill(skill)!;
    const t = NOW.getTime() - ageDays * DAY - (list.length - i) * 60_000;
    return { t, skill, want: kind === 'reading' ? letter(midi) : midi, got, times };
  });
}
const read = (clef: Clef, midi: number, got: number | null = null): [string, number | null] => [
  `reading.${clef}.${midi}`,
  got,
];
const find = (midi: number, got: number | null = null, clef: Clef = 'treble') =>
  [`keys.${clef}.${midi}`, got] as [string, number | null];

function pattern(answers: NoteAnswer[], missed?: string[], passes: Pass[] = []): Pattern | null {
  const wrong = answers.filter((a) => a.got !== null).map((a) => a.skill);
  return findPattern({ answers, passes }, NOW, new Set(missed ?? wrong.slice(-1)));
}
const lettersOn = (steps: number) => (midi: number) => (letter(midi) + steps + 14) % 7;
const beside = (side: 1 | -1) => (midi: number) => {
  let key = midi + side;
  while (!isNatural(key)) key += side;
  return key;
};

describe('mistakes that follow a rule', () => {
  /** For each rule the notes it is tried on, and what somebody who follows it answers. */
  const FOLLOWERS: Record<
    Exclude<NoteRule, 'swapped' | 'one-note'>,
    { kind: 'reading' | 'keys'; clef: Clef; on: number[]; answer: (midi: number) => number }
  > = {
    'bass-as-treble': {
      kind: 'reading',
      clef: 'bass',
      on: BASS,
      // What the same place on the staff would be called in the other clef.
      answer: (midi) => {
        const place = staffStep(midiToSpelled(midi), 'bass');
        return LETTERS.indexOf(noteAtStaffStep(place, 'treble').letter);
      },
    },
    'treble-as-bass': {
      kind: 'reading',
      clef: 'treble',
      on: TREBLE,
      answer: (midi) => {
        const place = staffStep(midiToSpelled(midi), 'treble');
        return LETTERS.indexOf(noteAtStaffStep(place, 'bass').letter);
      },
    },
    'place-above': { kind: 'reading', clef: 'treble', on: TREBLE, answer: lettersOn(1) },
    'place-below': { kind: 'reading', clef: 'bass', on: BASS, answer: lettersOn(-1) },
    'line-above': { kind: 'reading', clef: 'bass', on: BASS, answer: lettersOn(2) },
    'line-below': { kind: 'reading', clef: 'treble', on: TREBLE, answer: lettersOn(-2) },
    'octave-above': { kind: 'keys', clef: 'treble', on: TREBLE, answer: (midi) => midi + 12 },
    'octave-below': { kind: 'keys', clef: 'bass', on: BASS, answer: (midi) => midi - 12 },
    'key-right': { kind: 'keys', clef: 'treble', on: TREBLE, answer: beside(1) },
    'key-left': { kind: 'keys', clef: 'treble', on: TREBLE, answer: beside(-1) },
    groups: {
      kind: 'keys',
      clef: 'treble',
      on: TREBLE,
      // C, D and E beside the two black keys, taken for F, G and A beside the three, and back.
      answer: (midi) => midi + [5, 0, 5, 0, 5, -5, 0, -5, 0, -5, 0, -7][midi % 12]!,
    },
    'no-black': {
      kind: 'keys',
      clef: 'treble',
      on: [61, 63, 66, 68, 70],
      answer: (midi) => midi - 1,
    },
  };

  it('are recognised one by one, from three answers on two notes on', () => {
    for (const [rule, { kind, clef, on, answer }] of Object.entries(FOLLOWERS)) {
      const list = on.slice(0, 7).map((midi) => [`${kind}.${clef}.${midi}`, answer(midi)]);
      const answers = inOrder(list as [string, number][]);
      for (let n = 3; n <= answers.length; n += 1) {
        const found = pattern(answers.slice(0, n));
        expect(found, `${rule} after ${n}`).toMatchObject({ rule, clef, fits: n, of: n });
        expect(found!.on).toHaveLength(n);
        const { skill, want, got } = answers[n - 1]!;
        expect(found!.example).toEqual({ skill, want, got });
      }
      expect(pattern(answers.slice(0, 2)), `${rule} after 2`).toBeNull();
    }
  });

  it('are each a rule of their own: no answer of a follower speaks for another rule as well', () => {
    for (const [rule, { kind, clef, on, answer }] of Object.entries(FOLLOWERS))
      for (const midi of on) {
        const [given] = inOrder([[`${kind}.${clef}.${midi}`, answer(midi)]]);
        const rules = rulesBehind(given!);
        expect(rules, `${rule} on ${midi}`).toContain(rule);
        // Two letters off can be the other clef or the next line, and an F for a C the next key or the
        // other group: with a single answer nobody could tell.
        if (rules.length > 1) expect(rules.length).toBe(2);
      }
    expect(rulesBehind(inOrder([read('treble', 64)])[0]!)).toEqual([]);
    const [other] = inOrder([['keys.treble.60', 61]]);
    expect(rulesBehind({ ...other!, skill: 'rhythm.pulse' })).toEqual([]);
  });

  it('speak only about the clef they make sense in', () => {
    // Two letters off is a line in one clef and the other clef in the other one.
    const two = (clef: Clef, midi: number, by: number) =>
      rulesBehind(inOrder([read(clef, midi, lettersOn(by)(midi))])[0]!);
    expect(two('treble', 67, 2)).toEqual(['treble-as-bass']);
    expect(two('treble', 67, -2)).toEqual(['line-below']);
    expect(two('bass', 48, -2)).toEqual(['bass-as-treble']);
    expect(two('bass', 48, 2)).toEqual(['line-above']);
  });

  it('covers every rule there is', () => {
    expect([...Object.keys(FOLLOWERS), 'swapped', 'one-note'].sort()).toEqual(
      [...NOTE_RULES].sort(),
    );
  });

  it('have right answers against them: whoever followed them would have been wrong there', () => {
    const three = [64, 65, 67].map((m) => read('treble', m, lettersOn(1)(m)));
    const right = [69, 71, 72].map((m) => read('treble', m));
    expect(pattern(inOrder(three))!.rule).toBe('place-above');
    expect(pattern(inOrder([...three, ...right.slice(0, 2)]))).toMatchObject({ fits: 3, of: 5 });
    expect(pattern(inOrder([...three, ...right]))).toBeNull();
    // Right answers from before it began say nothing against it.
    expect(pattern(inOrder([...right, ...right, ...three]))).toMatchObject({ fits: 3, of: 3 });
  });

  it('have to explain most of what went wrong, not only a few misses among many', () => {
    const three = [64, 65, 67].map((m) => read('treble', m, lettersOn(1)(m)));
    const others = [read('treble', 69, lettersOn(3)(69)), read('treble', 71, lettersOn(4)(71))];
    expect(pattern(inOrder([...others, ...three]))!.rule).toBe('place-above');
    const more = [read('treble', 72, lettersOn(3)(72)), read('treble', 74, lettersOn(4)(74))];
    expect(pattern(inOrder([...three, ...others, ...more]), ['reading.treble.64'])).toBeNull();
  });

  it('are looked for in each clef by itself first', () => {
    // Reads the treble well and is lost in the bass.
    const mixed = BASS.slice(0, 4).flatMap((low, i) => [
      read('treble', TREBLE[i]!),
      read('bass', low, lettersOn(-2)(low)),
    ]);
    expect(pattern(inOrder(mixed))).toMatchObject({ rule: 'bass-as-treble', clef: 'bass', of: 4 });
    // Counts one too far in both: then it is about neither of them.
    const both = [0, 1].flatMap((i) => [
      read('treble', TREBLE[i]!, lettersOn(1)(TREBLE[i]!)),
      read('bass', BASS[i]!, lettersOn(1)(BASS[i]!)),
    ]);
    expect(pattern(inOrder(both))).toMatchObject({ rule: 'place-above', clef: null, fits: 4 });
  });

  it('leave black keys alone where a rule is about white ones, and the other way round', () => {
    // One key to the right of F sharp is G: that is a black key missed, not a step too far.
    expect(rulesBehind(inOrder([['keys.treble.66', 67]])[0]!)).toEqual(['no-black']);
    expect(rulesBehind(inOrder([['keys.treble.65', 67]])[0]!)).toEqual(['key-right']);
    const flat = inOrder([
      ['keys.treble.70-B', 71],
      ['keys.treble.63-E', 64],
      ['keys.treble.70-B', 71],
    ]);
    expect(pattern(flat)).toMatchObject({ rule: 'no-black', fits: 3, of: 3 });
    expect(pattern(flat)!.on).toEqual(['keys.treble.70-B', 'keys.treble.63-E']);
  });

  it('count a note that comes several times in one passage as often as it came', () => {
    const answers = inOrder([
      ['keys.treble.60', 72, 2],
      ['keys.treble.62', 74, 1],
    ]);
    expect(pattern(answers)).toMatchObject({ rule: 'octave-above', fits: 3, of: 3 });
    expect(pattern(answers)!.on[0]).toBe('keys.treble.60');
  });
});

describe('one note, and two for each other', () => {
  it('one note with the same wrong answer twice running is enough', () => {
    expect(pattern(inOrder([find(62, 64)]))).toBeNull();
    expect(pattern(inOrder([find(62, 64), find(62, 64)]))).toMatchObject({
      rule: 'one-note',
      clef: 'treble',
      fits: 2,
      of: 2,
      on: ['keys.treble.62'],
      example: { skill: 'keys.treble.62', want: 62, got: 64 },
    });
    // Two different wrong answers have nothing in common.
    expect(pattern(inOrder([find(62, 64), find(62, 69)]))).toBeNull();
  });

  it('with right answers in between it takes three', () => {
    const once = [find(62, 64), find(62)];
    expect(pattern(inOrder([...once, find(62, 64)]))).toBeNull();
    expect(pattern(inOrder([...once, find(62, 64), find(62, 64)]))).toMatchObject({
      rule: 'one-note',
      fits: 3,
      of: 4,
    });
  });

  it('two that are taken for each other are one thing and not two', () => {
    const swap = [find(62, 71), find(71, 62), find(62, 71)];
    expect(pattern(inOrder(swap))).toMatchObject({
      rule: 'swapped',
      on: ['keys.treble.62', 'keys.treble.71'],
      fits: 3,
      of: 3,
    });
    // A single slip on a note that is known does not make a pair of them.
    const known = [find(71), find(71), find(71), find(62, 71), find(62, 71), find(71, 62)];
    expect(pattern(inOrder(known), ['keys.treble.62'])!.rule).toBe('one-note');
    // C and F for each other have a reason that goes deeper, and that is what is said.
    const deeper = [find(60, 65), find(65, 60), find(60, 65)];
    expect(pattern(inOrder(deeper))!.rule).toBe('groups');
  });

  it('two that are taken for each other are found among other slips as well', () => {
    const slip = find(64, 69);
    const swap = [find(62, 71), find(71, 62), find(62, 71)];
    expect(pattern(inOrder([slip, ...swap]))).toMatchObject({
      rule: 'swapped',
      on: ['keys.treble.62', 'keys.treble.71'],
    });
  });

  it('of two rules the one that explains more is said, and of two that explain the same the one for more notes', () => {
    const both = ['keys.treble.62', 'keys.treble.60'];
    // Five times one key to the right, three times C and A for each other: that is the plainer of the two.
    const right = [find(62, 64), find(65, 67), find(62, 64), find(65, 67), find(62, 64)];
    const swap = [find(60, 69), find(69, 60), find(60, 69)];
    expect(pattern(inOrder([...right, ...swap]), both)).toMatchObject({
      rule: 'key-right',
      fits: 5,
      of: 8,
    });
    // D and E for each other explains four, and so does one key to the right, on three notes.
    const four = [
      find(62, 64),
      find(62, 64),
      find(65, 67),
      find(67, 69),
      find(64, 62),
      find(64, 62),
    ];
    expect(pattern(inOrder(four), both)).toMatchObject({ rule: 'key-right', fits: 4, of: 6 });
  });

  it('a rule that holds for more notes is said rather than one for a single note', () => {
    const answers = inOrder([find(60, 62), find(60, 62), find(65, 67), find(67, 69)]);
    expect(pattern(answers, ['keys.treble.60'])).toMatchObject({ rule: 'key-right', fits: 4 });
  });
});

describe('which answers are looked at', () => {
  const three = [64, 65, 67].map((m) => read('treble', m, lettersOn(1)(m)));

  it('only what has just gone wrong is explained', () => {
    const answers = inOrder(three);
    expect(pattern(answers, ['reading.treble.64'])).not.toBeNull();
    expect(pattern(answers, ['reading.treble.72'])).toBeNull();
    expect(pattern(answers, ['keys.treble.64'])).toBeNull();
    expect(pattern(answers, ['rhythm.pulse'])).toBeNull();
    expect(pattern(answers, [])).toBeNull();
  });

  it('nothing older than two weeks, and not more than the last eighty', () => {
    expect(pattern(inOrder(three, 13.9))).not.toBeNull();
    expect(pattern(inOrder(three, 14))).toBeNull();
    const right = (n: number) => Array.from({ length: n }, () => read('bass', 48));
    // They count against nothing here, being in the other clef, and push the three out of sight.
    expect(pattern(inOrder([...three, ...right(77)]), ['reading.treble.64'])).not.toBeNull();
    expect(pattern(inOrder([...three, ...right(78)]), ['reading.treble.64'])).toBeNull();
  });

  it('reading comes before keys: who reads a note wrongly presses the wrong key for it', () => {
    const keys = [64, 65, 67].map((m) => find(m, beside(1)(m)));
    const missed = ['reading.treble.67', 'keys.treble.67'];
    expect(pattern(inOrder([...three, ...keys]), missed)!.rule).toBe('place-above');
    expect(pattern(inOrder(keys), missed)!.rule).toBe('key-right');
  });

  it('hardly ever finds anything in slips at random', () => {
    const random = dice(17);
    let named = 0;
    const runs = 400;
    for (let run = 0; run < runs; run += 1) {
      // Twenty answers, two of them wrong by one place, up or down.
      const list = Array.from({ length: 20 }, (_, i) => {
        const midi = TREBLE[Math.floor(random() * TREBLE.length)]!;
        const isWrong = i === 9 || i === 19;
        return read('treble', midi, isWrong ? lettersOn(random() < 0.5 ? 1 : -1)(midi) : null);
      });
      if (pattern(inOrder(list))) named += 1;
    }
    expect(named / runs).toBeLessThan(0.03);
  });
});

describe('what stands out in whole passages', () => {
  let t = 0;
  const pass = (drill: string, more: Partial<Pass> = {}): Pass => {
    t += 1000;
    const skill = 'song.small-waltz.time.1-4';
    const base = { t: NOW.getTime() - 100_000 + t, skill, drill, correct: false, missed: [] };
    return { ...base, moves: null, bars: [], seen: null, ...more };
  };
  const stands = (passes: Pass[]) => pattern([], [passes.at(-1)!.skill], passes);
  const moves = (jump: [number, number], step: [number, number]) => ({
    moves: { jump, step },
  });

  it('slips after a jump, if they are more than those after a step', () => {
    const wide = pass('wait-chunk', moves([3, 2], [9, 0]));
    expect(stands([wide])).toBeNull();
    expect(stands([wide, pass('wait-chunk', moves([3, 1], [9, 0]))])).toMatchObject({
      rule: 'after-jump',
      fits: 3,
      of: 6,
      elsewhere: { missed: 0, of: 18 },
    });
    // As many after steps: then it is not the jumps.
    const all = pass('wait-chunk', moves([3, 2], [9, 5]));
    expect(stands([all, all])).toBeNull();
    // A jump is harder than a step for everybody. It takes three times as many to stand out.
    const some = pass('wait-chunk', moves([5, 2], [10, 1]));
    expect(stands([some, some])).toBeNull();
    const more = pass('wait-chunk', moves([4, 2], [10, 1]));
    expect(stands([more, more])).toMatchObject({ rule: 'after-jump', fits: 4, of: 8 });
    // A few notes after steps without a slip do not prove that there never is one.
    const few = pass('wait-chunk', moves([6, 2], [2, 0]));
    expect(stands([few, few])).toBeNull();
    // What came last has no jumps in it at all, so it does not go wrong because of them.
    expect(stands([wide, wide, pass('tap-rhythm', { seen: [] })])).toBeNull();
    // The last time the jumps went well.
    expect(stands([wide, wide, pass('wait-chunk', moves([3, 0], [9, 1]))])).toBeNull();
  });

  it('what shows in three of the last five, and still shows', () => {
    const with_ = (...seen: string[]) => pass('play-time', { seen });
    expect(stands([with_('ahead'), with_('ahead')])).toBeNull();
    expect(stands([with_('ahead'), with_('ahead'), with_('ahead')])).toMatchObject({
      rule: 'ahead',
      fits: 3,
      of: 3,
      on: [],
      example: null,
    });
    expect(
      stands([with_('ahead'), with_(), with_('ahead'), with_(), with_('ahead')]),
    ).toMatchObject({ rule: 'ahead', fits: 3, of: 5 });
    expect(stands([with_('ahead'), with_('ahead'), with_('ahead'), with_()])).toBeNull();
    // Six runs back it is no longer looked at.
    const old = [with_('ahead'), with_(), with_('ahead'), with_(), with_(), with_('ahead')];
    expect(stands(old)).toBeNull();
    // Of two that show, the one that shows more often.
    const two = [with_('uneven'), with_('uneven', 'behind'), with_('uneven', 'behind')];
    expect(stands([...two, with_('uneven', 'behind')])!.rule).toBe('uneven');
  });

  it('singing and playing in time are looked at apart', () => {
    const sung = pass('sing-chunk', { seen: ['late'] });
    const tapped = pass('tap-rhythm', { seen: ['behind'] });
    expect(stands([tapped, sung, sung])).toBeNull();
    expect(stands([tapped, sung, tapped, sung, tapped, sung])).toMatchObject({
      rule: 'late',
      fits: 3,
      of: 3,
    });
    // Tapping a rhythm and playing a passage in time belong together.
    const played = pass('play-time', { seen: ['behind'] });
    expect(stands([tapped, tapped, played])!.rule).toBe('behind');
  });

  it('has something to practise underneath that really exists', () => {
    const catalog = new Catalog(builtInSongs());
    for (const rule of PASS_RULES) {
      const under = BENEATH_RULE[rule];
      if (under !== null) expect(catalog.get(under), rule).not.toBeNull();
    }
    expect(RHYTHM_SETS.map((set) => set.id)).toContain('rest');
    // Everything that singing and playing in time can remark on is known here, except that the
    // microphone heard too little: that is no mistake of the singer.
    const sung = Object.keys(SKILL_BENEATH).filter((kind) => kind !== 'faint');
    for (const id of sung) expect(PASS_RULES as readonly string[]).toContain(id);
    const timed: readonly TimingNote['kind'][] = [
      'long-cut-short',
      'tapped-in-rest',
      'tapped-held-note',
      'ahead',
      'behind',
      'uneven',
    ];
    const rules: readonly PassRule[] = timed;
    for (const rule of rules) expect(PASS_RULES).toContain(rule);
  });

  it('is found by the name of the passage, with the notes that went wrong in it', () => {
    const answers = inOrder([find(62, 64), find(62, 64)]);
    const passes = [pass('wait-chunk', { skill: 'song.x.notes.1-2', missed: ['keys.treble.62'] })];
    const learner = { answers, passes, gaps: [] } as unknown as Learner;
    expect(patternBehind('song.x.notes.1-2', learner, NOW)!.rule).toBe('one-note');
    expect(patternBehind('song.x.notes.3-4', learner, NOW)).toBeNull();
  });

  it('is over once the gap has closed: what went wrong before that counts no more', () => {
    const [D, E, F] = [62, 64, 65].map((midi) => `keys.treble.${midi}`) as string[];
    /** Four misses, the last of which was a while before the gap closed, and then some more. */
    const after = (more: [string, number][], closed: string[] | null) => {
      const answers = inOrder([find(62, 64), find(62, 64), find(64, 65), find(65, 67), ...more]);
      const gaps = closed
        ? [{ skill: D, root: closed[0], on: closed, closedAt: answers[3]!.t + 1 }]
        : [{ skill: D, root: D, closedAt: null }];
      const learner = { answers, passes: [], gaps } as unknown as Learner;
      return patternBehind(more.at(-1)?.[0] ?? D!, learner, NOW);
    };
    expect(after([], null)).toMatchObject({ rule: 'key-right', fits: 4 });
    expect(after([], [D!, E!, F!])).toBeNull();
    // One more is a slip, two are something new, and only those two are counted.
    const slip = find(62, 64) as [string, number];
    expect(after([slip], [D!, E!, F!])).toBeNull();
    expect(after([slip, slip], [D!, E!, F!])).toMatchObject({ rule: 'one-note', fits: 2, of: 2 });
    // It is over for the notes that it showed on, and for no others.
    expect(after([], [D!])).toBeNull();
    expect(after([slip], [D!])).toMatchObject({ rule: 'key-right', fits: 3 });
    // The same for a passage as a whole.
    const seen = ['ahead'];
    const passes = [1, 2, 3].map(() => pass('play-time', { seen }));
    const at = passes[2]!.t;
    const about = { skill: passes[0]!.skill, root: 'rhythm.pulse' };
    const of = (closedAt: number | null, all = passes) =>
      patternBehind(
        about.skill,
        { answers: [], passes: all, gaps: [{ ...about, closedAt }] } as unknown as Learner,
        NOW,
      );
    expect(of(null)!.rule).toBe('ahead');
    expect(of(at)).toBeNull();
    const again = [1, 2, 3].map(() => pass('play-time', { seen }));
    expect(of(at, [...passes, ...again])).toMatchObject({ rule: 'ahead', fits: 3, of: 3 });
  });
});

describe('the name of a skill about one note', () => {
  it('carries the letter where it is not the usual one', () => {
    expect(noteSkillId('reading', 'treble', 70, 'A')).toBe('reading.treble.70');
    expect(noteSkillId('reading', 'treble', 70, 'B')).toBe('reading.treble.70-B');
    expect(readNoteSkill('reading.treble.70')!.note).toEqual({ letter: 'A', octave: 4, alter: 1 });
    expect(readNoteSkill('reading.treble.70-B')!.note).toEqual({
      letter: 'B',
      octave: 4,
      alter: -1,
    });
    // C flat and B sharp belong to the octave of their letter, not to that of their key.
    expect(readNoteSkill('keys.treble.71-C')!.note).toEqual({ letter: 'C', octave: 5, alter: -1 });
    expect(readNoteSkill('keys.treble.60-B')!.note).toEqual({ letter: 'B', octave: 3, alter: 1 });
    for (const id of ['reading.alto.60', 'reading.treble.x', 'keys.treble.60-H', 'song.a.notes.1'])
      expect(readNoteSkill(id), id).toBeNull();
  });

  it('comes back as it went in, for every key and every letter that can name it', () => {
    for (let midi = 21; midi <= 108; midi += 1)
      for (const name of LETTERS) {
        const id = noteSkillId('keys', 'treble', midi, name);
        const { note, midi: key } = readNoteSkill(id)!;
        expect(key).toBe(midi);
        expect(note.letter).toBe(name);
        expect(spelledToMidi(note)).toBe(midi);
      }
  });
});

describe('other notes like one', () => {
  const met = (...ids: string[]) => ({
    skills: new Map(ids.map((id, i) => [id, { id, lastAt: i } as SkillState])),
  });
  it('are those of the same kind and clef that have been met, the one asked longest ago first', () => {
    const learner = met(
      'reading.treble.60',
      'keys.treble.62',
      'reading.bass.48',
      'reading.treble.64',
      'reading.treble.65',
      'rhythm.pulse',
    );
    expect(notesLike('reading.treble.64', learner)).toEqual([
      'reading.treble.60',
      'reading.treble.65',
    ]);
    expect(notesLike('rhythm.pulse', learner)).toEqual([]);
  });
  it('and where a rule is only about black keys, or white ones, those', () => {
    const learner = met('keys.treble.60', 'keys.treble.66', 'keys.treble.70-B', 'keys.treble.71');
    expect(notesLike('keys.treble.66', learner, 'no-black')).toEqual(['keys.treble.70-B']);
    expect(notesLike('keys.treble.60', learner, 'key-right')).toEqual(['keys.treble.71']);
    expect(notesLike('keys.treble.60', learner, 'swapped')).toHaveLength(3);
  });
});
