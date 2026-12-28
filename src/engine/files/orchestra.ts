// An orchestra's score is full of traps for whoever types it into a computer.
// Horns, trumpets and double basses do not sound where they are printed: a horn in
// E flat sounds nine keys lower, a trumpet in D two keys higher, a double bass an
// octave lower. A typist who forgets that, or moves a part up where it goes down,
// has made a file that plays wrong notes. Cello and double bass often share one
// printed line, and then the file has a cello and nobody an octave below it.
//
// What the notes themselves give away is put right here, and only in the files of
// a library, which says beside the title who plays. Whoever adds a file of their
// own means what it says.

import { HAIR } from '../score/score';
import {
  homeOf,
  isOrchestra,
  kindOf,
  playerOf,
  playersOf,
  soundNamed,
  spanOf,
  type Instrument,
} from '../score/players';
import { namedIn } from './cast';
import type { Player } from './midi';

const VIOLIN = 40;
const CELLO = 42;
const BASS = 43;
const KETTLEDRUMS = 47;
const TRUMPET = 56;
const HORN = 60;
/** The sound of a whole group of brass. */
const BRASS = 61;
const ENGLISH_HORN = 69;

/** The highest note that horn players are asked for (an F), and the lowest. */
const HORN_TOP = 77;
const HORN_LOW = 35;
/** The highest and the lowest note of a trumpet. */
const TRUMPET_TOP = 86;
const TRUMPET_LOW = 54;
/** The lowest string of a double bass is an E. */
const BASS_LOW = 28;
/** The lowest note that is printed for it, for the few that have a string more. */
const BASS_PRINTED = 36;
const VIOLIN_LOW = 55;

const keysOf = ({ notes }: Player) => notes.map(({ midi }) => midi);
const spanIn = (player: Player) => spanOf(keysOf(player));
/** What the file calls a part. */
const isCalled = (player: Player, kind: Instrument) => kindOf(player) === kind;
/** Who has the notes of a part. */
const isFor = (player: Player, kind: Instrument) => playerOf(player, spanIn(player)) === kind;

function becomes(player: Player, program: number): void {
  player.program = program;
  player.family = program >> 3;
  player.name = soundNamed(program)!;
}

function move(player: Player, by: number, isMine = (_midi: number) => true): void {
  for (const note of player.notes) {
    if (!isMine(note.midi)) continue;
    note.midi += by;
    if (note.grace) note.grace = note.grace.map((midi) => midi + by);
  }
}

/** Puts right who plays and where they sound. Gives back what a learner should know of it. */
export function seatOrchestra(players: Player[], words: string): string[] {
  const isNamed = /orchestra|symphon/i.test(words);
  const isOne = () =>
    players.length >= 4 && (isNamed || isOrchestra(playersOf(players, players.map(spanIn))));
  const remarks: string[] = [];
  if (nameHorns(players, words))
    remarks.push(
      'This file calls its horns and trumpets "English horn", which is a kind of oboe. Here horns and trumpets play them.',
    );
  if (isOne()) nameViolins(players, words);
  let isMoved = isOne() && findKeys(players);
  // (Studies and duets for horns are played from what is printed: there is nobody else to be in tune with.)
  const isAmongOthers = !players.every((player) => isCalled(player, 'horn'));
  for (const player of players) {
    if (isCalled(player, 'horn')) isMoved = (isAmongOthers && seatHorn(player)) || isMoved;
    else if (isCalled(player, 'trumpet') && isOne() && !lacksHorns(players, words))
      isMoved = raiseTrumpet(player) || isMoved;
  }
  isMoved = lowerBasses(players) || isMoved;
  if (isMoved)
    remarks.push(
      'Horns, trumpets and double basses do not sound where they are printed, and in this file some of them do. Here they sound where the instruments have them.',
    );
  if ((namesBoth(players, words) || isOne() || areStrings(players, words)) && addBasses(players))
    remarks.push(
      'Cello and double bass share one line in this score. Here the double bass has a line of its own, an octave lower, where it sounds.',
    );
  return remarks;
}

/** Strings as a body, "Violin, Strings" or "String Orchestra", and not one of each, as in a quartet. */
const STRINGS = /\bstrings?\b(?!\s+(trio|quartet|quintet|sextet|septet|octet))/i;
/** Whether an orchestra of strings plays: it has double basses, whose line is the cellos' an octave lower. */
function areStrings(players: readonly Player[], words: string): boolean {
  const count = (kind: Instrument) => players.filter((player) => isCalled(player, kind)).length;
  return STRINGS.test(words) && count('violin') + count('violins') >= 2 && count('viola') > 0;
}

/** (A basset horn is a clarinet.) */
const HORNS = /(?<!basset )\bhorns?\b|\bcorn[oi]\b/i;
/** Whether the list names horns, and nobody in the file is one: then a deep trumpet is a horn. */
const lacksHorns = (players: readonly Player[], words: string) =>
  HORNS.test(words) && !players.some((player) => isCalled(player, 'horn'));

/** Whether the list names a cello and a bass, and the file has fewer deep strings than the list. */
function namesBoth(players: readonly Player[], words: string): boolean {
  const kinds = namedIn(words).named.map(({ kind }) => kind);
  const deep = kinds.filter((kind) => kind === 'cello' || kind === 'bass' || kind === 'deep');
  return (
    deep.includes('cello') &&
    new Set(deep).size > 1 &&
    players.filter((player) => isFor(player, 'cello') || isFor(player, 'bass')).length < deep.length
  );
}

/**
 * An orchestra has horns, and hardly ever an English horn, which is a low oboe.
 * Where a file has parts for it, no horn, and a list beside it that knows nothing
 * of an English horn, its typist took the one for the other, and for the trumpets
 * too. Those stand below the horns in a score, just above the kettledrums, and
 * where the one plays so does the other.
 */
function nameHorns(players: readonly Player[], words: string): boolean {
  if (!HORNS.test(words) && !/orchestra|\bwind/i.test(words)) return false;
  if (/english|anglais|ingles/i.test(words)) return false;
  if (players.some((player) => isCalled(player, 'horn'))) return false;
  if (lacksHorns(players, words) && !players.some((player) => isCalled(player, 'trumpet')))
    for (const player of players) if (player.program === BRASS) becomes(player, HORN);
  const some = players.filter(({ program }) => program === ENGLISH_HORN);
  const drums = players.some(({ program }) => program === KETTLEDRUMS);
  some.forEach((player, i) =>
    becomes(player, drums && some.length > 1 && i === some.length - 1 ? TRUMPET : HORN),
  );
  return some.length > 0;
}

/** Violins that a file calls violas: the list names violins, nobody plays one, and a viola never goes below a violin's lowest string. */
function nameViolins(players: readonly Player[], words: string): void {
  const violas = players.filter((player) => isCalled(player, 'viola'));
  if (violas.length < 2 || !/\bviolin/i.test(words)) return;
  if (players.some((player) => isCalled(player, 'violin'))) return;
  for (const player of violas) if (spanIn(player).low >= VIOLIN_LOW) becomes(player, VIOLIN);
}

/**
 * Finds parts that were typed in the wrong key. Nearly every note of a horn or a
 * trumpet in an orchestra is also played by somebody else, in some octave. A part
 * whose notes are met by the others about half of the time, and always once it is
 * moved by so many keys, belongs there.
 */
function findKeys(players: readonly Player[]): boolean {
  const notes = players
    .flatMap((player, by) =>
      isCalled(player, 'kettledrums') ? [] : player.notes.map((note) => ({ ...note, by })),
    )
    .sort((a, b) => a.start - b.start);
  /** How often each of the twelve keys is held just now, by everybody and by each one alone. */
  const all = new Array<number>(12).fill(0);
  const own = players.map(() => new Array<number>(12).fill(0));
  const met = players.map(() => ({ count: 0, by: new Array<number>(12).fill(0) }));
  let held: typeof notes = [];
  const turn = (note: (typeof notes)[number], by: number) => {
    all[note.midi % 12]! += by;
    own[note.by]![note.midi % 12]! += by;
  };
  for (let from = 0; from < notes.length;) {
    const now = notes[from]!.start + HAIR;
    let to = from;
    while (to < notes.length && notes[to]!.start <= now) to += 1;
    held = held.filter((note) => {
      if (note.end > now) return true;
      turn(note, -1);
      return false;
    });
    const fresh = notes.slice(from, to);
    fresh.forEach((note) => turn(note, 1));
    held.push(...fresh);
    for (const { midi, by } of fresh) {
      const others = all.map((count, key) => count > own[by]![key]!);
      if (others.filter(Boolean).length < 2) continue;
      met[by]!.count += 1;
      for (let up = 0; up < 12; up += 1) if (others[(midi + up) % 12]) met[by]!.by[up]! += 1;
    }
    from = to;
  }
  let isMoved = false;
  players.forEach((player, p) => {
    const { count, by } = met[p]!;
    const best = by.indexOf(Math.max(...by));
    if (count < 20 || by[0]! > 0.6 * count || by[best]! < 0.95 * count) return;
    // Up or down: to where the instrument is at home.
    const { middle } = spanIn(player);
    const home = homeOf(playersOf([player], [middle])[0] ?? null) ?? middle;
    const off = (by: number) => Math.abs(middle + by - home);
    move(player, off(best) < off(best - 12) ? best : best - 12);
    isMoved = true;
  });
  return isMoved;
}

/**
 * Lets a horn sound where it does, if its part goes higher than anybody can play.
 * Such a part was moved up from the printed notes where it goes down, and is an
 * octave too high. The lowest notes of a horn are printed on the lower staff,
 * where the old way of writing them does go up, so those are right as they are:
 * they show by the wide gap above them. (Moved down, they lie too low for a horn.)
 */
function seatHorn(horn: Player): boolean {
  const keys = [...new Set(keysOf(horn))].sort((a, b) => a - b);
  if (keys.length === 0) return false;
  const [low, high] = [keys[0]!, keys.at(-1)!];
  if (high > HORN_TOP) {
    let from = low;
    if (from - 12 < HORN_LOW)
      for (let k = 1; k < keys.length; k += 1) if (keys[k]! - keys[k - 1]! >= 7) from = keys[k]!;
    move(horn, -12, (midi) => midi >= from);
  } else if (low < HORN_LOW) move(horn, 12, (midi) => midi < HORN_LOW);
  return high > HORN_TOP || low < HORN_LOW;
}

/** Trumpets that were moved down with the horns, an octave below their lowest note. */
function raiseTrumpet(trumpet: Player): boolean {
  const { low, high } = spanIn(trumpet);
  if (low >= TRUMPET_LOW - 2 || high + 12 > TRUMPET_TOP) return false;
  move(trumpet, 12);
  return true;
}

const lower = (midi: number) => (midi - 12 >= BASS_LOW ? midi - 12 : midi);

/** Lets double basses sound an octave below the cellos, where a file has the two on the same keys: as they are printed. */
function lowerBasses(players: readonly Player[]): boolean {
  const line = new Map<number, Set<number>>();
  for (const player of players)
    if (isFor(player, 'cello'))
      for (const { start, midi } of player.notes) {
        const at = Math.round(start / HAIR);
        line.set(at, (line.get(at) ?? new Set()).add(midi));
      }
  let isMoved = false;
  for (const bass of players) {
    if (!isFor(bass, 'bass') || spanIn(bass).low < BASS_PRINTED) continue;
    let same = 0;
    let below = 0;
    for (const { start, midi } of bass.notes) {
      const at = line.get(Math.round(start / HAIR));
      if (at?.has(midi)) same += 1;
      else if (at?.has(midi + 12)) below += 1;
    }
    if (same < 20 || same < 3 * below) continue;
    for (const note of bass.notes) note.midi = lower(note.midi);
    isMoved = true;
  }
  return isMoved;
}

/** Gives the double bass a part of its own where it shares a line with the cello, or that line with a keyboard. */
function addBasses(players: Player[]): boolean {
  const isBass = (player: Player) => isCalled(player, 'bass') || isFor(player, 'bass');
  if (players.some((player) => isBass(player) && spanIn(player).low < BASS_PRINTED)) return false;
  const deepest = (some: readonly Player[]) =>
    some.reduce<Player | undefined>(
      (best, one) => (best && spanIn(best).middle <= spanIn(one).middle ? best : one),
      undefined,
    );
  const cello = deepest(players.filter((player) => isFor(player, 'cello')));
  const shared =
    cello ??
    deepest(
      players.filter(
        (player) =>
          isFor(player, 'bass') ||
          (!player.hand && (isCalled(player, 'organ') || isCalled(player, 'harpsichord'))),
      ),
    );
  if (!shared || spanIn(shared).middle > 57) return false;
  const copy = (program: number, notes: Player['notes']): Player => {
    const { hand: _, ...rest } = shared;
    const player = { ...rest, notes, words: [] };
    becomes(player, program);
    return player;
  };
  const lowest = new Map<number, Player['notes'][number]>();
  for (const note of shared.notes) {
    const at = Math.round(note.start / HAIR);
    if (note.midi < (lowest.get(at)?.midi ?? Infinity)) lowest.set(at, note);
  }
  const line = [...lowest.values()].map(({ grace: _, ...note }) => note);
  const bass = copy(
    BASS,
    line.map((note) => ({ ...note, midi: lower(note.midi) })),
  );
  if (cello) players.splice(players.indexOf(cello) + 1, 0, bass);
  else if (isFor(shared, 'bass')) {
    becomes(shared, CELLO);
    players.splice(players.indexOf(shared) + 1, 0, bass);
  } else players.push(copy(CELLO, line), bass);
  return true;
}
