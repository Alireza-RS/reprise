// Finding where a gap sits.
//
// Everything rests on something. To play bar 5 its notes have to be found on
// the keys, to find a note it has to be read, and any of these can be what is
// missing when bar 5 goes wrong. Going over bar 5 again and again would help
// with none of them. So the app asks for the things underneath, one or two
// quick questions each, the likeliest first. What is right there is not the
// cause. What goes wrong twice is, or has its own cause further down, so the
// search goes on beneath it. Where nothing underneath goes wrong any more,
// there is the gap.
//
// With a single note one more question is left: is it this note, or all of its
// kind? Then the app asks for another one or two like it.

import type { Catalog } from './catalog';
import type { SkillDef } from './types';

/** More quick questions than this in a row are an examination. */
export const MOST_ASKED = 6;
/** So many things are looked at beneath each one, and so many others of its kind. */
const MOST_BENEATH = 3;
const MOST_BESIDE = 2;
/** Something that takes longer than this is no quick question. */
const QUICK_SECONDS = 30;

export interface Checked {
  skill: string;
  /** Whether what went wrong rests on it, or it is another of the same kind. */
  is: 'beneath' | 'beside';
  asked: number;
  right: number;
  /** What came out: it holds, it is missing, or that has not been settled. */
  verdict: 'holds' | 'missing' | null;
}

export interface Around {
  catalog: Pick<Catalog, 'get'>;
  /** Whether a skill can be asked about here and now. */
  can: (def: SkillDef) => boolean;
  /** How sure the app is that a skill is known, 0 to 1. */
  sureOf: (skill: string) => number;
  /** Skills that the wrong answers themselves point to, the likeliest first. */
  suspects?: readonly string[];
  /** Others of the same kind, where it is not clear yet whether they are missing too. */
  beside?: readonly string[];
}

/** What can be asked about beneath a skill, the likeliest cause first. */
export function beneath(skill: string, around: Around): string[] {
  const { catalog, can, sureOf, suspects = [] } = around;
  const def = catalog.get(skill);
  if (!def) return [];
  const isQuick = (id: string) => {
    const under = catalog.get(id);
    return (
      !!under &&
      id !== skill &&
      under.area !== 'song' &&
      // Whether a lesson has been understood says little about a note that was not found.
      (under.area !== 'theory' || def.area === 'theory') &&
      under.seconds <= QUICK_SECONDS &&
      can(under)
    );
  };
  const others = def.prereqs
    .filter((id) => !suspects.includes(id))
    .sort((a, b) => sureOf(a) - sureOf(b));
  return [...new Set([...suspects, ...others])].filter(isQuick).slice(0, MOST_BENEATH);
}

export class Search {
  /** Everything asked about so far, in the order it was. */
  readonly checked: Checked[] = [];
  /** What has turned out to be missing. At first that is what went wrong. */
  private at: string;
  private under: string[];
  private readonly beside: string[];

  constructor(
    readonly of: string,
    private readonly around: Around,
  ) {
    this.at = of;
    this.under = beneath(of, around);
    this.beside = [...(around.beside ?? [])].slice(0, MOST_BESIDE);
  }

  private get asked(): number {
    return this.checked.reduce((sum, c) => sum + c.asked, 0);
  }

  /** What is asked about now, or null when the search is over. */
  next(): string | null {
    if (this.asked >= MOST_ASKED) return null;
    const last = this.checked.at(-1);
    if (last?.verdict === null) return last.skill;
    if (this.under.length > 0) return this.under[0]!;
    // Something underneath is missing, or others of the kind are: that is the answer.
    if (this.root !== this.of || this.isWide) return null;
    return this.beside[0] ?? null;
  }

  /** Takes in the answer to the question that `next` has named. */
  answer(isRight: boolean): void {
    const skill = this.next();
    if (skill === null) return;
    let open = this.checked.at(-1);
    if (open?.verdict !== null) {
      const is = this.under.length > 0 ? 'beneath' : 'beside';
      (is === 'beneath' ? this.under : this.beside).shift();
      open = { skill, is, asked: 0, right: 0, verdict: null };
      this.checked.push(open);
    }
    open.asked += 1;
    if (isRight) {
      // Wrong once and right the next time was a slip.
      open.right += 1;
      open.verdict = 'holds';
    } else if (open.asked >= 2) {
      open.verdict = 'missing';
      if (open.is === 'beside') return;
      this.at = skill;
      const seen = new Set(this.checked.map((c) => c.skill));
      this.under = beneath(skill, { ...this.around, suspects: [] }).filter((id) => !seen.has(id));
    }
  }

  /** The lowest thing that is missing: what went wrong itself, when all beneath it holds. */
  get root(): string {
    return this.at;
  }

  /** Whether others of the same kind are missing too, so that it is not about this one. */
  get isWide(): boolean {
    return this.checked.some((c) => c.is === 'beside' && c.verdict === 'missing');
  }
}
