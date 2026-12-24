// What wrong answers have in common.
//
// One wrong answer says that something was not known, or that a finger slipped.
// Several that are wrong in the same way say more: they show the rule that the
// learner is following. Somebody who calls every note in the bass clef by the
// name it would have in the treble does not have twelve gaps, one for each
// note. They have one, and one explanation closes it.
//
// So every rule that people are known to follow by mistake is laid over the
// latest answers, and the app counts how often it would have led to exactly
// the answer that was given, and how often it would not. Right answers count
// against a rule as well: whoever followed it would have been wrong there.

import { isNatural, type Clef } from '../music/notes';
import { SKILL_BENEATH } from '../voice/findings';
import { shownBy, type Learner, type NoteAnswer, type Pass } from './learner';
import { readNoteSkill, type NoteKind } from './noteskill';

/** Mistakes that follow a rule, seen in answers about single notes. */
export const NOTE_RULES = [
  'bass-as-treble',
  'treble-as-bass',
  'place-above',
  'place-below',
  'line-above',
  'line-below',
  'octave-above',
  'octave-below',
  'key-right',
  'key-left',
  'groups',
  'no-black',
  'swapped',
  'one-note',
] as const;
export type NoteRule = (typeof NOTE_RULES)[number];

/** Mistakes that show in how a whole passage goes. The names are those the drills keep in the log. */
export const PASS_RULES = [
  'after-jump',
  // Playing and tapping in time.
  'long-cut-short',
  'tapped-in-rest',
  'tapped-held-note',
  'ahead',
  'behind',
  'uneven',
  // Singing.
  'other-key',
  'level',
  'all-off',
  'drift',
  'jumps',
  'top-low',
  'slides',
  'sags',
  'unsteady',
  'late',
  'gaps',
] as const;
export type PassRule = (typeof PASS_RULES)[number];
export type RuleId = NoteRule | PassRule;

/** The lesson that goes to the bottom of a mistake, where it is another than the one behind the note itself. */
export const LESSON_BEHIND: Readonly<Partial<Record<NoteRule, string>>> = {
  'octave-above': 'octave',
  'octave-below': 'octave',
  'no-black': 'semitone',
};

/** What there is to practise beneath a mistake that runs through a passage. */
export const BENEATH_RULE: Readonly<Record<PassRule, string | null>> = {
  ...SKILL_BENEATH,
  'after-jump': null,
  'long-cut-short': 'rhythm.one-two',
  'tapped-in-rest': 'rhythm.rest',
  'tapped-held-note': 'rhythm.one-two',
  ahead: 'rhythm.pulse',
  behind: 'rhythm.pulse',
  uneven: 'rhythm.pulse',
};

export interface Pattern {
  rule: RuleId;
  /** The clef it was seen in, when it was seen in one of them only. */
  clef: Clef | null;
  /** How often it led to the answer that was given, of how many answers it has something to say about. */
  fits: number;
  of: number;
  /** The skills it showed on, the most frequent first. Empty for whole passages. */
  on: string[];
  /** The latest miss that fits: keys, or letters from 0 to 6 for reading. */
  example: { skill: string; want: number; got: number } | null;
  /** How often it went wrong where the rule has nothing to say, where that is what gives it away. */
  elsewhere?: { missed: number; of: number };
}

const DAY_MS = 86_400_000;
/** Older answers say nothing about today. */
const LOOK_BACK_MS = 14 * DAY_MS;
/** So many answers of a kind are looked at. */
const LOOK_BACK = 80;
/** A rule has to fit this often before it is spoken of, on two notes at least. */
const ENOUGH = 3;
/** The same wrong answer to the same note twice running is plain. */
const ENOUGH_ALONE = 2;
/** The share of answers it has to fit: of those it speaks about, and of all that were wrong. */
const MOST_OF = 0.6;

const clefOf = (skill: string): Clef => (skill.includes('.bass.') ? 'bass' : 'treble');

/** The next white key to one side. */
function whiteBeside(key: number, side: 1 | -1): number {
  let k = key + side;
  while (!isNatural(k)) k += side;
  return k;
}

/** The key that stands in the group of three black keys where this one stands in the group of two, and back. */
const PARTNER: Readonly<Record<number, readonly number[]>> = {
  0: [5],
  2: [7],
  4: [9, 11],
  5: [0],
  7: [2],
  9: [4],
  11: [4],
};

const timesOf = (answers: readonly NoteAnswer[]) => answers.reduce((sum, a) => sum + a.times, 0);
const letterDiff = (want: number, got: number) => (((got - want) % 7) + 7) % 7;
const pitchClass = (key: number) => ((key % 12) + 12) % 12;

interface Rule {
  kind: NoteKind;
  /** The only clef it makes sense in. */
  clef?: Clef;
  /** Whether it says anything about this note. */
  about?: (want: number) => boolean;
  /** Whether this is the answer it leads to. */
  leadsTo: (want: number, got: number) => boolean;
}

const RULES: Readonly<Record<Exclude<NoteRule, 'swapped' | 'one-note'>, Rule>> = {
  // The same place on the staff is called two letters later in the bass clef.
  'bass-as-treble': { kind: 'reading', clef: 'bass', leadsTo: (w, g) => letterDiff(w, g) === 5 },
  'treble-as-bass': { kind: 'reading', clef: 'treble', leadsTo: (w, g) => letterDiff(w, g) === 2 },
  'place-above': { kind: 'reading', leadsTo: (w, g) => letterDiff(w, g) === 1 },
  'place-below': { kind: 'reading', leadsTo: (w, g) => letterDiff(w, g) === 6 },
  'line-above': { kind: 'reading', clef: 'bass', leadsTo: (w, g) => letterDiff(w, g) === 2 },
  'line-below': { kind: 'reading', clef: 'treble', leadsTo: (w, g) => letterDiff(w, g) === 5 },
  'octave-above': { kind: 'keys', leadsTo: (w, g) => g > w && (g - w) % 12 === 0 },
  'octave-below': { kind: 'keys', leadsTo: (w, g) => g < w && (w - g) % 12 === 0 },
  'key-right': { kind: 'keys', about: isNatural, leadsTo: (w, g) => g === whiteBeside(w, 1) },
  'key-left': { kind: 'keys', about: isNatural, leadsTo: (w, g) => g === whiteBeside(w, -1) },
  groups: {
    kind: 'keys',
    about: isNatural,
    leadsTo: (w, g) =>
      Math.abs(g - w) < 12 && (PARTNER[pitchClass(w)] ?? []).includes(pitchClass(g)),
  },
  'no-black': {
    kind: 'keys',
    about: (w) => !isNatural(w),
    leadsTo: (w, g) => isNatural(g) && Math.abs(g - w) === 1,
  },
};

interface Weighed {
  fits: number;
  /** Of how many answers that it says something about, and how many were wrong in all. */
  of: number;
  wrong: number;
  on: string[];
  last: NoteAnswer;
}

/**
 * Counts how a rule fares, if it is plain that it was followed. Nobody knows
 * since when. A slip long ago may fit it by chance, and all that was right
 * since then would speak against it. So it may have begun with any answer that
 * it explains, and the earliest beginning that makes it plain is taken.
 */
function weigh(
  answers: readonly NoteAnswer[],
  about: (a: NoteAnswer) => boolean,
  fits: (a: NoteAnswer & { got: number }) => boolean,
  isPlain: (w: Weighed) => boolean,
): Weighed | null {
  const isHit = (a: NoteAnswer) =>
    a.got !== null && about(a) && fits(a as { got: number } & typeof a);
  for (let from = 0; from < answers.length; from += 1) {
    if (!isHit(answers[from]!)) continue;
    const since = answers.slice(from);
    const hits = since.filter(isHit);
    const on = new Map<string, number>();
    for (const { skill, times } of hits) on.set(skill, (on.get(skill) ?? 0) + times);
    const weighed = {
      fits: timesOf(hits),
      of: timesOf(since.filter(about)),
      wrong: timesOf(since.filter((a) => a.got !== null)),
      on: [...on].sort((a, b) => b[1] - a[1]).map(([skill]) => skill),
      last: hits.at(-1)!,
    };
    if (isPlain(weighed)) return weighed;
  }
  return null;
}

const isMost = ({ fits, of, wrong }: Weighed) => fits / of >= MOST_OF && fits / wrong >= MOST_OF;
/** A rule for all notes has to show on two of them at least. */
const holdsForMany = (w: Weighed) => w.fits >= ENOUGH && w.on.length >= 2 && isMost(w);

const asPattern = (rule: NoteRule, clef: Clef | null, w: Weighed): Pattern => ({
  rule,
  clef,
  fits: w.fits,
  of: w.of,
  on: w.on,
  example: { skill: w.last.skill, want: w.last.want, got: w.last.got! },
});

/** Every rule that explains the wrong answers of one kind, the one that explains most first. */
function noteRules(answers: readonly NoteAnswer[], kind: NoteKind): Pattern[] {
  const found: Pattern[] = [];
  // A rule is looked for in each clef by itself first: whoever reads one well may be lost in the other.
  const clefs = [...new Set(answers.map((a) => clefOf(a.skill)))];
  for (const [id, rule] of Object.entries(RULES) as [keyof typeof RULES, Rule][]) {
    if (rule.kind !== kind) continue;
    const { about = () => true, leadsTo } = rule;
    for (const clef of clefs) {
      if (rule.clef && rule.clef !== clef) continue;
      const here = answers.filter((a) => clefOf(a.skill) === clef);
      const w = weigh(
        here,
        (a) => about(a.want),
        (a) => leadsTo(a.want, a.got),
        holdsForMany,
      );
      if (w) found.push(asPattern(id, clef, w));
    }
    if (rule.clef || clefs.length < 2) continue;
    const w = weigh(
      answers,
      (a) => about(a.want),
      (a) => leadsTo(a.want, a.got),
      holdsForMany,
    );
    if (w) found.push(asPattern(id, null, w));
  }

  const skills = [...new Set(answers.filter((a) => a.got !== null).map((a) => a.skill))];
  for (const one of skills) {
    const own = answers.filter((a) => a.skill === one);
    const { want } = own[0]!;
    for (const got of new Set(own.map((a) => a.got))) {
      if (got === null) continue;
      const alone = weigh(
        own,
        () => true,
        (a) => a.got === got,
        // Twice running is no accident. With right answers in between it takes more.
        (w) => w.fits >= (w.fits === w.of ? ENOUGH_ALONE : ENOUGH) && isMost(w),
      );
      if (alone) found.push(asPattern('one-note', clefOf(one), alone));
      // Two notes, each given for the other.
      const other = skills.find(
        (id) => id > one && clefOf(id) === clefOf(one) && wantOf(answers, id) === got,
      );
      if (!other) continue;
      const isOther = (a: NoteAnswer) => a.got === (a.skill === one ? got : want);
      const pair = answers.filter((a) => a.skill === one || a.skill === other);
      // Both have to go wrong most of the time. One slip on a note that is known does not make a pair.
      const shareOf = (id: string) => {
        const its = pair.filter((a) => a.skill === id);
        return timesOf(its.filter(isOther)) / timesOf(its);
      };
      if (Math.min(shareOf(one), shareOf(other)) < MOST_OF) continue;
      const both = weigh(pair, () => true, isOther, holdsForMany);
      if (both) found.push(asPattern('swapped', clefOf(one), both));
    }
  }
  // What explains more comes first. Of two that explain the same, the one that holds for more notes does.
  return found.sort(
    (a, b) => b.fits - a.fits || b.on.length - a.on.length || b.fits / b.of - a.fits / a.of,
  );
}

const wantOf = (answers: readonly NoteAnswer[], skill: string): number | undefined =>
  answers.find((a) => a.skill === skill)?.want;

const TIMED = ['tap-rhythm', 'play-time', 'chords-chunk'];
const SUNG = ['sing-chunk'];
/** So many passes are looked at for what happens after a jump. */
const LAST_MOVES = 8;
/** So many passes of a kind are looked at, and in so many of them something has to stand out. */
const LAST_PASSES = 5;
const ENOUGH_PASSES = 3;

/** What stands out in the last times through a passage, again and again. */
function passRules(passes: readonly Pass[]): Pattern[] {
  const latest = passes.at(-1);
  if (!latest) return [];
  const found: Pattern[] = [];

  const jump = { of: 0, missed: 0 };
  const step = { of: 0, missed: 0 };
  for (const { moves } of passes.filter((p) => p.moves).slice(-LAST_MOVES))
    for (const [sum, [of, missed]] of [
      [jump, moves!.jump],
      [step, moves!.step],
    ] as const) {
      sum.of += of;
      sum.missed += missed;
    }
  // One is added to the slips after a step: a few notes without any do not prove that there never is one.
  const afterStep = (step.missed + 1) / (step.of + 1);
  if (
    (latest.moves?.jump[1] ?? 0) > 0 &&
    jump.missed >= ENOUGH &&
    jump.missed / (jump.missed + step.missed) >= MOST_OF &&
    jump.missed / jump.of >= 3 * afterStep
  )
    found.push({
      rule: 'after-jump',
      clef: null,
      fits: jump.missed,
      of: jump.of,
      on: [],
      example: null,
      elsewhere: step,
    });

  const family = [TIMED, SUNG].find((drills) => drills.includes(latest.drill));
  if (family && latest.seen) {
    const last = passes.filter((p) => p.seen && family.includes(p.drill)).slice(-LAST_PASSES);
    for (const rule of PASS_RULES) {
      if (!latest.seen.includes(rule)) continue;
      const fits = last.filter((p) => p.seen!.includes(rule)).length;
      if (fits >= ENOUGH_PASSES)
        found.push({ rule, clef: null, fits, of: last.length, on: [], example: null });
    }
  }
  return found.sort((a, b) => b.fits / b.of - a.fits / a.of);
}

/**
 * The pattern behind the latest misses, or null when they have nothing in
 * common yet. `missed` are the skills that have just gone wrong: a pattern
 * that shows on none of them is not what the learner is looking at.
 */
export function findPattern(
  learner: Pick<Learner, 'answers' | 'passes'>,
  now: Date,
  missed: ReadonlySet<string>,
): Pattern | null {
  const since = now.getTime() - LOOK_BACK_MS;
  for (const kind of ['reading', 'keys'] as const) {
    const isOne = (id: string) => id.startsWith(`${kind}.`);
    if (![...missed].some(isOne)) continue;
    const answers = learner.answers.filter((a) => a.t >= since && isOne(a.skill)).slice(-LOOK_BACK);
    const found = noteRules(answers, kind).find((p) => p.on.some((id) => missed.has(id)));
    if (found) return found;
  }
  const latest = learner.passes.at(-1);
  if (!latest || !missed.has(latest.skill)) return null;
  return passRules(learner.passes.filter((p) => p.t >= since))[0] ?? null;
}

/**
 * What went wrong the last time in a skill, and what that has in common with
 * the misses before it. Those from before a gap was closed are over and done
 * with: a miss after that is a new matter.
 */
export function patternBehind(skill: string, learner: Learner, now: Date): Pattern | null {
  const over = new Map<string, number>();
  for (const gap of learner.gaps)
    if (gap.closedAt !== null) for (const id of shownBy(gap)) over.set(id, gap.closedAt);
  const isOpen = (of: { skill: string; t: number }) => of.t > (over.get(of.skill) ?? 0);
  const left = { answers: learner.answers.filter(isOpen), passes: learner.passes.filter(isOpen) };
  const pass = left.passes.findLast((p) => p.skill === skill);
  return findPattern(left, now, new Set([skill, ...(pass?.missed ?? [])]));
}

/** Whether an answer is what a rule would have led to. The latest of the rules that fit is the one most worth a look. */
export function rulesBehind(answer: NoteAnswer): NoteRule[] {
  const { skill, want, got } = answer;
  const note = readNoteSkill(skill);
  if (!note || got === null) return [];
  return (Object.entries(RULES) as [keyof typeof RULES, Rule][])
    .filter(
      ([, rule]) =>
        rule.kind === note.kind &&
        (!rule.clef || rule.clef === note.clef) &&
        (rule.about?.(want) ?? true) &&
        rule.leadsTo(want, got),
    )
    .map(([id]) => id);
}

/** Whether a skill is a note of the same kind and clef as another one, and one on which a rule shows. */
function isLike(id: string, skill: string, rule?: RuleId | null): boolean {
  const [note, other] = [readNoteSkill(skill), readNoteSkill(id)];
  if (!note || !other || other.kind !== note.kind || other.clef !== note.clef) return false;
  const about = rule && rule in RULES ? RULES[rule as keyof typeof RULES].about : null;
  return !about || about(other.midi);
}

/**
 * Other notes of the same kind and clef that have been met: they show whether
 * something holds for one note or for all of them. Those asked longest ago
 * come first, since the others are still in the ear.
 */
export function notesLike(
  skill: string,
  learner: Pick<Learner, 'skills'>,
  rule?: RuleId | null,
): string[] {
  return [...learner.skills.values()]
    .filter(({ id }) => id !== skill && isLike(id, skill, rule))
    .sort((a, b) => a.lastAt - b.lastAt)
    .map(({ id }) => id);
}

/** Whether a skill would go wrong by the same rule as those the rule was seen on, met or not. */
export function isSpoiltBy({ rule, on }: Pattern, id: string): boolean {
  if (rule === 'one-note' || rule === 'swapped') return on.includes(id);
  return on.some((skill) => isLike(id, skill, rule));
}
