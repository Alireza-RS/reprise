// What a change to a song does to what has been learned of it.
//
// What is learned is a run of notes, not the number of a bar. So every part
// of a song has a sign made from its own notes, and when the song changes, a
// part whose notes are still there keeps its history, wherever it now stands.
// A part with a changed bar in it starts fresh. The history of notes that are
// gone is laid aside, and is there again if they come back.

import type { Chunk, ChunkPlan } from '../score/chunks';
import type { Score } from '../score/score';
import { barNumber, type Sheet } from '../score/sheet';
import { Catalog } from '../skills/catalog';
import type { Learner } from '../skills/learner';
import type { SongChange } from '../skills/types';
import type { Song } from './library';

/** A short name for a text: equal for equal texts, and different for others but for one chance in four billion. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** The notes that a part of a song rests on, as text. */
function restsOn(score: Score, kind: string, fromBar: number, toBar: number): string {
  const isIn = (x: { bar: number }) => x.bar >= fromBar && x.bar <= toBar;
  const start = score.bars.find((bar) => bar.number >= fromBar)?.startTick ?? 0;
  const melody = score.melody.filter(isIn);
  // Note by note nothing is counted, so lengths play no part in it.
  if (kind === 'notes') return melody.map((n) => n.midi).join(' ');
  const timed = (n: (typeof melody)[number]) =>
    `${n.voice}:${n.startTick - start}:${n.durTicks}:${n.midi}`;
  if (kind === 'hands') return score.notes.filter(isIn).map(timed).join(' ');
  const tune = melody.map(timed).join(' ');
  if (kind !== 'chords') return tune;
  const chords = score.chordSymbols.filter(isIn);
  return `${tune} ${chords.map((c) => `${c.startTick - start}:${c.symbol}`).join(' ')}`;
}

/** Every part of a song that can be practised, and the sign of its notes: "notes.1-2", "n4k2j". */
export function partsOf(song: Song): Map<string, string> {
  const path = new Catalog([song]).path(song.id)!;
  const out = new Map<string, string>();
  const seen = new Map<string, number>();
  const put = (id: string, kind: string, text: string) => {
    const sign = kind[0]! + hash(text);
    // The same notes a second time in one song are a part of their own.
    const times = (seen.get(sign) ?? 0) + 1;
    seen.set(sign, times);
    out.set(id.slice(`song.${song.id}.`.length), times > 1 ? `${sign}~${times}` : sign);
  };
  for (const step of path.steps)
    for (const kind of ['notes', 'time', 'sing', 'chords', 'hands'] as const) {
      const id = step[kind];
      if (id) put(id, kind, restsOn(song.score, kind, step.chunk.fromBar, step.chunk.toBar));
    }
  const { bars, playOrder } = song.score;
  const all = restsOn(song.score, 'whole', bars[0]!.number, bars.at(-1)!.number);
  put(path.whole, 'whole', `${all} ${playOrder.join(',')}`);
  put(path.through, 'all', all);
  return out;
}

/** What is other than before between two states of one song. Null when no part of it is. */
export function changeOf(before: Song, after: Song): SongChange | null {
  const [old, now] = [partsOf(before), partsOf(after)];
  const others = (a: Map<string, string>, b: Map<string, string>) =>
    Object.fromEntries([...a].filter(([part, sign]) => b.get(part) !== sign));
  const [was, is] = [others(old, now), others(now, old)];
  if (Object.keys(was).length + Object.keys(is).length === 0) return null;
  return { song: after.id, was, is };
}

/** The smallest pieces of a song that have been practised, and that are not there any more after a change. */
export function startFresh(learner: Learner, before: Song, after: Song): Chunk[] {
  const was = partsOf(before);
  const now = new Set(partsOf(after).values());
  return before.plan.chunks.filter((chunk) => {
    if (chunk.level > 0) return false;
    const part = `notes.${chunk.id}`;
    const sign = was.get(part);
    return learner.introduced(`song.${before.id}.${part}`) && !!sign && !now.has(sign);
  });
}

/**
 * Where the sections of a changed sheet begin: from the bar where each of them began to the one
 * where it begins now. A section with no bar left is gone, and a new bar belongs to the one it was
 * put into. What leads in to the first of them still does.
 */
export function sectionsAfter(
  before: Sheet,
  sections: readonly number[],
  after: Sheet,
): Map<number, number> {
  const sectionOf = new Map<number, number | null>();
  let section: number | null = null;
  before.bars.forEach((bar, i) => {
    const number = barNumber(before, i);
    if (sections.includes(number)) section = number;
    sectionOf.set(bar.id, section);
  });
  const out = new Map<number, number>();
  let last: number | null = null;
  after.bars.forEach((bar, i) => {
    const own = sectionOf.get(bar.id);
    if (own !== undefined) last = own;
    if (last !== null && !out.has(last)) out.set(last, barNumber(after, i));
  });
  return out;
}

/**
 * Where the smallest pieces of a changed sheet begin, as bar numbers. The
 * pieces the song was learned in stay as they are: a bar put in between two
 * of them is one of its own, and a bar put in inside one belongs to it.
 */
export function cutsAfter(before: Sheet, plan: ChunkPlan, after: Sheet): number[] {
  const starts = new Set(plan.chunks.filter((c) => c.level === 0).map((c) => c.fromBar));
  const pieceOf = new Map<number, number>();
  let piece = -1;
  before.bars.forEach((bar, i) => {
    if (piece < 0 || starts.has(barNumber(before, i))) piece += 1;
    pieceOf.set(bar.id, piece);
  });
  const own = after.bars.map((bar) => pieceOf.get(bar.id));
  const cuts: number[] = [];
  /** The piece the last bar belongs to; a run of new bars counts as one, "new after 3". */
  let last: string | undefined;
  let length = 0;
  own.forEach((mine, i) => {
    const behind = own.slice(0, i).findLast((p) => p !== undefined);
    const ahead = own.slice(i).find((p) => p !== undefined);
    const isInside = mine === undefined && behind !== undefined && behind === ahead;
    const name = mine === undefined && !isInside ? `new after ${behind}` : `${mine ?? behind}`;
    const isNew = mine === undefined;
    // Many new bars in a row are cut into pieces of the usual size.
    if (name !== last || (isNew && length >= plan.leafBars)) {
      const number = barNumber(after, i);
      if (number > 1) cuts.push(number);
      length = 0;
    }
    last = name;
    length += 1;
  });
  return cuts;
}
