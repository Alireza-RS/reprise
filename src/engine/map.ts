// What the learner knows, laid out as a map.
//
// Every skill is a field with six sides, and fields that belong together make
// an island. Where a field lies says something. Notes lie as they do on the
// keys: one octave in a row, the black keys above and between the white ones.
// The parts of a song lie along a path that winds up a mountain, in the order
// they are learned in, with the whole song at the top. Everything else grows
// from the bottom up: what a thing rests on lies beneath it.
//
// The map draws no conclusions of its own. How full a field is, and whether
// it is due or missing, is read from the learner model.

import { isNatural, type Clef } from './music/notes';
import { pitchClass } from './music/pitch';
import { covered, inHand, sureOf } from './session/planner';
import type { Catalog } from './skills/catalog';
import { shownBy, type Learner } from './skills/learner';
import { readNoteSkill, type NoteKind } from './skills/noteskill';
import type { Area, SkillDef } from './skills/types';

/** Where the middle of a field is: across in halves of a field's width, and down in rows. */
export interface Spot {
  x: number;
  y: number;
}

export interface Field extends Spot {
  /** Its name in an address: a skill, or a part of a song such as "song.small-waltz.1-4". */
  id: string;
  /** The skills it stands for. */
  skills: readonly string[];
  short: string;
  title: string;
  /** How full it is, 0 to 1: how sure the app is that this is known. */
  share: number;
  state: 'ahead' | 'met' | 'known';
  /** It was found to be missing and has not held since, or it is time to bring it back. */
  mark: 'gap' | 'due' | null;
  /** Where the path through a song has got to. */
  isNext: boolean;
}

export interface Island {
  id: string;
  area: Area;
  title: string;
  /** In the order they are learned in, or read across. */
  fields: Field[];
  /** Places that stand for nothing here, and are only there for the shape. */
  blanks: Spot[];
  /** Whether the fields lie along a path. */
  isPath: boolean;
  /** For a song: whether all of it has been played through without stopping, at least once. */
  isWon: boolean;
}

export interface MapInput {
  learner: Learner;
  catalog: Catalog;
  now: Date;
  /** The songs to show, in order. */
  songs: readonly string[];
  /** Notes to show whether they have been met or not. */
  also?: readonly string[];
  /** Whether there is a way to practise a skill at all. */
  has: (def: SkillDef) => boolean;
}

/** More fields than this do not fit beside each other on a phone. */
const WIDEST = 7;
/** A song of more parts than these has a broader mountain, or it would be a tower. */
const MORE_THAN = [45, 90];
/** Two rows that begin at the same height across cannot reach into each other, and lie this much further apart. */
const SAME_ROW = 4 / 3;

// ---- what a field says ----------------------------------------------------------------------------

type Place = Pick<Field, 'id' | 'skills' | 'short' | 'title'> &
  Spot & {
    /** The skills that fill it, where that is not all of them. */
    filledBy?: readonly string[];
    isNext?: boolean;
  };

function fieldAt(place: Place, input: Omit<MapInput, 'songs'>): Field {
  const { learner, catalog, now } = input;
  const { filledBy, isNext = false, ...rest } = place;
  const fill = filledBy && filledBy.length > 0 ? filledBy : place.skills;
  const sure = fill.map((id) => sureOf(id, learner, catalog));
  const isMissing = learner.gaps.some(
    (gap) =>
      gap.closedAt === null && [gap.root, ...shownBy(gap)].some((id) => place.skills.includes(id)),
  );
  const isDue = place.skills.some((id) => {
    const def = catalog.get(id);
    return !!def && learner.isDue(id, now) && !covered(def, learner, catalog);
  });
  return {
    ...rest,
    share: sure.reduce((sum, p) => sum + p, 0) / sure.length,
    state: fill.every((id) => inHand(id, learner, catalog))
      ? 'known'
      : place.skills.some((id) => learner.introduced(id))
        ? 'met'
        : 'ahead',
    mark: isMissing ? 'gap' : isDue ? 'due' : null,
    isNext,
  };
}

// ---- how fields lie -------------------------------------------------------------------------------

/**
 * How many fields lie in each row of a mountain of `count`, from the bottom
 * up. Each row is a little shorter than the one below it, and there is one at
 * the top.
 */
export function mountainRows(count: number, widest = WIDEST): number[] {
  if (count <= 0) return [];
  const rows: number[] = [];
  const full = (width: number) => (width * (width + 1)) / 2;
  let left = count;
  // A mountain that is too big for its breadth stands on straight walls.
  while (left > full(widest)) {
    rows.push(widest);
    left -= widest;
  }
  let width = 1;
  while (full(width) < left) width += 1;
  const over = full(width) - left;
  for (let n = width; n >= 1; n -= 1) if (n !== over || n === 1) rows.push(n);
  // One too many: the row of two gives one up, and the top becomes a needle.
  if (over === 1) rows.splice(rows.lastIndexOf(2), 1, 1);
  return rows;
}

/** The places along a path that winds up a mountain, from its foot to its top. Each lies beside the one before. */
export function pathUp(count: number, widest = WIDEST): Spot[] {
  const rows = mountainRows(count, widest);
  const out: Spot[] = [];
  let end = 0;
  rows.forEach((width, i) => {
    // To the right on one row and back on the next.
    const way = i % 2 === 0 ? 1 : -1;
    const from = i === 0 ? 0 : end + way;
    for (let n = 0; n < width; n += 1) out.push({ x: from + 2 * n * way, y: rows.length - 1 - i });
    end = from + 2 * (width - 1) * way;
  });
  return fromTheEdge(out);
}

/** Moves everything so that it begins at the edge. */
function fromTheEdge<T extends Spot>(spots: T[]): T[] {
  const left = Math.min(...spots.map((s) => s.x));
  const top = Math.min(...spots.map((s) => s.y));
  return spots.map((s) => ({ ...s, x: s.x - left, y: s.y - top }));
}

/**
 * Lays skills out by what they rest on: those that rest on nothing at the
 * bottom, and each of the others above everything it rests on.
 */
export function growth(defs: readonly SkillDef[], widest = WIDEST): Map<string, Spot> {
  const byId = new Map(defs.map((def) => [def.id, def]));
  const heights = new Map<string, number>();
  const heightOf = (id: string): number => {
    const known = heights.get(id);
    if (known !== undefined) return known;
    heights.set(id, 0); // two that name each other would never end
    const under = byId.get(id)!.prereqs.filter((p) => byId.has(p));
    const height = under.length === 0 ? 0 : 1 + Math.max(...under.map(heightOf));
    heights.set(id, height);
    return height;
  };
  const levels: string[][] = [];
  for (const { id } of defs) (levels[heightOf(id)] ??= []).push(id);

  const spots = new Map<string, Spot>();
  let y = 0;
  let isOdd: boolean | null = null;
  for (const level of Object.values(levels)) {
    // Each lies as near as it can to what it rests on.
    const middle = (id: string) => {
      const under = byId.get(id)!.prereqs.flatMap((p) => spots.get(p)?.x ?? []);
      return under.length === 0 ? 0 : under.reduce((sum, x) => sum + x, 0) / under.length;
    };
    const ordered = [...level].sort((a, b) => middle(a) - middle(b));
    const rows = Math.ceil(ordered.length / widest);
    for (let r = 0; r < rows; r += 1) {
      const row = ordered.filter((_, i) => i % rows === r);
      let from = -(row.length - 1);
      // Every row reaches into the gaps of the one below it.
      if (isOdd !== null && Math.abs(from % 2) === (isOdd ? 1 : 0)) from += y % 2 === 0 ? 1 : -1;
      isOdd = Math.abs(from % 2) === 1;
      row.forEach((id, i) => spots.set(id, { x: from + 2 * i, y: -y }));
      y += 1;
    }
  }
  const placed = fromTheEdge([...spots].map(([id, spot]) => ({ id, ...spot })));
  return new Map(placed.map(({ id, x, y: row }) => [id, { x, y: row }]));
}

// ---- the islands ----------------------------------------------------------------------------------

/** Halves of a field from the left edge to each of the twelve keys of an octave. */
const ACROSS = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12] as const;

/** Notes as they lie on the keys, the highest octave at the top. */
function notes(kind: NoteKind, clef: Clef, ids: readonly string[], input: MapInput): Island | null {
  const byKey = new Map<number, string[]>();
  for (const id of ids) {
    const note = readNoteSkill(id);
    const def = input.catalog.get(id);
    if (!note || note.kind !== kind || note.clef !== clef || !def || !input.has(def)) continue;
    byKey.set(note.midi, [...new Set([...(byKey.get(note.midi) ?? []), id])]);
  }
  if (byKey.size === 0) return null;
  const fields: Field[] = [];
  const blanks: Spot[] = [];
  const octaves = [...new Set([...byKey.keys()].map((midi) => Math.floor(midi / 12)))];
  let y = 0;
  let wasBlack: boolean | null = null;
  for (let octave = Math.max(...octaves); octave >= Math.min(...octaves); octave -= 1) {
    const keys = Array.from({ length: 12 }, (_, i) => octave * 12 + i);
    for (const isBlack of [true, false]) {
      const row = keys.filter((midi) => isNatural(midi) !== isBlack);
      // White keys are all drawn, so that the black ones can be seen to lie between them.
      if (isBlack && !row.some((midi) => byKey.has(midi))) continue;
      if (wasBlack !== null) y += wasBlack === isBlack ? SAME_ROW : 1;
      wasBlack = isBlack;
      for (const midi of row) {
        const spot = { x: ACROSS[pitchClass(midi)]!, y };
        const skills = byKey.get(midi);
        if (!skills) {
          if (!isBlack) blanks.push(spot);
          continue;
        }
        const { id, short, title } = input.catalog.get(skills[0]!)!;
        fields.push(fieldAt({ id, skills, short, title, ...spot }, input));
      }
    }
  }
  const title = `${kind === 'reading' ? 'Reading notes' : 'Finding keys'}: ${clef} clef`;
  return { id: `${kind}.${clef}`, area: kind, title, fields, blanks, isPath: false, isWon: false };
}

/** The parts of a song along the path up its mountain. */
export function mountain(songId: string, input: Omit<MapInput, 'songs'>): Island | null {
  const { catalog, learner, has } = input;
  const song = catalog.song(songId);
  const path = catalog.path(songId);
  if (!song || !path) return null;
  const real = (ids: readonly (string | null)[]) =>
    ids.filter((id): id is string => {
      const def = id ? catalog.get(id) : null;
      return !!def && has(def);
    });
  const parts = path.steps
    .map(({ chunk, notes: byNote, time, sing, chords, hands }) => ({
      chunk,
      byNote,
      time,
      skills: real([byNote, time, sing, chords, hands]),
      filledBy: real([byNote, time]),
    }))
    .filter((part) => part.skills.length > 0);
  if (parts.length === 0) return null;
  const top = real([path.through, path.whole]);
  const count = parts.length + (top.length > 0 ? 1 : 0);
  const spots = pathUp(count, WIDEST + 2 * MORE_THAN.filter((many) => count > many).length);
  // First up to the top note by note, then once more in time, and then all of it.
  const isOpen = (id: string) => real([id]).length > 0 && !inHand(id, learner, catalog);
  const byNote = parts.findIndex((part) => isOpen(part.byNote));
  const next = byNote < 0 ? parts.findIndex((part) => isOpen(part.time)) : byNote;
  const isWon = !!learner.get(path.through)?.knownAt;
  const fields = parts.map(({ chunk, skills, filledBy }, i) => {
    const { short, title } = partNames(song.title, chunk);
    const id = `song.${songId}.${chunk.id}`;
    return fieldAt({ id, skills, filledBy, short, title, isNext: i === next, ...spots[i]! }, input);
  });
  if (top.length > 0) {
    const title = `${song.title} from start to finish`;
    const isNext = next < 0 && !isWon;
    fields.push(
      fieldAt(
        {
          id: top[0]!,
          skills: top,
          filledBy: top.slice(0, 1),
          short: 'All',
          title,
          isNext,
          ...spots.at(-1)!,
        },
        input,
      ),
    );
  }
  return {
    id: `song.${songId}`,
    area: 'song',
    title: song.title,
    fields,
    blanks: [],
    isPath: true,
    isWon,
  };
}

function partNames(song: string, { fromBar, toBar }: { fromBar: number; toBar: number }) {
  const bars = fromBar === toBar ? `bar ${fromBar}` : `bars ${fromBar} to ${toBar}`;
  const short = fromBar === toBar ? `${fromBar}` : `${fromBar}–${toBar}`;
  return { short, title: `${bars.charAt(0).toUpperCase()}${bars.slice(1)} of ${song}` };
}

const TITLES: Partial<Record<Area, string>> = {
  signs: 'Signs',
  rhythm: 'Rhythm',
  ear: 'Ear',
  voice: 'Voice',
  guitar: 'Guitar',
  theory: 'Lessons',
};

function grown(area: Area, input: MapInput): Island | null {
  const defs = input.catalog.fixedSkills().filter((def) => def.area === area && input.has(def));
  if (defs.length === 0) return null;
  const spots = growth(defs);
  const fields = defs.map(({ id, short, title }) =>
    fieldAt({ id, skills: [id], short, title, ...spots.get(id)! }, input),
  );
  return { id: area, area, title: TITLES[area]!, fields, blanks: [], isPath: false, isWon: false };
}

/** The whole map: the songs, the notes they need, and everything that does not hang on a song. */
export function skillMap(input: MapInput): Island[] {
  const { learner, catalog, songs, also = [] } = input;
  const needed = songs.flatMap(
    (id) =>
      catalog.path(id)?.steps.flatMap((s) => s.newNotes.flatMap((n) => [n.read, n.find])) ?? [],
  );
  const ids = [...new Set([...needed, ...learner.skills.keys(), ...also])];
  const both = ['treble', 'bass'] as const;
  return [
    ...songs.map((id) => mountain(id, input)),
    ...both.map((clef) => notes('reading', clef, ids, input)),
    ...both.map((clef) => notes('keys', clef, ids, input)),
    ...(['signs', 'rhythm', 'ear', 'voice', 'guitar', 'theory'] as const).map((area) =>
      grown(area, input),
    ),
  ].filter((island) => island !== null);
}

/** The songs that belong on the map: the one being learned first, then those with something learned of them, the latest first, and any that are looked at just now. */
export function songsOnMap(
  learner: Learner,
  catalog: Catalog,
  current: string | null,
  lookedAt: readonly string[] = [],
): string[] {
  const last = new Map<string, number>();
  for (const { id, lastAt } of learner.skills.values()) {
    const song = /^song\.([^.]+)\./.exec(id)?.[1];
    if (song && catalog.song(song)) last.set(song, Math.max(last.get(song) ?? 0, lastAt));
  }
  const begun = [...last].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const real = (ids: readonly (string | null)[]) => ids.filter((id) => !!id && !!catalog.song(id));
  return [...new Set([...real([current]), ...begun, ...real(lookedAt)])] as string[];
}

/** The field a skill or a part of a song lies in, and its island. */
export function fieldOf(
  map: readonly Island[],
  id: string,
): { island: Island; field: Field } | null {
  for (const island of map) {
    const field = island.fields.find((f) => f.id === id || f.skills.includes(id));
    if (field) return { island, field };
  }
  return null;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/** The nearest field on one side of another, for whoever goes over the map with the arrow keys. */
export function besideField(fields: readonly Field[], from: Field, to: Direction): Field | null {
  const [dx, dy] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[to] as [
    number,
    number,
  ];
  let best: Field | null = null;
  let least = Infinity;
  for (const field of fields) {
    // A row is about as high as one and three quarters of a half field is wide.
    const x = field.x - from.x;
    const y = (field.y - from.y) * Math.sqrt(3);
    const along = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    if (along <= 0.01 || aside > along * 1.8) continue;
    const far = along + aside * 1.5;
    if (far < least) [best, least] = [field, far];
  }
  return best;
}
