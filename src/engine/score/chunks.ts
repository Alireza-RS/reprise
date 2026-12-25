// Splits a melody into small pieces to learn and an order to learn them in:
// two bars at a time, then the pieces chained into longer ones, the way the
// plan describes ("bars 1 to 2, 3 to 4, then 1 to 4 ...").
//
// Bars that repeat earlier bars note for note are recognised, so a tune in
// the shape A B A C is three pieces to learn, not four.
//
// A long song is not chained up to the whole of it: note by note that would be
// an exercise of ten minutes. Its largest pieces are its sections, and between
// two sections there is a seam: the end of the one and the beginning of the
// next, so that the hands know the way across. All of it is then played in one
// go, in time.

import { SECTION_BARS, SECTION_NOTES } from './form';
import type { Score, ScoreNote } from './score';

export interface Chunk {
  /** "1-2": the written bar range, inclusive. */
  id: string;
  fromBar: number;
  toBar: number;
  /** 0 for the smallest pieces, rising as pieces are joined. */
  level: number;
  /** Ids of the two pieces this one joins. Empty for the smallest. */
  children: string[];
  /** Id of an earlier chunk with exactly the same notes, or null. */
  duplicateOf: string | null;
  noteCount: number;
  /** The end of one section and the beginning of the next. */
  isSeam: boolean;
}

export interface ChunkPlan {
  /** How many bars the smallest pieces hold. */
  leafBars: number;
  chunks: Chunk[];
  /** Ids in teaching order. Repeated material and redundant joins are left out. */
  order: string[];
  /** Ids of the largest pieces, from the first bar to the last: the whole tune, or the sections of a long one. */
  tops: string[];
  /** The bar where the tune is under way, after a pickup or a bar that leads in to it. */
  tuneFrom: number;
}

/** A song with more bars or more notes than this is learned in sections. */
export const LONG_BARS = 32;
export const LONG_NOTES = 160;

export const isLongSong = ({ barCount, melody }: Pick<Score, 'barCount' | 'melody'>): boolean =>
  barCount > LONG_BARS || melody.length > LONG_NOTES;

function signature(notes: readonly ScoreNote[], originTick: number): string {
  return notes.map((n) => `${n.startTick - originTick}:${n.durTicks}:${n.midi}`).join(',');
}

/** How many bars the smallest pieces of a tune hold: so many that there are a few notes in each. */
export function chooseLeafBars(score: Pick<Score, 'barCount' | 'melody'>): number {
  const bars = Math.max(1, score.barCount);
  const perBar = score.melody.length / bars;
  if (perBar * 2 < 4) return 4;
  if (perBar * 2 > 14) return 1;
  return 2;
}

export interface PlanOptions {
  leafBars?: number;
  /** The bars where the smallest pieces begin, where that is not every so many bars. */
  cuts?: readonly number[] | undefined;
  /**
   * The bars where the sections of a long song begin, the first after what leads in to it. Without
   * them pieces are joined as far as a section may go.
   */
  sections?: readonly number[] | undefined;
  /** A bar of the section that is learned first. */
  first?: number | undefined;
}

/** Builds the pieces of a score's melody and the order to teach them in. */
export function planChunks(score: Score, options: PlanOptions = {}): ChunkPlan {
  const leafBars = options.leafBars ?? chooseLeafBars(score);
  const fullBars = score.bars.filter((b) => b.number > 0).map((b) => b.number);
  const firstBar = score.bars[0]?.number ?? 1;
  const lastBar = fullBars[fullBars.length - 1] ?? firstBar;
  const barStart = new Map(score.bars.map((b) => [b.number, b.startTick]));
  // What comes back is the same without the notes that led in to it the first time, and in a song
  // that is learned in sections also without the rests after it.
  const tuneFrom = options.sections?.[0] ?? firstBar;

  const chunks: Chunk[] = [];
  const seen = new Map<string, string>();
  const make = (
    fromBar: number,
    toBar: number,
    level: number,
    children: string[],
    isSeam = false,
  ): Chunk => {
    const notes = score.melody.filter((n) => n.bar >= fromBar && n.bar <= toBar);
    const start = Math.max(fromBar, tuneFrom);
    const its = notes.filter((n) => n.bar >= start);
    const long = options.sections ? '' : `${toBar - start}`;
    const sig = `${long}|${signature(its, barStart.get(start) ?? 0)}`;
    const id = `${fromBar}-${toBar}`;
    const duplicateOf = seen.get(sig) ?? null;
    if (!duplicateOf && notes.length > 0) seen.set(sig, id);
    const chunk: Chunk = {
      id,
      fromBar,
      toBar,
      level,
      children,
      duplicateOf,
      noteCount: notes.length,
      isSeam,
    };
    chunks.push(chunk);
    return chunk;
  };

  // The smallest pieces. A pickup bar joins the first piece.
  const leaves: Chunk[] = [];
  const isInside = (bar: number) => bar > 1 && bar <= lastBar;
  const first = Math.max(1, tuneFrom);
  const sections = new Set(options.sections?.filter(isInside));
  const starts = new Set([first, ...sections]);
  if (options.cuts) for (const bar of options.cuts.filter(isInside)) starts.add(bar);
  else for (let bar = first + leafBars; bar <= lastBar; bar += leafBars) starts.add(bar);
  if (lastBar >= 1)
    [...starts]
      .sort((a, b) => a - b)
      .forEach((start, i, all) => {
        const from = i === 0 ? Math.min(firstBar, 1) : start;
        leaves.push(make(from, (all[i + 1] ?? lastBar + 1) - 1, 0, []));
      });
  if (leaves.length === 0) leaves.push(make(firstBar, lastBar, 0, []));

  // Joined two by two: all of a short tune, and in a long song as far as a section goes.
  const isLong = options.sections !== undefined || isLongSong(score);
  const fits = (a: Chunk, b: Chunk) => {
    const bars = b.toBar - Math.max(1, a.fromBar) + 1;
    return bars <= 4 || (bars <= SECTION_BARS && a.noteCount + b.noteCount <= SECTION_NOTES);
  };
  const tops: Chunk[] = [];
  /** The pieces of each section, or null in the place of those that cannot be joined any more. */
  let rows: (Chunk | null)[][] = [];
  for (const leaf of leaves)
    if (rows.length === 0 || sections.has(leaf.fromBar)) rows.push([leaf]);
    else rows.at(-1)!.push(leaf);
  for (let level = 1; rows.some((row) => row.length > 1); level += 1)
    rows = rows.map((row) => {
      const next: (Chunk | null)[] = [];
      for (let i = 0; i < row.length; i += 2) {
        const [a, b] = [row[i] ?? null, row[i + 1]];
        if (b === undefined) next.push(a);
        else if (a && b && (!isLong || fits(a, b)))
          next.push(make(a.fromBar, b.toBar, level, [a.id, b.id]));
        else {
          tops.push(...[a, b].filter((piece) => piece !== null));
          next.push(null);
        }
      }
      return next;
    });
  tops.push(...rows.flat().filter((piece) => piece !== null));
  tops.sort((a, b) => a.fromBar - b.fromBar);

  // Between two sections: the last small piece of the one and the first of the other.
  const seams: { chunk: Chunk; from: Chunk; to: Chunk }[] = [];
  tops.slice(1).forEach((to, i) => {
    const from = tops[i]!;
    const a = leaves.find((leaf) => leaf.toBar === from.toBar)!;
    const b = leaves.find((leaf) => leaf.fromBar === to.fromBar)!;
    if (a.noteCount === 0 || b.noteCount === 0 || pauseBetween(score, a, b)) return;
    seams.push({ chunk: make(a.fromBar, b.toBar, 1, [a.id, b.id], true), from, to });
  });

  // Teaching order: small pieces before what is made of them, and the sections in their turn.
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const original = (chunk: Chunk) => byId.get(chunk.duplicateOf ?? chunk.id)!;
  const wholes = new Set(tops.map((top) => original(top).id));
  const order: string[] = [];
  const met = new Set<string>();
  const visit = (piece: Chunk) => {
    const chunk = original(piece);
    if (met.has(chunk.id)) return;
    met.add(chunk.id);
    for (const childId of chunk.children) visit(byId.get(childId)!);
    if (chunk.noteCount === 0) return;
    const isJoin = !wholes.has(chunk.id) && !chunk.isSeam;
    const hasRepeatedChild = chunk.children.some((id) => byId.get(id)!.duplicateOf !== null);
    // A join whose only novelty is the seam next to repeated material is
    // covered by the next larger piece.
    if (isJoin && hasRepeatedChild) return;
    order.push(chunk.id);
  };
  const turn = tops.findIndex((top) => (options.first ?? firstBar) <= top.toBar);
  for (const top of [...tops.slice(Math.max(0, turn)), ...tops.slice(0, Math.max(0, turn))]) {
    visit(top);
    for (const { chunk, from, to } of seams)
      if (met.has(original(from).id) && met.has(original(to).id)) visit(chunk);
  }

  return { leafBars, chunks, order, tops: tops.map(({ id }) => id), tuneFrom };
}

/** Whether there is time to breathe between two pieces, a bar or more, so that there is no way across to learn. */
function pauseBetween(score: Score, a: Chunk, b: Chunk): boolean {
  const last = score.melody.findLast((n) => n.bar <= a.toBar);
  const next = score.melody.find((n) => n.bar >= b.fromBar);
  if (!last || !next) return true;
  const bar = score.bars.find(({ number }) => number === next.bar)!;
  return next.startTick - (last.startTick + last.durTicks) >= bar.nominalTicks;
}

/**
 * The pieces that together are all of a tune, as they are taught: the largest
 * ones and the seams between them. What comes back is there once.
 */
export function allOfIt(plan: ChunkPlan): string[] {
  const byId = new Map(plan.chunks.map((c) => [c.id, c]));
  const its = [...plan.tops, ...plan.chunks.filter((c) => c.isSeam).map((c) => c.id)];
  const taught = new Set(its.map((id) => byId.get(id)!.duplicateOf ?? id));
  return plan.order.filter((id) => taught.has(id));
}

/** The chunks that must be known before a chunk can be attempted: its non-repeated children. */
export function chunkPrerequisites(plan: ChunkPlan, chunkId: string): string[] {
  const byId = new Map(plan.chunks.map((c) => [c.id, c]));
  const chunk = byId.get(chunkId);
  if (!chunk) return [];
  const inOrder = new Set(plan.order);
  const out: string[] = [];
  const collect = (id: string) => {
    const c = byId.get(id);
    if (!c) return;
    const target = c.duplicateOf ?? c.id;
    if (inOrder.has(target)) {
      if (!out.includes(target)) out.push(target);
    } else {
      // A join that is not taught on its own passes the requirement down.
      for (const child of byId.get(target)?.children ?? []) collect(child);
    }
  };
  for (const child of chunk.children) collect(child);
  return out;
}

/** Human label for a chunk: "bars 1 to 4", "bar 3", or "pickup to bar 2". */
export function chunkLabel(chunk: Pick<Chunk, 'fromBar' | 'toBar'>): string {
  if (chunk.fromBar === chunk.toBar) return `bar ${chunk.fromBar}`;
  if (chunk.fromBar === 0) return `the pickup to bar ${chunk.toBar}`;
  return `bars ${chunk.fromBar} to ${chunk.toBar}`;
}
