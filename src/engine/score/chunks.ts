// Splits a melody into small pieces to learn and an order to learn them in:
// two bars at a time, then the pieces chained into longer ones, the way the
// plan describes ("bars 1 to 2, 3 to 4, then 1 to 4 ...").
//
// Bars that repeat earlier bars note for note are recognised, so a tune in
// the shape A B A C is three pieces to learn, not four.

import type { Score, ScoreNote } from './score';

export interface Chunk {
  /** "1-2": the written bar range, inclusive. */
  id: string;
  fromBar: number;
  toBar: number;
  /** 0 for the smallest pieces, rising as pieces are joined. */
  level: number;
  /** Ids of the two (or more) pieces this one joins. Empty for the smallest. */
  children: string[];
  /** Id of an earlier chunk with exactly the same notes, or null. */
  duplicateOf: string | null;
  noteCount: number;
}

export interface ChunkPlan {
  /** How many bars the smallest pieces hold. */
  leafBars: number;
  chunks: Chunk[];
  /** Ids in teaching order. Repeated material and redundant joins are left out. */
  order: string[];
  /** The id of the chunk that is the whole tune. */
  rootId: string;
}

function signature(notes: readonly ScoreNote[], originTick: number): string {
  return notes.map((n) => `${n.startTick - originTick}:${n.durTicks}:${n.midi}`).join(',');
}

function chooseLeafBars(score: Score): number {
  const bars = Math.max(1, score.barCount);
  const perBar = score.melody.length / bars;
  if (perBar * 2 < 4) return 4;
  if (perBar * 2 > 14) return 1;
  return 2;
}

/**
 * Builds the chunk tree of a score's melody and the order to teach it in.
 * `cuts` names the bars where the smallest pieces begin, for a song that has
 * been changed and should keep the pieces it was learned in.
 */
export function planChunks(
  score: Score,
  options: { leafBars?: number; cuts?: readonly number[] } = {},
): ChunkPlan {
  const leafBars = options.leafBars ?? chooseLeafBars(score);
  const fullBars = score.bars.filter((b) => b.number > 0).map((b) => b.number);
  const firstBar = score.bars[0]?.number ?? 1;
  const lastBar = fullBars[fullBars.length - 1] ?? firstBar;
  const barStart = new Map(score.bars.map((b) => [b.number, b.startTick]));

  const chunks: Chunk[] = [];
  const seen = new Map<string, string>();
  const make = (fromBar: number, toBar: number, level: number, children: string[]): Chunk => {
    const notes = score.melody.filter((n) => n.bar >= fromBar && n.bar <= toBar);
    const sig = `${toBar - fromBar}|${signature(notes, barStart.get(fromBar) ?? 0)}`;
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
    };
    chunks.push(chunk);
    return chunk;
  };

  // The smallest pieces. A pickup bar joins the first piece.
  let level: Chunk[] = [];
  const starts = [1];
  if (options.cuts) starts.push(...options.cuts.filter((bar) => bar > 1 && bar <= lastBar));
  else for (let bar = 1 + leafBars; bar <= lastBar; bar += leafBars) starts.push(bar);
  if (lastBar >= 1)
    starts.forEach((start, i) => {
      const from = start === 1 ? Math.min(firstBar, 1) : start;
      level.push(make(from, (starts[i + 1] ?? lastBar + 1) - 1, 0, []));
    });
  if (level.length === 0) level.push(make(firstBar, lastBar, 0, []));
  // A very short last piece (a single leftover bar) is easier joined to its neighbour.
  let depth = 0;
  while (level.length > 1) {
    depth += 1;
    const next: Chunk[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i]!;
      const b = level[i + 1];
      if (!b) {
        next.push(a);
      } else {
        next.push(make(a.fromBar, b.toBar, depth, [a.id, b.id]));
      }
    }
    level = next;
  }
  const root = level[0]!;

  // Teaching order: children before parents, left to right.
  const byId = new Map(chunks.map((c) => [c.id, c]));
  const order: string[] = [];
  const visit = (chunk: Chunk) => {
    for (const childId of chunk.children) visit(byId.get(childId)!);
    if (chunk.noteCount === 0) return;
    if (chunk.duplicateOf) return;
    const isRoot = chunk.id === root.id;
    const hasRepeatedChild = chunk.children.some((id) => byId.get(id)!.duplicateOf !== null);
    // A join whose only novelty is the seam next to repeated material is
    // covered by the next larger piece.
    if (!isRoot && hasRepeatedChild) return;
    order.push(chunk.id);
  };
  visit(root);

  return { leafBars, chunks, order, rootId: root.id };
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
