// One session, from drill to drill: what comes next after each answer.
//
// The plan is made before it starts. What happens to the plan when something
// goes wrong is decided here. A slip gets another go a little later. A
// mistake that follows a rule is named and explained. Two misses in a row
// send the app underneath, to ask about what the skill rests on until it
// knows what is missing; that alone is explained, tried fresh, and then the
// one it began with comes again.
//
// Nothing here draws, listens or keeps time. It is told what was answered and
// how long it has been, so that a whole session can be played through in a test.

import type { Catalog } from '../skills/catalog';
import { diagnose, type Diagnosis } from '../skills/diagnose';
import type { Learner } from '../skills/learner';
import { midiToSpelled } from '../music/notes';
import { readNoteSkill } from '../skills/noteskill';
import {
  BENEATH_RULE,
  LESSON_BEHIND,
  notesLike,
  isSpoiltBy,
  patternBehind,
  rulesBehind,
  type NoteRule,
  type PassRule,
  type Pattern,
} from '../skills/patterns';
import { Search, type Checked } from '../skills/search';
import type { GapData, SkillDef } from '../skills/types';
import { learnerDay } from '../schedule/scheduler';
import { MAX_MINUTES, easyWin, type PlanItem } from './planner';

/** One thing to do. What was planned, or what came of an answer. */
export interface Step extends Omit<PlanItem, 'reason'> {
  /** "check" asks about what something rests on, and "fresh" tries out what has just been explained. */
  reason: PlanItem['reason'] | 'check' | 'fresh';
  /** Only these bars of a passage, first and last. */
  part?: readonly [number, number];
}

/** What was found to be missing. */
export interface Found {
  /** What went wrong, or was looked into. */
  skill: string;
  /** What is missing: the same, when all it rests on holds. */
  root: string;
  /** What the wrong answers have in common, if anything. */
  pattern: Pattern | null;
  /** What was asked on the way. */
  checked: readonly Checked[];
  /** Whether others of the same kind went wrong as well. */
  isWide: boolean;
  /** The one bar that most of the slips fall into, when it is the passage itself that is missing. */
  bar: number | null;
  /** Nothing is: what was looked into was right the last time, and so was all underneath. */
  isFine: boolean;
  /** The last earlier day on which the same was found, or null. */
  before: string | null;
}

/** What is said between two drills. */
export type Talk =
  | Pick<Diagnosis, 'kind' | 'message'>
  /** The same wrong answer to the same note again: now it is looked into. */
  | { kind: 'again'; pattern: Pattern }
  /** It was the one that has just been explained. */
  | { kind: 'reminder'; found: Found }
  /** It is left for another day: there is no room to look into it now, or it comes from what was found before. */
  | { kind: 'enough'; found: Found | null }
  | { kind: 'found'; found: Found };

/** What a drill came to, as far as the rest of the session depends on it. */
export interface Answer {
  correct: boolean;
  /** How many slips there were on the way, for a passage. */
  wrong?: number;
  /** Nothing was asked: part of a lesson, read. */
  unmarked?: boolean;
}

export interface SittingInput {
  items: readonly PlanItem[];
  /** The record as it is now, with every answer that has been given in it. */
  learner: () => Learner;
  catalog: () => Catalog;
  can: (def: SkillDef) => boolean;
  now: () => Date;
  /** Seconds since it began. */
  elapsed: () => number;
  /** How long it should take, in minutes. */
  minutes: () => number;
  /** Whether lessons are wanted in sessions. */
  lessons: () => boolean;
  /** Whether it should end on something that goes well. */
  endOnWin: () => boolean;
  /** Called when a gap has been found, to be kept in the record. */
  onGap?: (gap: GapData) => void;
}

/** Seconds past the planned time after which nothing is added any more. */
const GRACE = 60;
/** So many times in one session the app looks underneath. More would be an examination. */
const MOST_LOOKS = 2;
/** So many fresh examples follow an explanation. */
const FRESH = 3;
/** The share of all slips that has to fall into one bar for it to be tried by itself, and the fewest slips that say so. */
const MOST_IN_ONE = 0.6;
const FEW_SLIPS = 3;

const nameOfRule = ({ rule, clef, on }: Pattern) =>
  [rule, clef, ...(rule === 'one-note' || rule === 'swapped' ? on : [])].join(' ');

export class Sitting {
  queue: Step[];
  position = 0;
  phase: 'drill' | 'talk' | 'over';
  talk: Talk | null = null;
  /** The gaps that were found, in the order they were. */
  readonly found: Found[] = [];

  private search: Search | null = null;
  /** The pattern that set off the search, and what is to be tried again after it. */
  private cause: { pattern: Pattern | null; back: string } | null = null;
  private looks = 0;
  private readonly told = new Set<string>();
  /** Skills that have been explained. When they go wrong again it is enough for today. */
  private readonly explained = new Set<string>();
  /** Gaps the learner has been reminded of. */
  private readonly reminded = new Set<Found>();
  private readonly lessonsShown = new Set<string>();
  /** What follows an explanation: it is not dropped when the time runs short. */
  private readonly owed = new WeakSet<Step>();
  /** Whether the session would end on a miss, as it stands, and whether it has been given another ending. */
  private isLastWrong = false;
  private hasEnded = false;

  constructor(private readonly input: SittingInput) {
    this.queue = [...input.items];
    this.phase = this.queue.length > 0 ? 'drill' : 'over';
  }

  /** What is on now, or null when the session is over. */
  get item(): Step | null {
    return this.phase === 'over' ? null : (this.queue[this.position] ?? null);
  }

  /** Whether it is in the middle of something: a search, or what follows from one. */
  get isBusy(): boolean {
    return this.search !== null || (!!this.item && this.owed.has(this.item));
  }

  private get isLate(): boolean {
    const minutes = Math.min(MAX_MINUTES, this.input.minutes());
    return this.input.elapsed() > minutes * 60 + GRACE;
  }

  // ---- what an answer leads to ------------------------------------------------------------------

  /** Takes in the answer to what is on. It has to be in the record already. */
  answer(answer: Answer): void {
    const { item } = this;
    if (!item) return;
    const { skill, reason } = item;
    if (item.fresh || item.inShort) this.lessonsShown.add(skill);
    if (answer.unmarked) return this.goOn();
    this.isLastWrong = !answer.correct;
    if (reason === 'check' && this.search) return this.lookOn(skill, answer.correct);

    const hasSlips = !answer.correct || (answer.wrong ?? 0) > 0;
    // Straight after an explanation a miss is only told what it was. More would be too much at once.
    const isTrial = reason === 'fresh' || !!item.part;
    if (hasSlips && !isTrial) {
      const before = answer.correct ? null : this.foundBefore(skill);
      if (before) return this.remind(skill, before);
      const pattern = this.patternIn(skill);
      if (pattern && this.begin(pattern, skill)) return;
    }
    if (answer.correct) return this.goOn();

    const diagnosis = diagnose(skill, this.input.learner(), this.input.catalog());
    if (isTrial) {
      const hint = diagnosis?.hint;
      return this.say(hint ? { kind: 'hint', message: hint } : null);
    }
    if (diagnosis?.kind !== 'gap') {
      this.tryAgainLater(skill);
      return this.say(diagnosis);
    }
    if (this.looks >= MOST_LOOKS || this.isLate) return this.leaveIt(skill, null);
    this.lookUnder(skill, { pattern: null, back: skill }, diagnosis);
  }

  /** Goes on from what was said. */
  carryOn(): void {
    const { talk } = this;
    this.talk = null;
    if (talk?.kind === 'found') this.insert(this.after(talk.found));
    this.goOn();
  }

  /** Looks into a skill of the learner's own accord, before or instead of anything else. */
  look(skill: string): void {
    if (this.queue.length === 0) this.position = -1;
    const pattern = this.patternIn(skill);
    if (pattern && this.begin(pattern, skill)) return;
    this.lookUnder(skill, { pattern: null, back: skill }, null);
  }

  /** Takes everything out of the rest of the queue that is not wanted now, starting with what is on. */
  leaveOut(isLeft: (item: Step) => boolean, instead: () => readonly Step[]): void {
    const ahead = this.queue.slice(this.position).filter(isLeft);
    // Whatever was being looked for: it cannot be asked about any more.
    this.stopLooking();
    if (ahead.length === 0) ahead.push(...instead());
    this.queue = [...this.queue.slice(0, this.position), ...ahead];
    this.closeUp(this.position);
    if (this.position >= this.queue.length) this.phase = 'over';
  }

  // ---- looking for what is missing --------------------------------------------------------------

  /** What the latest misses have in common, unless that has been said already. */
  private patternIn(skill: string): Pattern | null {
    const pattern = patternBehind(skill, this.input.learner(), this.input.now());
    return pattern && !this.told.has(nameOfRule(pattern)) ? pattern : null;
  }

  /**
   * A gap of this session that a miss comes from: what it rests on was found
   * missing and still is, or the same rule was at work again.
   */
  private foundBefore(skill: string): Found | null {
    const learner = this.input.learner();
    const isStillMissing = (id: string) => this.explained.has(id) && !learner.get(id)?.lastCorrect;
    const last = learner.answers.findLast((a) => a.skill === skill);
    const rules = last ? rulesBehind(last) : [];
    const beneath = this.beneath(skill);
    return (
      this.found.findLast(
        ({ skill: went, root, pattern }) =>
          went === skill ||
          [root, ...(pattern?.on ?? [])].some((id) => beneath.has(id) && isStillMissing(id)) ||
          (!!pattern && rules.some((rule) => rule === pattern.rule)),
      ) ?? null
    );
  }

  /** Everything a skill rests on, whether directly or not. */
  private beneath(skill: string): Set<string> {
    const catalog = this.input.catalog();
    const out = new Set([skill]);
    for (const id of out) for (const under of catalog.get(id)?.prereqs ?? []) out.add(under);
    return out;
  }

  /** Follows up a pattern. False when there is no room for it. */
  private begin(pattern: Pattern, back: string): boolean {
    // Whoever reads a note wrongly presses the wrong key for it. That has to be ruled out first.
    if (pattern.rule !== 'one-note' && !mayBeRead(pattern)) {
      this.name({ skill: back, root: rootOf(pattern, back, this.input.catalog()), pattern });
      return true;
    }
    if (this.looks >= MOST_LOOKS || this.isLate) return false;
    this.lookUnder(pattern.example!.skill, { pattern, back }, null);
    return true;
  }

  private lookUnder(
    skill: string,
    cause: { pattern: Pattern | null; back: string },
    diagnosis: Diagnosis | null,
  ): void {
    const learner = this.input.learner();
    const pass = learner.passes.findLast((p) => p.skill === skill);
    const { pattern } = cause;
    this.search = new Search(skill, {
      catalog: this.input.catalog(),
      // The right letter in the wrong place was read rightly.
      can: (def) =>
        this.input.can(def) && (def.area !== 'reading' || !pattern || mayBeRead(pattern)),
      sureOf: (id) => learner.pKnow(id),
      suspects: [
        ...(pass?.missed ?? []),
        ...(pass?.seen ?? []).map((name) => BENEATH_RULE[name as PassRule]).filter((id) => !!id),
      ] as string[],
      beside: pattern && pattern.rule !== 'one-note' ? [] : this.othersToAsk(skill),
    });
    this.cause = cause;
    this.looks += 1;
    if (this.search.next() === null) return this.conclude();
    this.askNext();
    this.say(pattern ? { kind: 'again', pattern } : diagnosis);
  }

  /** Other notes that show whether it is only this one, unless the last days have shown that already. */
  private othersToAsk(skill: string): string[] {
    const learner = this.input.learner();
    const others = notesLike(skill, learner);
    const since = this.input.now().getTime() - 7 * 86_400_000;
    const right = new Set(
      learner.answers.filter((a) => a.got === null && a.t >= since).map((a) => a.skill),
    );
    if (others.filter((id) => right.has(id)).length >= 2) return [];
    // One on which the same mistake would show comes first.
    const last = learner.answers.findLast((a) => a.skill === skill && a.got !== null);
    const [rule] = last ? rulesBehind(last) : [];
    const telling = rule ? notesLike(skill, learner, rule) : [];
    return [...new Set([...telling, ...others])];
  }

  /** Puts the next question of the search in front of everything else. */
  private askNext(): void {
    const skill = this.search!.next()!;
    // What was coming later anyway is brought forward, and not asked twice.
    const coming = this.queue.findIndex((i, n) => n > this.position && i.skill === skill);
    if (coming >= 0) this.queue.splice(coming, 1);
    const hasBeenAsked = this.search!.checked.at(-1)?.skill === skill;
    this.insert([{ skill, reason: 'check', practice: hasBeenAsked, fresh: false }]);
  }

  /** Goes on with the search after one of its questions. */
  private lookOn(skill: string, isRight: boolean): void {
    const search = this.search!;
    search.answer(isRight);
    if (!isRight) {
      const before = this.foundBefore(skill);
      if (before) return this.remind(this.cause!.back, before);
      // One more miss may show the rule behind all of them.
      const pattern = this.patternIn(skill);
      if (pattern && pattern.rule !== 'one-note') {
        const { back } = this.cause!;
        const root = rootOf(pattern, back, this.input.catalog());
        return this.name({ skill: back, root, pattern, checked: search.checked });
      }
    }
    if (search.next() === null) return this.conclude();
    this.askNext();
    this.goOn();
  }

  /** The search is over: says what it has found. */
  private conclude(): void {
    const { of, root, checked, isWide } = this.search!;
    const { pattern, back } = this.cause!;
    const learner = this.input.learner();
    const isItself = root === of && !isWide;
    // The reading holds, so it is the rule that was seen on the keys.
    const isRule = isItself && !!pattern && pattern.rule !== 'one-note';
    const catalog = this.input.catalog();
    this.name({
      skill: back,
      root: isRule ? rootOf(pattern, back, catalog) : isWide ? lessonOf(of, catalog) : root,
      pattern: isRule || pattern?.rule === 'one-note' ? pattern : null,
      checked,
      isWide,
      bar: isItself && of === back ? this.hardBar(of) : null,
      isFine: isItself && !pattern && learner.get(of)?.lastCorrect === true,
    });
  }

  /** The bar of a passage in which most goes wrong, if there is one and the passage is longer than that. */
  private hardBar(skill: string): number | null {
    const { fromBar, toBar } = this.input.catalog().get(skill)?.params ?? {};
    if (fromBar === toBar) return null;
    const passes = this.input.learner().passes.filter((p) => p.skill === skill);
    const slips = passes.slice(-3).flatMap((p) => p.bars);
    const counts = new Map<number, number>();
    for (const bar of slips) counts.set(bar, (counts.get(bar) ?? 0) + 1);
    const [most] = [...counts].sort((a, b) => b[1] - a[1]);
    return most && slips.length >= FEW_SLIPS && most[1] / slips.length >= MOST_IN_ONE
      ? most[0]
      : null;
  }

  private stopLooking(): void {
    this.search = null;
    this.cause = null;
  }

  private name(about: Pick<Found, 'skill' | 'root' | 'pattern'> & Partial<Found>): void {
    const { skill, root, pattern } = about;
    const today = learnerDay(this.input.now());
    const isSame = (gap: GapData) =>
      pattern && pattern.rule !== 'one-note' ? gap.rule === pattern.rule : gap.root === root;
    const before = this.input.learner().gaps.findLast((gap) => gap.day < today && isSame(gap));
    const found: Found = {
      checked: [],
      isWide: false,
      bar: null,
      isFine: false,
      // Where nothing is missing any more there is no coming back to speak of.
      before: about.isFine ? null : (before?.day ?? null),
      ...about,
    };
    this.stopLooking();
    this.found.push(found);
    for (const id of [skill, root, ...(pattern?.on ?? [])]) this.explained.add(id);
    if (pattern) this.told.add(nameOfRule(pattern));
    // A passage whose parts all hold has no gap underneath: it only takes more playing.
    const isPlaying = !pattern && this.input.catalog().get(root)?.area === 'song';
    if (!found.isFine && !isPlaying)
      this.input.onGap?.({
        day: today,
        skill,
        root,
        ...(pattern ? { rule: pattern.rule } : {}),
        ...(pattern && pattern.on.length > 1 ? { on: pattern.on } : {}),
      });
    this.say({ kind: 'found', found });
  }

  /** What follows once it has been named: the explanation has been read, now it is tried. */
  private after(found: Found): Step[] {
    const { skill, root, pattern, checked, bar, isFine } = found;
    if (isFine) return [];
    const catalog = this.input.catalog();
    const learner = this.input.learner();
    const out: Step[] = [];
    const add = (id: string | null, more: Partial<Step> = {}) => {
      const def = id ? catalog.get(id) : null;
      if (!def || !this.input.can(def)) return;
      const last = out.at(-1);
      if (last && last.skill === id && !last.part && !more.part) return;
      out.push({ skill: def.id, reason: 'fresh', practice: true, fresh: false, ...more });
    };

    if (pattern && pattern.rule !== 'one-note') {
      if (pattern.on.length === 0) add(BENEATH_RULE[pattern.rule as PassRule] ?? null);
      else {
        const others = notesLike(pattern.on[0]!, learner, pattern.rule);
        const isNew = (id: string) => !pattern.on.includes(id);
        const fresh = pattern.rule === 'swapped' ? [] : others.filter(isNew).slice(0, FRESH);
        const known = pattern.on.filter((id) => id !== skill);
        for (const id of [...fresh, ...known].slice(0, FRESH)) add(id);
      }
    } else if (readNoteSkill(root)) {
      add(root);
      // Another one in between, or the answer would only be repeated.
      add(this.nearest(root));
      if (root !== skill) add(root);
    } else if (catalog.get(root)?.area !== 'song') {
      this.addLesson(out, lessonOf(root, catalog));
      for (const { skill: id, verdict } of checked) if (verdict === 'missing') add(id);
    }
    if (bar !== null) {
      // One bar of the whole song without stopping is that bar in time.
      const def = catalog.get(skill);
      const alone = def?.drill === 'play-through' ? (def.prereqs[0] ?? skill) : skill;
      add(alone, { part: [bar, bar] });
    }
    add(skill, { reason: 'retry' });
    for (const item of out) this.owed.add(item);
    return out;
  }

  /** The met note of the same kind that lies nearest to one. */
  private nearest(skill: string): string | null {
    const at = readNoteSkill(skill)!.midi;
    const away = (id: string) => Math.abs(readNoteSkill(id)!.midi - at);
    const [first] = notesLike(skill, this.input.learner()).sort((a, b) => away(a) - away(b));
    return first ?? null;
  }

  private addLesson(out: Step[], skill: string): void {
    const def = this.input.catalog().get(skill);
    if (!def || !this.input.lessons() || !this.input.can(def) || this.lessonsShown.has(skill))
      return;
    out.push({ skill, reason: 'why', practice: false, fresh: false, inShort: true });
  }

  // ---- the queue --------------------------------------------------------------------------------

  private insert(items: readonly Step[]): void {
    this.queue.splice(this.position + 1, 0, ...items);
  }

  private say(talk: Talk | null): void {
    if (!talk) return this.goOn();
    this.talk = talk;
    this.phase = 'talk';
  }

  private tryAgainLater(skill: string): void {
    const soon = this.queue.slice(this.position + 1, this.position + 5);
    if (soon.some((i) => i.skill === skill)) return;
    this.queue.splice(Math.min(this.queue.length, this.position + 3), 0, {
      skill,
      reason: 'retry',
      practice: true,
      fresh: false,
    });
  }

  /** A miss that comes from what was explained before. Once that is worth another go, and then it is enough. */
  private remind(skill: string, found: Found): void {
    if (this.reminded.has(found) || this.isLate) return this.leaveIt(skill, found);
    this.reminded.add(found);
    this.stopLooking();
    this.tryAgainLater(skill);
    this.say({ kind: 'reminder', found });
  }

  /** Leaves a skill and what is missing in it for another day, and with them everything that rests on them: that could not go well either. */
  private leaveIt(skill: string, found: Found | null): void {
    this.stopLooking();
    const pattern = found?.pattern;
    const isMissing = (id: string) =>
      id === skill || id === found?.root || (!!pattern && isSpoiltBy(pattern, id));
    const isLeft = (step: Step) => ![...this.beneath(step.skill)].some(isMissing);
    this.queue = this.queue.filter((step, n) => n <= this.position || isLeft(step));
    this.closeUp(this.position + 1);
    this.say({ kind: 'enough', found });
  }

  /** Where something has been taken out, the cards beside it may be the same: an extra try is not asked twice running. */
  private closeUp(from: number): void {
    this.queue = this.queue.filter(
      ({ skill, practice }, n, all) => n < from || !practice || skill !== all[n - 1]?.skill,
    );
  }
  /** On to the next drill, or to the end. */
  goOn(): void {
    const next = this.position + 1;
    // Past the planned time extra tries are dropped, and past the longest a session may be, everything is.
    if (this.input.elapsed() > MAX_MINUTES * 60) this.queue.length = next;
    else if (this.isLate)
      this.queue = this.queue.filter(
        (i, n) => n < next || i.reason !== 'retry' || this.owed.has(i),
      );
    this.position = next;
    this.phase = 'drill';
    if (next < this.queue.length) return;
    const win = this.lastWin();
    if (win) this.queue.push({ skill: win, reason: 'retry', practice: true, fresh: false });
    else this.phase = 'over';
  }

  /** Something the learner knows well, once, when the last answer was wrong. */
  private lastWin(): string | null {
    const last = this.queue.at(-1);
    if (this.hasEnded || !this.isLastWrong || !last || !this.input.endOnWin()) return null;
    this.hasEnded = true;
    return easyWin(
      {
        learner: this.input.learner(),
        catalog: this.input.catalog(),
        now: this.input.now(),
        can: this.input.can,
      },
      [last.skill],
    );
  }
}

/** The lesson behind a skill, as a skill of its own. */
function lessonOf(skill: string, catalog: Catalog): string {
  const def = catalog.get(skill);
  return def && def.area !== 'theory' ? `theory.${def.why}` : skill;
}

/** Whether wrong keys may come from wrong reading. Where the letter was right, or no key was pressed, they do not. */
function mayBeRead({ example }: Pattern): boolean {
  const asked = example && readNoteSkill(example.skill);
  if (!asked || asked.kind !== 'keys') return false;
  const { letter } = asked.note;
  return ['sharp', 'flat'].every(
    (by) => midiToSpelled(example.got, by as 'sharp').letter !== letter,
  );
}

/** What is missing when wrong answers follow a rule. */
function rootOf({ rule, on }: Pattern, back: string, catalog: Catalog): string {
  if (on.length === 0) return BENEATH_RULE[rule as PassRule] ?? back;
  const lesson = LESSON_BEHIND[rule as NoteRule];
  return lesson ? `theory.${lesson}` : lessonOf(on[0]!, catalog);
}
